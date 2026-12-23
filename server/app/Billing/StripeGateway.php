<?php

namespace App\Billing;

use App\Models\Agency;
use Laravel\Cashier\Cashier;
use Throwable;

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

    public function invoiceUsage(Agency $agency, string $priceId, int $quantity, string $description, array $metadata): string
    {
        // The item goes onto a draft of its own, never left pending: a pending item would be
        // swept into the next subscription invoice if anything here failed, and charged twice
        // once staff released the month again. The draft only holds what we add to it.
        $invoice = $agency->createInvoice([
            'pending_invoice_items_behavior' => 'exclude',
            'auto_advance' => false,
            'collection_method' => 'charge_automatically',
            'description' => $description,
            'metadata' => $metadata,
        ]);

        try {
            $agency->tabPrice($priceId, $quantity, ['invoice' => $invoice->id, 'description' => $description, 'metadata' => $metadata]);
        } catch (Throwable $e) {
            try {
                Cashier::stripe()->invoices->delete($invoice->id);
            } catch (Throwable) {
                // An empty draft that never advances: harmless, and staff see the error.
            }
            throw $e;
        }

        // Not paid here (Cashier's invoice() would charge now and throw on a declined card):
        // auto_advance lets Stripe finalize it within the hour and collect it like any invoice.
        Cashier::stripe()->invoices->update($invoice->id, ['auto_advance' => true]);

        return $invoice->id;
    }
}
