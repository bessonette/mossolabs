<?php

namespace Tests\Concerns;

use App\Billing\BillingGateway;
use App\Models\Agency;
use Laravel\Cashier\Subscription;

/** Billing without Stripe: price ids in config, a gateway that returns URLs, subscriptions as rows. */
trait FakesBilling
{
    /** Overage invoices the fake gateway was asked for: [agency id, price, quantity, description, metadata]. */
    protected array $usageInvoices = [];

    /** Set to make the fake gateway's invoiceUsage throw. */
    protected ?\Throwable $usageInvoiceFails = null;

    protected function fakeBilling(): void
    {
        config(['billing.meters.views.price.id' => 'price_views_overage']);

        foreach (['solo', 'studio', 'agency'] as $plan) {
            foreach (['month', 'year'] as $interval) {
                config(["billing.plans.$plan.prices.$interval.id" => "price_{$plan}_{$interval}"]);
            }
        }

        $test = $this;
        $this->app->bind(BillingGateway::class, fn () => new class($test) implements BillingGateway
        {
            public function __construct(private readonly object $test) {}

            public function checkoutUrl(Agency $agency, string $priceId, string $successUrl, string $cancelUrl): string
            {
                return "https://checkout.stripe.test/$priceId?success=".urlencode($successUrl);
            }

            public function portalUrl(Agency $agency, string $returnUrl): string
            {
                return 'https://portal.stripe.test/'.$agency->stripe_id;
            }

            public function invoiceUsage(Agency $agency, string $priceId, int $quantity, string $description, array $metadata): string
            {
                return $this->test->recordUsageInvoice($agency, $priceId, $quantity, $description, $metadata);
            }
        });
    }

    /** Called by the fake gateway. */
    public function recordUsageInvoice(Agency $agency, string $priceId, int $quantity, string $description, array $metadata): string
    {
        if ($this->usageInvoiceFails) {
            throw $this->usageInvoiceFails;
        }
        $this->usageInvoices[] = [$agency->id, $priceId, $quantity, $description, $metadata];

        return 'in_test_'.count($this->usageInvoices);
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
