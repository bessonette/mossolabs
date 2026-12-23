<?php

namespace App\Http\Resources;

use App\Enums\DeliverableFlag;
use App\Enums\DeliverableKind;
use App\Enums\DeliverableStatus;
use App\Enums\ProjectStatus;
use App\Models\Deliverable;
use App\Models\Project;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A project in a list: the two counts and each deliverable's state, without the brief or
 * the tasks. Load `workspace`, `owner`, `tasks`, `deliverables`.
 *
 * @mixin Project
 */
class ProjectSummaryResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   code: ?string,
     *   status: ProjectStatus,
     *   due_on: ?string,
     *   owner: array{id: int, name: string}|null,
     *   workspace: array{slug: string, name: string},
     *   progress: array{deliverables: int, deliverables_done: int, tasks: int, tasks_done: int},
     *   deliverables: array<array{id: int, name: string, kind: DeliverableKind, status: DeliverableStatus, due_on: ?string, flags: list<DeliverableFlag>}>,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        $tasks = $this->tasks->groupBy('deliverable_id');

        return [
            'id' => $this->id,
            'name' => $this->name,
            'code' => $this->code,
            'status' => $this->status->value,
            'due_on' => $this->due_on?->toDateString(),
            'owner' => $this->owner?->only(['id', 'name']),
            'workspace' => $this->workspace->only(['slug', 'name']),
            'progress' => $this->progress(),
            'deliverables' => $this->deliverables->map(fn (Deliverable $d) => [
                'id' => $d->id,
                'name' => $d->name,
                'kind' => $d->kind->value,
                'status' => $d->status->value,
                'due_on' => $d->due_on?->toDateString(),
                'flags' => array_map(fn (DeliverableFlag $flag) => $flag->value, $d->flags($tasks->get($d->id, collect()))),
            ])->all(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}
