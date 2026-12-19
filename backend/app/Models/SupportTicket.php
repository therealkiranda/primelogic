<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class SupportTicket extends Model {
 protected $fillable=['user_id','subject','message','status','priority','admin_reply','closed_at'];
 public function user(){return $this->belongsTo(User::class);}
}
