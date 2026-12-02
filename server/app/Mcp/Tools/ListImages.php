<?php

namespace App\Mcp\Tools;

use App\Models\Asset;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('List the images hosted for a workspace and how to upload more. Refer to one in MJML by its `reference` (src="asset:hero.png"), never by URL. `public_url` shows the image with a "preview" band across the bottom: hosting here is for building and proofing, and exports point at the client\'s own image host.')]
#[IsReadOnly]
class ListImages extends BuilderTool
{
    public function schema(JsonSchema $schema): array
    {
        return ['workspace' => $this->workspaceArgument($schema)];
    }

    protected function respond(Request $request): array
    {
        $workspace = $this->context->workspace($request->get('workspace'));
        $upload = url("/mcp/workspaces/{$workspace->slug}/images");

        return [
            'images' => $workspace->assets()->orderBy('name')->get()->map(fn (Asset $a) => [
                'name' => $a->name,
                'reference' => "asset:{$a->name}",
                'width' => $a->width,
                'height' => $a->height,
                'public_url' => $a->publicUrl(),
            ])->all(),
            'upload' => [
                'how' => 'POST the file as multipart field "file" with the same bearer token as this server. Optional fields: "name" (defaults to the file name) and "replace" (1 to overwrite an image of that name). JPEG, PNG, GIF or WebP, up to '.round(config('builder.asset_max_kb') / 1024, 1).' MB and 4000 px a side. The answer has the "reference" to use.',
                'url' => $upload,
                'example' => "curl -sS -X POST '$upload' -H 'Authorization: Bearer <token>' -H 'Accept: application/json' -F 'file=@hero.png'",
            ],
        ];
    }
}
