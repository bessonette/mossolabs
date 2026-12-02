<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | Here you may configure your settings for cross-origin resource sharing
    | or "CORS". This determines what cross-origin operations may execute
    | in web browsers. You are free to adjust these settings as needed.
    |
    | To learn more: https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS
    |
    */

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['*'],

    // Comma-separated list. Defaults to FRONTEND_URL plus the ways Vite is reached
    // locally (localhost / 127.0.0.1, and the Captain Zevo hostname). Set CORS_ALLOWED_ORIGINS explicitly
    // in every deployed environment. '*' would be wrong for a bearer-token API.
    'allowed_origins' => array_values(array_unique(array_filter(array_map('trim', explode(',',
        env('CORS_ALLOWED_ORIGINS', implode(',', [
            env('FRONTEND_URL', 'http://localhost:5173'),
            'http://localhost:5173',
            'http://127.0.0.1:5173',
            'https://mossolabs.localhost',
        ]))
    ))))),

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => false,

];
