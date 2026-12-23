<?php

namespace App\Mcp\Tools;

use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Validation\ValidationException;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('Read one email template: its MJML source as written (blocks not expanded), subject, preheader, overlay and its own variables (`var(--name)` values that its blocks see too) and campaign tracking (`utm`).')]
#[IsReadOnly]
class GetTemplate extends BuilderTool
{
    public function schema(JsonSchema $schema): array
    {
        return [
            'workspace' => $this->workspaceArgument($schema),
            'id' => $schema->integer()->description('The template id, from list-templates.')->required(),
        ];
    }

    protected function respond(Request $request): array
    {
        $workspace = $this->context->workspace($request->get('workspace'));
        $template = $workspace->templates()->with('style')->find((int) $request->get('id'))
            ?? throw ValidationException::withMessages(['id' => 'No template with that id. Call list-templates.']);

        return [
            ...$template->only(['id', 'name', 'subject', 'preheader', 'mjml', 'variables']),
            'utm' => (object) $template->utm,
            'overlay' => $template->style?->name,
            'url' => $this->context->editorUrl($workspace, "/t/{$template->id}"),
        ];
    }
}
