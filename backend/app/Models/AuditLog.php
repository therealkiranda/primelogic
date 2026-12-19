<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class AuditLog extends Model { public function user(){return $this->belongsTo(User::class);} public $timestamps=false; protected $fillable=['user_id','action','subject_type','subject_id','ip_address','user_agent','metadata','created_at']; protected $casts=['metadata'=>'array','created_at'=>'datetime']; }
