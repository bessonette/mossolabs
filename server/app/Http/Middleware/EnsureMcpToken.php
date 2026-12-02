<?php

namespace App\Http\Middleware;

use App\Mcp\McpContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The MCP server takes only an API token bound to one agency whose user is still a member
 * of it. A login token is refused: an agent gets the narrow token, never the session.
 */
class EnsureMcpToken
{
    public const MESSAGE = 'Use an API token made for an agency (Settings → API tokens).';

    public function handle(Request $request, Closure $next): Response
    {
        abort_unless(app(McpContext::class)->agency() !== null, 403, self::MESSAGE);

        return $next($request);
    }
}
