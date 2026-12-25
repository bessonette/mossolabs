<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Popups\PreviewGoalRequest;
use App\Http\Requests\Popups\StoreGoalRequest;
use App\Http\Requests\Popups\UpdateGoalRequest;
use App\Http\Resources\GoalResource;
use App\Models\Agency;
use App\Models\Goal;
use App\Models\Workspace;
use App\Services\Goals\GoalImage;
use App\Services\Goals\GoalOpens;
use App\Services\LiveElements;
use Closure;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * A workspace's goals, which its pop-ups and emails show as thermometers. Set by hand: everyone
 * who builds in the workspace makes them and moves their numbers, which live pop-ups and sent
 * emails (the image is drawn at each open) show without a publish. Deleting one a live pop-up
 * shows, or one in emails (opened in the last 30 days), is a manager's (WorkspacePolicy::publish),
 * and so is changing the look of the email image while it is in emails.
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

        return GoalResource::collection($workspace->goals()->orderBy('name')
            ->withSum(['stats as opens_30d' => $this->recent()], 'opens')->get()
            ->each(fn (Goal $g) => $g->usedBy = $usage[$g->id] ?? []));
    }

    /**
     * Create a goal
     *
     * Whole numbers: `current` towards `target`. `format: currency` writes them as money in
     * `currency` (ISO 4217). `slug` (made from the name if not given, then fixed) is how MJML
     * names it: `<mj-image src="goal:slug" />`. `image` is the email image's look.
     */
    public function store(StoreGoalRequest $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        $goal = $workspace->goals()->create($request->goal());

        return $this->resource($workspace, $goal)->response()->setStatusCode(201);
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
     * Send only what changes, often just `current`. Live pop-ups show it within a minute, and
     * emails at their next open. While it is in emails (opened in the last 30 days), changing the
     * image's look is an owner's or an admin's (403 for a member).
     */
    public function update(UpdateGoalRequest $request, Agency $agency, Workspace $workspace, Goal $goal): GoalResource
    {
        Gate::authorize('build', $workspace);

        $goal->fill($request->goal());
        // The defaults sent back whole (a goal saved with none) are no change of look.
        if ($goal->isDirty('image') && StoreGoalRequest::normalImage($goal->getOriginal('image') ?? []) === StoreGoalRequest::normalImage($goal->image ?? [])) {
            $goal->image = $goal->getOriginal('image');
        }
        if ($goal->isDirty(Goal::LOOK) && GoalOpens::inEmails($goal)) {
            $this->ensureManager($workspace, 'This goal is in emails opened in the last 30 days, so only owners and admins change how its image looks. You can change its numbers.');
        }
        $before = ['current' => $goal->getOriginal('current'), 'supporters' => $goal->getOriginal('supporters')];
        $goal->save();
        // New numbers go in the goal's history beside those from update links, so a restore there
        // knows what came after it.
        if ($goal->wasChanged(['current', 'supporters'])) {
            $goal->updates()->create([
                'user_id' => $request->user()->id,
                'current_before' => $before['current'], 'current_after' => $goal->current,
                'supporters_before' => $before['supporters'], 'supporters_after' => $goal->supporters,
            ]);
        }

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
        if (GoalOpens::inEmails($goal)) {
            $this->ensureManager($workspace, 'This goal is in emails opened in the last 30 days, so only owners and admins delete it.');
        }

        $goal->delete();

        return response()->noContent();
    }

    /**
     * Preview a goal image
     *
     * The email image for a goal as the dialog has it (saved or not): the same body as a save,
     * without the name. Returns a PNG, without the preview band; nothing is counted. 422 when the
     * numbers or the look are not valid.
     */
    public function preview(PreviewGoalRequest $request, Agency $agency, Workspace $workspace, GoalImage $image): Response
    {
        Gate::authorize('build', $workspace);

        return response($image->render($request->draft()), 200, ['Content-Type' => 'image/png', 'Cache-Control' => 'no-store']);
    }

    /** A manager's (WorkspacePolicy::publish), with a 403 that says why. The caller has checked `build`. */
    private function ensureManager(Workspace $workspace, string $message): void
    {
        abort_if(Gate::denies('publish', $workspace), 403, $message);
    }

    private function resource(Workspace $workspace, Goal $goal): GoalResource
    {
        $goal->usedBy = $this->live->usage($workspace)['goals'][$goal->id] ?? [];
        $goal->loadSum(['stats as opens_30d' => $this->recent()], 'opens');

        return new GoalResource($goal);
    }

    private function recent(): Closure
    {
        return fn ($q) => $q->where('day', '>=', GoalOpens::since()->toDateString());
    }
}
