<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Projects\ListTasksRequest;
use App\Http\Resources\WorkspaceTaskResource;
use App\Models\Agency;
use App\Models\Task;
use App\Models\Workspace;
use App\Services\Projects\TaskFilter;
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
     * `status=open|done|all|todo|in_progress` (open by default), `done_days` (with `all`),
     * `assignee=me|none|{user id}`, `stage`, `overdue=1`, `project={id}`. `per_page` (max 100) for pages.
     */
    public function index(ListTasksRequest $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        $query = TaskFilter::apply(
            Task::query()->whereHas('project', fn ($q) => $q->where('workspace_id', $workspace->id)),
            $request->validated(),
            $request->user(),
        );

        return WorkspaceTaskResource::collection($request->has('per_page') ? $query->paginate((int) $request->validated('per_page')) : $query->get());
    }
}
