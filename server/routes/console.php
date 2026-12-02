<?php

use Illuminate\Support\Facades\Schedule;

// Sanctum only checks expiry at auth time; this deletes the rows.
Schedule::command('sanctum:prune-expired --hours=24')->daily();
