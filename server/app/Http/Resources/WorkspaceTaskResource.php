<?php

namespace App\Http\Resources;

use App\Enums\TaskStatus;
use App\Enums\WorkStage;
use App\Models\Task;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A task in a client's list of tasks: the task, and the project and deliverable it is for
 * (`deliverable` null: a task of the project alone). `blocked_by`: the unfinished tasks it waits on
 * (empty once it is done). Load `project.workspace`, `deliverable`, `assignee`, `doneBy` and `blockers`.
 *
 * @mixin Task
 */
class WorkspaceTaskResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   title: string,
     *   status: TaskStatus,
     *   stage: WorkStage|null,
     *   due_on: ?string,
     *   assignee: array{id: int, name: string}|null,
     *   done: bool,
     *   done_at: ?string,
     *   done_by: array{id: int, name: string}|null,
     *   workspace: array{slug: string, name: string},
     *   project: array{id: int, name: string, code: ?string},
     *   deliverable: array{id: int, name: string}|null,
     *   blocked_by: array<array{id: int, title: string}>,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'status' => $this->status,
            'stage' => $this->stage?->value,
            'due_on' => $this->due_on?->toDateString(),
            'assignee' => $this->assignee?->only(['id', 'name']),
            'done' => $this->done_at !== null,
            'done_at' => $this->done_at?->toJSON(),
            'done_by' => $this->doneBy?->only(['id', 'name']),
            'workspace' => $this->project->workspace->only(['slug', 'name']),
            'project' => $this->project->only(['id', 'name', 'code']),
            'deliverable' => $this->deliverable?->only(['id', 'name']),
            'blocked_by' => $this->openBlockers()->map(fn (Task $b) => $b->only(['id', 'title']))->all(),
        ];
    }
}
