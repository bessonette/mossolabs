<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A user as the staff portal lists it (GET /staff/users). Same fields as UserResource
 * today; kept separate so the staff view can grow without changing GET /user.
 * Load `roles` for a list.
 *
 * @mixin User
 */
class StaffUserResource extends JsonResource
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
