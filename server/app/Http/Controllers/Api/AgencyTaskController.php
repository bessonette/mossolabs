<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Projects\ListAgencyTasksRequest;
use App\Http\Resources\WorkspaceTaskResource;
use App\Models\Agency;
use App\Models\Task;
use App\Services\Projects\TaskFilter;

/**
 * The agency's task board: tasks across the active projects of every client the user can open
 * (managers: all of them; a member: those assigned). Tasks are still changed through their
 * project (TaskController); this only reads them.
 */
class AgencyTaskController extends Controller
{
    /**
     * List the agency's tasks
     *
     * The same filters and order as a client's tasks, plus `workspace={slug}` for one client. The
     * board asks for `status=all&done_days=14`: every open task and the last two weeks' done ones.
     * `per_page` (max 100) for pages.
     */
    public function index(ListAgencyTasksRequest $request, Agency $agency)
    {
        $visible = $agency->workspaces()->visibleTo($request->user(), $agency)
            ->when($request->validated('workspace'), fn ($q, $slug) => $q->where('slug', $slug))
            ->select('workspaces.id');
        $query = TaskFilter::apply(
            Task::query()->whereHas('project', fn ($q) => $q->whereIn('workspace_id', $visible)),
            $request->validated(),
            $request->user(),
        );

        return WorkspaceTaskResource::collection($request->has('per_page') ? $query->paginate((int) $request->validated('per_page')) : $query->get());
    }
}
