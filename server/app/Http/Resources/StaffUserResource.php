<?php

namespace App\Http\Resources;

use App\Enums\AgencyRole;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A user as the staff portal lists it (GET /staff/users), with the agencies they belong
 * to and their role in each. Load `agencies`.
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
     *   agencies: array<array{id: int, name: string, slug: string, role: AgencyRole}>,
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
            'agencies' => $this->agencies->map(fn ($agency) => [
                'id' => $agency->id,
                'name' => $agency->name,
                'slug' => $agency->slug,
                'role' => $agency->pivot->role,
            ])->values()->all(),
            'created_at' => $this->created_at?->toJSON(),
        ];
    }
}
