<?php

use App\Http\Controllers\FontFileController;
use Illuminate\Support\Facades\Route;

// Font files for clients' websites (prefix /f, outside /api: see FontFileController). Public.
Route::get('b/{key}.woff2', [FontFileController::class, 'bundled'])
    ->where('key', '[a-z0-9-]+')
    ->middleware('throttle:font-file')
    ->name('font.bundled');
Route::get('{publicId}.{format}', [FontFileController::class, 'show'])
    ->where(['publicId' => '[a-z0-9]{16,32}', 'format' => 'ttf|otf|woff2'])
    ->middleware('throttle:font-file')
    ->name('font.file');
