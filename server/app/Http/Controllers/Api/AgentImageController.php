<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Builder\StoreAssetRequest;
use App\Mcp\McpContext;
use App\Services\AssetStore;
use Illuminate\Http\JsonResponse;

/**
 * Image upload for agents. MCP tool arguments are JSON, a poor fit for image bytes, so an
 * agent uploads with a plain multipart POST next to the MCP endpoint, using the same API
 * token (routes/ai.php; `list-images` tells it how). Same rules as the app's upload.
 */
class AgentImageController extends Controller
{
    public function store(StoreAssetRequest $request, string $workspace, McpContext $context, AssetStore $store): JsonResponse
    {
        $context->requireAgency()->entitlements()->ensureWritable();
        $asset = $store->store($context->workspace($workspace), $request->file('file'), $request->validated('name'), $request->boolean('replace'));

        return response()->json([
            'name' => $asset->name,
            'reference' => "asset:{$asset->name}",
            'width' => $asset->width,
            'height' => $asset->height,
            'public_url' => $asset->publicUrl(),
        ], 201);
    }
}
