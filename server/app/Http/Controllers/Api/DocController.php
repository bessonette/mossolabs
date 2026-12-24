<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Knowledge\StoreDocRequest;
use App\Http\Requests\Knowledge\UpdateDocRequest;
use App\Http\Resources\DocResource;
use App\Http\Resources\DocSummaryResource;
use App\Models\Agency;
use App\Models\Doc;
use App\Models\Workspace;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * A client's knowledge: notes and docs in Markdown (brand voice, sending details, contacts,
 * how-tos). Everyone who builds in the client reads and writes them; agents read them through
 * the MCP server. The body is stored as written and never evaluated.
 */
class DocController extends Controller
{
    /**
     * List docs
     *
     * By title, each with its opening words. `?q=` finds a word in the title or the body.
     */
    public function index(Request $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);
        $filters = $request->validate(['q' => ['sometimes', 'nullable', 'string', 'max:200']]);
        $q = trim((string) ($filters['q'] ?? ''));

        // Only the start of each body: the excerpt needs no more, and a body can be 100,000 characters.
        return DocSummaryResource::collection($workspace->docs()
            ->select(['id', 'workspace_id', 'title', 'updated_at', 'updated_by'])
            ->selectRaw('substr(body, 1, ?) as body_start', [DocSummaryResource::EXCERPT_SOURCE])
            ->when($q !== '', fn ($query) => $query->where(fn ($w) => $w->whereLike('title', "%{$q}%")->orWhereLike('body', "%{$q}%")))
            ->with('editor')->orderBy('title')->orderBy('id')->get());
    }

    /**
     * Create a doc
     */
    public function store(StoreDocRequest $request, Agency $agency, Workspace $workspace)
    {
        $doc = $workspace->docs()->make(['title' => $request->validated('title'), 'body' => $request->validated('body') ?? '']);
        $doc->forceFill(['created_by' => $request->user()->id, 'updated_by' => $request->user()->id])->save();

        return (new DocResource($doc->load(['author', 'editor'])))->response()->setStatusCode(201);
    }

    /**
     * Show a doc
     */
    public function show(Agency $agency, Workspace $workspace, Doc $doc): DocResource
    {
        Gate::authorize('build', $workspace);

        return new DocResource($doc->load(['author', 'editor']));
    }

    /**
     * Save a doc
     *
     * Send only what changes. An emptied body is the empty string. Send `updated_at` as it was when
     * the edit began: if someone saved the doc since, nothing is saved and the answer is 409.
     */
    public function update(UpdateDocRequest $request, Agency $agency, Workspace $workspace, Doc $doc): DocResource
    {
        $data = $request->safe()->except('updated_at');
        if (array_key_exists('body', $data)) {
            $data['body'] ??= '';
        }
        $began = $request->validated('updated_at');

        $doc = DB::transaction(function () use ($doc, $data, $began, $request) {
            $doc = Doc::query()->whereKey($doc->id)->lockForUpdate()->firstOrFail();
            // Stored to the second, so compare to the second.
            if ($began !== null && $doc->updated_at?->getTimestamp() !== Carbon::parse($began)->getTimestamp()) {
                abort(409, ($doc->editor?->name ?? 'Someone').' saved this doc while you were editing. Copy your changes, then reload the page.');
            }
            $doc->fill($data);
            if ($doc->isDirty()) {
                $doc->forceFill(['updated_by' => $request->user()->id])->save();
            }

            return $doc;
        });

        return new DocResource($doc->load(['author', 'editor']));
    }

    /**
     * Delete a doc
     *
     * 204.
     */
    public function destroy(Agency $agency, Workspace $workspace, Doc $doc): Response
    {
        Gate::authorize('build', $workspace);

        $doc->delete();

        return response()->noContent();
    }
}
