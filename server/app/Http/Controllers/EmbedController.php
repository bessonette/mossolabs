<?php

namespace App\Http\Controllers;

use App\Models\Popup;
use App\Models\Workspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * The public side of pop-ups: what a client's website loads. No token: the embed key in the
 * snippet says which workspace, and the page's Origin must be one of its `embed_domains`.
 *
 * These routes are outside /api (routes/embed.php, under /e), so the app's CORS settings,
 * which name only our own front end, do not apply: they answer the requesting origin when it
 * is allowed and never allow credentials. They serve only what a manager published.
 * The JSON shape is client/src/lib/embed/contract.ts.
 */
class EmbedController extends Controller
{
    /** How long a browser (or a CDN) may keep the config: a publish reaches visitors within this. */
    public const CONFIG_MAX_AGE = 60;

    /**
     * The embed script
     *
     * Built from client/src/embed/loader.ts (`npm run build:render`).
     */
    public function loader(): Response
    {
        return response(file_get_contents(resource_path('embed/loader.js')), 200, [
            'Content-Type' => 'text/javascript; charset=utf-8',
            // Short: a new script reaches every site within five minutes.
            'Cache-Control' => 'public, max-age=300',
            'Cross-Origin-Resource-Policy' => 'cross-origin',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * A site's live pop-ups
     *
     * 404 for an unknown key; 403 when the page is not on one of the workspace's domains.
     */
    public function config(Request $request, string $key): JsonResponse|Response
    {
        $workspace = Workspace::where('embed_key', $key)->first();
        abort_if($workspace === null, 404);

        $origin = $request->headers->get('Origin');
        if (! $workspace->allowsOrigin($origin)) {
            return response()->json(['message' => 'This site is not allowed to load these pop-ups.'], 403);
        }

        $popups = [];
        // Live pop-ups run on a plan, never on the trial or with none (they come back with one).
        if ($workspace->agency->entitlements()->canRun()) {
            $popups = $workspace->popups()->servable()->orderBy('id')->get()
                ->filter(fn (Popup $p) => ! $this->ended($p))
                ->map(fn (Popup $p) => [
                    'id' => $p->id,
                    'version' => $p->version,
                    'kind' => $p->published_kind?->value,
                    'html' => $p->published_html,
                    'css' => $p->published_css,
                    'rules' => $p->published_rules,
                ])->values()->all();
        }

        $response = response()->json(['popups' => $popups], 200, [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $response->setEtag(hash('xxh128', (string) $response->getContent()));
        $response->setPublic()->setMaxAge(self::CONFIG_MAX_AGE);
        $response->isNotModified($request);

        return $this->allow($response, $origin);
    }

    private function ended(Popup $popup): bool
    {
        $end = $popup->published_rules['ends_at'] ?? null;

        return $end !== null && strtotime($end) !== false && strtotime($end) <= time();
    }

    /** CORS for one origin, no credentials; caches keep one copy per origin. */
    private function allow(JsonResponse $response, string $origin): JsonResponse
    {
        $response->headers->set('Access-Control-Allow-Origin', $origin);
        $response->headers->set('Vary', 'Origin');
        $response->headers->set('X-Content-Type-Options', 'nosniff');

        return $response;
    }
}
