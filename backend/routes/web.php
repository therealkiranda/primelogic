<?php
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\SpaController;

// React owns browser routes such as /, /admin and /portal.
Route::get('/{path?}', [SpaController::class, 'index'])
    ->where('path', '^(?!api(?:/|$)).*$');
