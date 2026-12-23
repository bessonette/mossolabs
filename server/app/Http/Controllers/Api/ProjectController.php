<?php

namespace App\Http\Controllers\Api;

use App\Enums\ProjectStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Projects\CloneProjectRequest;
use App\Http\Requests\Projects\StoreProjectRequest;
use App\Http\Requests\Projects\UpdateProjectRequest;
use App\Http\Resources\PersonResource;
use App\Http\Resources\ProjectResource;
use App\Http\Resources\ProjectSummaryResource;
use App\Models\Agency;
use App\Models\Project;
use App\Models\Workspace;
use App\Services\ProjectBuilder;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * Projects of a workspace: what is owed to the client (deliverables) and the work to make
 * it (tasks). Everyone who can open the workspace works on its projects
 * (WorkspacePolicy::build); {project} is bound through {workspace} through {agency}.
 */
class ProjectController extends Controller
{
    /**
     * List the agency's projects
     *
     * Across every workspace you can open, soonest due first. `?status=active|on_hold|completed`.
     */
    public function all(Request $request, Agency $agency)
    {
        Gate::authorize('viewAny', [Workspace::class, $agency]);

        $visible = $agency->workspaces()->visibleTo($request->user(), $agency)->select('workspaces.id');

        return ProjectSummaryResource::collection($this->listed(Project::query()->whereIn('workspace_id', $visible), $request));
    }

    /**
     * List projects
     *
     * Soonest due first. `?status=active|on_hold|completed`.
     */
    public function index(Request $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        return ProjectSummaryResource::collection($this->listed($workspace->projects()->getQuery(), $request));
    }

    /**
     * Create a project
     *
     * With its `deliverables` in the same request: the concrete things the brief asks for.
     * Each gets its kind's checklist of tasks unless `checklist` is false or it brings its
     * own `tasks`. `stage_dates` ("copy due", "design due") become the due dates of the tasks
     * of that stage. `brief` is the brief as text.
     */
    public function store(StoreProjectRequest $request, Agency $agency, Workspace $workspace, ProjectBuilder $builder)
    {
        Gate::authorize('build', $workspace);

        $project = $builder->create($workspace, $request->validated());

        return (new ProjectResource($project->loadForResource()))->response()->setStatusCode(201);
    }

    /**
     * Show a project
     */
    public function show(Agency $agency, Workspace $workspace, Project $project): ProjectResource
    {
        Gate::authorize('build', $workspace);

        return new ProjectResource($project->loadForResource());
    }

    /**
     * Update a project
     *
     * Send only what changes. `stage_dates` replaces the whole set and does not move tasks
     * that already exist.
     */
    public function update(UpdateProjectRequest $request, Agency $agency, Workspace $workspace, Project $project): ProjectResource
    {
        Gate::authorize('build', $workspace);

        $project->update($request->validated());

        return new ProjectResource($project->loadForResource());
    }

    /**
     * Delete a project
     *
     * With its deliverables and tasks. 204.
     */
    public function destroy(Agency $agency, Workspace $workspace, Project $project): Response
    {
        Gate::authorize('build', $workspace);

        $project->delete();

        return response()->noContent();
    }

    /**
     * Clone a project
     *
     * A new project in the same workspace with the same deliverables and tasks, and who they
     * belong to. Nothing is done or signed off, the brief and the template links stay behind,
     * and every date moves by `shift_days`.
     */
    public function clone(CloneProjectRequest $request, Agency $agency, Workspace $workspace, Project $project, ProjectBuilder $builder)
    {
        Gate::authorize('build', $workspace);

        $copy = $builder->clone($project, $request->validated());

        return (new ProjectResource($copy->loadForResource()))->response()->setStatusCode(201);
    }

    /**
     * List the people of a workspace
     *
     * Everyone who can open it: who a project, deliverable or task can be given to.
     */
    public function people(Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        return PersonResource::collection($workspace->people()->get());
    }

    /**
     * @param  Builder<Project>  $query
     */
    private function listed(Builder $query, Request $request)
    {
        $status = ProjectStatus::tryFrom((string) $request->query('status'));

        return $query
            ->when($status, fn ($q) => $q->where('status', $status))
            ->with(['workspace', 'owner', 'tasks', 'deliverables'])
            // Undated last, on both databases.
            ->orderByRaw('due_on is null')->orderBy('due_on')->orderBy('name')->orderBy('id')
            ->get();
    }
}
