<?php

namespace App\Billing;

use App\Models\Agency;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * The meters: what an agency used, per day (agency_usage), and its month against what the
 * plan includes. Months are calendar months in UTC, whatever the subscription's interval.
 *
 * Each day keeps its own terms: what of it was billable (used on a paid subscription) and
 * the allowance then. So a month that began on the trial bills only the paid days, and a
 * plan change mid-month is measured against the most generous allowance the month had.
 */
class Usage
{
    public const VIEWS = 'views';

    /** Adds to today's count, on the agency's terms now (`$e`, when the caller has them). */
    public function add(Agency $agency, string $meter, int $quantity, ?Entitlements $e = null): void
    {
        if ($quantity <= 0) {
            return;
        }
        $e ??= $agency->entitlements();
        DB::table('agency_usage')->upsert(
            [[
                'agency_id' => $agency->id, 'meter' => $meter, 'day' => now()->utc()->toDateString(), 'quantity' => $quantity,
                'billable' => $e->billsUsage() ? $quantity : 0, 'included' => $e->limit($meter),
            ]],
            ['agency_id', 'meter', 'day'],
            [
                'quantity' => DB::raw('agency_usage.quantity + excluded.quantity'),
                'billable' => DB::raw('agency_usage.billable + excluded.billable'),
                'included' => DB::raw('excluded.included'),
            ],
        );
    }

    /** `YYYY-MM` → its first and last day. */
    public static function month(string $period): array
    {
        $from = CarbonImmutable::createFromFormat('!Y-m', $period, 'UTC');

        return [$from, $from->endOfMonth()->startOfDay()];
    }

    public static function currentPeriod(): string
    {
        return now()->utc()->format('Y-m');
    }

    public function used(Agency $agency, string $meter, string $period): int
    {
        return (int) $this->days($agency, $meter, $period)->sum('quantity');
    }

    /**
     * What of a month is billed, and against what: the most generous allowance of its billable
     * days (null if any was unlimited), or `$current` when none was billable.
     *
     * @return array{0: int, 1: ?int}
     */
    public function billable(Agency $agency, string $meter, string $period, ?int $current): array
    {
        $days = $this->days($agency, $meter, $period)->where('billable', '>', 0)->get(['billable', 'included']);
        if ($days->isEmpty()) {
            return [0, $current];
        }
        $allowances = $days->pluck('included');

        return [(int) $days->sum('billable'), $allowances->contains(null) ? null : (int) $allowances->max()];
    }

    private function days(Agency $agency, string $meter, string $period): Builder
    {
        [$from, $to] = self::month($period);

        return DB::table('agency_usage')
            ->where('agency_id', $agency->id)->where('meter', $meter)
            ->whereBetween('day', [$from->toDateString(), $to->toDateString()]);
    }

    /**
     * A meter's month for this agency: use, allowance, overage and what it would cost.
     * `used` is everything; `billable` what of it counts (on a paid subscription), and the
     * overage is the billable part past the allowance.
     *
     * @return array{meter: string, name: string, period: string, from: string, to: string, used: int, billable: int, included: ?int, overage: int, per: int, unit_amount: int, units: int, amount: int, billed: bool, review_at: ?int}
     */
    public function summary(Agency $agency, string $meter, ?string $period = null, ?Entitlements $e = null): array
    {
        $period ??= self::currentPeriod();
        $e ??= $agency->entitlements();
        [$from, $to] = self::month($period);
        $config = config("billing.meters.$meter");
        $used = $this->used($agency, $meter, $period);
        [$billable, $included] = $this->billable($agency, $meter, $period, $e->limit($meter));
        $overage = $included === null ? 0 : max(0, $billable - $included);
        $units = (int) ceil($overage / $config['per']);

        return [
            'meter' => $meter,
            'name' => $config['name'],
            'period' => $period,
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'used' => $used,
            'billable' => $billable,
            'included' => $included,
            'overage' => $overage,
            'per' => $config['per'],
            'unit_amount' => $config['price']['amount'],
            'units' => $units,
            'amount' => $units * $config['price']['amount'],
            'billed' => $e->billsUsage(),
            // Overage past this many is held for staff before it is invoiced.
            'review_at' => $included === null ? null : $included * (int) config('billing.review_multiple'),
        ];
    }
}
