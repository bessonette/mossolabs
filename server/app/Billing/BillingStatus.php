<?php

namespace App\Billing;

enum BillingStatus: string
{
    /** In the free trial. */
    case Trial = 'trial';
    /** A paid subscription in good standing (or cancelled and still inside the paid period). */
    case Active = 'active';
    /** On a plan granted by staff. */
    case Comped = 'comped';
    /** A payment failed and Stripe is retrying. Nothing is taken away yet. */
    case PastDue = 'past_due';
    /** No plan: the trial ended, or the subscription did. Read-only. */
    case Lapsed = 'lapsed';
}
