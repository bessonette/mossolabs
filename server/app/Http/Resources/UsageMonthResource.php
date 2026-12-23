<?php

namespace App\Http\Resources;

use App\Enums\UsageMonthStatus;
use App\Models\UsageInvoice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A month over the allowance, for the agency's owners. Staff's notes, who decided and the
 * held/failed difference are staff's own (UsageInvoiceResource) and never sent here.
 *
 * @mixin UsageInvoice
 */
class UsageMonthResource extends JsonResource
{
    /**
     * `used` is what was billable that month; `amount` is in cents at the configured price.
     *
     * @scramble-return array{
     *   id: int,
     *   meter: string,
     *   period: string,
     *   used: int,
     *   included: int,
     *   overage: int,
     *   units: int,
     *   amount: int,
     *   currency: string,
     *   status: UsageMonthStatus,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'meter' => $this->meter,
            'period' => $this->period,
            'used' => $this->used,
            'included' => $this->included,
            'overage' => $this->overage,
            'units' => $this->units,
            'amount' => $this->amount,
            'currency' => $this->currency,
            'status' => UsageMonthStatus::of($this->status),
        ];
    }
}
