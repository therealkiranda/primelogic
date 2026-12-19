<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class SitePage extends Model {
 protected $fillable=['slug','title','content','meta_title','meta_description','status'];
 protected $casts=['content'=>'array'];
}
