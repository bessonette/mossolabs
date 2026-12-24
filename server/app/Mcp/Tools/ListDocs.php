<?php

namespace App\Mcp\Tools;

use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('List a workspace\'s knowledge: notes and docs about the client (brand voice, sending details, contacts, do\'s and don\'ts). Read the ones that bear on the task with read-doc before writing for the client.')]
#[IsReadOnly]
class ListDocs extends BuilderTool
{
    public function schema(JsonSchema $schema): array
    {
        return ['workspace' => $this->workspaceArgument($schema)];
    }

    protected function respond(Request $request): array
    {
        $workspace = $this->context->workspace($request->get('workspace'));

        return [
            'docs' => $workspace->docs()->orderBy('title')->orderBy('id')->get(['id', 'title', 'updated_at'])->map(fn ($d) => [
                'id' => $d->id,
                'title' => $d->title,
                'updated_at' => $d->updated_at?->toJSON(),
            ])->all(),
        ];
    }
}
