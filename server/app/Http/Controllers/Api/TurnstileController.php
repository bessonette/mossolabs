<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Workspaces\UpdateTurnstileRequest;
use App\Http\Resources\WorkspaceResource;
use App\Models\Agency;
use App\Models\Workspace;
use App\Services\Forms\Turnstile;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Cloudflare Turnstile on a client's sign-up forms, with the client's own widget (made in the
 * client's Cloudflare account for its domains). Owners and admins, like the domains. Live pop-ups
 * use it at their next showing: it is not part of a pop-up's snapshot. The secret is stored
 * encrypted and never returned; `turnstile_site_key` on the workspace says it is on.
 */
class TurnstileController extends Controller
{
    /**
     * Turn on Turnstile
     *
     * Saves the widget's site key and secret key, replacing any before. The secret is checked
     * with Cloudflare first: 422 when Cloudflare does not know it, 503 when Cloudflare cannot
     * be reached. Cloudflare cannot say whether the site key belongs to the same widget.
     */
    public function update(UpdateTurnstileRequest $request, Agency $agency, Workspace $workspace, Turnstile $turnstile): WorkspaceResource
    {
        Gate::authorize('update', $workspace);

        $works = $turnstile->secretWorks($request->validated('secret'));
        if ($works === false) {
            throw ValidationException::withMessages(['secret' => 'Cloudflare does not recognise this secret key. Copy it again from the widget in Cloudflare.']);
        }
        abort_if($works === null, 503, 'Cloudflare could not be reached to check the secret key. Try again in a minute.');

        $workspace->forceFill([
            'turnstile_site_key' => $request->validated('site_key'),
            'turnstile_secret' => $request->validated('secret'),
        ])->save();

        return new WorkspaceResource($workspace->load('users'));
    }

    /**
     * Turn off Turnstile
     *
     * Forgets both keys. Sign-up forms go back to the checks every form has.
     */
    public function destroy(Agency $agency, Workspace $workspace): WorkspaceResource
    {
        Gate::authorize('update', $workspace);

        $workspace->forceFill(['turnstile_site_key' => null, 'turnstile_secret' => null])->save();

        return new WorkspaceResource($workspace->load('users'));
    }
}
