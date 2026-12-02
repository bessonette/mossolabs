<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\User;

/**
 * Owner or admin. Mirrors Project::scopeVisibleTo, which filters the list the same way.
 * Staff (`is_staff`) get nothing here by being staff.
 */
class ProjectPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Project $project): bool
    {
        return $this->ownsOrAdmin($user, $project);
    }

    public function create(User $user): bool
    {
        return true;
    }

    public function update(User $user, Project $project): bool
    {
        return $this->ownsOrAdmin($user, $project);
    }

    public function delete(User $user, Project $project): bool
    {
        return $this->ownsOrAdmin($user, $project);
    }

    private function ownsOrAdmin(User $user, Project $project): bool
    {
        return $project->user_id === $user->id || $user->isAdmin();
    }
}
