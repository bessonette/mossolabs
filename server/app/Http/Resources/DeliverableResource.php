<?php

namespace App\Http\Resources;

use App\Enums\DeliverableFlag;
use App\Enums\DeliverableKind;
use App\Enums\DeliverableStatus;
use App\Models\Deliverable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A deliverable with its tasks. `flags` say where the tasks and the status disagree
 * (Deliverable::flags). Load `tasks.assignee`, `tasks.doneBy`, `tasks.blockers`, `owner`, `approvedBy`, `template`.
 *
 * @mixin Deliverable
 */
class DeliverableResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   kind: DeliverableKind,
     *   description: ?string,
     *   status: DeliverableStatus,
     *   due_on: ?string,
     *   owner: array{id: int, name: string}|null,
     *   template: array{id: int, name: string}|null,
     *   approved_by: array{id: int, name: string}|null,
     *   approved_at: ?string,
     *   flags: list<DeliverableFlag>,
     *   tasks: array<TaskResource>,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'kind' => $this->kind->value,
            'description' => $this->description,
            'status' => $this->status->value,
            'due_on' => $this->due_on?->toDateString(),
            'owner' => $this->owner?->only(['id', 'name']),
            'template' => $this->template?->only(['id', 'name']),
            'approved_by' => $this->approvedBy?->only(['id', 'name']),
            'approved_at' => $this->approved_at?->toJSON(),
            'flags' => array_map(fn (DeliverableFlag $flag) => $flag->value, $this->flags($this->tasks)),
            'tasks' => TaskResource::collection($this->tasks)->resolve($request),
        ];
    }
}
