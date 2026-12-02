<?php

namespace App\Mcp\Tools;

use App\Http\Requests\Builder\TemplateRules;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Validation\ValidationException;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;

#[Description('Create an email template, or update one when `id` is given (send only what changes). The MJML is rendered first and its issues and warnings are returned; the template is saved either way, so fix what is reported and save again. Returns the `url` where a person opens it in the editor.')]
class SaveTemplate extends BuilderTool
{
    public function schema(JsonSchema $schema): array
    {
        return [
            'workspace' => $this->workspaceArgument($schema),
            'id' => $schema->integer()->description('The template to update. Leave out to create a new one.'),
            'name' => $schema->string()->description('Required when creating.'),
            'subject' => $schema->string()->description('The subject line.'),
            'preheader' => $schema->string()->description('The preview text shown after the subject in an inbox.'),
            'mjml' => $schema->string()->description('The full email: <mjml><mj-body>…</mj-body></mjml>.'),
            'overlay' => $schema->string()->description('Name of the overlay style this template wears; an empty string takes it off.'),
        ];
    }

    protected function respond(Request $request): array
    {
        $this->context->ensureWritable();
        $workspace = $this->context->workspace($request->get('workspace'));
        $template = $request->get('id') === null ? null : ($workspace->templates()->find((int) $request->get('id'))
            ?? throw ValidationException::withMessages(['id' => 'No template with that id. Call list-templates.']));

        $data = $request->validate([
            'name' => [$template ? 'sometimes' : 'required', 'string', 'max:120'],
            'subject' => ['sometimes', 'nullable', 'string', 'max:255'],
            'preheader' => ['sometimes', 'nullable', 'string', 'max:255'],
            'mjml' => [$template ? 'sometimes' : 'required', 'string', 'max:'.TemplateRules::MAX_MJML],
        ]);
        if ($request->has('overlay')) {
            $data['style_id'] = $this->context->overlay($workspace, $request->get('overlay'))?->id;
        }

        $template ? $template->update($data) : $template = $workspace->templates()->create($data);

        return [
            'id' => $template->id,
            'name' => $template->name,
            'saved' => true,
            ...$this->report($this->renderer->render($workspace, $template->mjml, $template->style, $template->subject, $template->preheader)),
            'url' => $this->context->editorUrl($workspace, "/t/{$template->id}"),
        ];
    }
}
