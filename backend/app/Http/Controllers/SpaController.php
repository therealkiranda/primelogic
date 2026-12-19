<?php
namespace App\Http\Controllers;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
class SpaController extends Controller
{
    public function index(): BinaryFileResponse
    {
        $path = public_path('spa/index.html');
        abort_unless(is_file($path), 503, 'Prime Logic frontend has not been built.');
        return response()->file($path);
    }
}
