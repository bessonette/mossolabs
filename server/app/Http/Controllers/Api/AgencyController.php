<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Agencies\UpdateAgencyRequest;
use App\Http\Resources\ActivityResource;
use App\Http\Resources\AgencyResource;
use App\Models\Agency;
use App\Models\Workspace;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Spatie\Activitylog\Models\Activity;

/**
 * The signed-in user's agencies. Everything under /agencies/{agency} is authorized against
 * the user's membership in THAT agency (AgencyPolicy); non-members get a 404.
 */
class AgencyController extends Controller
{
    /**
     * List my agencies
     *
     * The agencies you belong to, by name, each with your `role` there.
     */
    public function index(Request $request)
    {
        return AgencyResource::collection(
            $request->user()->agencies()->withCount(['memberships', 'workspaces'])->orderBy('name')->get()
        );
    }

    /**
     * Show an agency
     */
    public function show(Agency $agency): AgencyResource
    {
        Gate::authorize('view', $agency);

        return new AgencyResource($agency->loadCount(['memberships', 'workspaces']));
    }

    /**
     * Rename an agency
     *
     * Owners and admins. The `slug` (and so every URL) stays the same.
     */
    public function update(UpdateAgencyRequest $request, Agency $agency): AgencyResource
    {
        Gate::authorize('update', $agency);

        $agency->update($request->validated());

        return new AgencyResource($agency->loadCount(['memberships', 'workspaces']));
    }

    /**
     * Agency activity
     *
     * Owners and admins. The last 100 changes to the agency, its members, invites and
     * workspaces, newest first.
     */
    public function activity(Agency $agency)
    {
        Gate::authorize('viewActivity', $agency);

        $workspace = (new Workspace)->getMorphClass();
        $entries = Activity::query()
            ->where(fn ($q) => $q
                ->where(fn ($w) => $w->where('subject_type', $agency->getMorphClass())->where('subject_id', $agency->id))
                // Workspace entries carry their agency (Workspace::beforeActivityLogged), so a deleted
                // workspace's history, the delete included, stays in the log.
                ->orWhere(fn ($w) => $w->where('subject_type', $workspace)->where('properties->agency_id', $agency->id)))
            ->with('causer')
            ->latest()
            ->orderByDesc('id')
            ->limit(100)
            ->get();

        return ActivityResource::collection($entries);
    }
}
