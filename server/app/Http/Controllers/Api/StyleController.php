<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Builder\StoreStyleRequest;
use App\Http\Requests\Builder\UpdateStyleRequest;
use App\Http\Resources\StyleResource;
use App\Models\Agency;
use App\Models\Style;
use App\Models\Workspace;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * A workspace's brand style and its overlays. The brand style always exists (it is made on
 * first use), applies to every email and cannot be deleted; an overlay is worn by the
 * templates that pick it.
 */
class StyleController extends Controller
{
    /**
     * List styles
     *
     * The brand style first (`is_base`), then the overlays by name.
     */
    public function index(Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        $workspace->brand();

        return StyleResource::collection($workspace->styles()->orderByDesc('is_base')->orderBy('name')->orderBy('id')->get());
    }

    /**
     * Create an overlay
     *
     * Set only what differs from the brand style; everything else is inherited.
     */
    public function store(StoreStyleRequest $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        $style = $workspace->styles()->create([
            'name' => $request->validated('name'),
            'settings' => Style::compact($request->validated('settings') ?? []),
            'css' => $request->validated('css'),
        ]);

        return (new StyleResource($style))->response()->setStatusCode(201);
    }

    /**
     * Show a style
     */
    public function show(Agency $agency, Workspace $workspace, Style $style): StyleResource
    {
        Gate::authorize('build', $workspace);

        return new StyleResource($style);
    }

    /**
     * Save a style
     *
     * Send only what changes; `settings`, when sent, replaces the whole object.
     */
    public function update(UpdateStyleRequest $request, Agency $agency, Workspace $workspace, Style $style): StyleResource
    {
        Gate::authorize('build', $workspace);

        $data = $request->safe()->only(['name', 'css']);
        if ($request->has('settings')) {
            $data['settings'] = Style::compact($request->validated('settings') ?? []);
        }
        $style->update($data);

        return new StyleResource($style);
    }

    /**
     * Delete an overlay
     *
     * 204. Templates wearing it go back to the brand style alone. The brand style itself
     * cannot be deleted (422).
     */
    public function destroy(Agency $agency, Workspace $workspace, Style $style): Response
    {
        Gate::authorize('build', $workspace);

        abort_if($style->is_base, 422, 'The brand style cannot be deleted.');

        $style->delete();

        return response()->noContent();
    }
}
