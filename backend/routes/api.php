<?php
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\ApiController as API;
use App\Http\Controllers\SystemUpdateController as SystemUpdates;
Route::get('/health', fn () => response()->json(['status' => 'ok', 'application' => 'Prime Logic', 'version' => trim((string) @file_get_contents(base_path('../VERSION'))) ?: 'unknown']));
Route::prefix('public')->group(function(){Route::get('/config',[API::class,'publicConfig']);Route::get('/products',[API::class,'products']);Route::get('/products/{slug}',[API::class,'product']);Route::get('/pages/{slug}',[API::class,'publicPage']);});
Route::post('/auth/register',[API::class,'register'])->middleware('throttle:5,1,register');
Route::post('/auth/login',[API::class,'login'])->middleware('throttle:10,1,login');
Route::post('/auth/forgot-password',[API::class,'forgotPassword'])->middleware('throttle:5,1,password-reset');
Route::post('/auth/reset-password',[API::class,'resetPassword'])->middleware('throttle:5,1,password-reset');
Route::post('/contact',[API::class,'contact'])->middleware('throttle:5,1,contact');
Route::post('/licenses/activate',[API::class,'activateLicense'])->middleware('throttle:20,1,activate');
Route::post('/licenses/validate',[API::class,'validateLicense'])->middleware('throttle:60,1,validate');
Route::middleware(['auth:sanctum','active.account'])->group(function(){
 Route::post('/auth/logout',[API::class,'logout']);Route::get('/auth/me',[API::class,'me']);
 Route::put('/customer/profile',[API::class,'updateProfile']);
 Route::get('/customer/orders',[API::class,'customerOrders']);Route::get('/customer/orders/{id}/invoice',[API::class,'customerInvoice']);Route::get('/customer/licenses',[API::class,'customerLicenses']);Route::get('/customer/downloads',[API::class,'customerDownloads']);Route::get('/customer/releases/{id}/download',[API::class,'downloadRelease']);Route::get('/customer/tickets',[API::class,'customerTickets']);Route::post('/customer/tickets',[API::class,'createTicket']);
 Route::post('/checkout/intent',[API::class,'checkout']);
 Route::prefix('admin')->middleware('admin')->group(function(){
  Route::get('/dashboard',[API::class,'adminDashboard']);
  Route::get('/analytics',[API::class,'adminAnalytics']);
  Route::get('/products',[API::class,'adminProducts']);Route::get('/releases',[API::class,'adminReleases']);Route::post('/releases',[API::class,'uploadRelease']);Route::put('/releases/{id}',[API::class,'updateRelease']);Route::post('/products',[API::class,'saveProduct']);Route::put('/products/{id}',[API::class,'saveProduct']);
  Route::get('/orders',[API::class,'adminOrders']);Route::put('/orders/{id}',[API::class,'updateOrder']);
  Route::get('/customers',[API::class,'adminCustomers']);Route::put('/customers/{id}',[API::class,'updateCustomer']);Route::get('/licenses',[API::class,'adminLicenses']);Route::post('/licenses',[API::class,'createLicense']);Route::put('/licenses/{id}/revoke',[API::class,'revokeLicense']);
  Route::get('/tickets',[API::class,'adminTickets']);Route::put('/tickets/{id}',[API::class,'replyTicket']);
  Route::get('/pages',[API::class,'adminPages']);Route::post('/pages',[API::class,'savePage']);Route::put('/pages/{id}',[API::class,'savePage']);
  Route::get('/settings',[API::class,'adminSettings']);Route::put('/settings',[API::class,'saveSettings']);
  Route::get('/audit-logs',[API::class,'auditLogs']);
  Route::get('/system-updates/status',[SystemUpdates::class,'status']);
  Route::get('/system-updates/check',[SystemUpdates::class,'check'])->middleware('throttle:10,1,check');
  Route::post('/system-updates/install',[SystemUpdates::class,'install'])->middleware('throttle:5,1,install');
 });
});
