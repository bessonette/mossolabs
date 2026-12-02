<?php

namespace App\Mcp\Tools;

use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('List the email templates of a workspace, most recently edited first.')]
#[IsReadOnly]
class ListTemplates extends BuilderTool
{
    public function schema(JsonSchema $schema): array
    {
        return ['workspace' => $this->workspaceArgument($schema)];
    }

    protected function respond(Request $request): array
    {
        $workspace = $this->context->workspace($request->get('workspace'));

        return [
            'templates' => $workspace->templates()->with('style')->latest('updated_at')->latest('id')->get()->map(fn ($t) => [
                'id' => $t->id,
                'name' => $t->name,
                'subject' => $t->subject,
                'overlay' => $t->style?->name,
                'updated_at' => $t->updated_at?->toJSON(),
            ])->all(),
        ];
    }
}
