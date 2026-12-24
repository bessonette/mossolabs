<?php

use App\Http\Controllers\CountdownImageController;
use Illuminate\Support\Facades\Route;

// Countdown images in emails (prefix /c, outside /api: see CountdownImageController). Public: the
// random public id in the URL picks the countdown.
Route::get('{publicId}.gif', [CountdownImageController::class, 'show'])
    ->where('publicId', '[a-z0-9]{16,32}')
    ->middleware('throttle:countdown-image')
    ->name('countdown.image');
