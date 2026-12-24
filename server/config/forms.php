<?php

/*
 * Sign-up forms in pop-ups (POST /e/{key}/forms/{popup}). The plan's `submissions` limit
 * (config/billing.php) is how many a month an agency sees; these are the guards against
 * abuse, far above anything a real campaign sends.
 */
return [
    // A form token (fetched when the pop-up shows) must be this old to be accepted, and is
    // refused after `token_ttl`. Each is good for one sign-up.
    'token_min_age' => 2,
    'token_ttl' => 3600,

    // Sign-ups kept, whatever the plan: past these the form answers "try again later".
    'daily_ceiling_per_popup' => 5_000,
    // An agency's month, as a multiple of its plan's limit (and for an unlimited plan).
    'monthly_ceiling_multiple' => 10,
    'monthly_ceiling_unlimited' => 1_000_000,

    // Deleted automatically after this many months (model:prune, daily).
    'retention_months' => 12,

    // What one form may hold and one answer may be.
    'max_fields' => 10,
    'max_text' => 500,
    'max_options' => 30,

    // Cloudflare Turnstile, when a client turns it on with its own widget's keys (Settings).
    // Where its answers are checked; the e2e stack points this at a stand-in.
    'turnstile_url' => env('TURNSTILE_URL', 'https://challenges.cloudflare.com/turnstile/v0/siteverify'),
];
