<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Projects\IndexProjectsRequest;
use App\Http\Requests\Projects\StoreProjectRequest;
use App\Http\Requests\Projects\UpdateProjectRequest;
use App\Http\Resources\ActivityResource;
use App\Http\Resources\ProjectResource;
use App\Models\Project;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Spatie\Activitylog\Models\Activity;

/**
 * The example resource. Copy this shape: Form Request validates, the policy authorizes,
 * the Resource renders (after eager-loading what it reads).
 */
class ProjectController extends Controller
{
    /**
     * List projects
     *
     * Your own projects; an admin sees every project. Newest first. `q` matches the name or
     * description (case-insensitive), `status` filters. A plain array by default; pass
     * `per_page` (max 100) for a paginator envelope `{data, links, meta}` instead.
     */
    public function index(IndexProjectsRequest $request)
    {
        Gate::authorize('viewAny', Project::class);

        $q = trim((string) $request->validated('q', ''));
        $status = $request->validated('status');

        $query = Project::query()
            ->visibleTo($request->user())
            ->with('owner')
            ->when($q !== '', fn ($query) => $query->where(fn ($w) => $w
                ->whereLike('name', "%{$q}%")
                ->orWhereLike('description', "%{$q}%")))
            ->when($status, fn ($query) => $query->where('status', $status))
            ->latest()
            ->orderByDesc('id');

        $perPage = (int) $request->validated('per_page', 0);

        return ProjectResource::collection(
            $perPage > 0 ? $query->paginate($perPage)->withQueryString() : $query->get()
        );
    }

    /**
     * Create a project
     *
     * Owned by you. `status` defaults to draft.
     */
    public function store(StoreProjectRequest $request)
    {
        Gate::authorize('create', Project::class);

        $project = new Project($request->validated());
        $project->status ??= 'draft';
        $project->owner()->associate($request->user());
        $project->save();

        $project->load('owner');

        return (new ProjectResource($project))->response()->setStatusCode(201);
    }

    /**
     * Show a project
     */
    public function show(Project $project): ProjectResource
    {
        Gate::authorize('view', $project);

        return new ProjectResource($project->load('owner'));
    }

    /**
     * Update a project
     *
     * Only the fields sent change.
     */
    public function update(UpdateProjectRequest $request, Project $project): ProjectResource
    {
        Gate::authorize('update', $project);

        $project->update($request->validated());

        return new ProjectResource($project->load('owner'));
    }

    /**
     * Delete a project
     *
     * 204. Its activity history stays in the log.
     */
    public function destroy(Project $project): Response
    {
        Gate::authorize('delete', $project);

        $project->delete();

        return response()->noContent();
    }

    /**
     * Project activity
     *
     * The project's change history, newest first: who created or changed it and which
     * fields changed (`changes.old` → `changes.attributes`).
     */
    public function activity(Project $project)
    {
        Gate::authorize('view', $project);

        $entries = Activity::query()
            ->forSubject($project)
            ->with('causer')
            ->latest()
            ->orderByDesc('id')
            ->get();

        return ActivityResource::collection($entries);
    }
}
