<?php

namespace App\Models;

use App\Enums\TaskStatus;
use App\Enums\WorkStage;
use Database\Factories\TaskFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * A piece of work: for one deliverable, or for the project alone (`deliverable_id` null, a
 * kickoff call). `status` is its column on the task board (TaskStatus); done is also `done_at`, with
 * who finished it, and setStatus keeps the two in step. It may wait on other tasks of its project
 * (`blockers`): while one of those is open it is blocked, a flag and never a lock.
 *
 * @property int $id
 * @property int $project_id
 * @property int|null $deliverable_id
 * @property string $title
 * @property TaskStatus $status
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

    /** @var array<string, mixed> */
    protected $attributes = ['status' => 'todo'];

    protected function casts(): array
    {
        return ['status' => TaskStatus::class, 'stage' => WorkStage::class, 'due_on' => 'date', 'done_at' => 'datetime'];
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

    /**
     * The tasks this one waits on, all of its project (TaskDependencies::sync sets them).
     *
     * @return BelongsToMany<Task, $this>
     */
    public function blockers(): BelongsToMany
    {
        return $this->belongsToMany(Task::class, 'task_dependencies', 'task_id', 'depends_on_id');
    }

    /**
     * The tasks that wait on this one.
     *
     * @return BelongsToMany<Task, $this>
     */
    public function dependents(): BelongsToMany
    {
        return $this->belongsToMany(Task::class, 'task_dependencies', 'depends_on_id', 'task_id');
    }

    /**
     * What it still waits on: its unfinished blockers (none once it is done itself). Needs `blockers`.
     *
     * @return Collection<int, Task>
     */
    public function openBlockers(): Collection
    {
        return $this->done_at ? collect() : $this->blockers->whereNull('done_at')->sortBy('id')->values()->toBase();
    }

    /** Open and due before something it waits on is due: one of the two dates is wrong. Needs `blockers`. */
    public function dueBeforeBlocker(): bool
    {
        return $this->due_on !== null && $this->openBlockers()->contains(fn (Task $b) => $b->due_on !== null && $b->due_on->gt($this->due_on));
    }

    /** Moves it to a column; into Done records who and when, out of Done clears them. */
    public function setStatus(TaskStatus $status, ?User $by): void
    {
        if ($status === $this->status && ($status === TaskStatus::Done) === ($this->done_at !== null)) {
            return;
        }
        $done = $status === TaskStatus::Done;
        $this->forceFill([
            'status' => $status,
            'done_at' => $done ? ($this->done_at ?? now()) : null,
            'done_by' => $done ? ($this->done_at ? $this->done_by : $by?->id) : null,
        ])->save();
    }

    /**
     * The state a request sends (the API and the MCP tool): `status` moves it to that column; without
     * one, `done` (the older field, still accepted) finishes or reopens it.
     *
     * @param  array<string, mixed>  $data
     */
    public function applyState(array $data, ?User $by): void
    {
        if (isset($data['status'])) {
            $this->setStatus($data['status'] instanceof TaskStatus ? $data['status'] : TaskStatus::from($data['status']), $by);
        } elseif (array_key_exists('done', $data)) {
            $this->markDone((bool) $data['done'], $by);
        }
    }

    /** `done: true` finishes it; `false` reopens a done task (to To do) and leaves an open one where it is. */
    public function markDone(bool $done, ?User $by): void
    {
        if ($done) {
            $this->setStatus(TaskStatus::Done, $by);
        } elseif ($this->status === TaskStatus::Done || $this->done_at !== null) {
            $this->setStatus(TaskStatus::Todo, $by);
        }
    }
}
