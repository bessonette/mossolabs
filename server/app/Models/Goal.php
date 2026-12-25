<?php

namespace App\Models;

use App\Enums\GoalFormat;
use App\Models\Concerns\BelongsToWorkspace;
use App\Services\Goals\GoalImage;
use Database\Factories\GoalFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * A goal a workspace's pop-ups show as a thermometer (the `Goal` element): how far `current`
 * is from `start` towards `target`, then towards each `stretch` target in turn once passed, with
 * `milestones` marked along the way and a count of `supporters`. Set by hand; anyone who builds in
 * the workspace updates it, and live pop-ups show the new numbers without a publish.
 *
 * A goal also goes in emails, as a PNG drawn at each open (GoalImage), so it shows the numbers
 * as they are then: MJML names it by `slug` (`goal:slug`, fixed once made), the image is at
 * /g/{public_id}.png, and `image` is its look (only what differs from IMAGE_DEFAULTS).
 *
 * @property int $id
 * @property int $workspace_id
 * @property string $name
 * @property int $current
 * @property int $target
 * @property GoalFormat $format
 * @property string|null $currency
 * @property int $start
 * @property int|null $supporters
 * @property list<array{amount: int, label: string}>|null $milestones
 * @property list<int>|null $stretch
 * @property string $slug
 * @property string $public_id
 * @property array<string, mixed>|null $image
 */
#[Fillable(['name', 'slug', 'current', 'target', 'format', 'currency', 'start', 'supporters', 'milestones', 'stretch', 'image'])]
class Goal extends Model
{
    /** @use HasFactory<GoalFactory> */
    use BelongsToWorkspace, HasFactory;

    /**
     * The pop-ups that use it (LiveElements::usage), set by the controller for the resource; never saved.
     *
     * @var list<array{id: int, name: string, live: bool}>
     */
    public array $usedBy = [];

    protected $attributes = ['start' => 0];

    /** The most milestones and stretch targets a goal takes. */
    public const MAX_MILESTONES = 10;

    public const MAX_STRETCH = 5;

    /** The email image's look, live in every sent email at once. */
    public const LOOK = ['image'];

    /** How its email image looks when nothing is set (`image` holds only what differs). */
    public const IMAGE_DEFAULTS = [
        // The width the email shows it at; drawn at twice that.
        'width' => 480,
        'shape' => 'bar',
        'font' => 'sans',
        'background' => '#FFFFFF',
        'fill' => '#16171A',
        'track' => '#E8E8E4',
        'color' => '#16171A',
        'label_color' => '#6B6F76',
        // The tokens of the pop-up's Goal element ({current}, {target}, {percent}, {left}, {supporters});
        // '' draws no line. The second line is not drawn while the goal counts no supporters.
        'text' => '{current} raised of {target}',
        'supporters_text' => '',
        'milestones' => false,
        // The bar's (and a thermometer's tube's) thickness and corners, as the email shows them.
        'height' => 14,
        'radius' => 7,
        'segments' => 10,
        // A thermometer's height and a ring's width.
        'length' => 200,
        'size' => 120,
    ];

    public const SHAPES = ['bar', 'segments', 'thermometer', 'ring'];

    /**
     * A full look: $image's keys over the defaults.
     *
     * @param  array<string, mixed>|null  $image
     * @return array{width: int, shape: string, font: string, background: string, fill: string, track: string, color: string, label_color: string, text: string, supporters_text: string, milestones: bool, height: int, radius: int, segments: int, length: int, size: int}
     */
    public static function imageLook(?array $image): array
    {
        return array_replace(self::IMAGE_DEFAULTS, array_intersect_key($image ?? [], self::IMAGE_DEFAULTS));
    }

    protected static function booted(): void
    {
        static::creating(function (Goal $goal) {
            $goal->slug ??= self::uniqueSlug($goal->workspace_id, $goal->name);
            $goal->public_id ??= Str::lower(Str::random(24));
        });
        // A save (its numbers or its look) or a delete clears the email image's kept drawing.
        static::updated(fn (Goal $goal) => GoalImage::forget($goal, $goal->getRawOriginal()));
        static::deleted(fn (Goal $goal) => GoalImage::forget($goal, $goal->getAttributes()));
    }

    public static function uniqueSlug(int $workspaceId, string $name): string
    {
        // Cut to 80, without a hyphen left at the end (a slug cannot end in one).
        $base = rtrim(Str::limit(Str::slug($name) ?: 'goal', 80, ''), '-');
        $slug = $base;
        for ($i = 2; self::where('workspace_id', $workspaceId)->where('slug', $slug)->exists(); $i++) {
            $slug = "{$base}-{$i}";
        }

        return $slug;
    }

    /** @return HasMany<GoalLink, $this> */
    public function links(): HasMany
    {
        return $this->hasMany(GoalLink::class);
    }

    /** @return HasMany<GoalUpdate, $this> */
    public function updates(): HasMany
    {
        return $this->hasMany(GoalUpdate::class);
    }

    /** @return HasMany<GoalStat, $this> */
    public function stats(): HasMany
    {
        return $this->hasMany(GoalStat::class);
    }

    protected function casts(): array
    {
        return [
            'format' => GoalFormat::class,
            'current' => 'integer',
            'target' => 'integer',
            'start' => 'integer',
            'supporters' => 'integer',
            'milestones' => 'array',
            'stretch' => 'array',
            'image' => 'array',
        ];
    }
}
