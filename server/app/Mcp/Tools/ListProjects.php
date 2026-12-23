<?php

namespace App\Mcp\Tools;

use App\Enums\ProjectStatus;
use App\Http\Resources\ProjectSummaryResource;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('List the projects of a workspace, soonest due first: each with its deliverables, their status and flags, and two counts kept apart (deliverables signed off, tasks done). Also returns `people`: who work in this workspace can be given to (their `id` is what owner_id and assignee_id take).')]
#[IsReadOnly]
class ListProjects extends BuilderTool
{
    public function schema(JsonSchema $schema): array
    {
        return [
            'workspace' => $this->workspaceArgument($schema),
            'status' => $schema->string()->enum(array_column(ProjectStatus::cases(), 'value'))->description('Only projects with this status. Leave out for all.'),
        ];
    }

    protected function respond(Request $request): array
    {
        $workspace = $this->context->workspace($request->get('workspace'));
        $status = ProjectStatus::tryFrom((string) $request->get('status'));

        $projects = $workspace->projects()
            ->when($status, fn ($q) => $q->where('status', $status))
            ->with(['workspace', 'owner', 'tasks', 'deliverables'])
            ->orderByRaw('due_on is null')->orderBy('due_on')->orderBy('name')->orderBy('id')
            ->get();

        return [
            'projects' => ProjectSummaryResource::collection($projects)->resolve(),
            'people' => $workspace->people()->get(['id', 'name'])->map->only(['id', 'name'])->all(),
        ];
    }
}
