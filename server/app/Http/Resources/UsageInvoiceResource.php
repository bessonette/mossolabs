<?php

namespace App\Http\Resources;

use App\Enums\UsageInvoiceStatus;
use App\Models\UsageInvoice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin UsageInvoice */
class UsageInvoiceResource extends JsonResource
{
    /**
     * `agency` only on staff lists. `amount` is in cents at the configured price.
     *
     * @scramble-return array{
     *   id: int,
     *   meter: string,
     *   period: string,
     *   plan: ?string,
     *   used: int,
     *   included: int,
     *   overage: int,
     *   units: int,
     *   amount: int,
     *   currency: string,
     *   status: UsageInvoiceStatus,
     *   note: ?string,
     *   stripe_invoice_id: ?string,
     *   decided_by: array{id: int, name: string}|null,
     *   decided_at: ?string,
     *   agency?: array{id: int, name: string, slug: string},
     *   created_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'meter' => $this->meter,
            'period' => $this->period,
            'plan' => $this->plan,
            'used' => $this->used,
            'included' => $this->included,
            'overage' => $this->overage,
            'units' => $this->units,
            'amount' => $this->amount,
            'currency' => $this->currency,
            'status' => $this->status,
            'note' => $this->note,
            'stripe_invoice_id' => $this->stripe_invoice_id,
            'decided_by' => $this->decider ? ['id' => $this->decider->id, 'name' => $this->decider->name] : null,
            'decided_at' => $this->decided_at?->toJSON(),
            'agency' => $this->whenLoaded('agency', fn () => ['id' => $this->agency->id, 'name' => $this->agency->name, 'slug' => $this->agency->slug]),
            'created_at' => $this->created_at?->toJSON(),
        ];
    }
}
