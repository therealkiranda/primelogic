<?php
namespace Tests\Feature;

use Tests\TestCase;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use App\Models\User;
use App\Models\Product;
use App\Models\License;
use App\Models\ProductRelease;
use Illuminate\Support\Facades\Storage;

class ApiSmokeTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_config_is_available(): void
    {
        $this->getJson('/api/public/config')
            ->assertOk()
            ->assertJsonPath('brand.name', 'Prime Logic');
    }

    public function test_customer_can_register_and_receive_token(): void
    {
        $this->postJson('/api/auth/register', [
            'name' => 'Test Customer',
            'email' => 'primelogic-ci@gmail.com',
            'password' => 'VeryStrongPassword123!',
            'password_confirmation' => 'VeryStrongPassword123!',
        ])->assertCreated()->assertJsonStructure(['user' => ['id', 'email'], 'token']);
    }

    public function test_admin_routes_reject_customers(): void
    {
        $user = User::create([
            'name' => 'CI Customer',
            'email' => 'ci-customer@primelogic.test',
            'password' => Hash::make('VeryStrongPassword123!'),
            'role' => 'customer',
            'status' => 'active',
        ]);

        $this->actingAs($user)->getJson('/api/admin/dashboard')->assertForbidden();
    }

    public function test_public_catalog_hides_drafts(): void
    {
        Product::create(['name' => 'Visible', 'slug' => 'visible', 'billing' => 'one-time', 'status' => 'published']);
        Product::create(['name' => 'Hidden', 'slug' => 'hidden', 'billing' => 'one-time', 'status' => 'draft']);

        $this->getJson('/api/public/products')
            ->assertOk()
            ->assertJsonFragment(['slug' => 'visible'])
            ->assertJsonMissing(['slug' => 'hidden']);
    }

    public function test_customer_checkout_creates_pending_order_using_server_price(): void
    {
        $user = User::create([
            'name' => 'Checkout Customer',
            'email' => 'checkout@primelogic.test',
            'password' => Hash::make('VeryStrongPassword123!'),
            'role' => 'customer',
            'status' => 'active',
        ]);
        $product = Product::create([
            'name' => 'Checkout Product',
            'slug' => 'checkout-product',
            'billing' => 'one-time',
            'status' => 'published',
            'price_npr' => 2500,
        ]);

        $this->actingAs($user)->postJson('/api/checkout/intent', [
            'currency' => 'NPR',
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
            'payment_method' => 'manual',
        ])->assertCreated()
            ->assertJsonPath('order.payment_status', 'unpaid')
            ->assertJsonPath('order.total', '5000.00')
            ->assertJsonPath('order.items.0.quantity', 2);
    }

    public function test_checkout_rejects_unauthenticated_requests(): void
    {
        $this->postJson('/api/checkout/intent', [
            'currency' => 'NPR',
            'items' => [['product_id' => 1, 'quantity' => 1]],
        ])->assertUnauthorized();
    }

    public function test_admin_can_suspend_customer_account(): void
    {
        $admin = User::create([
            'name' => 'Platform Admin',
            'email' => 'admin-test@primelogic.test',
            'password' => Hash::make('VeryStrongPassword123!'),
            'role' => 'super_admin',
            'status' => 'active',
        ]);
        $customer = User::create([
            'name' => 'Managed Customer',
            'email' => 'managed-customer@primelogic.test',
            'password' => Hash::make('VeryStrongPassword123!'),
            'role' => 'customer',
            'status' => 'active',
        ]);

        $this->actingAs($admin)->putJson('/api/admin/customers/'.$customer->id, ['status' => 'suspended'])
            ->assertOk()
            ->assertJsonPath('user.status', 'suspended');
        $this->assertDatabaseHas('users', ['id' => $customer->id, 'status' => 'suspended']);
    }
    public function test_suspended_customer_cannot_access_authenticated_api(): void
    {
        $admin = User::create([
            'name' => 'Platform Admin',
            'email' => 'suspend-admin@primelogic.test',
            'password' => Hash::make('VeryStrongPassword123!'),
            'role' => 'super_admin',
            'status' => 'active',
        ]);
        $customer = User::create([
            'name' => 'Suspended Customer',
            'email' => 'suspended@primelogic.test',
            'password' => Hash::make('VeryStrongPassword123!'),
            'role' => 'customer',
            'status' => 'active',
        ]);

        $this->actingAs($admin)->putJson('/api/admin/customers/'.$customer->id, ['status' => 'suspended'])
            ->assertOk();
        $customer->refresh();
        $this->actingAs($customer)->getJson('/api/customer/orders')
            ->assertForbidden()
            ->assertJsonPath('message', 'This account is suspended. Contact Prime Logic support.');
    }
    public function test_password_reset_does_not_claim_delivery_when_mailer_is_log_only(): void
    {
        config(['mail.default' => 'log']);
        $this->postJson('/api/auth/forgot-password', ['email' => 'customer@primelogic.test'])
            ->assertStatus(503)
            ->assertJsonPath('message', 'Password reset email is not configured. Contact Prime Logic support.');
    }
    public function test_customer_invoice_is_private_to_its_order_owner(): void
    {
        $owner = User::create([
            'name' => 'Invoice Owner',
            'email' => 'invoice-owner@primelogic.test',
            'password' => Hash::make('VeryStrongPassword123!'),
            'role' => 'customer',
            'status' => 'active',
        ]);
        $other = User::create([
            'name' => 'Other Customer',
            'email' => 'other-invoice@primelogic.test',
            'password' => Hash::make('VeryStrongPassword123!'),
            'role' => 'customer',
            'status' => 'active',
        ]);
        $order = \App\Models\Order::create([
            'user_id' => $owner->id,
            'number' => 'PL-TEST-INV001',
            'currency' => 'NPR',
            'subtotal' => 2500,
            'tax' => 0,
            'total' => 2500,
            'status' => 'pending',
            'payment_status' => 'unpaid',
        ]);

        $this->actingAs($owner)->get('/api/customer/orders/'.$order->id.'/invoice')
            ->assertOk()
            ->assertSee('INV-PL-TEST-INV001')
            ->assertSee('Invoice Owner');
        $this->actingAs($other)->getJson('/api/customer/orders/'.$order->id.'/invoice')
            ->assertNotFound();
    }

    public function test_private_release_download_requires_an_active_product_license(): void
    {
        Storage::fake('local');
        $owner = User::create([
            'name' => 'Licensed Download Owner',
            'email' => 'download-owner@primelogic.test',
            'password' => Hash::make('VeryStrongPassword123!'),
            'role' => 'customer',
            'status' => 'active',
        ]);
        $other = User::create([
            'name' => 'Unlicensed Customer',
            'email' => 'download-other@primelogic.test',
            'password' => Hash::make('VeryStrongPassword123!'),
            'role' => 'customer',
            'status' => 'active',
        ]);
        $product = Product::create(['name' => 'Download Product', 'slug' => 'download-product', 'billing' => 'one-time', 'status' => 'published']);
        License::create([
            'user_id' => $owner->id,
            'product_id' => $product->id,
            'key_hash' => hash('sha256', 'PL-TEST-DOWNLOAD-KEY'),
            'key_prefix' => 'PL-TEST',
            'type' => 'perpetual',
            'status' => 'active',
            'activation_limit' => 1,
            'starts_at' => now(),
        ]);
        $path = 'product-releases/'.$product->id.'/release.zip';
        Storage::disk('local')->put($path, 'test package bytes');
        $release = ProductRelease::create([
            'product_id' => $product->id,
            'version' => '1.0.1',
            'title' => 'Test release',
            'file_path' => $path,
            'file_name' => 'download-product-1.0.1.zip',
            'file_size' => 18,
            'sha256' => hash('sha256', 'test package bytes'),
            'status' => 'published',
            'is_latest' => true,
            'published_at' => now(),
        ]);

        $this->actingAs($owner)->get('/api/customer/releases/'.$release->id.'/download')
            ->assertOk()
            ->assertDownload('download-product-1.0.1.zip');
        $this->actingAs($other)->getJson('/api/customer/releases/'.$release->id.'/download')
            ->assertForbidden();
    }

    public function test_license_validation_is_bound_to_domain_and_instance_identity(): void
    {
        $owner = User::create([
            'name' => 'License Owner',
            'email' => 'license-check@primelogic.test',
            'password' => Hash::make('VeryStrongPassword123!'),
            'role' => 'customer',
            'status' => 'active',
        ]);
        $product = Product::create(['name' => 'License Product', 'slug' => 'license-product', 'billing' => 'one-time', 'status' => 'published']);
        $licenseKey = 'PL-TEST-LICENSE-KEY-1234';
        License::create([
            'user_id' => $owner->id,
            'product_id' => $product->id,
            'key_hash' => hash('sha256', strtoupper($licenseKey)),
            'key_prefix' => 'PL-TEST',
            'type' => 'perpetual',
            'status' => 'active',
            'activation_limit' => 1,
            'starts_at' => now(),
        ]);
        $pair = sodium_crypto_sign_keypair();
        config(['services.license.signing_secret' => base64_encode(sodium_crypto_sign_secretkey($pair))]);
        $request = [
            'license_key' => $licenseKey,
            'domain' => 'customer.example.com',
            'environment' => 'production',
            'instance_id' => 'customer-instance-identity-01',
        ];

        $this->postJson('/api/licenses/activate', $request)
            ->assertOk()
            ->assertJsonPath('valid', true)
            ->assertJsonStructure(['payload' => ['license_id', 'product', 'domain'], 'signed_payload', 'signature', 'signature_algorithm']);
        $this->postJson('/api/licenses/validate', $request)->assertOk()->assertJsonPath('valid', true);
        $this->postJson('/api/licenses/validate', array_merge($request, ['domain' => 'other.example.com']))->assertForbidden();
        $this->postJson('/api/licenses/validate', array_merge($request, ['instance_id' => 'different-instance']))->assertForbidden();
        $this->assertDatabaseCount('license_activations', 1);
    }
}
