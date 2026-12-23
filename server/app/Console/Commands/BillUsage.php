<?php

namespace App\Console\Commands;

use App\Billing\Usage;
use App\Billing\UsageBiller;
use App\Models\Agency;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/** Run daily by the schedule (routes/console.php); by hand for a given month. Never prompts. */
class BillUsage extends Command
{
    protected $signature = 'billing:usage {--period= : The month to bill, YYYY-MM (default: last month, UTC)}';

    protected $description = 'Bill each agency\'s metered overage for a finished month (idempotent: a month is billed once)';

    public function handle(UsageBiller $biller): int
    {
        $period = $this->option('period') ?: UsageBiller::lastPeriod();
        if (! preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $period) || $period >= Usage::currentPeriod()) {
            $this->error('Give a finished month as YYYY-MM.');

            return self::INVALID;
        }

        [$from, $to] = Usage::month($period);
        $counts = [];
        foreach (array_keys(config('billing.meters')) as $meter) {
            $ids = DB::table('agency_usage')->where('meter', $meter)
                ->whereBetween('day', [$from->toDateString(), $to->toDateString()])
                ->distinct()->pluck('agency_id');

            foreach (Agency::whereIn('id', $ids)->get() as $agency) {
                $invoice = $biller->bill($agency, $meter, $period);
                $key = $invoice?->status->value ?? 'nothing to bill';
                $counts[$key] = ($counts[$key] ?? 0) + 1;
            }
        }

        $this->info("Usage for $period: ".($counts === [] ? 'no agency used a meter.' : collect($counts)->map(fn ($n, $k) => "$n $k")->join(', ')));

        return self::SUCCESS;
    }
}
