<?php

namespace App\Http\Requests\Projects;

use App\Enums\DeliverableKind;
use App\Enums\DeliverableStatus;
use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use App\Enums\WorkStage;
use App\Models\Project;
use App\Models\Workspace;
use App\Services\Projects\TaskDependencies;
use Illuminate\Validation\Rule;

/**
 * The rules for projects, deliverables and tasks, shared by the HTTP requests and the MCP
 * tools. Written out key by key (no loops) so Scramble reads the request bodies from them.
 * People (`owner_id`, `assignee_id`) must be able to open the workspace; a template must be its own.
 */
class ProjectRules
{
    public const MAX_BRIEF = 100_000;

    /** A project's own fields, without `name`. @return array<string, mixed> */
    public static function project(Workspace $workspace): array
    {
        return [
            'code' => ['sometimes', 'nullable', 'string', 'max:40'],
            'brief' => ['sometimes', 'nullable', 'string', 'max:'.self::MAX_BRIEF],
            'due_on' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'owner_id' => ['sometimes', 'nullable', 'integer', Rule::in(self::people($workspace))],
            'stage_dates' => ['sometimes', 'nullable', 'array:copy,design,build,review'],
            'stage_dates.copy' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'stage_dates.design' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'stage_dates.build' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'stage_dates.review' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
        ];
    }

    /** The deliverables a project is created with, each with its tasks. @return array<string, mixed> */
    public static function deliverables(Workspace $workspace): array
    {
        return [
            'deliverables' => ['sometimes', 'array', 'list', 'max:50'],
            'deliverables.*.name' => ['required', 'string', 'max:160'],
            'deliverables.*.kind' => ['sometimes', Rule::enum(DeliverableKind::class)],
            'deliverables.*.description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'deliverables.*.due_on' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'deliverables.*.owner_id' => ['sometimes', 'nullable', 'integer', Rule::in(self::people($workspace))],
            // The kind's default tasks. Left out: added when no `tasks` are given.
            'deliverables.*.checklist' => ['sometimes', 'boolean'],
            'deliverables.*.tasks' => ['sometimes', 'array', 'list', 'max:50'],
            'deliverables.*.tasks.*.title' => ['required', 'string', 'max:200'],
            'deliverables.*.tasks.*.stage' => ['sometimes', 'nullable', Rule::enum(WorkStage::class)],
            'deliverables.*.tasks.*.due_on' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'deliverables.*.tasks.*.assignee_id' => ['sometimes', 'nullable', 'integer', Rule::in(self::people($workspace))],
        ];
    }

    public static function projectStatus(): array
    {
        return ['status' => ['sometimes', Rule::enum(ProjectStatus::class)]];
    }

    /** One deliverable's fields, without `name`. @return array<string, mixed> */
    public static function deliverable(Workspace $workspace): array
    {
        return [
            'kind' => ['sometimes', Rule::enum(DeliverableKind::class)],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'due_on' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'owner_id' => ['sometimes', 'nullable', 'integer', Rule::in(self::people($workspace))],
            'template_id' => ['sometimes', 'nullable', 'integer', Rule::exists('templates', 'id')->where('workspace_id', $workspace->id)],
            'status' => ['sometimes', Rule::enum(DeliverableStatus::class)],
        ];
    }

    /** One task's fields, without `title`. @return array<string, mixed> */
    public static function task(Workspace $workspace, Project $project): array
    {
        return [
            'deliverable_id' => ['sometimes', 'nullable', 'integer', Rule::exists('deliverables', 'id')->where('project_id', $project->id)],
            'stage' => ['sometimes', 'nullable', Rule::enum(WorkStage::class)],
            'due_on' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'assignee_id' => ['sometimes', 'nullable', 'integer', Rule::in(self::people($workspace))],
            // The board's column; wins over `done`, the older yes/no, which is still accepted.
            'status' => ['sometimes', Rule::enum(TaskStatus::class)],
            'done' => ['sometimes', 'boolean'],
            // The tasks of this project it waits on: the whole list each time ([] clears it). Loops are
            // TaskDependencies' to refuse.
            'waits_on' => ['sometimes', 'array', 'max:'.TaskDependencies::MAX],
            'waits_on.*' => ['integer', 'distinct', Rule::exists('tasks', 'id')->where('project_id', $project->id)],
        ];
    }

    /** @return list<int> */
    private static function people(Workspace $workspace): array
    {
        return once(fn () => $workspace->people()->pluck('id')->all());
    }
}
