<?php

namespace App\Mcp\Tools;

use App\Http\Requests\Builder\TemplateRules;
use App\Models\Block;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Support\Arr;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;

#[Description('Create a reusable block, or update the one that already has this slug. A block is an MJML fragment (usually one or more <mj-section>), not a full <mjml> document. Its issues and warnings are returned; it is saved either way. Changing a block changes every email that includes it.')]
class SaveBlock extends BuilderTool
{
    public function schema(JsonSchema $schema): array
    {
        return [
            'workspace' => $this->workspaceArgument($schema),
            'slug' => $schema->string()->description('Lowercase letters, digits, - and _. This is what <mj-include path="…" /> refers to; it cannot change later.')->required(),
            'name' => $schema->string()->description('Required when creating.'),
            'description' => $schema->string()->description('One line on what the block is for.'),
            'mjml' => $schema->string()->description('The fragment.'),
        ];
    }

    protected function respond(Request $request): array
    {
        $this->context->ensureWritable();
        $workspace = $this->context->workspace($request->get('workspace'));
        $block = $workspace->blocks()->where('slug', (string) $request->get('slug'))->first();

        $data = $request->validate([
            'slug' => ['required', 'string', 'max:80', 'regex:'.Block::SLUG_PATTERN],
            'name' => [$block ? 'sometimes' : 'required', 'string', 'max:120'],
            'description' => ['sometimes', 'nullable', 'string', 'max:255'],
            'mjml' => [$block ? 'sometimes' : 'required', 'string', 'max:'.TemplateRules::MAX_MJML],
        ]);

        $created = $block === null;
        $block ? $block->update(Arr::except($data, 'slug')) : $block = $workspace->blocks()->create($data);

        return [
            'slug' => $block->slug,
            'name' => $block->name,
            'saved' => true,
            'created' => $created,
            ...$this->report($this->renderer->render($workspace, $block->mjml)),
            'url' => $this->context->editorUrl($workspace, "/blocks/{$block->id}"),
        ];
    }
}
