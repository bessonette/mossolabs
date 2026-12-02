<?php

namespace App\Http\Resources;

use App\Enums\Role;
use App\Models\Invite;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * GET /invites/{token} (public): what the sign-up page shows before registering.
 * `valid` = the invite can still be used (POST /register would accept it).
 *
 * @mixin Invite
 */
class InvitePreviewResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   email: ?string,
     *   role: Role,
     *   expires_at: string,
     *   valid: bool,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'email' => $this->email,
            'role' => $this->role,
            'expires_at' => $this->expires_at->toJSON(),
            'valid' => $this->isValid(),
        ];
    }
}
