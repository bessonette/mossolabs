<?php

namespace App\Services\Goals;

use App\Billing\Entitlements;
use App\Billing\Usage;
use App\Models\Goal;
use App\Services\Visitors;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Counts the opens of goal images in emails (goal_stats, a row per goal per UTC day), as
 * CountdownOpens does for countdowns, with the same caveats: an open is a request for the image,
 * so these are indicative. Opens also go on the agency's `views` meter, once per visitor per goal
 * per UTC day (an IPv6 /48 is one visitor), and only for an agency on a plan.
 */
class GoalOpens
{
    public function __construct(private readonly Usage $usage, private readonly Visitors $visitors) {}

    /** Counts one open, if it should: whether it was counted. */
    public function record(Goal $goal, Entitlements $terms, ?string $ip): bool
    {
        if (! $terms->canRun()) {
            return false;
        }

        DB::table('goal_stats')->upsert(
            [['goal_id' => $goal->id, 'day' => now()->utc()->toDateString(), 'opens' => 1]],
            ['goal_id', 'day'],
            ['opens' => DB::raw('goal_stats.opens + 1')],
        );
        if ($this->visitors->firstToday($ip, 'g'.$goal->id, 48)) {
            $this->usage->add($goal->workspace->agency, Usage::VIEWS, 1, $terms);
        }

        return true;
    }

    /** Whether it has been opened in an email in the last $days days (so it is in sent emails). */
    public static function inEmails(Goal $goal, int $days = 30): bool
    {
        return $goal->stats()->where('day', '>=', self::since($days)->toDateString())->where('opens', '>', 0)->exists();
    }

    /** The first day of the "last 30 days" the goal list shows. */
    public static function since(int $days = 30): Carbon
    {
        return now()->utc()->startOfDay()->subDays($days - 1);
    }
}
