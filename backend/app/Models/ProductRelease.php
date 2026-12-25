<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProductRelease extends Model
{
    protected $fillable = ['product_id','version','title','notes','file_path','file_name','file_size','sha256','status','is_latest','published_at'];
    protected $casts = ['file_size' => 'integer', 'is_latest' => 'boolean', 'published_at' => 'datetime'];

    public function product() { return $this->belongsTo(Product::class); }
}
