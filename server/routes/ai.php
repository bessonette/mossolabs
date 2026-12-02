<?php

use App\Mcp\Servers\MossoServer;
use Laravel\Mcp\Facades\Mcp;

// The MCP server for a developer's agent: POST /mcp with `Authorization: Bearer <API token>`.
// The token is made in the app (Settings → API tokens) and bound to one agency.
Mcp::web('/mcp', MossoServer::class)->middleware(['auth:sanctum', 'mcp-token', 'throttle:120,1']);
