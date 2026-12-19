<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class Product extends Model {
 protected $fillable=['name','slug','category','summary','description','features','price_npr','price_usd','billing','deployment','version','status','featured','activation_limit','maintenance_months'];
 protected $casts=['features'=>'array','featured'=>'boolean','price_npr'=>'integer','price_usd'=>'decimal:2','activation_limit'=>'integer','maintenance_months'=>'integer'];
 public function orderItems(){return $this->hasMany(OrderItem::class);}
}
