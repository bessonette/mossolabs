<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Builder\StoreBlockRequest;
use App\Http\Requests\Builder\UpdateBlockRequest;
use App\Http\Resources\BlockResource;
use App\Models\Agency;
use App\Models\Block;
use App\Models\Workspace;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * Reusable MJML fragments of a workspace, included by slug (`<mj-include path="footer" />`)
 * from its templates and from other blocks. The client resolves the includes.
 */
class BlockController extends Controller
{
    /**
     * List blocks
     *
     * By name, with their MJML.
     */
    public function index(Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        return BlockResource::collection($workspace->blocks()->orderBy('name')->orderBy('id')->get());
    }

    /**
     * Create a block
     *
     * `slug` is what includes refer to: lowercase letters, digits, `-` and `_`, unique in
     * the workspace, fixed once created. Left out, it is derived from the name.
     */
    public function store(StoreBlockRequest $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        $block = $workspace->blocks()->create(['mjml' => '', ...array_filter($request->validated(), fn ($v) => $v !== null)]);

        return (new BlockResource($block))->response()->setStatusCode(201);
    }

    /**
     * Show a block
     */
    public function show(Agency $agency, Workspace $workspace, Block $block): BlockResource
    {
        Gate::authorize('build', $workspace);

        return new BlockResource($block);
    }

    /**
     * Save a block
     *
     * Send only what changes. The slug cannot change.
     */
    public function update(UpdateBlockRequest $request, Agency $agency, Workspace $workspace, Block $block): BlockResource
    {
        Gate::authorize('build', $workspace);

        $data = $request->validated();
        if (array_key_exists('mjml', $data)) {
            $data['mjml'] ??= ''; // an emptied editor arrives as null
        }
        $block->update($data);

        return new BlockResource($block);
    }

    /**
     * Delete a block
     *
     * 204. Templates that include it keep the include; it resolves to nothing until a block
     * with that slug exists again.
     */
    public function destroy(Agency $agency, Workspace $workspace, Block $block): Response
    {
        Gate::authorize('build', $workspace);

        $block->delete();

        return response()->noContent();
    }
}
