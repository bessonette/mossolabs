<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Popups\StoreCountdownRequest;
use App\Http\Requests\Popups\UpdateCountdownRequest;
use App\Http\Resources\CountdownResource;
use App\Models\Agency;
use App\Models\Countdown;
use App\Models\Workspace;
use App\Services\LiveElements;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * A workspace's countdowns, which its pop-ups show. Everyone who builds in the workspace makes
 * and edits them. A live pop-up shows the countdown as it is now, so while one does, changing
 * when it ends (or what it does then) or deleting it changes the client's site: a manager's
 * (WorkspacePolicy::publish), like publishing.
 */
class CountdownController extends Controller
{
    public function __construct(private readonly LiveElements $live) {}

    /**
     * List countdowns
     *
     * By name, each with the pop-ups that use it.
     */
    public function index(Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);
        $usage = $this->live->usage($workspace)['countdowns'];

        return CountdownResource::collection($workspace->countdowns()->orderBy('name')->get()
            ->each(fn (Countdown $c) => $c->usedBy = $usage[$c->id] ?? []));
    }

    /**
     * Create a countdown
     *
     * `mode: deadline` counts down to `ends_at` (ISO 8601 with a zone); `mode: evergreen` runs for
     * `duration` seconds from each visitor's first view (pop-ups only). `after` says what happens
     * at zero: `zero`, `text` (shows `ended_text`), `hide` (the countdown), `hide_popup`.
     */
    public function store(StoreCountdownRequest $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        $countdown = $workspace->countdowns()->create($request->countdown());

        return (new CountdownResource($countdown))->response()->setStatusCode(201);
    }

    /**
     * Show a countdown
     */
    public function show(Agency $agency, Workspace $workspace, Countdown $countdown): CountdownResource
    {
        Gate::authorize('build', $workspace);

        return $this->resource($workspace, $countdown);
    }

    /**
     * Update a countdown
     *
     * Send only what changes. While a live pop-up shows it, changing anything but the name is
     * an owner's or an admin's (403 for a member): it changes the client's site at once.
     */
    public function update(UpdateCountdownRequest $request, Agency $agency, Workspace $workspace, Countdown $countdown): CountdownResource
    {
        Gate::authorize('build', $workspace);

        $countdown->fill($request->countdown());
        if ($countdown->isDirty(Countdown::TIMING) && $this->live->isLive($workspace, 'countdowns', $countdown->id)) {
            $this->ensureManager($workspace, 'This countdown is on a live pop-up, so only owners and admins change when it ends or what it does then. You can rename it.');
        }
        $countdown->save();

        return $this->resource($workspace, $countdown);
    }

    /**
     * Delete a countdown
     *
     * 204. Pop-ups that use it show nothing in its place; one that is live can only be cleared by
     * an owner or an admin (403 for a member).
     */
    public function destroy(Agency $agency, Workspace $workspace, Countdown $countdown): Response
    {
        Gate::authorize('build', $workspace);
        if ($this->live->isLive($workspace, 'countdowns', $countdown->id)) {
            $this->ensureManager($workspace, 'This countdown is on a live pop-up, so only owners and admins delete it.');
        }

        $countdown->delete();

        return response()->noContent();
    }

    /** A manager's (WorkspacePolicy::publish), with a 403 that says why. The caller has checked `build`. */
    private function ensureManager(Workspace $workspace, string $message): void
    {
        abort_if(Gate::denies('publish', $workspace), 403, $message);
    }

    private function resource(Workspace $workspace, Countdown $countdown): CountdownResource
    {
        $countdown->usedBy = $this->live->usage($workspace)['countdowns'][$countdown->id] ?? [];

        return new CountdownResource($countdown);
    }
}
