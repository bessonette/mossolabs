<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Fonts\StoreFontRequest;
use App\Http\Resources\FontResource;
use App\Models\Agency;
use App\Models\Font;
use App\Models\Workspace;
use App\Services\Fonts\FontStore;
use App\Services\Fonts\FontUsage;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * A client's own fonts, for its pop-ups and email images. Everyone who builds sees them; owners
 * and admins add them (confirming the agency holds the licence) and delete them.
 */
class FontController extends Controller
{
    /**
     * List fonts
     *
     * By name, then weight, each with `used_by`: the pop-ups (draft or live) and the countdown and
     * goal email images that use it.
     */
    public function index(Agency $agency, Workspace $workspace, FontUsage $usage)
    {
        Gate::authorize('build', $workspace);
        $uses = $usage->of($workspace);

        return FontResource::collection($workspace->fonts()->with('confirmedBy')->orderBy('name')->orderBy('weight')->get()
            ->each(fn (Font $f) => $f->usedBy = $uses[$f->id] ?? FontUsage::none()));
    }

    /**
     * Upload a font
     *
     * Multipart: `file` (TTF or OTF, up to 2 MB), `name`, `weight` (100 to 900, default 400) and
     * `licence` (accepted: the agency holds a licence for the client's website and emails). A
     * client holds 20 fonts at most. Owners and admins only (403 for a member).
     */
    public function store(StoreFontRequest $request, Agency $agency, Workspace $workspace, FontStore $store)
    {
        $font = $store->store($workspace, $request->file('file'), $request->string('name')->toString(), $request->integer('weight', 400), $request->user());

        return (new FontResource($font->load('confirmedBy')))->response()->setStatusCode(201);
    }

    /**
     * Delete a font
     *
     * 204. Pop-ups and email images that use it fall back to their other fonts. Owners and
     * admins only (403 for a member).
     */
    public function destroy(Agency $agency, Workspace $workspace, Font $font): Response
    {
        Gate::authorize('build', $workspace);
        abort_if(Gate::denies('publish', $workspace), 403, 'Only owners and admins delete a client’s fonts.');

        $font->delete();

        return response()->noContent();
    }
}
