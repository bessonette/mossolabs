<?php

namespace App\Services\Goals;

use App\Models\Goal;
use App\Models\GoalLink;
use App\Models\GoalUpdate;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Changes a goal's total and supporter count from outside the goal's own form: a client's update
 * link (GoalLink) or a restore in the app. (A save in the goal's form records its own GoalUpdate.) Records what they were and became (GoalUpdate), under
 * a lock on the goal, so two changes at once each record the numbers the other left.
 */
class GoalUpdater
{
    /**
     * Sets the numbers given (a key left out keeps its value). Null when nothing changed.
     *
     * @param  array{current?: int, supporters?: int|null}  $numbers
     */
    public function apply(Goal $goal, array $numbers, ?GoalLink $link = null, ?User $user = null): ?GoalUpdate
    {
        return DB::transaction(function () use ($goal, $numbers, $link, $user) {
            $locked = Goal::whereKey($goal->id)->lockForUpdate()->firstOrFail();
            $before = ['current' => $locked->current, 'supporters' => $locked->supporters];
            $locked->fill(array_intersect_key($numbers, $before));
            if (! $locked->isDirty()) {
                return null;
            }
            $locked->save();
            $goal->setRawAttributes($locked->getAttributes(), true);

            return $goal->updates()->create([
                'goal_link_id' => $link?->id,
                'link_name' => $link?->name,
                'user_id' => $user?->id,
                'current_before' => $before['current'],
                'current_after' => $locked->current,
                'supporters_before' => $before['supporters'],
                'supporters_after' => $locked->supporters,
            ]);
        });
    }
}
