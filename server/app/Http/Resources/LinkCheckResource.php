<?php

namespace App\Http\Resources;

use App\Services\LinkResult;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * What one address answered. `status` is null when nothing answered or the address was
 * refused (then `error` says why). `final_url` is where its redirects ended, null without any.
 *
 * @mixin LinkResult
 */
class LinkCheckResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   url: string,
     *   ok: bool,
     *   status: ?int,
     *   final_url: ?string,
     *   redirects: int,
     *   error: ?string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'url' => $this->url,
            'ok' => $this->ok(),
            'status' => $this->status,
            'final_url' => $this->finalUrl,
            'redirects' => $this->redirects,
            'error' => $this->error,
        ];
    }
}
