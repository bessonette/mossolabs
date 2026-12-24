<?php

namespace App\Services\Fonts;

use Illuminate\Process\Exceptions\ProcessTimedOutException;
use Illuminate\Support\Facades\Process;
use RuntimeException;

/**
 * Turns a TTF or OTF file into WOFF2 for websites (about a third of the size) by running
 * `node resources/render/woff2.cjs` (Google's encoder in WebAssembly, built from client/render
 * by `npm run build:render`). Brotli at its best quality takes seconds for a large font, so it
 * runs on the queue (MakeWebFont), never in a request.
 */
class WebFont
{
    /** Seconds a conversion may take: a 2 MB font takes about 10. */
    public const TIMEOUT = 120;

    /** @throws RuntimeException when node fails or answers with something that is not WOFF2 */
    public function convert(string $bytes): string
    {
        try {
            $result = Process::timeout(self::TIMEOUT)
                ->input($bytes)
                ->run([config('builder.node'), resource_path('render/woff2.cjs')]);
        } catch (ProcessTimedOutException) {
            throw new RuntimeException('Making the web font took too long.');
        }
        $out = $result->output();
        if ($result->failed() || ! str_starts_with($out, 'wOF2')) {
            throw new RuntimeException('The web font could not be made: '.(trim($result->errorOutput()) ?: 'no answer from node.'));
        }

        return $out;
    }
}
