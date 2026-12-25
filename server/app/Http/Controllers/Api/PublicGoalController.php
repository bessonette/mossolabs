<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Popups\GoalLinkUpdateRequest;
use App\Http\Resources\PublicGoalResource;
use App\Models\GoalLink;
use App\Services\Goals\GoalUpdater;
use Illuminate\Http\Request;

/**
 * A client's update link (GoalLink), public: the page at `FRONTEND_URL/u#{secret}` and any
 * integration send the secret as `Authorization: Bearer {secret}` (never in an address, so it
 * stays out of logs). It can read the goal and change only its total and supporter count.
 *
 * 404 for a link that does not exist or was turned off, 410 for one past its end date. Never 401,
 * which the app would take as the signed-in user's session ending.
 */
class PublicGoalController extends Controller
{
    /**
     * Read a goal through its update link
     */
    public function show(Request $request): PublicGoalResource
    {
        return new PublicGoalResource($this->link($request));
    }

    /**
     * Update a goal through its update link
     *
     * Send `current` and/or `supporters` (null clears the count). Live pop-ups show the numbers
     * within a minute, and emails at their next open. 402 while the agency's account is paused.
     */
    public function update(GoalLinkUpdateRequest $request, GoalUpdater $updater): PublicGoalResource
    {
        $link = $this->link($request);
        $agency = $link->goal->workspace->agency;
        abort_unless($agency->entitlements()->canWrite(), 402, "{$agency->name}’s account is paused, so the numbers cannot be changed here. Ask them about it.");

        $updater->apply($link->goal, $request->numbers(), $link);
        $link->forceFill(['last_used_at' => now()])->save();

        return new PublicGoalResource($link);
    }

    private function link(Request $request): GoalLink
    {
        $link = GoalLink::findBySecret((string) $request->bearerToken());
        abort_if($link === null, 404, 'This link does not work. It may have been turned off, or not copied in full.');
        $link->load('goal.workspace.agency');
        if ($link->hasExpired()) {
            abort(410, "This link ended on {$link->expires_at->toFormattedDateString()}. Ask {$link->goal->workspace->agency->name} for a new one.");
        }

        return $link;
    }
}
