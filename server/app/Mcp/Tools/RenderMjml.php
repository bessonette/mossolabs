<?php

namespace App\Mcp\Tools;

use App\Http\Requests\Builder\TemplateRules;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('Check MJML without saving it: assembles it the way the editor does (blocks, brand, overlay, variables), compiles it and returns MJML validation issues and assembly warnings with line numbers. `ok` is true when there are none. Set `include_html` to also get the compiled HTML.')]
#[IsReadOnly]
class RenderMjml extends BuilderTool
{
    public function schema(JsonSchema $schema): array
    {
        return [
            'workspace' => $this->workspaceArgument($schema),
            'mjml' => $schema->string()->description('A full email (<mjml>…</mjml>) or a fragment such as a block.')->required(),
            'overlay' => $this->overlayArgument($schema),
            'include_html' => $schema->boolean()->description('Also return the compiled HTML. It is long: ask only when you need it.'),
        ];
    }

    protected function respond(Request $request): array
    {
        $data = $request->validate([
            'mjml' => ['required', 'string', 'max:'.TemplateRules::MAX_MJML],
            'include_html' => ['nullable', 'boolean'],
        ]);
        $workspace = $this->context->workspace($request->get('workspace'));
        $result = $this->renderer->render($workspace, $data['mjml'], $this->context->overlay($workspace, $request->get('overlay')));

        return [...$this->report($result), ...(($data['include_html'] ?? false) ? ['html' => $result->html] : [])];
    }
}
