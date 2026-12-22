<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class License extends Model {
 protected $fillable=['user_id','product_id','order_id','key_hash','key_prefix','type','status','activation_limit','starts_at','expires_at','maintenance_until','payload','signature','key_id'];
 protected $hidden=['key_hash','payload','signature'];
 protected $casts=['starts_at'=>'datetime','expires_at'=>'datetime','maintenance_until'=>'datetime','payload'=>'array'];
 public function user(){return $this->belongsTo(User::class);}
 public function product(){return $this->belongsTo(Product::class);}
 public function activations(){return $this->hasMany(LicenseActivation::class);}
}
