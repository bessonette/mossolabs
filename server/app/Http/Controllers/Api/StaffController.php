<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Staff\StaffAgencyIndexRequest;
use App\Http\Requests\Staff\StaffUserIndexRequest;
use App\Http\Requests\Staff\StoreInviteRequest;
use App\Http\Requests\Staff\UpdateStaffUserRequest;
use App\Http\Resources\InviteResource;
use App\Http\Resources\StaffAgencyResource;
use App\Http\Resources\StaffOverviewResource;
use App\Http\Resources\StaffUserResource;
use App\Models\Agency;
use App\Models\Invite;
use App\Models\User;
use App\Services\StaffAccess;
use DomainException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/**
 * The staff back office (`users.is_staff`, `staff` middleware): counts, users, agencies
 * and the invites that let a new agency sign up. Being staff grants no access to an
 * agency's workspaces or content (AgencyPolicy, WorkspacePolicy); this controller only
 * shows who owns an agency and how big it is.
 */
class StaffController extends Controller
{
    public function __construct(private StaffAccess $staffAccess) {}

    /**
     * Staff overview
     *
     * Installation-wide counts. `pending_invites` = staff invites that can still be used.
     */
    public function overview(): StaffOverviewResource
    {
        return new StaffOverviewResource([
            'users' => User::count(),
            'staff' => User::where('is_staff', true)->count(),
            'pending_invites' => Invite::usable()->whereNull('agency_id')->count(),
            'agencies' => Agency::count(),
        ]);
    }

    /**
     * List users
     *
     * Newest first. `q` matches the name or email, case-insensitively.
     */
    public function users(StaffUserIndexRequest $request)
    {
        $q = trim((string) $request->validated('q', ''));

        $users = User::query()
            ->with('agencies')
            ->when($q !== '', fn ($query) => $query->where(fn ($w) => $w
                ->whereLike('name', "%{$q}%")
                ->orWhereLike('email', "%{$q}%")))
            ->latest()
            ->orderByDesc('id')
            ->get();

        return StaffUserResource::collection($users);
    }

    /**
     * Grant or revoke staff access
     *
     * You can't remove your own staff access, and the last staff user can't be demoted
     * (both 422 on `is_staff`). Each change is logged.
     */
    public function updateUser(UpdateStaffUserRequest $request, User $user): StaffUserResource
    {
        $staff = $request->user();

        if ($request->boolean('is_staff')) {
            $this->staffAccess->grant($user, $staff);
        } else {
            if ($user->is($staff)) {
                throw ValidationException::withMessages(['is_staff' => ["You can't remove your own staff access."]]);
            }

            try {
                $this->staffAccess->revoke($user, $staff);
            } catch (DomainException $e) {
                throw ValidationException::withMessages(['is_staff' => [$e->getMessage()]]);
            }
        }

        return new StaffUserResource($user->fresh()->load('agencies'));
    }

    /**
     * List agencies
     *
     * Newest first, with owners and sizes. `q` matches the agency name, case-insensitively.
     */
    public function agencies(StaffAgencyIndexRequest $request)
    {
        $q = trim((string) $request->validated('q', ''));

        $agencies = Agency::query()
            ->with('owners')
            ->withCount(['memberships', 'workspaces'])
            ->when($q !== '', fn ($query) => $query->whereLike('name', "%{$q}%"))
            ->latest()
            ->orderByDesc('id')
            ->get();

        return StaffAgencyResource::collection($agencies);
    }

    /**
     * List staff invites
     *
     * The invites that let someone sign up and found a new agency, newest first, with
     * their `status` (pending / used / expired / revoked). An agency's own invites are
     * not listed here.
     */
    public function invites()
    {
        return InviteResource::collection(
            Invite::whereNull('agency_id')->with('creator')->latest()->orderByDesc('id')->get()
        );
    }

    /**
     * Create a staff invite
     *
     * Whoever signs up with it founds a new agency and owns it. `email` (optional)
     * restricts sign-up to that address and must not have an account yet; `max_uses`
     * 1–1000 (default 1); `expires_in_days` 1–90 (default 14). No email is sent: hand the
     * returned `url` to the invitee.
     */
    public function storeInvite(StoreInviteRequest $request)
    {
        $invite = Invite::issue($request->user(), [
            'email' => $request->validated('email'),
            'max_uses' => $request->validated('max_uses'),
            'days' => $request->expiresInDays(),
        ]);

        activity()
            ->performedOn($invite)
            ->causedBy($request->user())
            ->event('invite_created')
            ->withProperties(['email' => $invite->email, 'max_uses' => $invite->max_uses])
            ->log('Invite created');

        return (new InviteResource($invite->load('creator')))->response()->setStatusCode(201);
    }

    /**
     * Revoke a staff invite
     *
     * Its link stops working at once; the row stays (status `revoked`). Revoking a revoked
     * invite changes nothing. An agency's own invite: 404 (its admins revoke it).
     */
    public function destroyInvite(Request $request, Invite $invite): InviteResource
    {
        abort_if($invite->joinsAgency(), 404);

        if ($invite->revoke()) {
            activity()
                ->performedOn($invite)
                ->causedBy($request->user())
                ->event('invite_revoked')
                ->withProperties(['email' => $invite->email])
                ->log('Invite revoked');
        }

        return new InviteResource($invite->load('creator'));
    }
}
