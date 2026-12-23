<?php

namespace App\Models;

use App\Enums\UsageInvoiceStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * A month's metered overage for one agency and meter (UsageBiller).
 *
 * @property int $id
 * @property int $agency_id
 * @property string $meter
 * @property string $period
 * @property ?string $plan
 * @property int $used
 * @property int $included
 * @property int $overage
 * @property int $units
 * @property int $amount
 * @property string $currency
 * @property UsageInvoiceStatus $status
 * @property ?string $stripe_invoice_id
 * @property ?string $note
 * @property ?int $decided_by
 * @property ?Carbon $decided_at
 */
class UsageInvoice extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'status' => UsageInvoiceStatus::class,
            'used' => 'integer', 'included' => 'integer', 'overage' => 'integer', 'units' => 'integer', 'amount' => 'integer',
            'decided_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Agency, $this> */
    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    /** @return BelongsTo<User, $this> */
    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }
}
