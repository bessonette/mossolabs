<?php

namespace App\Services;

/**
 * What a render gives back. `warnings` come from assembly (a block that does not exist, an
 * undefined variable), `issues` from MJML's validator; both carry a `message` and, when
 * known, the `line` in the source that was rendered.
 */
final readonly class RenderResult
{
    /**
     * @param  list<array{message: string, line?: int}>  $warnings
     * @param  list<array{message: string, line?: int, tagName?: string}>  $issues
     */
    public function __construct(public string $html, public array $warnings, public array $issues) {}

    public function clean(): bool
    {
        return $this->html !== '' && $this->warnings === [] && $this->issues === [];
    }
}
