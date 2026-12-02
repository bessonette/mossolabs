<?php

namespace Tests\Concerns;

use Illuminate\Testing\TestResponse;

/**
 * Exact-key assertions for API Resource responses. assertJsonStructure only checks
 * presence; the client's generated types need the key set to be exactly what the
 * Resource's `@scramble-return` docblock declares — no more, no less.
 */
trait AssertsJsonKeys
{
    /** Assert the response body (or the object at $path) has exactly these keys, in order. */
    protected function assertExactKeys(array $expected, TestResponse $response, ?string $path = null): void
    {
        $actual = $path === null ? $response->json() : $response->json($path);

        $this->assertIsArray($actual, "Expected an object at '".($path ?? '$')."'");
        $this->assertSame($expected, array_keys($actual), "Key set mismatch at '".($path ?? '$')."'");
    }
}
