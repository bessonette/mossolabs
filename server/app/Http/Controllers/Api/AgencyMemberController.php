<?php

namespace App\Http\Controllers\Api;

use App\Enums\AgencyRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Agencies\UpdateMemberRequest;
use App\Http\Resources\MemberResource;
use App\Models\Agency;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Who belongs to an agency, and with which role. People join through invites
 * (AgencyInviteController); this controller changes roles and removes people.
 */
class AgencyMemberController extends Controller
{
    public const LAST_OWNER_MESSAGE = 'An agency needs at least one owner. Make someone else an owner first.';

    public const OWNER_ONLY_MESSAGE = 'Only an owner can change who the owners are.';

    /**
     * List members
     *
     * Any member can see who is in the agency. Owners first, then admins, then members, by name.
     */
    public function index(Agency $agency)
    {
        Gate::authorize('view', $agency);

        $order = array_flip(array_column(AgencyRole::cases(), 'value'));
        $members = $agency->memberships()->with('user')->get()
            ->sortBy(fn ($m) => [$order[$m->role->value], mb_strtolower($m->user->name)])
            ->values();

        return MemberResource::collection($members);
    }

    /**
     * Change a member's role
     *
     * Owners and admins. Only an owner can make someone an owner or change an owner's role
     * (403 otherwise). The last owner can't be demoted (422 on `role`).
     */
    public function update(UpdateMemberRequest $request, Agency $agency, User $user): MemberResource
    {
        Gate::authorize('manageMembers', $agency);

        $new = AgencyRole::from($request->validated('role'));

        $membership = DB::transaction(function () use ($request, $agency, $user, $new) {
            // Lock the agency's memberships so two requests can't both demote "the other" owner.
            $memberships = $agency->memberships()->lockForUpdate()->get();
            $membership = $memberships->firstWhere('user_id', $user->id) ?? abort(404);
            $old = $membership->role;

            if ($old === $new) {
                return $membership;
            }
            if (($old === AgencyRole::Owner || $new === AgencyRole::Owner)
                && $memberships->firstWhere('user_id', $request->user()->id)?->role !== AgencyRole::Owner) {
                abort(403, self::OWNER_ONLY_MESSAGE);
            }
            if ($old === AgencyRole::Owner && $memberships->where('role', AgencyRole::Owner)->count() === 1) {
                throw ValidationException::withMessages(['role' => [self::LAST_OWNER_MESSAGE]]);
            }

            $membership->update(['role' => $new]);

            activity()
                ->performedOn($agency)
                ->causedBy($request->user())
                ->event('member_role_changed')
                ->withProperties(['user_id' => $user->id, 'name' => $user->name, 'old' => $old->value, 'role' => $new->value])
                ->log('Member role changed');

            return $membership;
        });

        return new MemberResource($membership->load('user'));
    }

    /**
     * Remove a member
     *
     * Owners and admins remove others; anyone can remove themselves (leave). Removing an
     * owner takes an owner (403 otherwise), and the last owner can't go (422 on `role`).
     * The person keeps their account and loses this agency and its workspaces. 204.
     */
    public function destroy(Request $request, Agency $agency, User $user): Response
    {
        $actor = $request->user();
        Gate::authorize($user->is($actor) ? 'view' : 'manageMembers', $agency);

        DB::transaction(function () use ($agency, $user, $actor) {
            $memberships = $agency->memberships()->lockForUpdate()->get();
            $membership = $memberships->firstWhere('user_id', $user->id) ?? abort(404);

            if ($membership->role === AgencyRole::Owner) {
                if ($memberships->firstWhere('user_id', $actor->id)?->role !== AgencyRole::Owner) {
                    abort(403, self::OWNER_ONLY_MESSAGE);
                }
                if ($memberships->where('role', AgencyRole::Owner)->count() === 1) {
                    throw ValidationException::withMessages(['role' => [self::LAST_OWNER_MESSAGE]]);
                }
            }

            $user->workspaces()->detach($agency->workspaces()->pluck('id'));
            $membership->delete();

            activity()
                ->performedOn($agency)
                ->causedBy($actor)
                ->event($user->is($actor) ? 'member_left' : 'member_removed')
                ->withProperties(['user_id' => $user->id, 'name' => $user->name, 'role' => $membership->role->value])
                ->log($user->is($actor) ? 'Member left' : 'Member removed');
        });

        return response()->noContent();
    }
}
