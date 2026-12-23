<?php

namespace App\Enums;

/** A month over the allowance as its owner sees it: staff's held and failed are both "review". */
enum UsageMonthStatus: string
{
    /** Staff are looking at it before anything is charged. */
    case Review = 'review';

    case Invoiced = 'invoiced';

    /** Not charged. */
    case Waived = 'waived';

    public static function of(UsageInvoiceStatus $status): self
    {
        return match ($status) {
            UsageInvoiceStatus::Held, UsageInvoiceStatus::Failed => self::Review,
            UsageInvoiceStatus::Invoiced => self::Invoiced,
            UsageInvoiceStatus::Waived => self::Waived,
        };
    }
}
