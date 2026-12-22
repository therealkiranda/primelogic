<?php

$origins = array_filter([
    env('APP_URL'),
    env('FRONTEND_URL'),
    'https://primelogic.com.np',
    'https://www.primelogic.com.np',
]);

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['*'],
    'allowed_origins' => array_values(array_unique($origins)),
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 600,
    'supports_credentials' => false,
];
