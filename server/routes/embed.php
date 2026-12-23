<?php

use App\Http\Controllers\EmbedController;
use Illuminate\Support\Facades\Route;

// What a client's website loads (prefix /e, outside /api: see EmbedController for why).
// Public: the embed key in the snippet picks the workspace, the Origin must be on its domains.
Route::get('loader.js', [EmbedController::class, 'loader'])->name('embed.loader');
Route::get('{key}/config', [EmbedController::class, 'config'])
    ->where('key', '[a-z0-9]{8,32}')
    ->middleware('throttle:embed')
    ->name('embed.config');
Route::post('{key}/events', [EmbedController::class, 'events'])
    ->where('key', '[a-z0-9]{8,32}')
    ->middleware('throttle:embed-events')
    ->name('embed.events');
