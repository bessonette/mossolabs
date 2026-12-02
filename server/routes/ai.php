<?php

use App\Http\Controllers\Api\AgentImageController;
use App\Mcp\Servers\MossoServer;
use Illuminate\Support\Facades\Route;
use Laravel\Mcp\Facades\Mcp;

// The MCP server for a developer's agent: POST /mcp with `Authorization: Bearer <API token>`.
// The token is made in the app (Settings → API tokens) and bound to one agency.
Mcp::web('/mcp', MossoServer::class)->middleware(['auth:sanctum', 'mcp-token', 'throttle:120,1']);

// Image upload for the same agents and tokens (multipart; see the `list-images` tool).
Route::post('/mcp/workspaces/{workspace}/images', [AgentImageController::class, 'store'])
    ->middleware(['auth:sanctum', 'mcp-token', 'throttle:60,1']);
