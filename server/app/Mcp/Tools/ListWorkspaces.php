<?php

namespace App\Mcp\Tools;

use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('List the client workspaces of this agency that you can build in.')]
#[IsReadOnly]
class ListWorkspaces extends BuilderTool
{
    protected function respond(Request $request): array
    {
        $agency = $this->context->requireAgency();
        $workspaces = $agency->workspaces()->visibleTo($this->context->user(), $agency)->withCount(['templates', 'blocks'])->orderBy('name')->get();

        return [
            'agency' => $agency->name,
            'workspaces' => $workspaces->map(fn ($w) => [
                'slug' => $w->slug,
                'name' => $w->name,
                'templates' => $w->templates_count,
                'blocks' => $w->blocks_count,
            ])->all(),
        ];
    }
}
