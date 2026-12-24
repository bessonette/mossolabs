<?php

use App\Http\Middleware\EnsureAgencyWritable;
use App\Http\Middleware\EnsureAppToken;
use App\Http\Middleware\EnsureMcpToken;
use App\Http\Middleware\EnsureStaff;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        // Pop-up embeds for clients' websites (EmbedController), their fonts (FontFileController)
        // and countdown and goal images in emails (CountdownImageController, GoalImageController):
        // public, outside /api.
        then: function () {
            Route::middleware('api')->prefix('e')->group(base_path('routes/embed.php'));
            Route::middleware('api')->prefix('c')->group(base_path('routes/countdowns.php'));
            Route::middleware('api')->prefix('g')->group(base_path('routes/goals.php'));
            Route::middleware('api')->prefix('f')->group(base_path('routes/fonts.php'));
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // NB: do NOT call $middleware->use([...]) here — it REPLACES the whole
        // default global stack (TrustProxies, TrimStrings, ValidatePostSize,
        // HandleCors, ...). HandleCors is already in the defaults (config/cors.php).

        // Locally a reverse proxy (Captain Zevo's Traefik) forwards to Laravel on loopback.
        // On Laravel Cloud leave it unset: TrustProxies trusts Cloud's edge by itself, but
        // only when no proxies are configured, so pinning loopback there would make every
        // request look like plain http (wrong scheme in generated URLs).
        if (! laravel_cloud()) {
            $middleware->trustProxies(at: ['127.0.0.1', '::1']);
        }

        // A pop-up's Puck document is stored as sent: "" means "inherit" (null would not), and
        // spaces the author typed are text. So those routes skip trimming and the "" → null
        // conversion (PopupController trims the name itself).
        $popups = fn (Request $request) => $request->is('api/agencies/*/workspaces/*/popups', 'api/agencies/*/workspaces/*/popups/*');
        $middleware->convertEmptyStringsToNull(except: [$popups]);
        // A doc's Markdown is stored as written too: leading spaces make a code block (the
        // requests trim the title themselves).
        $docs = fn (Request $request) => $request->is('api/agencies/*/workspaces/*/docs', 'api/agencies/*/workspaces/*/docs/*');
        $middleware->trimStrings(except: [$popups, $docs]);

        // `staff` = global users.is_staff (routes/api.php `staff/*`). `app-token` keeps an
        // API token (made for an agent) out of the app's own API; `mcp-token` is the reverse
        // check on the MCP server (routes/ai.php).
        $middleware->alias([
            'staff' => EnsureStaff::class,
            'app-token' => EnsureAppToken::class,
            'writable' => EnsureAgencyWritable::class,
            'mcp-token' => EnsureMcpToken::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // A JSON API: errors under /api are always JSON, whatever the Accept header says.
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*', 'mcp', 'mcp/*') || $request->expectsJson(),
        );
    })->create();
