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
 * is towards `target`. Set by hand; anyone who builds in the workspace updates it, and live
 * pop-ups show the new numbers without a publish.
 *
 * @property int $id
 * @property int $workspace_id
 * @property string $name
 * @property int $current
 * @property int $target
 * @property GoalFormat $format
 * @property string|null $currency
 */
#[Fillable(['name', 'current', 'target', 'format', 'currency'])]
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

    protected function casts(): array
    {
        return ['format' => GoalFormat::class, 'current' => 'integer', 'target' => 'integer'];
    }
}
