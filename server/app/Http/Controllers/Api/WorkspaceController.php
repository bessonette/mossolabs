<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Workspaces\StoreWorkspaceRequest;
use App\Http\Requests\Workspaces\SyncWorkspaceMembersRequest;
use App\Http\Requests\Workspaces\UpdatePreviewDataRequest;
use App\Http\Requests\Workspaces\UpdateWorkspaceRequest;
use App\Http\Resources\WorkspaceResource;
use App\Models\Agency;
use App\Models\Workspace;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * Client workspaces of an agency. The worked example of a tenant-scoped resource: the
 * route binds {workspace} THROUGH {agency} (scoped bindings), the policy checks the
 * user's role in that agency, and lists go through `$agency->workspaces()`.
 */
class WorkspaceController extends Controller
{
    /**
     * List workspaces
     *
     * By name. Owners and admins get every workspace of the agency; a member gets the ones
     * they are assigned to.
     */
    public function index(Request $request, Agency $agency)
    {
        Gate::authorize('viewAny', [Workspace::class, $agency]);

        return WorkspaceResource::collection(
            $agency->workspaces()->visibleTo($request->user(), $agency)->with('users')->orderBy('name')->get()
        );
    }

    /**
     * Create a workspace
     *
     * Owners and admins. The `slug` is derived from the name, unique within the agency, and
     * never changes. 402 (`limit_reached`) when the plan's workspaces are used up.
     */
    public function store(StoreWorkspaceRequest $request, Agency $agency)
    {
        Gate::authorize('create', [Workspace::class, $agency]);
        $agency->entitlements()->ensureRoom('workspaces', $agency->workspaces()->count());

        $workspace = $agency->workspaces()->create($request->validated());

        return (new WorkspaceResource($workspace->load('users')))->response()->setStatusCode(201);
    }

    /**
     * Show a workspace
     */
    public function show(Agency $agency, Workspace $workspace): WorkspaceResource
    {
        Gate::authorize('view', $workspace);

        return new WorkspaceResource($workspace->load('users'));
    }

    /**
     * Update a workspace
     *
     * Owners and admins. Send only what changes: `name` (the `slug` stays the same) or
     * `image_base_url`, the https address the client hosts its images under (exports point
     * `asset:` references there; null to unset).
     */
    public function update(UpdateWorkspaceRequest $request, Agency $agency, Workspace $workspace): WorkspaceResource
    {
        Gate::authorize('update', $workspace);

        $workspace->update($request->validated());

        return new WorkspaceResource($workspace->load('users'));
    }

    /**
     * Set the preview data
     *
     * Everyone who builds in the workspace. Sample values for the ESP's tags, replacing the
     * whole list: `[{tag: "{{ first_name }}", value: "Ada"}]`. Previews show the value in
     * place of the tag; the saved MJML and every export keep the tag.
     */
    public function previewData(UpdatePreviewDataRequest $request, Agency $agency, Workspace $workspace): WorkspaceResource
    {
        Gate::authorize('build', $workspace);

        $workspace->update(['preview_data' => $request->validated('preview_data')]);

        return new WorkspaceResource($workspace->load('users'));
    }

    /**
     * Delete a workspace
     *
     * Owners and admins. 204.
     */
    public function destroy(Agency $agency, Workspace $workspace): Response
    {
        Gate::authorize('delete', $workspace);

        $workspace->delete();

        return response()->noContent();
    }

    /**
     * Set who is assigned to a workspace
     *
     * Owners and admins. `user_ids` replaces the whole list; every id must be a member of
     * this agency (422 otherwise). Only `member`-role people need assigning: owners and
     * admins already see every workspace.
     */
    public function syncMembers(SyncWorkspaceMembersRequest $request, Agency $agency, Workspace $workspace): WorkspaceResource
    {
        Gate::authorize('update', $workspace);

        $changes = $workspace->users()->sync($request->validated('user_ids'));

        if ($changes['attached'] || $changes['detached']) {
            activity()
                ->performedOn($workspace)
                ->causedBy($request->user())
                ->event('workspace_members_changed')
                ->withProperties(['added' => array_values($changes['attached']), 'removed' => array_values($changes['detached'])])
                ->log('Workspace members changed');
        }

        return new WorkspaceResource($workspace->load('users'));
    }
}
