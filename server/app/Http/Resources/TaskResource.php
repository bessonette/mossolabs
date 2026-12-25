<?php

namespace App\Http\Resources;

use App\Enums\TaskStatus;
use App\Enums\WorkStage;
use App\Models\Task;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A task. `deliverable_id` null: a task of the project alone. `waits_on`: the tasks of the project it
 * waits on; `blocked` while one of them is open (a flag, never a lock); `due_before_blocker` when it is
 * due before one of those is. Load TaskWriter::WITH (`assignee`, `doneBy`, `blockers`).
 *
 * @mixin Task
 */
class TaskResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   deliverable_id: ?int,
     *   title: string,
     *   status: TaskStatus,
     *   stage: WorkStage|null,
     *   due_on: ?string,
     *   assignee: array{id: int, name: string}|null,
     *   done: bool,
     *   done_at: ?string,
     *   done_by: array{id: int, name: string}|null,
     *   waits_on: list<int>,
     *   blocked: bool,
     *   due_before_blocker: bool,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'deliverable_id' => $this->deliverable_id,
            'title' => $this->title,
            'status' => $this->status,
            'stage' => $this->stage?->value,
            'due_on' => $this->due_on?->toDateString(),
            'assignee' => $this->assignee?->only(['id', 'name']),
            'done' => $this->done_at !== null,
            'done_at' => $this->done_at?->toJSON(),
            'done_by' => $this->doneBy?->only(['id', 'name']),
            'waits_on' => $this->blockers->pluck('id')->sort()->values()->all(),
            'blocked' => $this->openBlockers()->isNotEmpty(),
            'due_before_blocker' => $this->dueBeforeBlocker(),
        ];
    }
}
