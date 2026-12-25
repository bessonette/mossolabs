<?php

use App\Models\FormSubmission;
use App\Models\GoalUpdate;
use Illuminate\Support\Facades\Schedule;

// Sanctum only checks expiry at auth time; this deletes the rows.
Schedule::command('sanctum:prune-expired --hours=24')->daily();

// Metered overage for last month, billed once per agency (idempotent): running every day
// means a missed run is made up the next day.
Schedule::command('billing:usage')->dailyAt('03:00')->timezone('UTC')->withoutOverlapping()->onOneServer();

// The database cache store keeps expired entries until they are read again; the pop-up view
// dedupe writes many that never are.
Schedule::command('cache:prune-database')->hourly()->withoutOverlapping()->onOneServer();

// Sign-ups from pop-up forms are kept 12 months (config/forms.php), then deleted; so are goal changes.
Schedule::command('model:prune', ['--model' => [FormSubmission::class, GoalUpdate::class]])->daily()->withoutOverlapping()->onOneServer();

// Uploaded fonts get a WOFF2 copy on the queue as they are uploaded; this makes one for any
// without (uploaded before copies existed, or a conversion that failed: tried again daily).
Schedule::command('fonts:web')->dailyAt('04:00')->timezone('UTC')->withoutOverlapping()->onOneServer();
