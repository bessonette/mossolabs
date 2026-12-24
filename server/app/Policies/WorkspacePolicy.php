<?php

namespace App\Policies;

use App\Models\Agency;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Auth\Access\Response;

/**
 * Owners and admins of the agency manage and see every workspace; a `member` sees the
 * ones they are assigned to. Mirrors Workspace::scopeVisibleTo, which filters the list the
 * same way. Anyone outside the agency, and a member not assigned to the workspace, gets a 404.
 */
class WorkspacePolicy
{
    /** Any member may list (the list itself is filtered by scopeVisibleTo). */
    public function viewAny(User $user, Agency $agency): Response
    {
        return $agency->roleOf($user) !== null ? Response::allow() : Response::denyAsNotFound();
    }

    public function view(User $user, Workspace $workspace): Response
    {
        $role = $workspace->agency->roleOf($user);
        $allowed = $role?->canManage() || ($role !== null && $workspace->users()->whereKey($user->id)->exists());

        return $allowed ? Response::allow() : Response::denyAsNotFound();
    }

    /**
     * Work in the workspace: its templates, blocks and styles. Everyone who can open a
     * workspace builds in it, so this is `view` under the name the builder asks for.
     */
    public function build(User $user, Workspace $workspace): Response
    {
        return $this->view($user, $workspace);
    }

    /**
     * Publish a pop-up to the client's website, or take it down: owners and admins. Everyone
     * who builds in the workspace edits the draft.
     */
    public function publish(User $user, Workspace $workspace): Response
    {
        $role = $workspace->agency->roleOf($user);

        return match (true) {
            $role === null || $this->view($user, $workspace)->denied() => Response::denyAsNotFound(),
            $role->canManage() => Response::allow(),
            default => Response::deny('Only owners and admins publish to a client’s website. Save the draft and ask one of them.'),
        };
    }

    /**
     * Export or delete the sign-ups from a client's pop-up forms: owners and admins. Everyone
     * who builds in the workspace sees them.
     */
    public function manageSubmissions(User $user, Workspace $workspace): Response
    {
        $role = $workspace->agency->roleOf($user);

        return match (true) {
            $role === null || $this->view($user, $workspace)->denied() => Response::denyAsNotFound(),
            $role->canManage() => Response::allow(),
            default => Response::deny('Only owners and admins export or delete sign-ups. Ask one of them.'),
        };
    }

    /**
     * Sign a deliverable off (approved, delivered), or take a sign-off back: owners and
     * admins. Everyone else who works in the workspace moves it as far as "in review".
     */
    public function signOff(User $user, Workspace $workspace): Response
    {
        $role = $workspace->agency->roleOf($user);

        return match (true) {
            $role === null || $this->view($user, $workspace)->denied() => Response::denyAsNotFound(),
            $role->canManage() => Response::allow(),
            default => Response::deny('Only owners and admins of this agency sign a deliverable off. Put it in review for them.'),
        };
    }

    public function create(User $user, Agency $agency): Response
    {
        return $this->managers($user, $agency);
    }

    public function update(User $user, Workspace $workspace): Response
    {
        return $this->managers($user, $workspace->agency);
    }

    public function delete(User $user, Workspace $workspace): Response
    {
        return $this->managers($user, $workspace->agency);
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
