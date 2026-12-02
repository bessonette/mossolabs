<?php

namespace App\Enums;

/**
 * A user's role in one agency, stored on the membership (`agency_user.role`). A user can
 * hold a different role in each agency they belong to.
 *
 * - owner: everything an admin can do, plus changing owners. An agency always has at least one.
 * - admin: manages members, invites and workspaces; sees every workspace.
 * - member: sees only the workspaces they are assigned to.
 */
enum AgencyRole: string
{
    case Owner = 'owner';
    case Admin = 'admin';
    case Member = 'member';

    /** Owners and admins manage the agency (members, invites, workspaces). */
    public function canManage(): bool
    {
        return $this !== self::Member;
    }
}
