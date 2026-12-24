<?php

namespace App\Http\Controllers\Api;

use App\Enums\ProjectStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Projects\ListTasksRequest;
use App\Http\Resources\WorkspaceTaskResource;
use App\Models\Agency;
use App\Models\Task;
use App\Models\Workspace;
use Illuminate\Support\Facades\Gate;

/**
 * A client's tasks across its projects, in one list. Tasks are still made, changed and deleted
 * through their project (TaskController); this only reads them.
 */
class WorkspaceTaskController extends Controller
{
    /**
     * List a client's tasks
     *
     * The tasks of its active projects (of any project when `project` names one): open ones
     * soonest due first, undated last; done ones most recently done first. Filters:
     * `status=open|done|all` (open by default), `assignee=me|none|{user id}`, `stage`,
     * `overdue=1`, `project={id}`. `per_page` (max 100) for pages.
     */
    public function index(ListTasksRequest $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        $status = $request->validated('status', 'open');
        $assignee = $request->validated('assignee');
        $project = $request->validated('project');

        $query = Task::query()
            ->whereHas('project', fn ($q) => $q->where('workspace_id', $workspace->id)
                ->when($project === null, fn ($q) => $q->where('status', ProjectStatus::Active))
                ->when($project !== null, fn ($q) => $q->whereKey((int) $project)))
            ->when($status === 'open', fn ($q) => $q->whereNull('done_at'))
            ->when($status === 'done', fn ($q) => $q->whereNotNull('done_at'))
            ->when($assignee === 'me', fn ($q) => $q->where('assignee_id', $request->user()->id))
            ->when($assignee === 'none', fn ($q) => $q->whereNull('assignee_id'))
            ->when(is_string($assignee) && ctype_digit($assignee), fn ($q) => $q->where('assignee_id', (int) $assignee))
            ->when($request->validated('stage'), fn ($q, $stage) => $q->where('stage', $stage))
            ->when($request->boolean('overdue'), fn ($q) => $q->whereNull('done_at')->whereDate('due_on', '<', now()->toDateString()))
            ->with(['project', 'deliverable', 'assignee', 'doneBy']);

        if ($status === 'done') {
            $query->orderByDesc('done_at');
        } else {
            // Open before done, then soonest due, undated last (on both databases).
            $query->orderByRaw('done_at is not null')->orderByRaw('due_on is null')->orderBy('due_on');
        }
        $query->orderBy('project_id')->orderBy('position')->orderBy('id');

        return WorkspaceTaskResource::collection($request->has('per_page') ? $query->paginate((int) $request->validated('per_page')) : $query->get());
    }
}
