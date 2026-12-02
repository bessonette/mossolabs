<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Something staff gave an agency outside Stripe: a plan and/or raised limits, with a note
 * saying why, until `ends_at` or until revoked. Read through App\Billing\Entitlements.
 *
 * @property int $id
 * @property int $agency_id
 * @property string|null $plan
 * @property array<string, int>|null $limits
 * @property string $note
 * @property Carbon|null $ends_at
 * @property Carbon|null $revoked_at
 */
#[Table('agency_grants')]
class Grant extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['limits' => 'array', 'ends_at' => 'datetime', 'revoked_at' => 'datetime'];
    }

    /** @return BelongsTo<Agency, $this> */
    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    /** @return BelongsTo<User, $this> */
    public function grantedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'granted_by');
    }

    /** @param Builder<Grant> $query */
    public function scopeActive(Builder $query): void
    {
        $query->whereNull('revoked_at')->where(fn ($q) => $q->whereNull('ends_at')->orWhere('ends_at', '>', now()));
    }

    public function isActive(): bool
    {
        return $this->revoked_at === null && ($this->ends_at === null || $this->ends_at->isFuture());
    }
}
