<?php

namespace App\Services;

use App\Enums\DeliverableStatus;
use App\Enums\WorkStage;
use App\Models\Deliverable;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Projects\TaskDependencies;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Makes projects the same way for the API and the MCP tools: from a list of deliverables
 * (a brief, read by a person or an agent), or as a copy of an earlier project. The caller
 * has validated the data (ProjectRules) and authorized the user.
 */
class ProjectBuilder
{
    /**
     * @param  array<string, mixed>  $data  a project's fields, with `deliverables` (each with `tasks`)
     */
    public function create(Workspace $workspace, array $data): Project
    {
        return DB::transaction(function () use ($workspace, $data) {
            $project = $workspace->projects()->create(Arr::except($data, ['deliverables']));
            foreach ($data['deliverables'] ?? [] as $deliverable) {
                $this->addDeliverable($project, $deliverable);
            }

            return $project;
        });
    }

    /**
     * A deliverable with its tasks: the kind's checklist (config/projects.php; on unless
     * `checklist` is false, or tasks are given and it is not asked for), then the tasks given.
     * A task with a stage and no date takes the project's date for that stage, and waits on the
     * tasks of the stage before it (waitByStage).
     *
     * @param  array<string, mixed>  $data
     */
    public function addDeliverable(Project $project, array $data): Deliverable
    {
        return DB::transaction(function () use ($project, $data) {
            $given = $data['tasks'] ?? [];
            $checklist = $data['checklist'] ?? ($given === []);

            $deliverable = $project->deliverables()->create([
                ...Arr::except($data, ['tasks', 'checklist', 'status']),
                'position' => (int) Deliverable::where('project_id', $project->id)->max('position') + 1,
            ]);

            $tasks = [
                ...($checklist ? config("projects.checklists.{$deliverable->kind->value}", []) : []),
                ...$given,
            ];
            $byStage = []; // stage => ids of its new tasks
            foreach (array_values($tasks) as $position => $task) {
                $stage = $task['stage'] ?? null;
                $created = $project->tasks()->create([
                    'deliverable_id' => $deliverable->id,
                    'title' => $task['title'],
                    'stage' => $stage,
                    'due_on' => $task['due_on'] ?? $project->stageDate($stage),
                    'assignee_id' => $task['assignee_id'] ?? null,
                    'position' => $position,
                ]);
                if ($stage !== null) {
                    $byStage[$stage instanceof WorkStage ? $stage->value : $stage][] = $created->id;
                }
            }
            self::waitByStage($byStage);

            return $deliverable;
        });
    }

    /**
     * The stage defaults: each new task waits on the new tasks of the nearest earlier stage that has
     * any (design on copy, build on design, review on build; a form's review on its build). Only the
     * tasks made together, and at most the last TaskDependencies::MAX of a stage; people change it after,
     * and tasks added later wait on nothing by default.
     *
     * @param  array<string, list<int>>  $byStage
     */
    private static function waitByStage(array $byStage): void
    {
        $earlier = [];
        $waits = [];
        foreach (WorkStage::cases() as $stage) {
            $ids = $byStage[$stage->value] ?? [];
            foreach ($ids as $id) {
                foreach ($earlier as $blocker) {
                    $waits[] = ['task_id' => $id, 'depends_on_id' => $blocker];
                }
            }
            if ($ids !== []) {
                // No more than anyone could save by hand, so the list stays editable.
                $earlier = array_slice($ids, -TaskDependencies::MAX);
            }
        }
        DB::table('task_dependencies')->insert($waits);
    }

    /** Does this change sign the deliverable off, or take a sign-off back? */
    public static function changesSignOff(Deliverable $deliverable, ?string $status): bool
    {
        $new = $status === null ? null : DeliverableStatus::from($status);

        return $new !== null && $new !== $deliverable->status && ($new->signedOff() || $deliverable->status->signedOff());
    }

    /**
     * Save a deliverable. A sign-off is stamped with who and when, and logged; leaving it
     * clears the stamp.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateDeliverable(Deliverable $deliverable, array $data, User $by): Deliverable
    {
        $was = $deliverable->status;
        $deliverable->fill($data);
        $now = $deliverable->status;

        if ($now->signedOff() && ! $was->signedOff()) {
            $deliverable->forceFill(['approved_by' => $by->id, 'approved_at' => now()]);
        } elseif (! $now->signedOff() && $was->signedOff()) {
            $deliverable->forceFill(['approved_by' => null, 'approved_at' => null]);
        }
        $deliverable->save();

        if ($now !== $was && ($now->signedOff() || $was->signedOff())) {
            $project = $deliverable->project;
            activity()->performedOn($project)->causedBy($by)
                ->withProperties(['agency_id' => $project->workspace->agency_id, 'workspace_id' => $project->workspace_id, 'deliverable' => $deliverable->name, 'from' => $was->value, 'to' => $now->value])
                ->log('deliverable '.str_replace('_', ' ', $now->value));
        }

        return $deliverable;
    }

    /**
     * A new project shaped like $source: its deliverables and tasks with who they belong to and
     * which waits on which, nothing done, nothing signed off, no brief, no template links. Every date moves by
     * `shift_days`.
     *
     * @param  array{name: string, code?: ?string, shift_days?: int}  $data
     */
    public function clone(Project $source, array $data): Project
    {
        $shift = (int) ($data['shift_days'] ?? 0);
        $move = fn (?Carbon $date) => $date?->copy()->addDays($shift)->toDateString();

        return DB::transaction(function () use ($source, $data, $move) {
            $project = $source->workspace->projects()->create([
                'name' => $data['name'],
                'code' => $data['code'] ?? null,
                'owner_id' => $source->owner_id,
                'due_on' => $move($source->due_on),
                'stage_dates' => array_map(fn (string $date) => $move(Carbon::parse($date)), $source->stage_dates),
            ]);

            $copies = []; // source task id => its copy's id
            $copyTask = function (Task $task, ?int $deliverableId) use ($project, $move, &$copies) {
                $copies[$task->id] = $project->tasks()->create([
                    'deliverable_id' => $deliverableId,
                    'title' => $task->title,
                    'stage' => $task->stage,
                    'due_on' => $move($task->due_on),
                    'assignee_id' => $task->assignee_id,
                    'position' => $task->position,
                ])->id;
            };

            $tasks = $source->tasks()->get()->groupBy(fn (Task $task) => $task->deliverable_id ?? 0);
            foreach ($source->deliverables()->get() as $deliverable) {
                $copy = $project->deliverables()->create([
                    ...$deliverable->only(['name', 'kind', 'description', 'owner_id', 'position']),
                    'due_on' => $move($deliverable->due_on),
                ]);
                foreach ($tasks->get($deliverable->id, []) as $task) {
                    $copyTask($task, $copy->id);
                }
            }
            foreach ($tasks->get(0, []) as $task) {
                $copyTask($task, null);
            }

            // Who waits on whom, between the copies.
            $waits = DB::table('task_dependencies')->whereIn('task_id', array_keys($copies))->get(['task_id', 'depends_on_id'])
                ->filter(fn ($w) => isset($copies[$w->depends_on_id]))
                ->map(fn ($w) => ['task_id' => $copies[$w->task_id], 'depends_on_id' => $copies[$w->depends_on_id]]);
            DB::table('task_dependencies')->insert($waits->values()->all());

            return $project;
        });
    }
}
