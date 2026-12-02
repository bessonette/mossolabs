<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\InvitePreviewResource;
use App\Models\Invite;

/** Public invite lookup for the sign-up page (creating invites is staff-only: StaffController). */
class InviteController extends Controller
{
    /**
     * Preview an invite
     *
     * Public: the token is the credential. What the sign-up page shows (the invited email,
     * if any, and the role) and whether the invite can still be used. Unknown token: 404.
     */
    public function show(Invite $invite): InvitePreviewResource
    {
        return new InvitePreviewResource($invite);
    }
}
