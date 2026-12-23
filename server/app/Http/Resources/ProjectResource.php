<?php

namespace App\Http\Resources;

use App\Enums\ProjectStatus;
use App\Models\Deliverable;
use App\Models\Project;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A whole project: its brief, its deliverables with their tasks, and `tasks`, the ones that
 * belong to the project alone. `progress` counts deliverables signed off and tasks done,
 * apart. Load with Project::loadForResource().
 *
 * @mixin Project
 */
class ProjectResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   code: ?string,
     *   brief: ?string,
     *   status: ProjectStatus,
     *   due_on: ?string,
     *   stage_dates: array{copy: ?string, design: ?string, build: ?string, review: ?string},
     *   owner: array{id: int, name: string}|null,
     *   workspace: array{slug: string, name: string},
     *   progress: array{deliverables: int, deliverables_done: int, tasks: int, tasks_done: int},
     *   deliverables: array<DeliverableResource>,
     *   tasks: array<TaskResource>,
     *   created_at: string,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        $tasks = $this->tasks->groupBy(fn ($task) => $task->deliverable_id ?? 0);

        return [
            'id' => $this->id,
            'name' => $this->name,
            'code' => $this->code,
            'brief' => $this->brief,
            'status' => $this->status->value,
            'due_on' => $this->due_on?->toDateString(),
            'stage_dates' => ['copy' => null, 'design' => null, 'build' => null, 'review' => null, ...$this->stage_dates],
            'owner' => $this->owner?->only(['id', 'name']),
            'workspace' => $this->workspace->only(['slug', 'name']),
            'progress' => $this->progress(),
            'deliverables' => $this->deliverables
                ->map(fn (Deliverable $d) => (new DeliverableResource($d->setRelation('tasks', $tasks->get($d->id, collect()))))->resolve($request))
                ->all(),
            'tasks' => TaskResource::collection($tasks->get(0, collect()))->resolve($request),
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}
