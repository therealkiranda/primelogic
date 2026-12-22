<?php
namespace Tests\Feature;

use Tests\TestCase;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use App\Models\User;
use App\Models\Product;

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

    public function test_health_reports_the_release_version_file(): void
    {
        $version = trim((string) file_get_contents(base_path('../VERSION')));

        $this->getJson('/api/health')
            ->assertOk()
            ->assertJsonPath('status', 'ok')
            ->assertJsonPath('version', $version);
    }

    public function test_super_admin_can_access_admin_api_with_bearer_token(): void
    {
        $user = User::create([
            'name' => 'CI Administrator',
            'email' => 'ci-admin@primelogic.test',
            'password' => Hash::make('VeryStrongPassword123!'),
            'role' => 'super_admin',
            'status' => 'active',
        ]);
        $token = $user->createToken('ci-test')->plainTextToken;

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/admin/dashboard')
            ->assertOk();
    }

}
