<?php

namespace App\Services\Fonts;

use App\Enums\PopupStatus;
use App\Models\Countdown;
use App\Models\Goal;
use App\Models\Popup;
use App\Models\Workspace;

/**
 * Where a client's uploaded fonts are used, so the Fonts page can say what deleting one changes:
 * pop-ups whose draft names its family (`Mosso F{id}`) or whose live snapshot loads it, and
 * countdown and goal email images whose look names it (`u:{id}`). Deleting still works: each
 * falls back (the stack's next font on a site, sans in an image).
 */
class FontUsage
{
    /**
     * @return array<int, array{popups: list<array{id: int, name: string, live: bool}>, countdowns: list<array{id: int, name: string}>, goals: list<array{id: int, name: string}>}>
     */
    public function of(Workspace $workspace): array
    {
        $usage = [];
        $entry = function (int $id) use (&$usage): void {
            $usage[$id] ??= ['popups' => [], 'countdowns' => [], 'goals' => []];
        };

        foreach ($workspace->popups()->orderBy('name')->get(['id', 'name', 'status', 'data', 'published_fonts']) as $popup) {
            /** @var Popup $popup */
            $live = $popup->status === PopupStatus::Live ? self::ids(array_column($popup->published_fonts ?? [], 'family')) : [];
            // A family's number never runs on into another's: `Mosso F1` is not in `Mosso F12`.
            preg_match_all('/Mosso F(\d+)(?!\d)/', (string) json_encode($popup->data), $m);
            foreach (array_unique([...array_map('intval', $m[1]), ...$live]) as $id) {
                $entry($id);
                $usage[$id]['popups'][] = ['id' => $popup->id, 'name' => $popup->name, 'live' => in_array($id, $live, true)];
            }
        }
        foreach ($workspace->countdowns()->orderBy('name')->get(['id', 'name', 'gif']) as $countdown) {
            /** @var Countdown $countdown */
            if ($id = self::key($countdown->gif['font'] ?? null)) {
                $entry($id);
                $usage[$id]['countdowns'][] = ['id' => $countdown->id, 'name' => $countdown->name];
            }
        }
        foreach ($workspace->goals()->orderBy('name')->get(['id', 'name', 'image']) as $goal) {
            /** @var Goal $goal */
            if ($id = self::key($goal->image['font'] ?? null)) {
                $entry($id);
                $usage[$id]['goals'][] = ['id' => $goal->id, 'name' => $goal->name];
            }
        }

        return $usage;
    }

    /** @return array{popups: list<array{id: int, name: string, live: bool}>, countdowns: list<array{id: int, name: string}>, goals: list<array{id: int, name: string}>} */
    public static function none(): array
    {
        return ['popups' => [], 'countdowns' => [], 'goals' => []];
    }

    /**
     * @param  list<mixed>  $families
     * @return list<int>
     */
    private static function ids(array $families): array
    {
        $ids = [];
        foreach ($families as $family) {
            if (is_string($family) && preg_match('/^Mosso F(\d+)$/', $family, $m)) {
                $ids[] = (int) $m[1];
            }
        }

        return $ids;
    }

    private static function key(mixed $font): ?int
    {
        return is_string($font) && preg_match('/^u:(\d+)$/', $font, $m) ? (int) $m[1] : null;
    }
}
