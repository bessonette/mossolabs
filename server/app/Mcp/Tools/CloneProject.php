<?php

namespace App\Mcp\Tools;

use App\Mcp\Tools\Concerns\WorksOnProjects;
use App\Services\ProjectBuilder;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;

#[Description('Start a project as a copy of an earlier one in the same workspace (a monthly newsletter, a recurring campaign): the same deliverables and tasks, given to the same people. Nothing in the copy is done or signed off, and it has no brief and no template links. `shift_days` moves every date.')]
class CloneProject extends BuilderTool
{
    use WorksOnProjects;

    public function schema(JsonSchema $schema): array
    {
        return [
            'workspace' => $this->workspaceArgument($schema),
            'project' => $this->projectArgument($schema),
            'name' => $schema->string()->description('The name of the new project.')->required(),
            'code' => $schema->string()->description('Its job number.'),
            'shift_days' => $schema->integer()->description('Move every date by this many days (30 for the next month). Default 0.'),
        ];
    }

    protected function respond(Request $request): array
    {
        $this->context->ensureWritable();
        $workspace = $this->context->workspace($request->get('workspace'));
        $source = $this->project($workspace, $request->get('project'));

        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'code' => ['sometimes', 'nullable', 'string', 'max:40'],
            'shift_days' => ['sometimes', 'integer', 'between:-3660,3660'],
        ]);

        return $this->whole($workspace, app(ProjectBuilder::class)->clone($source, $data));
    }
}
