<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * One pop-up's day (UTC) on the client's site. Written only by PopupStats::record.
 *
 * @property int $id
 * @property int $popup_id
 * @property int $workspace_id
 * @property Carbon $day
 * @property int $views
 * @property int $clicks
 * @property int $closes
 * @property int $submits sign-ups through its form (FormIntake)
 */
class PopupStat extends Model
{
    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return ['views' => 'integer', 'clicks' => 'integer', 'closes' => 'integer', 'submits' => 'integer'];
    }

    /** Stored as a plain `Y-m-d` (as the upsert writes it), so ranges compare the same on SQLite and Postgres. */
    protected function day(): Attribute
    {
        return Attribute::make(
            get: fn (string $value) => Carbon::parse($value)->startOfDay(),
            set: fn (mixed $value) => Carbon::parse($value)->toDateString(),
        );
    }

    /** @return BelongsTo<Popup, $this> */
    public function popup(): BelongsTo
    {
        return $this->belongsTo(Popup::class);
    }
}
