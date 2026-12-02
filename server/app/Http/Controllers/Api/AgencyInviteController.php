<?php

namespace App\Http\Controllers\Api;

use App\Enums\AgencyRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Agencies\StoreAgencyInviteRequest;
use App\Http\Resources\InviteResource;
use App\Models\Agency;
use App\Models\Invite;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/** An agency's own invites: links that let someone join it as an admin or a member. */
class AgencyInviteController extends Controller
{
    /**
     * List the agency's invites
     *
     * Owners and admins. Newest first, with each invite's `status`.
     */
    public function index(Agency $agency)
    {
        Gate::authorize('manageInvites', $agency);

        return InviteResource::collection(
            $agency->invites()->with('creator')->latest()->orderByDesc('id')->get()
        );
    }

    /**
     * Invite someone to the agency
     *
     * Owners and admins. `role` admin or member (ownership is handed over on the members
     * page); `email` (optional) restricts the invite to that address, which must not already
     * be a member; `max_uses` 1–1000 (default 1); `expires_in_days` 1–90 (default 14). No
     * email is sent: hand the returned `url` to the invitee. Someone without an account
     * signs up with it; someone with one logs in and accepts it.
     */
    public function store(StoreAgencyInviteRequest $request, Agency $agency)
    {
        Gate::authorize('manageInvites', $agency);
        $agency->entitlements()->ensureRoom('members', $agency->memberships()->count());

        $invite = Invite::issue($request->user(), [
            'email' => $request->validated('email'),
            'max_uses' => $request->validated('max_uses'),
            'days' => $request->expiresInDays(),
        ], $agency, AgencyRole::from($request->validated('role')));

        activity()
            ->performedOn($agency)
            ->causedBy($request->user())
            ->event('invite_created')
            ->withProperties(['invite_id' => $invite->id, 'role' => $invite->role?->value, 'email' => $invite->email, 'max_uses' => $invite->max_uses])
            ->log('Invite created');

        return (new InviteResource($invite->load('creator')))->response()->setStatusCode(201);
    }

    /**
     * Revoke one of the agency's invites
     *
     * Owners and admins. Its link stops working at once; the row stays (status `revoked`).
     * Revoking a revoked invite changes nothing.
     */
    public function destroy(Request $request, Agency $agency, Invite $invite): InviteResource
    {
        Gate::authorize('manageInvites', $agency);

        if ($invite->revoke()) {
            activity()
                ->performedOn($agency)
                ->causedBy($request->user())
                ->event('invite_revoked')
                ->withProperties(['invite_id' => $invite->id, 'role' => $invite->role?->value, 'email' => $invite->email])
                ->log('Invite revoked');
        }

        return new InviteResource($invite->load('creator'));
    }
}
