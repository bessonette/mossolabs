<?php

namespace App\Billing;

use App\Models\Agency;

/** The few billing facts every member's client needs: for banners and to know what is off. */
class BillingSummary
{
    /**
     * @return array{status: string, plan: ?string, plan_name: ?string, can_write: bool, ends_at: ?string}
     */
    public static function for(Agency $agency): array
    {
        $e = $agency->entitlements();

        return [
            'status' => $e->status->value,
            'plan' => $e->plan,
            'plan_name' => $e->planName(),
            'can_write' => $e->canWrite(),
            'ends_at' => $e->endsAt?->toJSON(),
        ];
    }
}
