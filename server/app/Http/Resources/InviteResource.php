<?php

namespace App\Http\Resources;

use App\Enums\AgencyRole;
use App\Enums\InviteStatus;
use App\Models\Invite;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An invite as its creators see it (staff portal, or an agency's invites page). `url` is
 * the full link to hand to the invitee (the app sends no email). `role` is the role an
 * agency invite grants; null on a staff invite, whose user founds their own agency.
 * Load `creator`.
 *
 * @mixin Invite
 */
class InviteResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   url: string,
     *   email: ?string,
     *   role: AgencyRole|null,
     *   max_uses: int,
     *   uses: int,
     *   expires_at: string,
     *   revoked_at: ?string,
     *   status: InviteStatus,
     *   created_by: array{id: int, name: string}|null,
     *   created_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'url' => $this->url(),
            'email' => $this->email,
            'role' => $this->role?->value,
            'max_uses' => (int) $this->max_uses,
            'uses' => (int) $this->uses,
            'expires_at' => $this->expires_at->toJSON(),
            'revoked_at' => $this->revoked_at?->toJSON(),
            'status' => $this->status()->value,
            'created_by' => $this->creator ? ['id' => $this->creator->id, 'name' => $this->creator->name] : null,
            'created_at' => $this->created_at?->toJSON(),
        ];
    }
}
