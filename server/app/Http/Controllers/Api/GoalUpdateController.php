<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\GoalUpdateResource;
use App\Models\Agency;
use App\Models\Goal;
use App\Models\GoalUpdate;
use App\Models\Workspace;
use App\Services\Goals\GoalUpdater;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/** A goal's history of changes made through update links, and putting a wrong change back. */
class GoalUpdateController extends Controller
{
    /**
     * List a goal's changes
     *
     * The last 20, newest first: each through a client's link or a restore in the app.
     */
    public function index(Agency $agency, Workspace $workspace, Goal $goal): AnonymousResourceCollection
    {
        Gate::authorize('build', $workspace);

        return GoalUpdateResource::collection($goal->updates()->with('user')->latest('id')->limit(20)->get());
    }

    /**
     * Restore the numbers before a change
     *
     * Sets back what this change changed (the total, the supporter count, or both) to what it was
     * before, leaving the other alone, and records that as a change of its own (201). 422 when the
     * goal already has those numbers.
     */
    public function restore(Request $request, Agency $agency, Workspace $workspace, Goal $goal, GoalUpdate $update, GoalUpdater $updater)
    {
        Gate::authorize('build', $workspace);
        $numbers = array_filter([
            'current' => $update->current_before !== $update->current_after ? $update->current_before : false,
            'supporters' => $update->supporters_before !== $update->supporters_after ? $update->supporters_before : false,
        ], fn ($v) => $v !== false);
        $restored = $updater->apply($goal, $numbers, user: $request->user());
        if ($restored === null) {
            throw ValidationException::withMessages(['update' => 'The goal already has these numbers.']);
        }

        return (new GoalUpdateResource($restored->load('user')))->response()->setStatusCode(201);
    }
}
