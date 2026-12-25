<?php

namespace App\Services\Projects;

use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/** Adds or changes a task from validated data (ProjectRules::task): the API and the MCP tool share it. */
class TaskWriter
{
    /** What TaskResource reads. */
    public const WITH = ['assignee', 'doneBy', 'blockers'];

    /**
     * $task null adds one. A new task with a stage and no date of its own takes the project's date for
     * that stage, and goes last among its deliverable's tasks. `status` / `done` move it (Task::applyState),
     * `waits_on` replaces what it waits on.
     *
     * @param  array<string, mixed>  $data
     */
    public static function save(Project $project, ?Task $task, array $data, ?User $by): Task
    {
        return DB::transaction(function () use ($project, $task, $data, $by) {
            // The project's lock first, before the insert's foreign-key check takes a share of the same row
            // (on Postgres, taking it after would let two saves deadlock).
            if (array_key_exists('waits_on', $data)) {
                Project::whereKey($project->id)->lockForUpdate()->first();
            }
            $fields = Arr::except($data, ['done', 'status', 'waits_on']);
            if ($task) {
                $task->update($fields);
            } else {
                $task = $project->tasks()->create([
                    ...$fields,
                    'due_on' => $fields['due_on'] ?? $project->stageDate($fields['stage'] ?? null),
                    'position' => (int) Task::where('project_id', $project->id)->where('deliverable_id', $fields['deliverable_id'] ?? null)->max('position') + 1,
                ]);
            }
            if (array_key_exists('waits_on', $data)) {
                TaskDependencies::sync($task, $data['waits_on'] ?? []);
            }
            $task->applyState($data, $by);

            return $task->load(self::WITH);
        });
    }
}
