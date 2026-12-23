<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * The database cache store deletes an expired entry only when the same key is read again.
 * Keys written once and never read (the daily pop-up view dedupe, one per visitor and pop-up)
 * would stay for ever: this deletes them. Nothing to do on a store that expires keys itself.
 */
class PruneDatabaseCache extends Command
{
    protected $signature = 'cache:prune-database {store? : A cache store using the database driver (default: the default store)}';

    protected $description = 'Delete expired entries from a database cache store';

    public function handle(): int
    {
        $name = $this->argument('store') ?: config('cache.default');
        $store = config("cache.stores.$name");
        if (($store['driver'] ?? null) !== 'database') {
            $this->info("The {$name} store does not use the database: nothing to prune.");

            return self::SUCCESS;
        }

        $deleted = DB::connection($store['connection'] ?? null)->table($store['table'] ?? 'cache')
            ->where('expiration', '<=', now()->getTimestamp())->delete();
        $this->info("Deleted {$deleted} expired cache entries.");

        return self::SUCCESS;
    }
}
