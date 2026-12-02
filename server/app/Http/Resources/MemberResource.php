<?php

namespace App\Http\Resources;

use App\Enums\AgencyRole;
use App\Models\Membership;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A member of an agency: the user plus their role there. `id` is the USER id (what
 * /agencies/{agency}/members/{id} takes). Load `user`.
 *
 * @mixin Membership
 */
class MemberResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   email: string,
     *   role: AgencyRole,
     *   joined_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->user_id,
            'name' => $this->user->name,
            'email' => $this->user->email,
            'role' => $this->role->value,
            'joined_at' => $this->created_at?->toJSON(),
        ];
    }
}
