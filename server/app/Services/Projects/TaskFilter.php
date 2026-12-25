<?php

namespace App\Services\Projects;

use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

/**
 * The task lists' filters, shared by a client's tasks (WorkspaceTaskController) and the agency's
 * board (AgencyTaskController), so both read `?status=…&assignee=…` alike (each request lists the
 * rules key by key, so Scramble reads them). The caller limits the query to the workspaces the
 * user can open.
 *
 * - `status`: `open` (default: not done), `done`, `all`, or one column (`todo`, `in_progress`);
 * - `done_days`: with `all`, done tasks only from the last N days (the board's Done column);
 * - `assignee`: `me`, `none` or a user's id; `stage`; `overdue` (open and due before today);
 * - `blocked`: open and waiting on a task that is still open;
 * - `project`: one project, whatever its status (otherwise active projects only).
 */
class TaskFilter
{
    /**
     * @param  Builder<Task>  $query  already limited to the workspaces in view
     * @param  array<string, mixed>  $filters  validated
     * @return Builder<Task>
     */
    public static function apply(Builder $query, array $filters, User $user): Builder
    {
        $status = $filters['status'] ?? 'open';
        $assignee = $filters['assignee'] ?? null;
        $project = $filters['project'] ?? null;
        $doneDays = isset($filters['done_days']) ? (int) $filters['done_days'] : null;

        $query
            ->whereHas('project', fn ($q) => $q
                ->when($project === null, fn ($q) => $q->where('status', ProjectStatus::Active))
                ->when($project !== null, fn ($q) => $q->whereKey((int) $project)))
            ->when($status === 'open', fn ($q) => $q->whereNull('done_at'))
            ->when($status === 'done', fn ($q) => $q->whereNotNull('done_at'))
            ->when(in_array($status, [TaskStatus::Todo->value, TaskStatus::InProgress->value], true), fn ($q) => $q->whereNull('done_at')->where('status', $status))
            ->when($status === 'all' && $doneDays !== null, fn ($q) => $q->where(fn ($q) => $q->whereNull('done_at')->orWhere('done_at', '>=', now()->subDays($doneDays))))
            ->when($assignee === 'me', fn ($q) => $q->where('assignee_id', $user->id))
            ->when($assignee === 'none', fn ($q) => $q->whereNull('assignee_id'))
            ->when(is_string($assignee) && ctype_digit($assignee), fn ($q) => $q->where('assignee_id', (int) $assignee))
            ->when($filters['stage'] ?? null, fn ($q, $stage) => $q->where('stage', $stage))
            ->when((bool) ($filters['overdue'] ?? false), fn ($q) => $q->whereNull('done_at')->whereDate('due_on', '<', now()->toDateString()))
            ->when((bool) ($filters['blocked'] ?? false), fn ($q) => $q->whereNull('done_at')->whereHas('blockers', fn ($b) => $b->whereNull('done_at')))
            ->with(['project.workspace', 'deliverable', 'assignee', 'doneBy', 'blockers']);

        if ($status === 'done') {
            $query->orderByDesc('done_at');
        } else {
            // Open before done, then soonest due, undated last (on both databases).
            $query->orderByRaw('done_at is not null')->orderByRaw('due_on is null')->orderBy('due_on');
        }

        return $query->orderBy('project_id')->orderBy('position')->orderBy('id');
    }
}
