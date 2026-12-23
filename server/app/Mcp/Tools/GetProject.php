<?php

namespace App\Mcp\Tools;

use App\Mcp\Tools\Concerns\WorksOnProjects;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('Read one project whole: its brief, its deliverables with their tasks, and `tasks`, the ones that belong to the project alone. The `flags` of a deliverable say where its tasks and its status disagree: `ready_for_review` (every task done, not yet put in review), `open_tasks` (signed off with tasks open), `no_tasks`, `overdue`.')]
#[IsReadOnly]
class GetProject extends BuilderTool
{
    use WorksOnProjects;

    public function schema(JsonSchema $schema): array
    {
        return ['workspace' => $this->workspaceArgument($schema), 'project' => $this->projectArgument($schema)];
    }

    protected function respond(Request $request): array
    {
        $workspace = $this->context->workspace($request->get('workspace'));

        return $this->whole($workspace, $this->project($workspace, $request->get('project')));
    }
}
