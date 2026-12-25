<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Projects\StoreDeliverableRequest;
use App\Http\Requests\Projects\UpdateDeliverableRequest;
use App\Http\Resources\DeliverableResource;
use App\Models\Agency;
use App\Models\Deliverable;
use App\Models\Project;
use App\Models\Workspace;
use App\Services\ProjectBuilder;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/** The deliverables of a project; {deliverable} is bound through {project}. */
class DeliverableController extends Controller
{
    /**
     * Add a deliverable
     *
     * It starts `planned`, with its kind's checklist of tasks unless `checklist` is false.
     */
    public function store(StoreDeliverableRequest $request, Agency $agency, Workspace $workspace, Project $project, ProjectBuilder $builder)
    {
        Gate::authorize('build', $workspace);

        $deliverable = $builder->addDeliverable($project, ['checklist' => true, ...$request->validated()]);

        return (new DeliverableResource($this->loaded($deliverable)))->response()->setStatusCode(201);
    }

    /**
     * Update a deliverable
     *
     * Send only what changes. Anyone working in the workspace moves `status` between
     * `planned`, `in_progress` and `in_review`. `approved` and `delivered` are a sign-off:
     * owners and admins only (403 otherwise), and so is moving back from one. `template_id`
     * links the email that is the deliverable.
     */
    public function update(UpdateDeliverableRequest $request, Agency $agency, Workspace $workspace, Project $project, Deliverable $deliverable, ProjectBuilder $builder): DeliverableResource
    {
        Gate::authorize('build', $workspace);
        if (ProjectBuilder::changesSignOff($deliverable, $request->validated('status'))) {
            Gate::authorize('signOff', $workspace);
        }

        return new DeliverableResource($this->loaded($builder->updateDeliverable($deliverable, $request->validated(), $request->user())));
    }

    /**
     * Delete a deliverable
     *
     * With its tasks. 204.
     */
    public function destroy(Agency $agency, Workspace $workspace, Project $project, Deliverable $deliverable): Response
    {
        Gate::authorize('build', $workspace);

        $deliverable->delete();

        return response()->noContent();
    }

    private function loaded(Deliverable $deliverable): Deliverable
    {
        return $deliverable->load(['tasks.assignee', 'tasks.doneBy', 'tasks.blockers', 'owner', 'approvedBy', 'template']);
    }
}
