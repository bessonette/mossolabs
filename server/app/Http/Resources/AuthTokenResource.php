<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Login / register envelope: a fresh Sanctum bearer token plus the user. The SPA keeps
 * the token in localStorage (`auth_token`) and sends `Authorization: Bearer …`.
 *
 * @mixin User
 */
class AuthTokenResource extends JsonResource
{
    public function __construct(User $user, private string $token)
    {
        parent::__construct($user);
    }

    /**
     * @scramble-return array{
     *   access_token: string,
     *   token_type: 'Bearer',
     *   user: UserResource,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'access_token' => $this->token,
            'token_type' => 'Bearer',
            'user' => (new UserResource($this->resource))->resolve($request),
        ];
    }
}
