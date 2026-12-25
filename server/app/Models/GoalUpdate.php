<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\MassPrunable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * One change to a goal's numbers made through a GoalLink (`goal_link_id`, `link_name`), or a
 * restore made in the app (`user_id`): what they were and what they became, so the agency can
 * see who changed what and put a wrong number back. Nothing about the visitor is kept. Kept a
 * year (`model:prune`).
 *
 * @property int $id
 * @property int $goal_id
 * @property int|null $goal_link_id
 * @property string|null $link_name
 * @property int|null $user_id
 * @property int $current_before
 * @property int $current_after
 * @property int|null $supporters_before
 * @property int|null $supporters_after
 * @property Carbon $created_at
 */
class GoalUpdate extends Model
{
    use MassPrunable;

    public const UPDATED_AT = null;

    protected $guarded = [];

    /** @return Builder<self> */
    public function prunable(): Builder
    {
        return static::where('created_at', '<', now()->subYear());
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    protected function casts(): array
    {
        return [
            'current_before' => 'integer', 'current_after' => 'integer',
            'supporters_before' => 'integer', 'supporters_after' => 'integer',
            'created_at' => 'datetime',
        ];
    }
}
