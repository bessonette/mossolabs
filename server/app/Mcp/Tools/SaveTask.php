<?php

namespace App\Mcp\Tools;

use App\Enums\TaskStatus;
use App\Enums\WorkStage;
use App\Http\Requests\Projects\ProjectRules;
use App\Http\Resources\TaskResource;
use App\Mcp\Tools\Concerns\WorksOnProjects;
use App\Models\Task;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Support\Arr;
use Illuminate\Validation\ValidationException;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;

#[Description('Add a task to a project, or update one when `id` is given (send only what changes). `deliverable_id` puts it under a deliverable; without one it is a task of the project alone. `status` moves it on the task board (todo, in_progress, done); `done: true` / `false` also finishes or reopens it. Ticking the last task of a deliverable does not approve the deliverable: put it in review with save-deliverable.')]
class SaveTask extends BuilderTool
{
    use WorksOnProjects;

    public function schema(JsonSchema $schema): array
    {
        return [
            'workspace' => $this->workspaceArgument($schema),
            'project' => $this->projectArgument($schema),
            'id' => $schema->integer()->description('The task to update. Leave out to add one.'),
            'title' => $schema->string()->description('Required when adding.'),
            'deliverable_id' => $schema->integer()->description('The deliverable it is work for, from get-project.'),
            'stage' => $schema->string()->enum(array_column(WorkStage::cases(), 'value')),
            'due_on' => $this->dateArgument($schema, 'Due'),
            'assignee_id' => $schema->integer()->description('An id from the `people` of list-projects.'),
            'status' => $schema->string()->enum(array_column(TaskStatus::cases(), 'value')),
            'done' => $schema->boolean(),
        ];
    }

    protected function respond(Request $request): array
    {
        $this->context->ensureWritable();
        $workspace = $this->context->workspace($request->get('workspace'));
        $project = $this->project($workspace, $request->get('project'));
        $task = $request->get('id') === null ? null : ($project->tasks()->find((int) $request->get('id'))
            ?? throw ValidationException::withMessages(['id' => 'No task with that id in this project. Call get-project.']));

        $data = $request->validate([
            'title' => [$task ? 'sometimes' : 'required', 'string', 'max:200'],
            ...ProjectRules::task($workspace, $project),
        ]);
        $fields = Arr::except($data, ['done', 'status']);

        if ($task) {
            $task->update($fields);
        } else {
            $task = $project->tasks()->create([
                ...$fields,
                'due_on' => $fields['due_on'] ?? $project->stageDate($fields['stage'] ?? null),
                'position' => (int) Task::where('project_id', $project->id)->where('deliverable_id', $fields['deliverable_id'] ?? null)->max('position') + 1,
            ]);
        }
        $task->applyState($data, $this->context->user());

        return [
            'task' => (new TaskResource($task->load(['assignee', 'doneBy'])))->resolve(),
            'progress' => $project->load(['tasks', 'deliverables'])->progress(),
        ];
    }
}
