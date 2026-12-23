<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Builder\StoreTemplateRequest;
use App\Http\Requests\Builder\UpdateTemplateRequest;
use App\Http\Resources\TemplateResource;
use App\Http\Resources\TemplateSummaryResource;
use App\Models\Agency;
use App\Models\Template;
use App\Models\Workspace;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * The emails of a workspace. Everyone who can open the workspace can build in it
 * (WorkspacePolicy::build); {template} is bound through {workspace} through {agency}.
 */
class TemplateController extends Controller
{
    /**
     * List templates
     *
     * Most recently edited first, without their MJML.
     */
    public function index(Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        return TemplateSummaryResource::collection($workspace->templates()->latest('updated_at')->latest('id')->get());
    }

    /**
     * Create a template
     *
     * `mjml` is stored as written. `style_id` is an overlay of this workspace, or null.
     * `variables` are the email's own `var(--name)` values: `[{name: "cta-url", value: "https://…"}]`.
     * `utm` is campaign tracking added to every link: `{source, medium, campaign, term, content}`.
     */
    public function store(StoreTemplateRequest $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        $template = $workspace->templates()->create(['mjml' => '', ...array_filter($request->validated(), fn ($v) => $v !== null)]);

        return (new TemplateResource($template))->response()->setStatusCode(201);
    }

    /**
     * Show a template
     */
    public function show(Agency $agency, Workspace $workspace, Template $template): TemplateResource
    {
        Gate::authorize('build', $workspace);

        return new TemplateResource($template);
    }

    /**
     * Save a template
     *
     * Send only what changes. `style_id: null` takes the overlay off. `variables` replaces
     * the whole list and `utm` the whole set.
     */
    public function update(UpdateTemplateRequest $request, Agency $agency, Workspace $workspace, Template $template): TemplateResource
    {
        Gate::authorize('build', $workspace);

        $data = $request->validated();
        if (array_key_exists('mjml', $data)) {
            $data['mjml'] ??= ''; // an emptied editor arrives as null
        }
        $template->update($data);

        return new TemplateResource($template);
    }

    /**
     * Delete a template
     *
     * 204.
     */
    public function destroy(Agency $agency, Workspace $workspace, Template $template): Response
    {
        Gate::authorize('build', $workspace);

        $template->delete();

        return response()->noContent();
    }
}
