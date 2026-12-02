<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Tokens\StoreApiTokenRequest;
use App\Http\Resources\ApiTokenResource;
use App\Mcp\McpContext;
use App\Models\Agency;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * A user's API tokens: what an agent presents to the MCP server (POST /mcp). Each is bound
 * to one agency and acts as the user there, with the user's own role and workspaces; it
 * opens nothing else (EnsureAppToken keeps it off this API). Login tokens are not listed.
 */
class ApiTokenController extends Controller
{
    /**
     * List API tokens
     *
     * Newest first. Never includes the secret.
     */
    public function index(Request $request)
    {
        return ApiTokenResource::collection(
            $request->user()->tokens()->latest('id')->get()
                ->filter(fn (PersonalAccessToken $token) => McpContext::agencyIdOf($token) !== null)
                ->values()
        );
    }

    /**
     * Create an API token
     *
     * For one agency you belong to. `expires_in_days` is 30, 90 (default) or 365. The
     * `token` in the answer is shown this once: copy it into the agent's MCP configuration.
     */
    public function store(StoreApiTokenRequest $request)
    {
        $agency = Agency::where('slug', $request->validated('agency'))->firstOrFail();

        $token = $request->user()->createToken(
            $request->validated('name'),
            McpContext::abilitiesFor($agency),
            now()->addDays($request->validated('expires_in_days') ?? 90),
        );

        activity()->performedOn($agency)->causedBy($request->user())->event('api_token_created')
            ->withProperties(['name' => $token->accessToken->name])->log('API token created');

        return (new ApiTokenResource($token->accessToken))->withPlainTextToken($token->plainTextToken)->response()->setStatusCode(201);
    }

    /**
     * Revoke an API token
     *
     * 204. It stops working at once. Someone else's token, or a login token: 404.
     */
    public function destroy(Request $request, int $token): Response
    {
        $found = $request->user()->tokens()->whereKey($token)->first();

        abort_if(! $found || McpContext::agencyIdOf($found) === null, 404);

        $found->delete();

        return response()->noContent();
    }
}
