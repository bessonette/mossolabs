<?php

namespace App\Services;

use App\Enums\PopupEvent;
use App\Models\Popup;
use App\Models\PopupStat;
use App\Models\Workspace;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Counts what visitors do with published pop-ups (popup_stats, a row per pop-up per UTC day)
 * and reads it back. The counts come from a public endpoint, so they are what browsers
 * report, not an audit: anyone can send an event for a live pop-up.
 */
class PopupStats
{
    /** Days a stats request may ask for. */
    public const RANGES = [7, 30, 90];

    /**
     * Adds events to today's rows. Events for pop-ups that are not this workspace's, or were
     * never published, are dropped.
     *
     * @param  list<array{popup: int, event: PopupEvent}>  $events
     * @return int how many were counted
     */
    public function record(Workspace $workspace, array $events): int
    {
        $ids = $workspace->popups()->whereNotNull('published_html')
            ->whereIn('id', array_unique(array_column($events, 'popup')))->pluck('id')->all();

        $rows = [];
        $counted = 0;
        foreach ($events as ['popup' => $id, 'event' => $event]) {
            if (! in_array($id, $ids, true)) {
                continue;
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

        return $counted;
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
