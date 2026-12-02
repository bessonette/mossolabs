<?php

namespace Tests\Concerns;

use App\Billing\BillingGateway;
use App\Models\Agency;
use Laravel\Cashier\Subscription;

/** Billing without Stripe: price ids in config, a gateway that returns URLs, subscriptions as rows. */
trait FakesBilling
{
    protected function fakeBilling(): void
    {
        foreach (['solo', 'studio', 'agency'] as $plan) {
            foreach (['month', 'year'] as $interval) {
                config(["billing.plans.$plan.prices.$interval.id" => "price_{$plan}_{$interval}"]);
            }
        }

        $this->app->bind(BillingGateway::class, fn () => new class implements BillingGateway
        {
            public function checkoutUrl(Agency $agency, string $priceId, string $successUrl, string $cancelUrl): string
            {
                return "https://checkout.stripe.test/$priceId?success=".urlencode($successUrl);
            }

            public function portalUrl(Agency $agency, string $returnUrl): string
            {
                return 'https://portal.stripe.test/'.$agency->stripe_id;
            }
        });
    }

    /** The row Cashier's webhook would have written. */
    protected function subscribe(Agency $agency, string $plan = 'studio', string $interval = 'month', array $attributes = []): Subscription
    {
        $agency->forceFill(['stripe_id' => $agency->stripe_id ?? 'cus_'.$agency->id])->save();

        return $agency->subscriptions()->create($attributes + [
            'type' => 'default',
            'stripe_id' => 'sub_'.uniqid(),
            'stripe_status' => 'active',
            'stripe_price' => "price_{$plan}_{$interval}",
            'quantity' => 1,
        ]);
    }
}
