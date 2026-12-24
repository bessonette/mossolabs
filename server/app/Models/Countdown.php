<?php

namespace App\Models;

use App\Enums\CountdownAfter;
use App\Enums\CountdownMode;
use App\Models\Concerns\BelongsToWorkspace;
use App\Services\Countdowns\CountdownGif;
use Database\Factories\CountdownFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Spatie\Activitylog\Support\LogOptions;

/**
 * A countdown a workspace's pop-ups show (the `Countdown` element), to a deadline or for a
 * length of time from each visitor's first view. In a pop-up its look is the element's; this
 * is when it ends and what happens then, sent to the embed as it is now, so changing it changes
 * every live pop-up that shows it without a publish (which is why, while one is live, that
 * needs a manager: CountdownController).
 *
 * A countdown to a deadline also goes in emails, as an animated GIF drawn at each open
 * (CountdownGif): MJML names it by `slug` (`countdown:slug`, fixed once made), the image is at
 * /c/{public_id}.gif, and `gif` is its look (only what differs from GIF_DEFAULTS).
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
 * @property string $slug
 * @property string $public_id
 * @property array<string, mixed>|null $gif
 */
#[Fillable(['name', 'slug', 'mode', 'ends_at', 'timezone', 'duration', 'after', 'ended_text', 'gif'])]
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

    /** What a live pop-up or a sent email shows: changing any of it while one is live is a manager's. */
    public const TIMING = ['mode', 'ends_at', 'duration', 'after', 'ended_text'];

    /** The email image's look, live in every sent email at once. */
    public const LOOK = ['gif'];

    protected $attributes = ['timezone' => 'UTC'];

    /** How its email image looks when nothing is set (`gif` holds only what differs). */
    public const GIF_DEFAULTS = [
        'width' => 480,
        'font' => 'sans',
        'units' => 'dhms',
        'background' => '#FFFFFF',
        'color' => '#16171A',
        'label_color' => '#6B6F76',
        'labels' => ['d' => 'Days', 'h' => 'Hours', 'm' => 'Minutes', 's' => 'Seconds'],
        // The numbers on the background (`plain`), in a tile a unit (`units`) or a tile a digit
        // (`digits`); the tiles' colour, darker lower half (`split`), corners, border and shadow.
        'layout' => 'plain',
        'tile' => '#F1F1EE',
        'split' => false,
        'radius' => 0,
        'border' => null,
        'shadow' => false,
        'separator' => 'colon',
        // Space between units and between a unit's tiles, in pixels as the email shows it;
        // `gap` null is the space the numbers' size gives.
        'gap' => null,
        'digit_gap' => 4,
    ];

    /**
     * A full look: $gif's keys over the defaults. `labels` null means no labels.
     *
     * @param  array<string, mixed>|null  $gif
     * @return array{width: int, font: string, units: string, background: string, color: string, label_color: string, labels: array{d: string, h: string, m: string, s: string}|null, layout: string, tile: string, split: bool, radius: int, border: string|null, shadow: bool, separator: string, gap: int|null, digit_gap: int}
     */
    public static function gifLook(?array $gif): array
    {
        $look = array_replace(self::GIF_DEFAULTS, array_intersect_key($gif ?? [], self::GIF_DEFAULTS));
        if ($look['labels'] !== null) {
            $look['labels'] = array_replace(self::GIF_DEFAULTS['labels'], array_intersect_key((array) $look['labels'], self::GIF_DEFAULTS['labels']));
        }

        return $look;
    }

    protected static function booted(): void
    {
        static::creating(function (Countdown $countdown) {
            $countdown->slug ??= self::uniqueSlug($countdown->workspace_id, $countdown->name);
            $countdown->public_id ??= Str::lower(Str::random(24));
        });
        // A save or a delete clears the email image's kept drawing (the next open draws afresh).
        static::updated(fn (Countdown $countdown) => CountdownGif::forget($countdown, $countdown->getRawOriginal()));
        static::deleted(fn (Countdown $countdown) => CountdownGif::forget($countdown, $countdown->getAttributes()));
    }

    public static function uniqueSlug(int $workspaceId, string $name): string
    {
        // Cut to 80, without a hyphen left at the end (a slug cannot end in one).
        $base = rtrim(Str::limit(Str::slug($name) ?: 'countdown', 80, ''), '-');
        $slug = $base;
        for ($i = 2; self::where('workspace_id', $workspaceId)->where('slug', $slug)->exists(); $i++) {
            $slug = "{$base}-{$i}";
        }

        return $slug;
    }

    /** @return HasMany<CountdownStat, $this> */
    public function stats(): HasMany
    {
        return $this->hasMany(CountdownStat::class);
    }

    public function hasEnded(): bool
    {
        return $this->mode === CountdownMode::Deadline && $this->ends_at !== null && $this->ends_at->isPast();
    }

    /** Its name, timing and look are logged: a deadline moved on a live pop-up is worth knowing. */
    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['name', ...self::TIMING, ...self::LOOK])->logOnlyDirty()->dontLogEmptyChanges();
    }

    protected function casts(): array
    {
        return [
            'mode' => CountdownMode::class,
            'after' => CountdownAfter::class,
            'ends_at' => 'datetime',
            'duration' => 'integer',
            'gif' => 'array',
        ];
    }
}
