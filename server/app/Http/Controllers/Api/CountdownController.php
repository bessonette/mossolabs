<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Popups\PreviewCountdownRequest;
use App\Http\Requests\Popups\StoreCountdownRequest;
use App\Http\Requests\Popups\UpdateCountdownRequest;
use App\Http\Resources\CountdownResource;
use App\Models\Agency;
use App\Models\Countdown;
use App\Models\Workspace;
use App\Services\Countdowns\CountdownGif;
use App\Services\Countdowns\CountdownOpens;
use App\Services\LiveElements;
use Closure;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * A workspace's countdowns, which its pop-ups and emails show. Everyone who builds in the
 * workspace makes and edits them. A live pop-up shows the countdown as it is now, and so does
 * every sent email (its image is drawn at each open), so while one does, changing when it ends
 * (or what it does then), the email image's look, or deleting it changes what clients' customers
 * see: a manager's (WorkspacePolicy::publish), like publishing. "In emails" means opened in the
 * last 30 days.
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

        return CountdownResource::collection($workspace->countdowns()->orderBy('name')
            ->withSum(['stats as opens_30d' => $this->recent()], 'opens')->get()
            ->each(fn (Countdown $c) => $c->usedBy = $usage[$c->id] ?? []));
    }

    /**
     * Create a countdown
     *
     * `mode: deadline` counts down to `ends_at` (ISO 8601 with a zone); `mode: evergreen` runs for
     * `duration` seconds from each visitor's first view (pop-ups only). `after` says what happens
     * at zero: `zero`, `text` (shows `ended_text`), `hide` (the countdown), `hide_popup`.
     * `slug` (made from the name if not given, then fixed) is how MJML names it:
     * `<mj-image src="countdown:slug" />`. `gif` is the email image's look.
     */
    public function store(StoreCountdownRequest $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        $countdown = $workspace->countdowns()->create($request->countdown());

        return $this->resource($workspace, $countdown)->response()->setStatusCode(201);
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
     * Send only what changes. While a live pop-up shows it, changing its timing is an owner's
     * or an admin's (403 for a member): it changes the client's site at once. While it is in
     * emails (opened in the last 30 days), so is changing its timing or its look.
     */
    public function update(UpdateCountdownRequest $request, Agency $agency, Workspace $workspace, Countdown $countdown): CountdownResource
    {
        Gate::authorize('build', $workspace);

        $countdown->fill($request->countdown());
        // The defaults sent back whole (a countdown saved with none) are no change of look. Strict, on
        // both sides normalised alike: loosely, a `gap` of 0 would equal null (automatic).
        if ($countdown->isDirty('gif') && StoreCountdownRequest::normalLook($countdown->getOriginal('gif') ?? []) === StoreCountdownRequest::normalLook($countdown->gif ?? [])) {
            $countdown->gif = $countdown->getOriginal('gif');
        }
        $timing = $countdown->isDirty(Countdown::TIMING);
        if ($timing && $this->live->isLive($workspace, 'countdowns', $countdown->id)) {
            $this->ensureManager($workspace, 'This countdown is on a live pop-up, so only owners and admins change when it ends or what it does then. You can rename it.');
        }
        if (($timing || $countdown->isDirty(Countdown::LOOK)) && CountdownOpens::inEmails($countdown)) {
            $this->ensureManager($workspace, 'This countdown is in emails opened in the last 30 days, so only owners and admins change when it ends, what it does then or how it looks. You can rename it.');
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
        if (CountdownOpens::inEmails($countdown)) {
            $this->ensureManager($workspace, 'This countdown is in emails opened in the last 30 days, so only owners and admins delete it.');
        }

        $countdown->delete();

        return response()->noContent();
    }

    /**
     * Preview a countdown image
     *
     * The email image for a countdown as the dialog has it (saved or not): the same body as a
     * save, without the name. Returns an animated GIF, without the preview band; nothing is
     * counted. 422 when the timing or the look is not valid.
     */
    public function preview(PreviewCountdownRequest $request, Agency $agency, Workspace $workspace, CountdownGif $gif): Response
    {
        Gate::authorize('build', $workspace);

        return response($gif->render($request->draft(), now()), 200, ['Content-Type' => 'image/gif', 'Cache-Control' => 'no-store']);
    }

    /** A manager's (WorkspacePolicy::publish), with a 403 that says why. The caller has checked `build`. */
    private function ensureManager(Workspace $workspace, string $message): void
    {
        abort_if(Gate::denies('publish', $workspace), 403, $message);
    }

    private function resource(Workspace $workspace, Countdown $countdown): CountdownResource
    {
        $countdown->usedBy = $this->live->usage($workspace)['countdowns'][$countdown->id] ?? [];
        $countdown->loadSum(['stats as opens_30d' => $this->recent()], 'opens');

        return new CountdownResource($countdown);
    }

    private function recent(): Closure
    {
        return fn ($q) => $q->where('day', '>=', CountdownOpens::since()->toDateString());
    }
}
