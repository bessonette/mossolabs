<?php

namespace App\Mcp\Tools;

use App\Http\Requests\Builder\TemplateRules;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('Check MJML without saving it: assembles it the way the editor does (blocks, brand, overlay, variables), compiles it and returns MJML validation issues and assembly warnings with line numbers. `ok` is true when there are none. Pass `variables` to check an email with its own `var(--name)` values. Set `include_html` to also get the compiled HTML, `include_text` for its plain-text version.')]
#[IsReadOnly]
class RenderMjml extends BuilderTool
{
    public function schema(JsonSchema $schema): array
    {
        return [
            'workspace' => $this->workspaceArgument($schema),
            'mjml' => $schema->string()->description('A full email (<mjml>…</mjml>) or a fragment such as a block.')->required(),
            'overlay' => $this->overlayArgument($schema),
            'variables' => $schema->array()->items($schema->object(['name' => $schema->string()->required(), 'value' => $schema->string()->required()]))
                ->description('The variables this email sets: [{"name": "cta-url", "value": "https://…"}].'),
            'utm' => $schema->object(['source' => $schema->string(), 'medium' => $schema->string(), 'campaign' => $schema->string(), 'term' => $schema->string(), 'content' => $schema->string()])->description('Campaign tracking to add to every link, as save-template takes it.'),
            'include_html' => $schema->boolean()->description('Also return the compiled HTML. It is long: ask only when you need it.'),
            'include_text' => $schema->boolean()->description('Also return the plain-text version of the email: headings, links with their addresses, lists.'),
        ];
    }

    protected function respond(Request $request): array
    {
        $data = $request->validate([
            'mjml' => ['required', 'string', 'max:'.TemplateRules::MAX_MJML],
            'include_html' => ['nullable', 'boolean'],
            'include_text' => ['nullable', 'boolean'],
            ...TemplateRules::variables(),
            ...TemplateRules::utm(),
        ]);
        $workspace = $this->context->workspace($request->get('workspace'));
        $result = $this->renderer->render($workspace, $data['mjml'], $this->context->overlay($workspace, $request->get('overlay')), variables: $data['variables'] ?? [], utm: array_filter($data['utm'] ?? []));

        return [
            ...$this->report($result),
            ...(($data['include_html'] ?? false) ? ['html' => $result->html] : []),
            ...(($data['include_text'] ?? false) ? ['text' => $result->text] : []),
        ];
    }
}
