<?php

namespace App\Services\Countdowns;

use App\Billing\Entitlements;
use App\Billing\Usage;
use App\Models\Countdown;
use App\Services\Visitors;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Counts the opens of countdown images in emails (countdown_stats, a row per countdown per UTC
 * day). An open is a request for the image, which a mail client makes when it shows the email
 * (and again when it is shown again); a client that blocks images is not counted, and one
 * that fetches them ahead (Apple Mail) counts without a reader. So these are indicative.
 *
 * Opens also go on the agency's `views` meter, once per visitor per countdown per UTC day
 * (Visitors; an IPv6 /48 is one visitor). Only a countdown still running counts, and only for an agency on a plan.
 */
class CountdownOpens
{
    public function __construct(private readonly Usage $usage, private readonly Visitors $visitors) {}

    /** Counts one open, if it should: whether it was counted. */
    public function record(Countdown $countdown, Entitlements $terms, ?string $ip): bool
    {
        if (! $terms->canRun() || $countdown->hasEnded() || $countdown->ends_at === null) {
            return false;
        }

        DB::table('countdown_stats')->upsert(
            [['countdown_id' => $countdown->id, 'day' => now()->utc()->toDateString(), 'opens' => 1]],
            ['countdown_id', 'day'],
            ['opens' => DB::raw('countdown_stats.opens + 1')],
        );
        // An IPv6 /48 is one reader here: the URL is in every email sent, so anyone with one can
        // request it, and a /48 holds 65,536 /64s. A month far over the allowance is held for
        // review anyway (UsageBiller).
        if ($this->visitors->firstToday($ip, 'c'.$countdown->id, 48)) {
            $this->usage->add($countdown->workspace->agency, Usage::VIEWS, 1, $terms);
        }

        return true;
    }

    /** Whether it has been opened in an email in the last $days days (so it is in sent emails). */
    public static function inEmails(Countdown $countdown, int $days = 30): bool
    {
        return $countdown->stats()->where('day', '>=', self::since($days)->toDateString())->where('opens', '>', 0)->exists();
    }

    /** The first day of the "last 30 days" the countdown list shows. */
    public static function since(int $days = 30): Carbon
    {
        return now()->utc()->startOfDay()->subDays($days - 1);
    }
}
