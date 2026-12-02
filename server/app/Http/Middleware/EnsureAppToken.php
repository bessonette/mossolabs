<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Keeps API tokens out of the app's own API. A token made for an agent (abilities `mcp` +
 * `agency:{id}`, see ApiTokenController) is for the MCP server alone: with it nobody can
 * change a password, mint more tokens or reach another agency. Login tokens hold `*`.
 */
class EnsureAppToken
{
    public const MESSAGE = 'This token only works with the MCP server.';

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        abort_if($user && $user->tokenCan('mcp') && ! $user->tokenCan('*'), 403, self::MESSAGE);

        return $next($request);
    }
}
