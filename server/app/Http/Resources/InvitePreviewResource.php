<?php

namespace App\Http\Resources;

use App\Enums\AgencyRole;
use App\Models\Invite;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * GET /invites/{token} (public): what the invite page shows. `agency` + `role` are set
 * when the invite joins an existing agency; both null means the person founds a new one
 * (and must give it a name). `valid` = the invite can still be used. Load `agency`.
 *
 * @mixin Invite
 */
class InvitePreviewResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   email: ?string,
     *   agency: array{name: string}|null,
     *   role: AgencyRole|null,
     *   expires_at: string,
     *   valid: bool,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'email' => $this->email,
            'agency' => $this->agency ? ['name' => $this->agency->name] : null,
            'role' => $this->role?->value,
            'expires_at' => $this->expires_at->toJSON(),
            'valid' => $this->isValid(),
        ];
    }
}
