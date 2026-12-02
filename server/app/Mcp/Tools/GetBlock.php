<?php

namespace App\Mcp\Tools;

use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Validation\ValidationException;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('Read one block: its MJML source as written.')]
#[IsReadOnly]
class GetBlock extends BuilderTool
{
    public function schema(JsonSchema $schema): array
    {
        return [
            'workspace' => $this->workspaceArgument($schema),
            'slug' => $schema->string()->description('The block slug, from list-blocks.')->required(),
        ];
    }

    protected function respond(Request $request): array
    {
        $workspace = $this->context->workspace($request->get('workspace'));
        $block = $workspace->blocks()->where('slug', (string) $request->get('slug'))->first()
            ?? throw ValidationException::withMessages(['slug' => 'No block with that slug. Call list-blocks.']);

        return $block->only(['slug', 'name', 'description', 'mjml']);
    }
}
