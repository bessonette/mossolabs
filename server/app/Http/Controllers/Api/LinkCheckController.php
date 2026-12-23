<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Builder\CheckLinksRequest;
use App\Http\Resources\LinkCheckResource;
use App\Models\Agency;
use App\Models\Workspace;
use App\Services\LinkChecker;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

/**
 * The QA view's "Check links": does each address of an email answer, and where does it
 * end up. Nothing is stored.
 */
class LinkCheckController extends Controller
{
    /**
     * Check links
     *
     * Everyone who builds in the workspace. Up to 40 http(s) addresses; each comes back with
     * its status and where its redirects end, in the order sent. An address that is not on
     * the public web (a private or local host, another port) is not requested: it comes back
     * with an `error`.
     */
    public function store(CheckLinksRequest $request, Agency $agency, Workspace $workspace, LinkChecker $checker): AnonymousResourceCollection
    {
        Gate::authorize('build', $workspace);

        return LinkCheckResource::collection($checker->check($request->validated('urls')));
    }
}
