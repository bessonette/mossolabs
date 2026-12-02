<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The signed-in user (GET /user, login, register). `roles` are role names
 * (App\Enums\Role values); `is_staff` is the global staff flag.
 *
 * @mixin User
 */
class UserResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   email: string,
     *   is_staff: bool,
     *   roles: list<string>,
     *   created_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'is_staff' => (bool) $this->is_staff,
            'roles' => $this->getRoleNames()->values()->all(),
            'created_at' => $this->created_at?->toJSON(),
        ];
    }
}
