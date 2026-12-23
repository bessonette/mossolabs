<?php

namespace App\Services;

/**
 * What became of one address. `status` is the last HTTP status seen (null when nothing
 * answered or the address was refused), `finalUrl` where the redirects ended (null without
 * any), `error` a sentence for the person when there is no status to show.
 */
final readonly class LinkResult
{
    public function __construct(
        public string $url,
        public ?int $status = null,
        public ?string $finalUrl = null,
        public int $redirects = 0,
        public ?string $error = null,
    ) {}

    public function ok(): bool
    {
        return $this->error === null && $this->status !== null && $this->status < 400;
    }
}
