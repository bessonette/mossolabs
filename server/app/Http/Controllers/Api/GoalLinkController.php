<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Popups\StoreGoalLinkRequest;
use App\Http\Resources\GoalLinkResource;
use App\Models\Agency;
use App\Models\Goal;
use App\Models\GoalLink;
use App\Models\Workspace;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Gate;

/**
 * A goal's update links: private links a client uses to change the goal's total and supporter
 * count without an account (PublicGoalController). Everyone who builds sees them; making one and
 * turning one off is an owner's or an admin's, like the client's domains and keys, since it lets
 * someone outside the agency change what the client's site and emails show.
 */
class GoalLinkController extends Controller
{
    /**
     * List a goal's update links
     *
     * Newest first. Never includes a link's secret.
     */
    public function index(Agency $agency, Workspace $workspace, Goal $goal): AnonymousResourceCollection
    {
        Gate::authorize('build', $workspace);

        return GoalLinkResource::collection($goal->links()->with('creator')->latest('id')->get());
    }

    /**
     * Make an update link
     *
     * 201 with `url`, the link to send the client: shown this once. Owners and admins only (403).
     */
    public function store(StoreGoalLinkRequest $request, Agency $agency, Workspace $workspace, Goal $goal)
    {
        $this->authorizeManager($workspace);
        $expires = $request->validated('expires_at');
        [$link, $secret] = GoalLink::issue($goal, $request->validated('name'), $expires ? Carbon::parse($expires) : null, $request->user());
        $this->log($agency, $workspace, $goal, $link, 'goal_link_created', 'Goal update link made');

        return (new GoalLinkResource($link->load('creator')))->withUrl(GoalLink::url($secret))->response()->setStatusCode(201);
    }

    /**
     * Turn off an update link
     *
     * 204. The link stops working at once; changes made through it stay in the goal's history.
     * Owners and admins only (403).
     */
    public function destroy(Agency $agency, Workspace $workspace, Goal $goal, GoalLink $link): Response
    {
        $this->authorizeManager($workspace);
        $link->delete();
        $this->log($agency, $workspace, $goal, $link, 'goal_link_deleted', 'Goal update link turned off');

        return response()->noContent();
    }

    private function authorizeManager(Workspace $workspace): void
    {
        Gate::authorize('build', $workspace);
        abort_if(Gate::denies('publish', $workspace), 403, 'Only owners and admins make and turn off update links.');
    }

    /** Who can change a client's numbers from outside is an agency event, logged by hand. */
    private function log(Agency $agency, Workspace $workspace, Goal $goal, GoalLink $link, string $event, string $description): void
    {
        activity()
            ->performedOn($agency)
            ->causedBy(request()->user())
            ->event($event)
            ->withProperties(['workspace' => $workspace->name, 'goal_id' => $goal->id, 'goal' => $goal->name, 'link' => $link->name])
            ->log($description);
    }
}
