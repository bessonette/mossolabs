<?php

namespace App\Mcp\Tools;

use App\Mcp\McpContext;
use App\Services\EmailRenderer;
use App\Services\RenderFailed;
use App\Services\RenderResult;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\JsonSchema\Types\Type;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\ResponseFactory;
use Laravel\Mcp\Server\Tool;

/**
 * Base of every tool: `respond()` does the work and returns plain data; a failed render
 * becomes a tool error the agent can read. Validation and authorization errors thrown
 * inside are turned into tool errors by the framework.
 */
abstract class BuilderTool extends Tool
{
    public function __construct(protected McpContext $context, protected EmailRenderer $renderer) {}

    /** @return array<string, mixed> */
    abstract protected function respond(Request $request): array;

    public function handle(Request $request): Response|ResponseFactory
    {
        try {
            return Response::structured($this->respond($request));
        } catch (RenderFailed $e) {
            report($e);

            return Response::error($e->getMessage());
        }
    }

    protected function workspaceArgument(JsonSchema $schema): Type
    {
        return $schema->string()->description('The workspace slug, from list-workspaces.')->required();
    }

    protected function overlayArgument(JsonSchema $schema): Type
    {
        return $schema->string()->description('Name of an overlay style to apply on top of the brand, from get-brand. Leave out for the brand alone.');
    }

    /** @return array{ok: bool, issues: list<array<string, mixed>>, warnings: list<array<string, mixed>>} */
    protected function report(RenderResult $result): array
    {
        return ['ok' => $result->clean(), 'issues' => $result->issues, 'warnings' => $result->warnings];
    }
}
