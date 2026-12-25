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
use App\Services\Projects\TaskWriter;
use Illuminate\Http\Response;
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

        $task = TaskWriter::save($project, null, $request->validated(), $request->user());

        return (new TaskResource($task))->response()->setStatusCode(201);
    }

    /**
     * Update a task
     *
     * Send only what changes. `status` moves it to a column of the task board (into `done` records
     * who and when); `done: true` / `false`, the older field, finishes or reopens it. `waits_on`
     * replaces the tasks of this project it waits on (422 for a loop); while one is open it is
     * `blocked`, a flag that never stops a move. Finishing a deliverable's last task does not approve
     * the deliverable.
     */
    public function update(UpdateTaskRequest $request, Agency $agency, Workspace $workspace, Project $project, Task $task): TaskResource
    {
        Gate::authorize('build', $workspace);

        return new TaskResource(TaskWriter::save($project, $task, $request->validated(), $request->user()));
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
