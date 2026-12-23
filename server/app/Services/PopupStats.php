<?php

namespace App\Services;

use App\Billing\Usage;
use App\Enums\PopupEvent;
use App\Models\Popup;
use App\Models\PopupStat;
use App\Models\Workspace;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Counts what visitors do with published pop-ups (popup_stats, a row per pop-up per UTC day)
 * and reads it back. The counts come from a public endpoint, so they are what browsers
 * report, not an audit: anyone can send an event for a live pop-up.
 *
 * Only pop-ups the config would serve right now count (live, not past their end, on a plan):
 * a paused one's snapshot is kept, but nobody is shown it.
 *
 * Views also go on the agency's `views` meter (Usage), which is billed. There a pop-up counts
 * once per visitor per UTC day (an IPv4 address, or an IPv6 /64, which one machine usually
 * holds whole), so sending fake views from one machine costs the client nothing past the
 * first. The address is never stored: a hash with a salt that changes every day, kept in the
 * cache until the day is over. Stats still count every showing.
 */
class PopupStats
{
    public function __construct(private readonly Usage $usage) {}

    /** Days a stats request may ask for. */
    public const RANGES = [7, 30, 90];

    /**
     * Adds events to today's rows. Events for pop-ups that are not this workspace's, or that
     * are not being served, are dropped.
     *
     * @param  list<array{popup: int, event: PopupEvent}>  $events
     * @param  ?string  $visitor  the visitor's IP, for the billed count (never stored)
     * @return int how many were counted
     */
    public function record(Workspace $workspace, array $events, ?string $visitor = null): int
    {
        $agency = $workspace->agency;
        $terms = $agency->entitlements();
        if (! $terms->canRun()) {
            return 0;
        }
        $ids = $workspace->popups()->servable()
            ->whereIn('id', array_unique(array_column($events, 'popup')))->get()
            ->reject(fn (Popup $p) => $p->hasEnded())->pluck('id')->all();

        $rows = [];
        $counted = 0;
        $billable = 0;
        foreach ($events as ['popup' => $id, 'event' => $event]) {
            if (! in_array($id, $ids, true)) {
                continue;
            }
            if ($event === PopupEvent::View && $this->firstViewToday($visitor, $id)) {
                $billable++;
            }
            $rows[$id] ??= ['popup_id' => $id, 'workspace_id' => $workspace->id, 'day' => now()->utc()->toDateString(), 'views' => 0, 'clicks' => 0, 'closes' => 0];
            $rows[$id][$event->column()]++;
            $counted++;
        }

        if ($rows !== []) {
            // One statement whatever the number of events: insert, or add to the day's row.
            DB::table('popup_stats')->upsert(array_values($rows), ['popup_id', 'day'], [
                'views' => DB::raw('popup_stats.views + excluded.views'),
                'clicks' => DB::raw('popup_stats.clicks + excluded.clicks'),
                'closes' => DB::raw('popup_stats.closes + excluded.closes'),
            ]);
        }

        $this->usage->add($agency, Usage::VIEWS, $billable, $terms);

        return $counted;
    }

    /** Whether this visitor has not been counted for this pop-up today (and now is). */
    private function firstViewToday(?string $visitor, int $popupId): bool
    {
        if ($visitor === null) {
            return true;
        }
        $day = now()->utc()->toDateString();
        $salt = Cache::remember("views:salt:$day", now()->addDays(2), fn () => Str::random(40));
        $key = 'views:seen:'.$day.':'.substr(hash_hmac('sha256', self::visitor($visitor).'|'.$popupId, $salt), 0, 40);

        // Atomic: of two requests at once, one wins. Gone once the day is over.
        return Cache::add($key, 1, now()->utc()->endOfDay()->addHour());
    }

    /** Who a visitor is, for the dedupe: an IPv4 address, or the /64 an IPv6 one is in. */
    public static function visitor(string $ip): string
    {
        $bytes = @inet_pton($ip);
        if ($bytes === false || strlen($bytes) !== 16) {
            return $ip;
        }
        // IPv4 written as IPv6 (::ffff:a.b.c.d) is one IPv4 address, not a /64.
        if (str_starts_with($bytes, str_repeat("\0", 10)."\xff\xff")) {
            return inet_ntop(substr($bytes, 12));
        }

        return bin2hex(substr($bytes, 0, 8)).'::/64';
    }

    /**
     * The last $days days (UTC, today included), every day present.
     *
     * @return array{days: int, from: string, to: string, totals: array{views: int, clicks: int, closes: int}, daily: list<array{day: string, views: int, clicks: int, closes: int}>}
     */
    public function series(Popup $popup, int $days): array
    {
        $to = now()->utc()->startOfDay();
        $from = $to->copy()->subDays($days - 1);

        $found = PopupStat::where('popup_id', $popup->id)
            ->whereBetween('day', [$from->toDateString(), $to->toDateString()])
            ->get()->keyBy(fn (PopupStat $s) => $s->day->toDateString());

        $daily = [];
        $totals = ['views' => 0, 'clicks' => 0, 'closes' => 0];
        for ($day = $from->copy(); $day->lte($to); $day->addDay()) {
            $row = $found->get($day->toDateString());
            $entry = ['day' => $day->toDateString(), 'views' => $row->views ?? 0, 'clicks' => $row->clicks ?? 0, 'closes' => $row->closes ?? 0];
            foreach ($totals as $k => $v) {
                $totals[$k] = $v + $entry[$k];
            }
            $daily[] = $entry;
        }

        return ['days' => $days, 'from' => $from->toDateString(), 'to' => $to->toDateString(), 'totals' => $totals, 'daily' => $daily];
    }

    /** The first day of the "last 30 days" the pop-up list shows. */
    public static function since(int $days = 30): Carbon
    {
        return now()->utc()->startOfDay()->subDays($days - 1);
    }
}
