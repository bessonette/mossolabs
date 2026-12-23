<?php

namespace App\Mcp\Tools\Concerns;

use App\Http\Resources\ProjectResource;
use App\Models\Project;
use App\Models\Workspace;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\JsonSchema\Types\Type;
use Illuminate\Validation\ValidationException;

/** For the project tools: find a project through its workspace, and return one whole. */
trait WorksOnProjects
{
    protected function projectArgument(JsonSchema $schema): Type
    {
        return $schema->integer()->description('The project id, from list-projects.')->required();
    }

    protected function project(Workspace $workspace, mixed $id): Project
    {
        return $workspace->projects()->find((int) $id)
            ?? throw ValidationException::withMessages(['project' => 'No project with that id in this workspace. Call list-projects.']);
    }

    /** @return array<string, mixed> */
    protected function whole(Workspace $workspace, Project $project): array
    {
        return [
            ...(new ProjectResource($project->loadForResource()))->resolve(),
            'url' => $this->context->editorUrl($workspace, "/projects/{$project->id}"),
        ];
    }

    protected function dateArgument(JsonSchema $schema, string $what): Type
    {
        return $schema->string()->description("$what, as YYYY-MM-DD.");
    }
}
