<?php

namespace App\Models;

use App\Enums\GoalFormat;
use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\GoalFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * A goal a workspace's pop-ups show as a thermometer (the `Goal` element): how far `current`
 * is from `start` towards `target`, then towards each `stretch` target in turn once passed, with
 * `milestones` marked along the way and a count of `supporters`. Set by hand; anyone who builds in
 * the workspace updates it, and live pop-ups show the new numbers without a publish.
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
 */
#[Fillable(['name', 'current', 'target', 'format', 'currency', 'start', 'supporters', 'milestones', 'stretch'])]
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
        ];
    }
}
