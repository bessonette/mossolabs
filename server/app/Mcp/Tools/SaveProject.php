<?php

namespace App\Mcp\Tools;

use App\Enums\DeliverableKind;
use App\Enums\WorkStage;
use App\Http\Requests\Projects\ProjectRules;
use App\Mcp\Tools\Concerns\WorksOnProjects;
use App\Services\ProjectBuilder;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;

#[Description('Create a project, or update one when `project` is given (send only what changes). To start a project from a brief: read the brief, then create the project with one entry in `deliverables` for every concrete thing it asks for (each email, form, page, graphic), using the names, dates and descriptions the brief gives, and keep the text of the brief in `brief`. Put dates that apply to all of them ("copy due", "design due") in `stage_dates`. Each deliverable gets the checklist of tasks for its kind unless it brings its own `tasks`. `deliverables` are read on creation only; afterwards use save-deliverable. Returns the whole project and the `url` where a person opens it.')]
class SaveProject extends BuilderTool
{
    use WorksOnProjects;

    public function schema(JsonSchema $schema): array
    {
        $stages = array_column(WorkStage::cases(), 'value');

        return [
            'workspace' => $this->workspaceArgument($schema),
            'project' => $schema->integer()->description('The project to update. Leave out to create a new one.'),
            'name' => $schema->string()->description('Required when creating.'),
            'code' => $schema->string()->description('The job number, when the brief has one.'),
            'brief' => $schema->string()->description('The brief as plain text.'),
            'due_on' => $this->dateArgument($schema, 'When the whole project is due'),
            'owner_id' => $schema->integer()->description('Who runs the project: an id from the `people` of list-projects.'),
            'status' => $schema->string()->enum(['active', 'on_hold', 'completed'])->description('When updating.'),
            'stage_dates' => $schema->object([
                'copy' => $this->dateArgument($schema, 'Copy due'),
                'design' => $this->dateArgument($schema, 'Design due'),
                'build' => $this->dateArgument($schema, 'Build due'),
                'review' => $this->dateArgument($schema, 'Review due'),
            ])->description('One date per stage of work, for every deliverable. A checklist task takes the date of its stage.'),
            'deliverables' => $schema->array()->items($schema->object([
                'name' => $schema->string()->required(),
                'kind' => $schema->string()->enum(array_column(DeliverableKind::cases(), 'value'))->description('A survey or a donation form is a `form`. Default `other`.'),
                'description' => $schema->string()->description('What the brief says about it.'),
                'due_on' => $this->dateArgument($schema, 'When it is due or goes out'),
                'owner_id' => $schema->integer(),
                'checklist' => $schema->boolean()->description('Add the default tasks of the kind. On when no `tasks` are given.'),
                'tasks' => $schema->array()->items($schema->object([
                    'title' => $schema->string()->required(),
                    'stage' => $schema->string()->enum($stages),
                    'due_on' => $this->dateArgument($schema, 'Due'),
                    'assignee_id' => $schema->integer(),
                ])),
            ]))->description('Creation only: the concrete things owed.'),
        ];
    }

    protected function respond(Request $request): array
    {
        $this->context->ensureWritable();
        $workspace = $this->context->workspace($request->get('workspace'));
        $project = $request->get('project') === null ? null : $this->project($workspace, $request->get('project'));

        $data = $request->validate([
            'name' => [$project ? 'sometimes' : 'required', 'string', 'max:160'],
            ...ProjectRules::project($workspace),
            ...($project ? ProjectRules::projectStatus() : ProjectRules::deliverables($workspace)),
        ]);

        if ($project) {
            $project->update($data);
        } else {
            $project = app(ProjectBuilder::class)->create($workspace, $data);
        }

        return $this->whole($workspace, $project);
    }
}
