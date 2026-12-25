<?php

namespace App\Services\Projects;

use App\Models\Project;
use App\Models\Task;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Which tasks a task waits on. Every one is of the same project (the request's rules check it), never
 * the task itself, and never a loop: a task cannot wait on something that already waits on it,
 * however far down. Soft: nothing here stops a waiting task from being started or finished.
 */
class TaskDependencies
{
    /** At most this many for one task: a checklist, not a network. */
    public const MAX = 20;

    /**
     * Make $task wait on exactly $ids (an empty list clears them). Call inside a transaction: it locks the
     * project, so two saves at once cannot make a loop between them.
     *
     * @param  list<int>  $ids
     */
    public static function sync(Task $task, array $ids): void
    {
        $ids = array_values(array_unique(array_map('intval', $ids)));
        if (in_array($task->id, $ids, true)) {
            throw ValidationException::withMessages(['waits_on' => 'A task cannot wait on itself.']);
        }

        Project::whereKey($task->project_id)->lockForUpdate()->first();

        if ($ids !== [] && ($loop = self::loopThrough($task, $ids)) !== null) {
            $title = Task::whereKey($loop)->value('title');
            throw ValidationException::withMessages(['waits_on' => "“{$title}” already waits on this task, so this task cannot wait on it."]);
        }

        $task->blockers()->sync($ids);
    }

    /**
     * The first of $ids from which the project's waits lead back to $task, or null when none does.
     *
     * @param  list<int>  $ids
     */
    private static function loopThrough(Task $task, array $ids): ?int
    {
        // Every edge of the project but $task's own (about to be replaced): waiting => [waited on].
        $edges = DB::table('task_dependencies')
            ->join('tasks', 'tasks.id', '=', 'task_dependencies.task_id')
            ->where('tasks.project_id', $task->project_id)
            ->where('task_dependencies.task_id', '!=', $task->id)
            ->get(['task_dependencies.task_id', 'task_dependencies.depends_on_id'])
            ->groupBy('task_id')
            ->map(fn ($rows) => $rows->pluck('depends_on_id')->map(fn ($id) => (int) $id)->all());

        foreach ($ids as $start) {
            $stack = [$start];
            $seen = [];
            while ($stack !== []) {
                $id = array_pop($stack);
                if ($id === $task->id) {
                    return $start;
                }
                if (isset($seen[$id])) {
                    continue;
                }
                $seen[$id] = true;
                array_push($stack, ...($edges[$id] ?? []));
            }
        }

        return null;
    }
}
