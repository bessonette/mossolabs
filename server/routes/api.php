<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\InviteController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\StaffController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

// Every route is a controller method with a docblock (never a closure): its summary names
// the OpenAPI operation, and so the generated Bruno request.

// Authentication — throttled per IP (credential stuffing / enumeration), see AppServiceProvider.
Route::middleware('throttle:auth')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
    Route::post('/reset-password', [AuthController::class, 'resetPassword']);
});

// Invite preview for the sign-up page — public, the token is the credential.
Route::get('/invites/{invite:token}', [InviteController::class, 'show'])->middleware('throttle:60,1');

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/user', [UserController::class, 'show']);
    Route::put('/user', [UserController::class, 'update']);
    Route::put('/user/password', [UserController::class, 'updatePassword']);

    Route::get('/projects', [ProjectController::class, 'index']);
    Route::post('/projects', [ProjectController::class, 'store']);
    Route::get('/projects/{project}', [ProjectController::class, 'show']);
    Route::patch('/projects/{project}', [ProjectController::class, 'update']);
    Route::delete('/projects/{project}', [ProjectController::class, 'destroy']);
    Route::get('/projects/{project}/activity', [ProjectController::class, 'activity']);
});

// Staff back office (global users.is_staff; EnsureStaff → 403 "Staff only.").
Route::prefix('staff')->middleware(['auth:sanctum', 'staff'])->group(function () {
    Route::get('overview', [StaffController::class, 'overview']);
    Route::get('users', [StaffController::class, 'users']);
    Route::patch('users/{user}', [StaffController::class, 'updateUser']);
    Route::get('invites', [StaffController::class, 'invites']);
    Route::post('invites', [StaffController::class, 'storeInvite']);
    Route::delete('invites/{invite}', [StaffController::class, 'destroyInvite']);
});
