<?php

namespace App\Policies;

use App\Enums\AgencyRole;
use App\Models\Agency;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Access comes from the user's Membership in THIS agency (AgencyRole). Someone who is not
 * a member gets a 404, not a 403, so slugs can't be probed. Staff (`is_staff`) get nothing
 * here by being staff: the staff portal has its own routes.
 */
class AgencyPolicy
{
    /** Any member. */
    public function view(User $user, Agency $agency): Response
    {
        return $agency->roleOf($user) !== null ? Response::allow() : Response::denyAsNotFound();
    }

    /** Owners and admins: rename the agency. */
    public function update(User $user, Agency $agency): Response
    {
        return $this->managers($user, $agency);
    }

    /** Owners and admins: change roles, remove people. (Owner-only cases are checked in the controller.) */
    /** Owners only: the plan and the card are theirs. */
    public function manageBilling(User $user, Agency $agency): Response
    {
        $role = $agency->roleOf($user);

        return match (true) {
            $role === null => Response::denyAsNotFound(),
            $role === AgencyRole::Owner => Response::allow(),
            default => Response::deny('Only owners of this agency manage billing.'),
        };
    }

    public function manageMembers(User $user, Agency $agency): Response
    {
        return $this->managers($user, $agency);
    }

    /** Owners and admins: create, list and revoke the agency's invites. */
    public function manageInvites(User $user, Agency $agency): Response
    {
        return $this->managers($user, $agency);
    }

    /** Owners and admins: read the agency's activity log. */
    public function viewActivity(User $user, Agency $agency): Response
    {
        return $this->managers($user, $agency);
    }

    private function managers(User $user, Agency $agency): Response
    {
        $role = $agency->roleOf($user);

        return match (true) {
            $role === null => Response::denyAsNotFound(),
            $role->canManage() => Response::allow(),
            default => Response::deny('Only owners and admins of this agency can do that.'),
        };
    }
}
