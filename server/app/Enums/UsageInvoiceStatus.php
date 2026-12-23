<?php

namespace App\Enums;

/** What happened to a month's metered overage. */
enum UsageInvoiceStatus: string
{
    /** Over the review limit (config billing.review_multiple): waits for staff to release or waive it. */
    case Held = 'held';

    /** Sent to Stripe as an invoice, which Stripe finalizes and collects. */
    case Invoiced = 'invoiced';

    /** Not charged: a staff grant (comped), or staff waived it. */
    case Waived = 'waived';

    /** Stripe refused or did not answer. Staff check Stripe, then release it again or waive it. */
    case Failed = 'failed';
}
