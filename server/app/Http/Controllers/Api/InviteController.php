<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Agencies\AcceptInviteRequest;
use App\Http\Resources\AgencyResource;
use App\Http\Resources\InvitePreviewResource;
use App\Models\Invite;
use App\Rules\UsableInviteToken;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * The invitee's side of an invite link: preview it (public) and, for someone who already
 * has an account, accept it. Signing up with one is POST /register. Creating invites is
 * StaffController (new agencies) and AgencyInviteController (joining one).
 */
class InviteController extends Controller
{
    public const ALREADY_MEMBER_MESSAGE = 'You are already a member of this agency.';

    /**
     * Preview an invite
     *
     * Public: the token is the credential. What the invite page shows (the invited email,
     * if any, and the agency and role it joins, if any) and whether the invite can still
     * be used. Unknown token: 404.
     */
    public function show(Invite $invite): InvitePreviewResource
    {
        return new InvitePreviewResource($invite->load('agency'));
    }

    /**
     * Accept an invite
     *
     * For a signed-in user. An agency invite adds you to that agency with its role; a staff
     * invite founds a new agency named `agency_name` with you as owner. Returns the agency.
     * An expired, revoked or used-up invite, or one for an agency you already belong to:
     * 422 on `invite_token`. An invite for a different email address: 422 on `email`.
     */
    public function accept(AcceptInviteRequest $request, Invite $invite)
    {
        $user = $request->user();

        $agency = DB::transaction(function () use ($request, $invite, $user) {
            // Re-read under a row lock so a single-use invite can't be taken twice.
            $invite = Invite::whereKey($invite->id)->lockForUpdate()->first();
            if (! $invite?->isValid()) {
                throw ValidationException::withMessages(['invite_token' => [UsableInviteToken::MESSAGE]]);
            }
            if ($invite->email !== null && Str::lower($invite->email) !== Str::lower($user->email)) {
                throw ValidationException::withMessages(['email' => [AuthController::INVITE_EMAIL_MISMATCH_MESSAGE]]);
            }
            if ($invite->joinsAgency() && $invite->agency->roleOf($user) !== null) {
                throw ValidationException::withMessages(['invite_token' => [self::ALREADY_MEMBER_MESSAGE]]);
            }

            $agency = $invite->accept($user, $request->validated('agency_name'));

            if ($invite->joinsAgency()) {
                activity()
                    ->performedOn($agency)
                    ->causedBy($user)
                    ->event('member_joined')
                    ->withProperties(['user_id' => $user->id, 'name' => $user->name, 'role' => $invite->role?->value, 'invite_id' => $invite->id])
                    ->log('Member joined');
            }

            return $agency;
        });

        // 200 either way (a newly founded agency would otherwise answer 201).
        return (new AgencyResource($agency->loadCount(['memberships', 'workspaces'])))->response()->setStatusCode(200);
    }
}
