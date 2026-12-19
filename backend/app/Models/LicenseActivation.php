<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class LicenseActivation extends Model {
 protected $fillable=['license_id','domain','environment','instance_hash','status','activated_at','last_verified_at','deactivated_at'];
 protected $casts=['activated_at'=>'datetime','last_verified_at'=>'datetime','deactivated_at'=>'datetime'];
}
