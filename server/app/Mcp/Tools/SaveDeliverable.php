<?php

namespace App\Mcp\Tools;

use App\Enums\DeliverableKind;
use App\Http\Requests\Projects\ProjectRules;
use App\Http\Resources\DeliverableResource;
use App\Mcp\Tools\Concerns\WorksOnProjects;
use App\Services\ProjectBuilder;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Validation\ValidationException;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;

#[Description('Add a deliverable to a project, or update one when `id` is given (send only what changes). `status` goes as far as `in_review`: approving a deliverable, marking it delivered and undoing either are the sign-off of a person, made in the app. Finishing its tasks does not change its status, so when the work is done set `in_review`. For an email, `template_id` links the template that is the deliverable (from list-templates or save-template).')]
class SaveDeliverable extends BuilderTool
{
    use WorksOnProjects;

    /** What an agent may set. The rest is a sign-off. */
    private const STATUSES = ['planned', 'in_progress', 'in_review'];

    private const SIGN_OFF = 'A person signs a deliverable off, in the app. Set `in_review` when it is ready for them.';

    public function schema(JsonSchema $schema): array
    {
        return [
            'workspace' => $this->workspaceArgument($schema),
            'project' => $this->projectArgument($schema),
            'id' => $schema->integer()->description('The deliverable to update. Leave out to add one.'),
            'name' => $schema->string()->description('Required when adding.'),
            'kind' => $schema->string()->enum(array_column(DeliverableKind::cases(), 'value')),
            'description' => $schema->string(),
            'due_on' => $this->dateArgument($schema, 'When it is due or goes out'),
            'owner_id' => $schema->integer()->description('An id from the `people` of list-projects.'),
            'template_id' => $schema->integer()->description('The email template that is this deliverable.'),
            'status' => $schema->string()->enum(self::STATUSES),
            'checklist' => $schema->boolean()->description('When adding: the default tasks of the kind. Default true.'),
        ];
    }

    protected function respond(Request $request): array
    {
        $this->context->ensureWritable();
        $workspace = $this->context->workspace($request->get('workspace'));
        $project = $this->project($workspace, $request->get('project'));
        $deliverable = $request->get('id') === null ? null : ($project->deliverables()->find((int) $request->get('id'))
            ?? throw ValidationException::withMessages(['id' => 'No deliverable with that id in this project. Call get-project.']));

        $data = $request->validate([
            'name' => [$deliverable ? 'sometimes' : 'required', 'string', 'max:160'],
            'checklist' => ['sometimes', 'boolean'],
            ...ProjectRules::deliverable($workspace),
        ]);

        if ($deliverable && ($data['status'] ?? null) === $deliverable->status->value) {
            unset($data['status']); // unchanged, whatever it is
        }
        if (isset($data['status']) && ! in_array($data['status'], self::STATUSES, true)) {
            throw ValidationException::withMessages(['status' => self::SIGN_OFF]);
        }
        if ($deliverable && ProjectBuilder::changesSignOff($deliverable, $data['status'] ?? null)) {
            throw ValidationException::withMessages(['status' => 'This deliverable is signed off. '.self::SIGN_OFF]);
        }

        $builder = app(ProjectBuilder::class);
        if ($deliverable) {
            unset($data['checklist']);
            $builder->updateDeliverable($deliverable, $data, $this->context->user());
        } else {
            $status = $data['status'] ?? null;
            $deliverable = $builder->addDeliverable($project, ['checklist' => true, ...$data]);
            if ($status) {
                $builder->updateDeliverable($deliverable, ['status' => $status], $this->context->user());
            }
        }

        return [
            'deliverable' => (new DeliverableResource($deliverable->load(['tasks.assignee', 'tasks.doneBy', 'tasks.blockers', 'owner', 'approvedBy', 'template'])))->resolve(),
            'progress' => $project->load(['tasks', 'deliverables'])->progress(),
            'url' => $this->context->editorUrl($workspace, "/projects/{$project->id}"),
        ];
    }
}
