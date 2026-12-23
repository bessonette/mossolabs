<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Popups\StorePopupRequest;
use App\Http\Requests\Popups\UpdatePopupRequest;
use App\Http\Resources\PopupResource;
use App\Http\Resources\PopupSummaryResource;
use App\Models\Agency;
use App\Models\Popup;
use App\Models\Workspace;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * The pop-ups and bars of a workspace (drafts: publishing comes later and needs a manager).
 * Everyone who can open the workspace builds them (WorkspacePolicy::build); {popup} is bound
 * through {workspace} through {agency}.
 */
class PopupController extends Controller
{
    /**
     * List pop-ups
     *
     * Most recently edited first, without their documents.
     */
    public function index(Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        return PopupSummaryResource::collection($workspace->popups()->latest('updated_at')->latest('id')->get());
    }

    /**
     * Create a pop-up
     *
     * `kind` is how it sits on the page: `modal`, `slide_in`, `bar_top`, `bar_bottom` or
     * `fullscreen`. `data` is the Puck document; leave it out for an empty one.
     */
    public function store(StorePopupRequest $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        $popup = $workspace->popups()->create([...$request->validated(), 'data' => $request->validated('data') ?? Popup::EMPTY]);

        return (new PopupResource($popup))->response()->setStatusCode(201);
    }

    /**
     * Show a pop-up
     */
    public function show(Agency $agency, Workspace $workspace, Popup $popup): PopupResource
    {
        Gate::authorize('build', $workspace);

        return new PopupResource($popup);
    }

    /**
     * Save a pop-up
     *
     * Send only what changes. `data` replaces the whole document.
     */
    public function update(UpdatePopupRequest $request, Agency $agency, Workspace $workspace, Popup $popup): PopupResource
    {
        Gate::authorize('build', $workspace);

        $popup->update($request->validated());

        return new PopupResource($popup);
    }

    /**
     * Delete a pop-up
     *
     * 204.
     */
    public function destroy(Agency $agency, Workspace $workspace, Popup $popup): Response
    {
        Gate::authorize('build', $workspace);

        $popup->delete();

        return response()->noContent();
    }
}
