<?php

namespace App\Http\Controllers\Api;

use App\Enums\PopupStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Popups\StorePopupRequest;
use App\Http\Requests\Popups\UpdatePopupRequest;
use App\Http\Resources\PopupResource;
use App\Http\Resources\PopupSummaryResource;
use App\Models\Agency;
use App\Models\Popup;
use App\Models\Workspace;
use App\Services\PopupPublisher;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * The pop-ups and bars of a workspace. Everyone who can open the workspace builds them
 * (WorkspacePolicy::build); putting one on the client's website, or taking it down, is a
 * manager's (WorkspacePolicy::publish) on a plan (not the trial). {popup} is bound through
 * {workspace} through {agency}.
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

        return new PopupResource($popup->load('publisher'));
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

        return new PopupResource($popup->load('publisher'));
    }

    /**
     * Publish a pop-up
     *
     * Owners and admins, on a plan (402 `not_on_trial` on the trial). Renders the draft as it is
     * saved now (document, kind, rules) and puts it on the client's website: the embed serves
     * this snapshot until the next publish. 422 when the workspace lists no domains or the
     * pop-up is empty.
     */
    public function publish(Request $request, Agency $agency, Workspace $workspace, Popup $popup, PopupPublisher $publisher): PopupResource
    {
        Gate::authorize('publish', $workspace);
        $agency->entitlements()->ensureCanRun();

        return new PopupResource($publisher->publish($popup, $request->user())->load('publisher'));
    }

    /**
     * Pause a pop-up
     *
     * Owners and admins. Takes a live pop-up off the client's website; publish to put it back.
     */
    public function pause(Request $request, Agency $agency, Workspace $workspace, Popup $popup, PopupPublisher $publisher): PopupResource
    {
        Gate::authorize('publish', $workspace);

        return new PopupResource($publisher->pause($popup, $request->user())->load('publisher'));
    }

    /**
     * Delete a pop-up
     *
     * 204.
     */
    public function destroy(Agency $agency, Workspace $workspace, Popup $popup): Response
    {
        Gate::authorize('build', $workspace);
        // Deleting a live pop-up takes it off the client's site: that is a manager's, like pausing.
        if ($popup->status === PopupStatus::Live) {
            Gate::authorize('publish', $workspace);
        }

        $popup->delete();

        return response()->noContent();
    }
}
