<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Staff\StaffUserIndexRequest;
use App\Http\Requests\Staff\StoreInviteRequest;
use App\Http\Requests\Staff\UpdateStaffUserRequest;
use App\Http\Resources\InviteResource;
use App\Http\Resources\StaffOverviewResource;
use App\Http\Resources\StaffUserResource;
use App\Models\Invite;
use App\Models\Project;
use App\Models\User;
use App\Services\StaffAccess;
use DomainException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/**
 * The staff back office (`users.is_staff`, `staff` middleware): counts, users and sign-up
 * invites across the whole installation. Being staff grants no access to anyone's
 * projects (ProjectPolicy); this controller only shows counts of them.
 */
class StaffController extends Controller
{
    public function __construct(private StaffAccess $staffAccess) {}

    /**
     * Staff overview
     *
     * Installation-wide counts. `pending_invites` = invites that can still be used.
     */
    public function overview(): StaffOverviewResource
    {
        return new StaffOverviewResource([
            'users' => User::count(),
            'staff' => User::where('is_staff', true)->count(),
            'pending_invites' => Invite::usable()->count(),
            'projects' => Project::count(),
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
            ->with('roles')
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

        return new StaffUserResource($user->fresh()->load('roles'));
    }

    /**
     * List invites
     *
     * Every invite, newest first, with its `status` (pending / used / expired / revoked).
     */
    public function invites()
    {
        return InviteResource::collection(
            Invite::with('creator')->latest()->orderByDesc('id')->get()
        );
    }

    /**
     * Create an invite
     *
     * `role` admin or member; `email` (optional) restricts sign-up to that address and must
     * not have an account yet; `max_uses` 1–1000 (default 1); `expires_in_days` 1–90
     * (default 14). No email is sent: hand the returned `url` to the invitee.
     */
    public function storeInvite(StoreInviteRequest $request)
    {
        $invite = new Invite([
            'email' => $request->validated('email'),
            'role' => $request->validated('role'),
            'max_uses' => (int) ($request->validated('max_uses') ?? 1),
            'expires_at' => now()->addDays($request->expiresInDays()),
        ]);
        $invite->creator()->associate($request->user());
        $invite->save();

        activity()
            ->performedOn($invite)
            ->causedBy($request->user())
            ->event('invite_created')
            ->withProperties(['role' => $invite->role, 'email' => $invite->email, 'max_uses' => $invite->max_uses])
            ->log('Invite created');

        return (new InviteResource($invite->load('creator')))->response()->setStatusCode(201);
    }

    /**
     * Revoke an invite
     *
     * Its link stops working at once; the row stays (status `revoked`). Revoking a revoked
     * invite changes nothing.
     */
    public function destroyInvite(Request $request, Invite $invite): InviteResource
    {
        if ($invite->revoked_at === null) {
            $invite->forceFill(['revoked_at' => now()])->save();

            activity()
                ->performedOn($invite)
                ->causedBy($request->user())
                ->event('invite_revoked')
                ->withProperties(['role' => $invite->role, 'email' => $invite->email])
                ->log('Invite revoked');
        }

        return new InviteResource($invite->load('creator'));
    }
}
