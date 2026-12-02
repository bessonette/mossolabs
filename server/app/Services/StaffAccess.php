<?php

namespace App\Services;

use App\Models\User;
use DomainException;
use Illuminate\Support\Facades\DB;

/**
 * Grants and revokes the global staff flag (`users.is_staff`). Shared by the staff API
 * and `php artisan user:staff`. Each actual change writes one activity-log entry
 * (`is_staff` is not in User's logged attributes, so this is the only record).
 */
class StaffAccess
{
    public const LAST_STAFF_MESSAGE = 'There has to be at least one staff user.';

    /** @return bool whether anything changed */
    public function grant(User $user, ?User $causer = null): bool
    {
        if ($user->is_staff) {
            return false;
        }

        $user->forceFill(['is_staff' => true])->save();
        $this->log($user, $causer, 'staff_granted', 'Staff access granted');

        return true;
    }

    /**
     * @return bool whether anything changed
     *
     * @throws DomainException when $user is the last staff user
     */
    public function revoke(User $user, ?User $causer = null): bool
    {
        return DB::transaction(function () use ($user, $causer) {
            // Lock every staff row so two concurrent revokes can't leave zero staff.
            $staffIds = User::where('is_staff', true)->lockForUpdate()->pluck('id');

            if (! $staffIds->contains($user->id)) {
                return false;
            }

            if ($staffIds->count() <= 1) {
                throw new DomainException(self::LAST_STAFF_MESSAGE);
            }

            $user->forceFill(['is_staff' => false])->save();
            $this->log($user, $causer, 'staff_revoked', 'Staff access revoked');

            return true;
        });
    }

    private function log(User $user, ?User $causer, string $event, string $description): void
    {
        activity()
            ->performedOn($user)
            ->causedBy($causer)
            ->event($event)
            ->withProperties(['via' => $causer ? 'staff' : 'console'])
            ->log($description);
    }
}
