<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\UpdatePasswordRequest;
use App\Http\Requests\Auth\UpdateProfileRequest;
use App\Http\Resources\MessageResource;
use App\Http\Resources\UserResource;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;

/** The signed-in user's own account. */
class UserController extends Controller
{
    /**
     * Get the current user
     */
    public function show(Request $request): UserResource
    {
        return new UserResource($request->user());
    }

    /**
     * Update the current user
     *
     * Name and email (unique).
     */
    public function update(UpdateProfileRequest $request): UserResource
    {
        $user = $request->user();
        $user->update($request->validated());

        return new UserResource($user);
    }

    /**
     * Change the password
     *
     * `current_password` must match (422 otherwise); the new one is 10+ characters,
     * confirmed and different. Every other token of the user is revoked; the one used for
     * this request stays valid.
     */
    public function updatePassword(UpdatePasswordRequest $request): MessageResource
    {
        $user = $request->user();
        $user->forceFill(['password' => $request->validated('password')])->save();

        $current = $user->currentAccessToken();
        $user->tokens()
            ->when($current instanceof PersonalAccessToken, fn ($q) => $q->whereKeyNot($current->getKey()))
            ->delete();

        return new MessageResource('Your password has been changed.');
    }
}
