<?php

namespace App\Http\Controllers\Api;

use App\Enums\LookKind;
use App\Http\Controllers\Controller;
use App\Http\Requests\Looks\LookRules;
use App\Http\Requests\Looks\StoreLookRequest;
use App\Http\Requests\Looks\UpdateLookRequest;
use App\Http\Resources\LookResource;
use App\Models\Agency;
use App\Models\Look;
use App\Models\Workspace;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * A client's saved looks: styles for its countdowns, kept to copy onto a pop-up's countdown or a
 * countdown's email image. Everyone who builds in the client saves and uses them.
 */
class LookController extends Controller
{
    /**
     * List looks
     *
     * By name. `?kind=countdown` lists one kind.
     */
    public function index(Request $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);
        $filters = $request->validate(['kind' => ['sometimes', Rule::enum(LookKind::class)]]);

        return LookResource::collection($workspace->looks()
            ->when(isset($filters['kind']), fn ($q) => $q->where('kind', $filters['kind']))
            ->orderBy('name')->orderBy('id')->get());
    }

    /**
     * Save a look
     */
    public function store(StoreLookRequest $request, Agency $agency, Workspace $workspace)
    {
        $look = $workspace->looks()->create([
            'kind' => $request->validated('kind'),
            'name' => $request->validated('name'),
            'settings' => LookRules::normal($request->validated('settings')),
        ]);

        return (new LookResource($look))->response()->setStatusCode(201);
    }

    /**
     * Show a look
     */
    public function show(Agency $agency, Workspace $workspace, Look $look): LookResource
    {
        Gate::authorize('build', $workspace);

        return new LookResource($look);
    }

    /**
     * Change a look
     *
     * Its name, or its settings (sent whole). What was styled with it before keeps its copy.
     */
    public function update(UpdateLookRequest $request, Agency $agency, Workspace $workspace, Look $look): LookResource
    {
        $data = $request->validated();
        if (array_key_exists('settings', $data)) {
            $data['settings'] = LookRules::normal($data['settings']);
        }
        $look->update($data);

        return new LookResource($look);
    }

    /**
     * Delete a look
     *
     * 204. What was styled with it keeps its copy.
     */
    public function destroy(Agency $agency, Workspace $workspace, Look $look): Response
    {
        Gate::authorize('build', $workspace);

        $look->delete();

        return response()->noContent();
    }
}
