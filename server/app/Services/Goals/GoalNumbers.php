<?php

namespace App\Services\Goals;

use App\Enums\GoalFormat;
use App\Models\Goal;
use NumberFormatter;

/**
 * What a goal shows at a moment, as client/src/lib/embed/live.ts works it out for pop-ups (the
 * email image and the site must agree; tests hold both to the same cases): the target the bar
 * runs to now, how far along it is, the milestones on it and the text with its tokens filled.
 * Amounts are written in US English, as an email has no visitor's language to use.
 */
class GoalNumbers
{
    public const LOCALE = 'en_US';

    /** The target the bar runs to now: the goal's own until it is reached, then the next stretch target above the current amount (the last once all are passed). */
    public static function target(Goal $goal): int
    {
        if ($goal->current < $goal->target) {
            return $goal->target;
        }
        $next = collect($goal->stretch ?? [])->filter(fn ($t) => $t > $goal->target)->sort()->values();

        return $next->first(fn ($t) => $t > $goal->current) ?? $next->last() ?? $goal->target;
    }

    /** Where the bar starts: `start`, kept below the target. */
    private static function start(Goal $goal): int
    {
        return max(0, min($goal->start ?? 0, $goal->target - 1));
    }

    /** How far the bar is filled, 0 to 1: from where it starts to the target it runs to now. */
    public static function share(Goal $goal): float
    {
        $target = self::target($goal);
        $start = self::start($goal);

        return $target > $start ? min(1, max(0, ($goal->current - $start) / ($target - $start))) : 0.0;
    }

    /** How much of the target is raised, 0 to 1, counted from zero: `{percent}` and the ring. */
    public static function percent(Goal $goal): float
    {
        $target = self::target($goal);

        return $target > 0 ? min(1, max(0, $goal->current / $target)) : 0.0;
    }

    /**
     * The milestones on the bar now: where (0 to 1), the label, and whether it is passed.
     *
     * @return list<array{at: float, label: string, reached: bool}>
     */
    public static function marks(Goal $goal): array
    {
        $target = self::target($goal);
        $start = self::start($goal);
        if ($target <= $start) {
            return [];
        }

        return collect($goal->milestones ?? [])
            ->filter(fn ($m) => $m['amount'] > $start && $m['amount'] < $target)
            ->map(fn ($m) => ['at' => ($m['amount'] - $start) / ($target - $start), 'label' => (string) ($m['label'] ?? ''), 'reached' => $goal->current >= $m['amount']])
            ->values()->all();
    }

    /** An amount as text: 1,240 or $1,240 (whole units). */
    public static function amount(Goal $goal, int $n): string
    {
        if ($goal->format === GoalFormat::Currency && $goal->currency) {
            $f = new NumberFormatter(self::LOCALE, NumberFormatter::CURRENCY);
            $f->setAttribute(NumberFormatter::MAX_FRACTION_DIGITS, 0);
            $f->setAttribute(NumberFormatter::MIN_FRACTION_DIGITS, 0);
            $text = $f->formatCurrency($n, $goal->currency);
            if ($text !== false) {
                return $text;
            }
        }

        return number_format($n);
    }

    /**
     * $template with its tokens filled ({current}, {target}, {percent}, {left}, {supporters});
     * anything else is left as written. '' when it asks for supporters the goal does not count.
     */
    public static function text(Goal $goal, string $template): string
    {
        if ($goal->supporters === null && str_contains($template, '{supporters}')) {
            return '';
        }
        $target = self::target($goal);
        $values = [
            '{current}' => self::amount($goal, $goal->current),
            '{target}' => self::amount($goal, $target),
            '{percent}' => ((int) floor(self::percent($goal) * 100)).'%',
            '{left}' => self::amount($goal, max(0, $target - $goal->current)),
            '{supporters}' => number_format($goal->supporters ?? 0),
        ];

        return strtr($template, $values);
    }
}
