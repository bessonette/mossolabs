<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Popups\StoreGoalRequest;
use App\Http\Requests\Popups\UpdateGoalRequest;
use App\Http\Resources\GoalResource;
use App\Models\Agency;
use App\Models\Goal;
use App\Models\Workspace;
use App\Services\LiveElements;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * A workspace's goals, which its pop-ups show as thermometers. Set by hand: everyone who builds
 * in the workspace makes them and moves their numbers, which live pop-ups show without a
 * publish. Deleting one a live pop-up shows is a manager's (WorkspacePolicy::publish).
 */
class GoalController extends Controller
{
    public function __construct(private readonly LiveElements $live) {}

    /**
     * List goals
     *
     * By name, each with the pop-ups that use it.
     */
    public function index(Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);
        $usage = $this->live->usage($workspace)['goals'];

        return GoalResource::collection($workspace->goals()->orderBy('name')->get()
            ->each(fn (Goal $g) => $g->usedBy = $usage[$g->id] ?? []));
    }

    /**
     * Create a goal
     *
     * Whole numbers: `current` towards `target`. `format: currency` writes them as money in
     * `currency` (ISO 4217).
     */
    public function store(StoreGoalRequest $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        $goal = $workspace->goals()->create($request->goal());

        return (new GoalResource($goal))->response()->setStatusCode(201);
    }

    /**
     * Show a goal
     */
    public function show(Agency $agency, Workspace $workspace, Goal $goal): GoalResource
    {
        Gate::authorize('build', $workspace);

        return $this->resource($workspace, $goal);
    }

    /**
     * Update a goal
     *
     * Send only what changes, often just `current`. Live pop-ups show it within a minute.
     */
    public function update(UpdateGoalRequest $request, Agency $agency, Workspace $workspace, Goal $goal): GoalResource
    {
        Gate::authorize('build', $workspace);

        $goal->update($request->goal());

        return $this->resource($workspace, $goal);
    }

    /**
     * Delete a goal
     *
     * 204. Pop-ups that use it show nothing in its place; one that is live can only be cleared by
     * an owner or an admin (403 for a member).
     */
    public function destroy(Agency $agency, Workspace $workspace, Goal $goal): Response
    {
        Gate::authorize('build', $workspace);
        if ($this->live->isLive($workspace, 'goals', $goal->id)) {
            $this->ensureManager($workspace, 'This goal is on a live pop-up, so only owners and admins delete it.');
        }

        $goal->delete();

        return response()->noContent();
    }

    /** A manager's (WorkspacePolicy::publish), with a 403 that says why. The caller has checked `build`. */
    private function ensureManager(Workspace $workspace, string $message): void
    {
        abort_if(Gate::denies('publish', $workspace), 403, $message);
    }

    private function resource(Workspace $workspace, Goal $goal): GoalResource
    {
        $goal->usedBy = $this->live->usage($workspace)['goals'][$goal->id] ?? [];

        return new GoalResource($goal);
    }
}
