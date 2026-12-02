<?php

namespace App\Billing;

use App\Models\Agency;

/**
 * The two places a person is sent to Stripe. An interface so tests never call Stripe
 * (bind a fake); StripeGateway is the real one.
 */
interface BillingGateway
{
    /** URL of a Stripe Checkout page that starts a subscription to $priceId. */
    public function checkoutUrl(Agency $agency, string $priceId, string $successUrl, string $cancelUrl): string;

    /** URL of Stripe's customer portal: card, invoices, change or cancel the plan. */
    public function portalUrl(Agency $agency, string $returnUrl): string;
}
