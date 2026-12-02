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

    'plans' => [
        'solo' => [
            'name' => 'Solo',
            'summary' => 'One person, up to 3 client workspaces.',
            'limits' => ['workspaces' => 3, 'members' => 1],
            'prices' => ['month' => $price('solo', 'month', 1900), 'year' => $price('solo', 'year', 19000)],
        ],
        'studio' => [
            'name' => 'Studio',
            'summary' => 'Your whole team, up to 10 client workspaces.',
            'limits' => ['workspaces' => 10, 'members' => null],
            'prices' => ['month' => $price('studio', 'month', 5900), 'year' => $price('studio', 'year', 59000)],
        ],
        'agency' => [
            'name' => 'Agency',
            'summary' => 'Your whole team, up to 25 client workspaces.',
            'limits' => ['workspaces' => 25, 'members' => null],
            'prices' => ['month' => $price('agency', 'month', 14900), 'year' => $price('agency', 'year', 149000)],
        ],
        'scale' => [
            'name' => 'Scale',
            'summary' => 'Unlimited workspaces, on terms agreed with us.',
            'limits' => ['workspaces' => null, 'members' => null],
            'prices' => [],
        ],
    ],
];
