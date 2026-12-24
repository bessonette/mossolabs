<?php

/*
 * What is sold, and what each plan allows. Stripe holds only the subscription (one price
 * id per plan and interval); limits live here, so changing one never touches Stripe.
 * App code asks App\Billing\Entitlements, never a plan name.
 *
 * A limit of null is unlimited. Amounts are in cents and are for display: Stripe's price is
 * what is charged, keep them in step. A plan with no prices cannot be bought, only granted
 * by staff (Scale, custom deals).
 *
 * Later tools arrive as add-ons: more keys under a plan's `features` / `limits`, more prices
 * on the same subscription. Run-time tools (sending, countdowns) are metered and never part
 * of a trial.
 */

$price = fn (string $plan, string $interval, int $amount) => [
    'amount' => $amount,
    'id' => env('STRIPE_PRICE_'.strtoupper($plan).'_'.strtoupper($interval)),
];

return [
    'currency' => 'usd',

    // A new agency gets this long on `trial_plan`, with no card. Then it picks a plan or
    // goes read-only.
    'trial_days' => 14,
    'trial_plan' => 'studio',

    /*
     * Metered use, counted per calendar month (UTC). A plan's `limits` hold what a month
     * includes; past that, each started `per` costs `price` (Stripe's price is what is
     * charged). Billed in arrears after the month ends (`billing:usage`), never cut off
     * mid-campaign, nothing on the trial. A month over `review_multiple` x its allowance is
     * held for staff before it is invoiced (views come from visitors' browsers: see
     * PopupStats).
     *
     * Decided 2026-12-24: 25k / 100k / 500k views a month (Solo / Studio / Agency), $1 per
     * started 1,000 over. The Stripe price (STRIPE_PRICE_VIEWS_OVERAGE: $1 a unit, a unit
     * being 1,000 views) must match `amount`.
     */
    'meters' => [
        'views' => [
            'name' => 'Views',
            'per' => 1000,
            'price' => ['amount' => 100, 'id' => env('STRIPE_PRICE_VIEWS_OVERAGE')],
        ],
    ],
    'review_multiple' => 3,

    /*
     * Limits (`limits` below): `workspaces` and `members` are checked where they are added;
     * `views` is metered (above); `submissions` is the form sign-ups a month (UTC) the agency
     * can see and export. Sign-ups past it are kept, never refused, and shown once the plan
     * covers them (FormSubmission::scopeVisible). Decided 2026-12-24: 1k / 5k / 25k.
     */

    'plans' => [
        'solo' => [
            'name' => 'Solo',
            'summary' => 'One person, up to 3 clients.',
            'limits' => ['workspaces' => 3, 'members' => 1, 'views' => 25_000, 'submissions' => 1_000],
            'prices' => ['month' => $price('solo', 'month', 1900), 'year' => $price('solo', 'year', 19000)],
        ],
        'studio' => [
            'name' => 'Studio',
            'summary' => 'Your whole team, up to 10 clients.',
            'limits' => ['workspaces' => 10, 'members' => null, 'views' => 100_000, 'submissions' => 5_000],
            'prices' => ['month' => $price('studio', 'month', 5900), 'year' => $price('studio', 'year', 59000)],
        ],
        'agency' => [
            'name' => 'Agency',
            'summary' => 'Your whole team, up to 25 clients.',
            'limits' => ['workspaces' => 25, 'members' => null, 'views' => 500_000, 'submissions' => 25_000],
            'prices' => ['month' => $price('agency', 'month', 14900), 'year' => $price('agency', 'year', 149000)],
        ],
        'scale' => [
            'name' => 'Scale',
            'summary' => 'Unlimited clients, on terms agreed with us.',
            'limits' => ['workspaces' => null, 'members' => null, 'views' => null, 'submissions' => null],
            'prices' => [],
        ],
    ],
];
