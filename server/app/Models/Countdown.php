<?php

namespace App\Models;

use App\Enums\CountdownAfter;
use App\Enums\CountdownMode;
use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\CountdownFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Spatie\Activitylog\Support\LogOptions;

/**
 * A countdown a workspace's pop-ups show (the `Countdown` element), to a deadline or for a
 * length of time from each visitor's first view. Its look is the element's, in the pop-up; this
 * is when it ends and what happens then, sent to the embed as it is now, so changing it changes
 * every live pop-up that shows it without a publish (which is why, while one is live, that
 * needs a manager: CountdownController).
 *
 * @property int $id
 * @property int $workspace_id
 * @property string $name
 * @property CountdownMode $mode
 * @property Carbon|null $ends_at
 * @property string $timezone
 * @property int|null $duration
 * @property CountdownAfter $after
 * @property string|null $ended_text
 */
#[Fillable(['name', 'mode', 'ends_at', 'timezone', 'duration', 'after', 'ended_text'])]
class Countdown extends Model
{
    /** @use HasFactory<CountdownFactory> */
    use BelongsToWorkspace, HasFactory;

    /**
     * The pop-ups that use it (LiveElements::usage), set by the controller for the resource; never saved.
     *
     * @var list<array{id: int, name: string, live: bool}>
     */
    public array $usedBy = [];

    /** What a live pop-up shows: changing any of it while one is live is a manager's. */
    public const TIMING = ['mode', 'ends_at', 'duration', 'after', 'ended_text'];

    protected $attributes = ['timezone' => 'UTC'];

    public function hasEnded(): bool
    {
        return $this->mode === CountdownMode::Deadline && $this->ends_at !== null && $this->ends_at->isPast();
    }

    /** Its name and its timing are logged: a deadline moved on a live pop-up is worth knowing. */
    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['name', ...self::TIMING])->logOnlyDirty()->dontLogEmptyChanges();
    }

    protected function casts(): array
    {
        return [
            'mode' => CountdownMode::class,
            'after' => CountdownAfter::class,
            'ends_at' => 'datetime',
            'duration' => 'integer',
        ];
    }
}
