<?php

namespace App\Http\Resources;

use App\Models\Grant;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A staff grant on an agency: a plan and/or raised limits. Load `grantedBy`.
 *
 * @mixin Grant
 */
class GrantResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   plan: ?string,
     *   limits: array{workspaces?: int, members?: int, views?: int, submissions?: int}|null,
     *   note: string,
     *   active: bool,
     *   ends_at: ?string,
     *   revoked_at: ?string,
     *   granted_by: array{id: int, name: string}|null,
     *   created_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'plan' => $this->plan,
            'limits' => $this->limits ? (object) $this->limits : null,
            'note' => $this->note,
            'active' => $this->isActive(),
            'ends_at' => $this->ends_at?->toJSON(),
            'revoked_at' => $this->revoked_at?->toJSON(),
            'granted_by' => $this->grantedBy ? ['id' => $this->grantedBy->id, 'name' => $this->grantedBy->name] : null,
            'created_at' => $this->created_at?->toJSON(),
        ];
    }
}
