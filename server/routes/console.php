<?php

use Illuminate\Support\Facades\Schedule;

// Sanctum only checks expiry at auth time; this deletes the rows.
Schedule::command('sanctum:prune-expired --hours=24')->daily();

// Metered overage for last month, billed once per agency (idempotent): running every day
// means a missed run is made up the next day.
Schedule::command('billing:usage')->dailyAt('03:00')->timezone('UTC')->withoutOverlapping()->onOneServer();

// The database cache store keeps expired entries until they are read again; the pop-up view
// dedupe writes many that never are.
Schedule::command('cache:prune-database')->hourly()->withoutOverlapping()->onOneServer();
