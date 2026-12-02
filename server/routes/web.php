<?php

use Illuminate\Support\Facades\Route;

// This is an API-only app. The SPA lives at FRONTEND_URL; the API is under /api, its docs at
// /docs/api (local only, see AppServiceProvider) and the health check at /up.
Route::get('/', fn () => redirect()->away(config('app.frontend_url')));
