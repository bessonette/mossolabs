<?php

namespace App\Mcp\Tools;

use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('List the reusable blocks of a workspace. Include one in MJML with <mj-include path="slug" />.')]
#[IsReadOnly]
class ListBlocks extends BuilderTool
{
    public function schema(JsonSchema $schema): array
    {
        return ['workspace' => $this->workspaceArgument($schema)];
    }

    protected function respond(Request $request): array
    {
        $workspace = $this->context->workspace($request->get('workspace'));

        return [
            'blocks' => $workspace->blocks()->orderBy('name')->get()->map(fn ($b) => [
                'slug' => $b->slug,
                'name' => $b->name,
                'description' => $b->description,
            ])->all(),
        ];
    }
}
