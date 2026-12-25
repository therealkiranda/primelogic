<?php
namespace App\\Http\\Middleware;

use Closure;
use Illuminate\\Http\\Request;
use Symfony\\Component\\HttpFoundation\\Response;

class ActiveAccountMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (!$user || $user->status !== 'active') {
            $user?->currentAccessToken()?->delete();
            return response()->json(['message' => 'This account is suspended. Contact Prime Logic support.'], 403);
        }

        return $next($request);
    }
}
