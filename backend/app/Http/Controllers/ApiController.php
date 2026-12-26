<?php
namespace App\Http\Controllers;
use App\Models\{User,Product,Order,OrderItem,License,LicenseActivation,SupportTicket,SitePage,Setting,AuditLog,ProductRelease};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{Auth,DB,Hash,RateLimiter,Storage};
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Carbon;

class ApiController extends Controller {
 private function audit(Request $r,string $action,$subject=null,array $meta=[]): void {
  AuditLog::create(['user_id'=>$r->user()?->id,'action'=>$action,'subject_type'=>$subject?get_class($subject):null,'subject_id'=>$subject?->id,'ip_address'=>$r->ip(),'user_agent'=>substr((string)$r->userAgent(),0,500),'metadata'=>$meta,'created_at'=>now()]);
 }
 public function register(Request $r) {
  $v=$r->validate(['name'=>'required|string|max:120','email'=>'required|email:rfc|max:190|unique:users,email','password'=>'required|string|min:10|confirmed','company'=>'nullable|string|max:190']);
  $u=User::create($v+['role'=>'customer','status'=>'active']);
  $token=$u->createToken('customer-web')->plainTextToken;
  return response()->json(['user'=>$u,'token'=>$token],201);
 }
 public function login(Request $r) {
  $v=$r->validate(['email'=>'required|email','password'=>'required|string']);
  $key='login:'.$r->ip().':'.Str::lower($v['email']);
  if(RateLimiter::tooManyAttempts($key,8)) return response()->json(['message'=>'Too many login attempts. Try again later.'],429);
  $u=User::where('email',$v['email'])->first();
  if(!$u || !Hash::check($v['password'],$u->password) || $u->status!=='active'){RateLimiter::hit($key,60);return response()->json(['message'=>'Invalid credentials.'],422);}
  RateLimiter::clear($key);$token=$u->createToken('web-session')->plainTextToken;
  $this->audit($r,'auth.login',$u);
  return response()->json(['user'=>$u,'token'=>$token]);
 }
 public function logout(Request $r){$r->user()->currentAccessToken()?->delete();$this->audit($r,'auth.logout',$r->user());return response()->json(['message'=>'Logged out']);}
 public function me(Request $r){return response()->json(['user'=>$r->user()]);}
 public function forgotPassword(Request $r){
  $v=$r->validate(['email'=>'required|email|max:190']);
  if(config('mail.default')==='log')return response()->json(['message'=>'Password reset email is not configured. Contact Prime Logic support.'],503);
  try{\Illuminate\Support\Facades\Password::sendResetLink($v);}catch(\Throwable $e){report($e);return response()->json(['message'=>'Password reset email is temporarily unavailable. Contact support.'],503);}
  return response()->json(['message'=>'If an account exists for this email, password reset instructions have been sent.']);
 }
 public function resetPassword(Request $r){
  $v=$r->validate(['token'=>'required|string','email'=>'required|email|max:190','password'=>'required|string|min:10|confirmed']);
  $status=\Illuminate\Support\Facades\Password::reset($v,function($user,$password){$user->forceFill(['password'=>Hash::make($password)])->save();$user->tokens()->delete();});
  if($status!==\Illuminate\Support\Facades\Password::PASSWORD_RESET)return response()->json(['message'=>__($status)],422);
  return response()->json(['message'=>'Password reset successfully. You can now sign in.']);
 }
 public function products(Request $r){$q=Product::where('status','published');if($r->filled('q'))$q->where(fn($x)=>$x->where('name','like','%'.$r->q.'%')->orWhere('summary','like','%'.$r->q.'%'));if($r->filled('category'))$q->where('category',$r->category);return $q->orderByDesc('featured')->orderBy('name')->paginate(min((int)$r->input('per_page',20),100));}
 public function product(string $slug){return Product::where('slug',$slug)->where('status','published')->firstOrFail();}
 public function contact(Request $r){$v=$r->validate(['name'=>'required|string|max:120','email'=>'required|email|max:190','phone'=>'nullable|string|max:40','subject'=>'nullable|string|max:190','message'=>'required|string|max:10000']);$ticket=SupportTicket::create(['user_id'=>$r->user()?->id,'subject'=>$v['subject']??'Website enquiry: '.$v['name'],'message'=>"Name: {$v['name']}\nEmail: {$v['email']}\nPhone: ".($v['phone']??'')."\n\n{$v['message']}",'status'=>'open','priority'=>'normal']);return response()->json(['message'=>'Enquiry received.','reference'=>$ticket->id],201);}
 public function publicConfig(){
  $stored=Setting::whereIn('key',['commerce.default_currency','commerce.supported_currencies','commerce.manual_payment_enabled','commerce.bank_details'])->get()->mapWithKeys(function($setting){$value=$setting->value;return [$setting->key=>is_array($value)&&array_key_exists('value',$value)?$value['value']:$value];});
  return response()->json(['brand'=>['name'=>'Prime Logic','legal_name'=>'Divine Skill Development Hub Pvt. Ltd.','tagline'=>"Building Tomorrow's Digital World.",'email'=>'info@primelogic.com.np','domain'=>'www.primelogic.com.np'],'currency'=>['supported'=>$stored->get('commerce.supported_currencies',['NPR','USD']),'default'=>$stored->get('commerce.default_currency','NPR')],'payment'=>['manual_enabled'=>$stored->get('commerce.manual_payment_enabled',true),'bank_details'=>$stored->get('commerce.bank_details','')],'licensing'=>['algorithm'=>'Ed25519','public_key'=>config('services.license.public_key')],'features'=>['customer_portal'=>true,'licensing'=>true]]);
 }
 public function publicPage(string $slug){return SitePage::where('slug',$slug)->where('status','published')->firstOrFail();}
 public function customerOrders(Request $r){return $r->user()->orders()->with('items')->latest()->paginate(20);}
 public function customerInvoice(Request $r,int $id){
  $order=$r->user()->orders()->with('items')->findOrFail($id);
  $rows=$order->items->map(fn($item)=>'<tr><td>'.e($item->product_name).'</td><td>'.(int)$item->quantity.'</td><td>'.e($order->currency).' '.number_format((float)$item->unit_price,2).'</td><td>'.e($order->currency).' '.number_format((float)$item->unit_price*(int)$item->quantity,2).'</td></tr>')->implode('');
  $number='INV-'.$order->number;
  $date=$order->created_at?->format('F j, Y')??now()->format('F j, Y');
  $total=number_format((float)$order->total,2);
  $currency=e($order->currency);
  $status=e(strtoupper($order->payment_status));
  $html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'.e($number).' | Prime Logic</title><style>body{font:14px Arial,sans-serif;color:#172033;margin:0;background:#f4f6fa}.sheet{max-width:850px;margin:32px auto;background:#fff;padding:48px;box-shadow:0 8px 36px #17203318}.top{display:flex;justify-content:space-between;gap:24px;border-bottom:2px solid #172033;padding-bottom:24px}.brand{font-size:26px;font-weight:800;letter-spacing:-1px}.muted{color:#657086;line-height:1.6}.meta{text-align:right}.meta h1{margin:0 0 8px;font-size:28px}.bill{display:flex;justify-content:space-between;margin:32px 0}.bill h3{font-size:11px;letter-spacing:1px;color:#657086}.bill p{line-height:1.7}.status{display:inline-block;padding:7px 10px;border-radius:5px;background:#eef2f8;font-weight:700;font-size:11px}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{text-align:left;padding:13px 10px;border-bottom:1px solid #e7eaf0}th{font-size:11px;color:#657086;text-transform:uppercase}.right{text-align:right}.total{margin:24px 0 0 auto;width:260px}.total div{display:flex;justify-content:space-between;padding:8px 0}.grand{border-top:2px solid #172033;font-size:18px;font-weight:800}.footer{border-top:1px solid #e7eaf0;margin-top:48px;padding-top:18px;text-align:center;color:#657086;font-size:12px}.actions{text-align:right;margin-bottom:18px}.actions button{background:#172033;color:#fff;border:0;border-radius:6px;padding:10px 16px;cursor:pointer}@media print{body{background:#fff}.sheet{margin:0;max-width:none;box-shadow:none;padding:0}.actions{display:none}}</style></head><body><main class="sheet"><div class="actions"><button onclick="window.print()">Print / Save as PDF</button></div><header class="top"><div><div class="brand">PRIME LOGIC</div><div class="muted">A brand of Divine Skill Development Hub Pvt. Ltd.<br>info@primelogic.com.np<br>www.primelogic.com.np</div></div><div class="meta"><h1>INVOICE</h1><b>'.e($number).'</b><p class="muted">Issued: '.e($date).'</p><span class="status">'.$status.'</span></div></header><section class="bill"><div><h3>BILLED TO</h3><b>'.e($r->user()->name).'</b><p class="muted">'.e($r->user()->email).'<br>'.e($r->user()->company??'').'</p></div><div class="right"><h3>ORDER REFERENCE</h3><b>'.e($order->number).'</b><p class="muted">Order date: '.e($date).'<br>Payment: '.$status.'</p></div></section><table><thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th class="right">Amount</th></tr></thead><tbody>'.$rows.'</tbody></table><section class="total"><div><span>Subtotal</span><b>'.$currency.' '.number_format((float)$order->subtotal,2).'</b></div><div><span>Tax</span><b>'.$currency.' '.number_format((float)$order->tax,2).'</b></div><div class="grand"><span>Total</span><b>'.$currency.' '.$total.'</b></div></section><footer class="footer">Thank you for choosing Prime Logic. This document is an order invoice/receipt summary and is not a VAT tax invoice.</footer></main></body></html>';
  return response($html,200,['Content-Type'=>'text/html; charset=UTF-8']);
 }
 public function customerLicenses(Request $r){return $r->user()->licenses()->with('product','activations')->latest()->paginate(20);}
 public function customerTickets(Request $r){return $r->user()->tickets()->latest()->paginate(20);}
 public function createTicket(Request $r){$v=$r->validate(['subject'=>'required|string|max:190','message'=>'required|string|max:10000']);return $r->user()->tickets()->create($v+['status'=>'open','priority'=>'normal']);}
 public function updateProfile(Request $r){$v=$r->validate(['name'=>'sometimes|required|string|max:120','company'=>'nullable|string|max:190','email'=>'sometimes|required|email|unique:users,email,'.$r->user()->id]);$r->user()->update($v);return response()->json(['user'=>$r->user()->fresh()]);}
 public function checkout(Request $r){
  $manualSetting=Setting::where('key','commerce.manual_payment_enabled')->value('value');
  if(is_array($manualSetting)&&array_key_exists('value',$manualSetting)&&$manualSetting['value']===false)return response()->json(['message'=>'Checkout is currently disabled. Contact Prime Logic support.'],503);
  $v=$r->validate(['currency'=>'required|in:NPR,USD','items'=>'required|array|min:1|max:30','items.*.product_id'=>'required|integer|exists:products,id','items.*.quantity'=>'required|integer|min:1|max:20','payment_method'=>'nullable|string|max:50']);
  return DB::transaction(function()use($r,$v){$subtotal=0;$rows=[];foreach($v['items'] as $item){$p=Product::where('id',$item['product_id'])->where('status','published')->lockForUpdate()->firstOrFail();$price=$v['currency']==='NPR'?$p->price_npr:$p->price_usd;if($price===null)throw ValidationException::withMessages(['items'=>'This product requires a quotation and cannot be checked out online.']);$subtotal+=(float)$price*$item['quantity'];$rows[]=[$p,$item['quantity'],$price];}
   $o=Order::create(['user_id'=>$r->user()->id,'number'=>'PL-'.now()->format('ymd').'-'.Str::upper(Str::random(6)),'currency'=>$v['currency'],'subtotal'=>$subtotal,'tax'=>0,'total'=>$subtotal,'status'=>'pending','payment_status'=>'unpaid','payment_method'=>$v['payment_method']??'manual']);
   foreach($rows as [$p,$qty,$price])$o->items()->create(['product_id'=>$p->id,'product_name'=>$p->name,'quantity'=>$qty,'unit_price'=>$price,'currency'=>$v['currency'],'billing'=>$p->billing,'license_type'=>$p->billing==='one-time'?'perpetual':'subscription']);
   $this->audit($r,'order.created',$o,['total'=>$o->total,'currency'=>$o->currency]);return response()->json(['order'=>$o->load('items'),'message'=>'Order created. Payment is pending manual/provider confirmation.'],201);
  });
 }
 public function adminAnalytics(Request $r){
  $days=max(7,min(90,(int)$r->query('days',30)));
  $start=now()->subDays($days-1)->startOfDay();
  $end=now()->endOfDay();
  $orders=Order::query()->whereBetween('created_at',[$start,$end])->selectRaw('DATE(created_at) as day, COUNT(*) as order_count')->groupBy('day')->get()->keyBy('day');
  $revenue=Order::query()->where('payment_status','paid')->whereBetween('created_at',[$start,$end])->selectRaw('DATE(created_at) as day, currency, SUM(total) as revenue')->groupBy('day','currency')->get()->groupBy('day');
  $customers=User::query()->where('role','customer')->whereBetween('created_at',[$start,$end])->selectRaw('DATE(created_at) as day, COUNT(*) as total')->groupBy('day')->pluck('total','day');
  $licenses=License::query()->whereBetween('created_at',[$start,$end])->selectRaw('DATE(created_at) as day, COUNT(*) as total')->groupBy('day')->pluck('total','day');
  $rows=[];
  for($i=0;$i<$days;$i++){
   $day=$start->copy()->addDays($i)->toDateString();
   $currencyRows=$revenue->get($day,collect());
   $npr=(float)($currencyRows->firstWhere('currency','NPR')?->revenue??0);
   $usd=(float)($currencyRows->firstWhere('currency','USD')?->revenue??0);
   $rows[]=['date'=>$day,'orders'=>(int)($orders->get($day)?->order_count??0),'revenue_npr'=>$npr,'revenue_usd'=>$usd,'customers'=>(int)($customers[$day]??0),'licenses'=>(int)($licenses[$day]??0)];
  }
  return response()->json(['days'=>$rows,'totals'=>['orders'=>array_sum(array_column($rows,'orders')),'revenue_npr'=>array_sum(array_column($rows,'revenue_npr')),'revenue_usd'=>array_sum(array_column($rows,'revenue_usd')),'customers'=>array_sum(array_column($rows,'customers')),'licenses'=>array_sum(array_column($rows,'licenses'))]]);
 }
 public function adminDashboard(){return response()->json(['customers'=>User::where('role','customer')->count(),'products'=>Product::count(),'orders'=>Order::count(),'pending_orders'=>Order::where('status','pending')->count(),'licenses'=>License::count(),'open_tickets'=>SupportTicket::whereIn('status',['open','in_progress'])->count(),'recent_orders'=>Order::with('user')->latest()->limit(10)->get()]);}
 public function adminProducts(){return Product::latest()->paginate(50);}
 public function saveProduct(Request $r,?int $id=null){$v=$r->validate(['name'=>'required|string|max:190','slug'=>'required|string|max:190|alpha_dash|unique:products,slug'.($id?','.$id:''),'category'=>'nullable|string|max:100','summary'=>'nullable|string|max:500','description'=>'nullable|string','features'=>'nullable|array','price_npr'=>'nullable|numeric|min:0','price_usd'=>'nullable|numeric|min:0','billing'=>'required|in:one-time,monthly,yearly','deployment'=>'nullable|in:self-hosted,saas,both','version'=>'nullable|string|max:40','status'=>'required|in:draft,published,archived','featured'=>'boolean','activation_limit'=>'integer|min:1|max:1000','maintenance_months'=>'integer|min:0|max:120']);$p=$id?Product::findOrFail($id):new Product();$p->fill($v);$p->save();$this->audit($r,$id?'product.updated':'product.created',$p);return response()->json($p,$id?200:201);}
 public function adminOrders(){return Order::with('user','items')->latest()->paginate(50);}
 public function updateOrder(Request $r,int $id){$v=$r->validate(['status'=>'sometimes|in:pending,processing,fulfilled,cancelled,refunded','payment_status'=>'sometimes|in:unpaid,pending,paid,failed,refunded','payment_method'=>'sometimes|string|max:50','notes'=>'nullable|string|max:5000']);return DB::transaction(function()use($r,$id,$v){$o=Order::with('items.product')->lockForUpdate()->findOrFail($id);$o->update($v);$issued=[];if(($v['payment_status']??null)==='paid'){foreach($o->items as $item){if(!$item->product_id)continue;$p=$item->product;if(!$p)continue;$existingCount=License::where('order_id',$o->id)->where('product_id',$item->product_id)->count();$missing=max(0,(int)$item->quantity-$existingCount);$type=$item->billing==='one-time'?'perpetual':'subscription';$expires=$type==='subscription'?now()->add($item->billing==='monthly'?1:12,'months'):null;for($copy=0;$copy<$missing;$copy++){$raw='PL-'.Str::upper(Str::random(4)).'-'.Str::upper(Str::random(4)).'-'.Str::upper(Str::random(4)).'-'.Str::upper(Str::random(4));$license=License::create(['user_id'=>$o->user_id,'product_id'=>$p->id,'order_id'=>$o->id,'key_hash'=>hash('sha256',$raw),'key_prefix'=>substr($raw,0,7),'type'=>$type,'status'=>'active','activation_limit'=>$p->activation_limit,'starts_at'=>now(),'expires_at'=>$expires,'maintenance_until'=>now()->addMonths($p->maintenance_months)]);$issued[]=['license_id'=>$license->id,'product'=>$p->name,'license_key'=>$raw];}}}$this->audit($r,'order.updated',$o,$v+['licenses_issued'=>count($issued)]);return response()->json(['order'=>$o->fresh()->load('items','user'),'issued_licenses'=>$issued]);});}
 public function adminCustomers(){return User::where('role','customer')->latest()->paginate(50);}
 public function adminReleases(){return ProductRelease::with('product')->latest()->paginate(50);}
 public function uploadRelease(Request $r){
  $v=$r->validate(['product_id'=>'required|exists:products,id','version'=>'required|string|max:40','title'=>'required|string|max:190','notes'=>'nullable|string|max:20000','status'=>'required|in:draft,published','package'=>'required|file|mimes:zip|max:102400']);
  $product=Product::findOrFail($v['product_id']);
  $file=$r->file('package');
  $extension=strtolower($file->getClientOriginalExtension());
  $storedName=Str::uuid().'.'.$extension;
  $path=$file->storeAs('product-releases/'.$product->id,$storedName,'local');
  if(!$path)throw new \RuntimeException('Unable to store the release package.');
  if($v['status']==='published')ProductRelease::where('product_id',$product->id)->update(['is_latest'=>false]);
  $release=ProductRelease::create(['product_id'=>$product->id,'version'=>$v['version'],'title'=>$v['title'],'notes'=>$v['notes']??null,'file_path'=>$path,'file_name'=>Str::slug($product->slug.'-'.$v['version']).'.zip','file_size'=>$file->getSize(),'sha256'=>hash_file('sha256',$file->getRealPath()),'status'=>$v['status'],'is_latest'=>$v['status']==='published','published_at'=>$v['status']==='published'?now():null]);
  $this->audit($r,'release.uploaded',$release,['product_id'=>$product->id,'version'=>$release->version,'status'=>$release->status]);
  return response()->json(['release'=>$release->load('product'),'message'=>'Release package uploaded.'],201);
 }
 public function updateRelease(Request $r,int $id){
  $v=$r->validate(['status'=>'required|in:draft,published']);
  $release=ProductRelease::findOrFail($id);
  DB::transaction(function()use($release,$v){if($v['status']==='published')ProductRelease::where('product_id',$release->product_id)->where('id','!=',$release->id)->update(['is_latest'=>false]);$release->update(['status'=>$v['status'],'is_latest'=>$v['status']==='published','published_at'=>$v['status']==='published'?($release->published_at??now()):null]);});
  $this->audit($r,'release.status_updated',$release,$v);
  return response()->json($release->fresh()->load('product'));
 }
 public function customerDownloads(Request $r){
  $productIds=$r->user()->licenses()->where('status','active')->where(fn($q)=>$q->whereNull('expires_at')->orWhere('expires_at','>',now()))->pluck('product_id')->filter()->unique();
  return ProductRelease::with('product:id,name,slug')->whereIn('product_id',$productIds)->where('status','published')->orderByDesc('published_at')->get(['id','product_id','version','title','notes','file_name','file_size','sha256','published_at']);
 }
 public function downloadRelease(Request $r,int $id){
  $release=ProductRelease::where('status','published')->findOrFail($id);
  $licensed=$r->user()->licenses()->where('product_id',$release->product_id)->where('status','active')->where(fn($q)=>$q->whereNull('expires_at')->orWhere('expires_at','>',now()))->exists();
  if(!$licensed)return response()->json(['message'=>'An active license for this product is required.'],403);
  if(!Storage::disk('local')->exists($release->file_path))abort(404,'Release package not found.');
  $this->audit($r,'release.downloaded',$release,['product_id'=>$release->product_id,'version'=>$release->version]);
  return Storage::disk('local')->download($release->file_path,$release->file_name);
 }

 public function updateCustomer(Request $r,int $id){$v=$r->validate(['status'=>'required|in:active,suspended']);$u=User::where('role','customer')->findOrFail($id);$u->update(['status'=>$v['status']]);$this->audit($r,'customer.status_updated',$u,$v);return response()->json(['user'=>$u->fresh(),'message'=>'Customer status updated.']);}
 public function adminLicenses(){return License::with('user','product','activations')->latest()->paginate(50);}
 public function revokeLicense(Request $r,int $id){$l=License::findOrFail($id);$l->update(['status'=>'revoked']);$this->audit($r,'license.revoked',$l);return $l;}
 public function adminTickets(){return SupportTicket::with('user')->latest()->paginate(50);}
 public function replyTicket(Request $r,int $id){$v=$r->validate(['admin_reply'=>'required|string|max:10000','status'=>'required|in:open,in_progress,answered,closed']);$t=SupportTicket::findOrFail($id);$t->update($v+['closed_at'=>$v['status']==='closed'?now():null]);$this->audit($r,'ticket.replied',$t);return $t;}
 public function adminPages(){return SitePage::latest()->get();}
 public function savePage(Request $r,?int $id=null){$v=$r->validate(['slug'=>'required|alpha_dash|max:150|unique:site_pages,slug'.($id?','.$id:''),'title'=>'required|string|max:190','content'=>'nullable|array','meta_title'=>'nullable|string|max:190','meta_description'=>'nullable|string|max:320','status'=>'required|in:draft,published']);$p=$id?SitePage::findOrFail($id):new SitePage();$p->fill($v)->save();$this->audit($r,'cms.page_saved',$p);return response()->json($p,$id?200:201);}
 public function adminSettings(){return Setting::all()->keyBy('key');}
 public function saveSettings(Request $r){$v=$r->validate(['settings'=>'required|array|max:100']);foreach($v['settings'] as $key=>$value){if(!preg_match('/^[a-z][a-z0-9_.-]{1,100}$/',$key))continue;Setting::updateOrCreate(['key'=>$key],['value'=>['value'=>$value],'is_public'=>false]);}$this->audit($r,'settings.updated',null,['keys'=>array_keys($v['settings'])]);return response()->json(['message'=>'Settings saved']);}
 public function activateLicense(Request $r){
  $v=$r->validate(['license_key'=>'required|string|max:120','domain'=>'required|string|max:253','environment'=>'nullable|in:production,staging,development','instance_id'=>'required|string|max:190']);
  $hash=hash('sha256',strtoupper(trim($v['license_key'])));
  $l=License::where('key_hash',$hash)->where('status','active')->with('product','activations')->first();
  if(!$l)return response()->json(['valid'=>false,'message'=>'Invalid or inactive licence.'],403);
  if($l->starts_at && $l->starts_at->isFuture())return response()->json(['valid'=>false,'message'=>'Licence is not active yet.'],403);
  if($l->expires_at && $l->expires_at->isPast())return response()->json(['valid'=>false,'message'=>'Licence expired.'],403);
  $domain=$this->normalizeDomain($v['domain']);
  if(!$this->validLicenseDomain($domain))return response()->json(['valid'=>false,'message'=>'A valid domain is required.'],422);
  $environment=$v['environment']??'production';
  $instanceHash=hash('sha256',trim($v['instance_id']));
  $activation=$l->activations->firstWhere('domain',$domain);
  if($activation){
   if($activation->status!=='active')return response()->json(['valid'=>false,'message'=>'This activation is inactive. Request an administrator-approved domain transfer.'],409);
   if($activation->environment!==$environment)return response()->json(['valid'=>false,'message'=>'This domain is already activated for a different environment.'],409);
   if(!hash_equals($activation->instance_hash,$instanceHash))return response()->json(['valid'=>false,'message'=>'Instance identity does not match this activation.'],409);
   $activation->update(['last_verified_at'=>now()]);
  }else{
   $activeForEnv=$l->activations->where('status','active')->where('environment',$environment)->count();
   $limit=$environment==='staging'?1:$l->activation_limit;
   if($activeForEnv >= $limit)return response()->json(['valid'=>false,'message'=>'Activation limit reached.'],409);
   $activation=$l->activations()->create(['domain'=>$domain,'environment'=>$environment,'instance_hash'=>$instanceHash,'status'=>'active','activated_at'=>now(),'last_verified_at'=>now()]);
  }
  return $this->licenseResponse($l,$domain);
 }
 public function validateLicense(Request $r){
  $v=$r->validate(['license_key'=>'required|string|max:120','domain'=>'required|string|max:253','environment'=>'nullable|in:production,staging,development','instance_id'=>'required|string|max:190']);
  $hash=hash('sha256',strtoupper(trim($v['license_key'])));
  $l=License::where('key_hash',$hash)->where('status','active')->with('product','activations')->first();
  if(!$l)return response()->json(['valid'=>false,'message'=>'Invalid or inactive licence.'],403);
  if($l->starts_at && $l->starts_at->isFuture())return response()->json(['valid'=>false,'message'=>'Licence is not active yet.'],403);
  if($l->expires_at && $l->expires_at->isPast())return response()->json(['valid'=>false,'message'=>'Licence expired.'],403);
  $domain=$this->normalizeDomain($v['domain']);
  if(!$this->validLicenseDomain($domain))return response()->json(['valid'=>false,'message'=>'A valid domain is required.'],422);
  $activation=$l->activations->firstWhere('domain',$domain);
  if(!$activation || $activation->status!=='active')return response()->json(['valid'=>false,'message'=>'This domain is not actively licensed.'],403);
  if($activation->environment!==($v['environment']??'production'))return response()->json(['valid'=>false,'message'=>'Environment does not match the activation.'],403);
  if(!hash_equals($activation->instance_hash,hash('sha256',trim($v['instance_id']))))return response()->json(['valid'=>false,'message'=>'Instance identity does not match this activation.'],403);
  $activation->update(['last_verified_at'=>now()]);
  return $this->licenseResponse($l,$domain);
 }
 private function licenseResponse(License $l,string $domain){
  $payload=['license_id'=>$l->id,'product'=>$l->product?->slug,'domain'=>$domain,'type'=>$l->type,'issued_at'=>now()->toIso8601String(),'expires_at'=>$l->expires_at?->toIso8601String(),'maintenance_until'=>$l->maintenance_until?->toIso8601String()];
  $json=json_encode($payload,JSON_UNESCAPED_SLASHES);
  $secret=base64_decode((string)config('services.license.signing_secret'),true);
  if(!$secret || strlen($secret)!==SODIUM_CRYPTO_SIGN_SECRETKEYBYTES)return response()->json(['valid'=>false,'message'=>'Licensing signing key is not configured on this server.'],503);
  $signature=base64_encode(sodium_crypto_sign_detached($json,$secret));
  return response()->json(['valid'=>true,'payload'=>$payload,'signed_payload'=>base64_encode($json),'signature'=>$signature,'signature_algorithm'=>'Ed25519']);
 }
 private function validLicenseDomain(string $domain):bool{
  if($domain==='localhost')return true;
  if(filter_var($domain,FILTER_VALIDATE_IP))return true;
  if(strlen($domain)>253)return false;
  return (bool)preg_match('/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*$/',$domain);
 }
 public function createLicense(Request $r){
  $v=$r->validate(['user_id'=>'required|exists:users,id','product_id'=>'required|exists:products,id','type'=>'required|in:perpetual,subscription','activation_limit'=>'nullable|integer|min:1|max:1000','expires_at'=>'nullable|date','maintenance_until'=>'nullable|date','order_id'=>'nullable|exists:orders,id']);
  $raw='PL-'.Str::upper(Str::random(4)).'-'.Str::upper(Str::random(4)).'-'.Str::upper(Str::random(4)).'-'.Str::upper(Str::random(4));
  $l=License::create(['user_id'=>$v['user_id'],'product_id'=>$v['product_id'],'order_id'=>$v['order_id']??null,'key_hash'=>hash('sha256',$raw),'key_prefix'=>substr($raw,0,7),'type'=>$v['type'],'status'=>'active','activation_limit'=>$v['activation_limit']??1,'starts_at'=>now(),'expires_at'=>$v['expires_at']??null,'maintenance_until'=>$v['maintenance_until']??null]);
  $this->audit($r,'license.created',$l);return response()->json(['license'=>$l,'license_key'=>$raw],201);
 }
 public function auditLogs(){return AuditLog::with('user:id,name,email')->latest('created_at')->paginate(100);}
 private function normalizeDomain(string $d):string{$d=strtolower(trim($d));$d=preg_replace('#^https?://#','',$d);$d=explode('/',$d)[0];$d=preg_replace('/:\d+$/','',$d);return rtrim($d,'.');}
}
