<?php

namespace App\Http\Resources;

use App\Enums\AgencyRole;
use App\Models\Agency;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An agency as one of its members sees it. `role` is the SIGNED-IN user's role there.
 * `slug` is what the URLs use. Load the counts (`memberships`, `workspaces`).
 *
 * @mixin Agency
 */
class AgencyResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   slug: string,
     *   role: AgencyRole,
     *   members_count: int,
     *   workspaces_count: int,
     *   created_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        // Listed through $user->agencies(): the role is on the pivot. Otherwise look it up.
        $role = $this->pivot?->role ?? $this->roleOf($request->user())?->value;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'role' => $role,
            'members_count' => (int) $this->memberships_count,
            'workspaces_count' => (int) $this->workspaces_count,
            'created_at' => $this->created_at?->toJSON(),
        ];
    }
}
