<?php
namespace Database\Seeders;
use Illuminate\Database\Seeder;
use App\Models\{User,Product,SitePage,Setting};
class DatabaseSeeder extends Seeder {
 public function run():void {
  $email=env('INITIAL_ADMIN_EMAIL');$password=env('INITIAL_ADMIN_PASSWORD');
  if($email && $password && !User::where('email',$email)->exists()) User::create(['name'=>env('INITIAL_ADMIN_NAME','Prime Logic Administrator'),'email'=>$email,'password'=>$password,'role'=>'super_admin','status'=>'active']);
  $items=[
   ['name'=>'Hotel Management System','slug'=>'hotel-management-system','category'=>'Hospitality','summary'=>'A connected operating system for hotel operations.','description'=>'Reservations, front desk, room operations and guest experiences.','features'=>['Reservations and booking management','Front desk and room operations','Guest profiles and booking history','Operational reports and dashboards'],'billing'=>'yearly','deployment'=>'both','version'=>'1.0','status'=>'published','featured'=>true],
   ['name'=>'HostPanel','slug'=>'hostpanel','category'=>'Infrastructure','summary'=>'A hosting control panel for websites and deployments.','description'=>'Manage websites, PHP and Node.js applications, databases and SSL.','features'=>['Website and application management','PHP and Node.js runtime support','Database and SSL management'],'billing'=>'yearly','deployment'=>'self-hosted','version'=>'1.0','status'=>'published','featured'=>false],
   ['name'=>'Business Suite','slug'=>'business-suite','category'=>'Business software','summary'=>'A flexible foundation for business workflows.','description'=>'Configurable business workflows and customer operations.','features'=>['Configurable workflows','Team and role management'],'billing'=>'monthly','deployment'=>'saas','version'=>'Coming soon','status'=>'published','featured'=>false]
  ];
  foreach($items as $item) Product::firstOrCreate(['slug'=>$item['slug']],$item);
  foreach(['about'=>'About Prime Logic','services'=>'Services','solutions'=>'Solutions','contact'=>'Contact','privacy'=>'Privacy Policy','terms'=>'Terms of Service','refund-policy'=>'Refund Policy'] as $slug=>$title) SitePage::firstOrCreate(['slug'=>$slug],['title'=>$title,'content'=>[],'status'=>'draft']);
  Setting::firstOrCreate(['key'=>'brand.legal_name'],['value'=>['value'=>'Divine Skill Development Hub Pvt. Ltd.'],'is_public'=>true]);
 }
}
