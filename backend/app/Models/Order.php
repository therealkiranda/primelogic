<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class Order extends Model {
 protected $fillable=['user_id','number','currency','subtotal','tax','total','status','payment_status','payment_method','notes','fulfilled_at'];
 protected $casts=['subtotal'=>'decimal:2','tax'=>'decimal:2','total'=>'decimal:2','fulfilled_at'=>'datetime'];
 public function user(){return $this->belongsTo(User::class);}
 public function items(){return $this->hasMany(OrderItem::class);}
}
