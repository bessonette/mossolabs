<?php

namespace App\Billing;

use App\Models\Agency;

/**
 * Everything we ask of Stripe: the two places a person is sent, and the overage invoice.
 * An interface so tests never call Stripe (bind a fake); StripeGateway is the real one.
 */
interface BillingGateway
{
    /** URL of a Stripe Checkout page that starts a subscription to $priceId. */
    public function checkoutUrl(Agency $agency, string $priceId, string $successUrl, string $cancelUrl): string;

    /** URL of Stripe's customer portal: card, invoices, change or cancel the plan. */
    public function portalUrl(Agency $agency, string $returnUrl): string;

    /**
     * Invoices $quantity of $priceId (metered overage) on its own invoice, which Stripe
     * finalizes and collects from the card on file, retrying as it does for the plan.
     * Returns the Stripe invoice id.
     *
     * @param  array<string, string>  $metadata
     */
    public function invoiceUsage(Agency $agency, string $priceId, int $quantity, string $description, array $metadata): string;
}
