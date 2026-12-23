<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Projects\StoreTaskRequest;
use App\Http\Requests\Projects\UpdateTaskRequest;
use App\Http\Resources\TaskResource;
use App\Models\Agency;
use App\Models\Project;
use App\Models\Task;
use App\Models\Workspace;
use Illuminate\Http\Response;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;

/** The tasks of a project, with or without a deliverable; {task} is bound through {project}. */
class TaskController extends Controller
{
    /**
     * Add a task
     *
     * To a deliverable of this project (`deliverable_id`), or to the project alone.
     */
    public function store(StoreTaskRequest $request, Agency $agency, Workspace $workspace, Project $project)
    {
        Gate::authorize('build', $workspace);

        $data = $request->validated();
        $task = $project->tasks()->create([
            ...Arr::except($data, ['done']),
            // With a stage and no date of its own: the project's date for that stage.
            'due_on' => $data['due_on'] ?? $project->stageDate($data['stage'] ?? null),
            'position' => (int) Task::where('project_id', $project->id)->where('deliverable_id', $data['deliverable_id'] ?? null)->max('position') + 1,
        ]);
        $task->markDone((bool) ($data['done'] ?? false), $request->user());

        return (new TaskResource($task->load(['assignee', 'doneBy'])))->response()->setStatusCode(201);
    }

    /**
     * Update a task
     *
     * Send only what changes. `done: true` ticks it (and records who); `false` reopens it.
     * Finishing a deliverable's last task does not approve the deliverable.
     */
    public function update(UpdateTaskRequest $request, Agency $agency, Workspace $workspace, Project $project, Task $task): TaskResource
    {
        Gate::authorize('build', $workspace);

        $data = $request->validated();
        $task->update(Arr::except($data, ['done']));
        if (array_key_exists('done', $data)) {
            $task->markDone((bool) $data['done'], $request->user());
        }

        return new TaskResource($task->load(['assignee', 'doneBy']));
    }

    /**
     * Delete a task
     *
     * 204.
     */
    public function destroy(Agency $agency, Workspace $workspace, Project $project, Task $task): Response
    {
        Gate::authorize('build', $workspace);

        $task->delete();

        return response()->noContent();
    }
}
