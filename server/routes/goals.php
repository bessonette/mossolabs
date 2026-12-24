<?php

use App\Http\Controllers\GoalImageController;
use Illuminate\Support\Facades\Route;

// Goal images in emails (prefix /g, outside /api: see GoalImageController). Public: the random
// public id in the URL picks the goal.
Route::get('{publicId}.png', [GoalImageController::class, 'show'])
    ->where('publicId', '[a-z0-9]{16,32}')
    ->middleware('throttle:goal-image')
    ->name('goal.image');
