<?php

namespace App\Billing;

use App\Models\Agency;

class StripeGateway implements BillingGateway
{
    public function checkoutUrl(Agency $agency, string $priceId, string $successUrl, string $cancelUrl): string
    {
        // Billed now for the first period: no Stripe-side trial (ours is before any card).
        return $agency->newSubscription('default', $priceId)
            ->allowPromotionCodes()
            ->checkout(['success_url' => $successUrl, 'cancel_url' => $cancelUrl])
            ->url;
    }

    public function portalUrl(Agency $agency, string $returnUrl): string
    {
        return $agency->billingPortalUrl($returnUrl);
    }
}
