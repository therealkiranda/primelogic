<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class OrderItem extends Model {
 protected $fillable=['order_id','product_id','product_name','quantity','unit_price','currency','billing','license_type'];
 protected $casts=['unit_price'=>'decimal:2'];
 public function order(){return $this->belongsTo(Order::class);}
}
