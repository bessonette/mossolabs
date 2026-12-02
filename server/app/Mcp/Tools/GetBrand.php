<?php

namespace App\Mcp\Tools;

use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('The workspace brand: the variables (use as var(--name)) and mj-class names its emails can use, with their values, the brand CSS, and the overlays available. Pass `overlay` to see the values under that overlay.')]
#[IsReadOnly]
class GetBrand extends BuilderTool
{
    public function schema(JsonSchema $schema): array
    {
        return ['workspace' => $this->workspaceArgument($schema), 'overlay' => $this->overlayArgument($schema)];
    }

    protected function respond(Request $request): array
    {
        $workspace = $this->context->workspace($request->get('workspace'));
        $overlay = $this->context->overlay($workspace, $request->get('overlay'));
        $brand = $workspace->brand();

        return [
            ...$this->renderer->describe($workspace, $overlay),
            'css' => trim(($brand->css ?? '')."\n".($overlay?->css ?? '')),
            'applied_overlay' => $overlay?->name,
            'overlays' => $workspace->styles()->where('is_base', false)->orderBy('name')->pluck('name')->all(),
        ];
    }
}
