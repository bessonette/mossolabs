<?php

namespace App\Models;

use App\Enums\WorkStage;
use Database\Factories\TaskFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * A piece of work: for one deliverable, or for the project alone (`deliverable_id` null, a
 * kickoff call). Done is `done_at`, with who ticked it.
 *
 * @property int $id
 * @property int $project_id
 * @property int|null $deliverable_id
 * @property string $title
 * @property WorkStage|null $stage
 * @property Carbon|null $due_on
 * @property int|null $assignee_id
 * @property Carbon|null $done_at
 * @property int|null $done_by
 * @property int $position
 */
#[Fillable(['deliverable_id', 'title', 'stage', 'due_on', 'assignee_id', 'position'])]
class Task extends Model
{
    /** @use HasFactory<TaskFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['stage' => WorkStage::class, 'due_on' => 'date', 'done_at' => 'datetime'];
    }

    /** @return BelongsTo<Project, $this> */
    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    /** @return BelongsTo<Deliverable, $this> */
    public function deliverable(): BelongsTo
    {
        return $this->belongsTo(Deliverable::class);
    }

    /** @return BelongsTo<User, $this> */
    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    /** @return BelongsTo<User, $this> */
    public function doneBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'done_by');
    }

    public function markDone(bool $done, ?User $by): void
    {
        if ($done === ($this->done_at !== null)) {
            return;
        }
        $this->forceFill(['done_at' => $done ? now() : null, 'done_by' => $done ? $by?->id : null])->save();
    }
}
