<?php
namespace Tests\Feature;
use Tests\TestCase;
use Illuminate\Foundation\Testing\RefreshDatabase;
use App\Models\{User,Product};
class ApiSmokeTest extends TestCase {
 use RefreshDatabase;
 public function test_public_config_is_available():void{$this->getJson('/api/public/config')->assertOk()->assertJsonPath('brand.name','Prime Logic');}
 public function test_customer_can_register_and_receive_token():void{$this->postJson('/api/auth/register',['name'=>'Test Customer','email'=>'customer@example.com','password'=>'VeryStrongPassword123!','password_confirmation'=>'VeryStrongPassword123!'])->assertCreated()->assertJsonStructure(['user'=>['id','email'],'token']);}
 public function test_admin_routes_reject_customers():void{$u=User::factory()->create(['role'=>'customer']);$this->actingAs($u)->getJson('/api/admin/dashboard')->assertForbidden();}
 public function test_public_catalog_hides_drafts():void{Product::create(['name'=>'Visible','slug'=>'visible','billing'=>'one-time','status'=>'published']);Product::create(['name'=>'Hidden','slug'=>'hidden','billing'=>'one-time','status'=>'draft']);$this->getJson('/api/public/products')->assertOk()->assertJsonFragment(['slug'=>'visible'])->assertJsonMissing(['slug'=>'hidden']);}
}
