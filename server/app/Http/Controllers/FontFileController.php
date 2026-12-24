<?php

namespace App\Http\Controllers;

use App\Models\Font;
use App\Services\Fonts\Fonts;
use Symfony\Component\HttpFoundation\Response;

/**
 * Font files for clients' websites (prefix /f, outside /api, public): a client's upload at
 * `/f/{public_id}.woff2` (its WOFF2 copy, once made) or `/f/{public_id}.{format}` (the original) and a bundled one at `/f/b/{key}.woff2`. Loaded by the embed script
 * on any site, so open to every origin (fonts need CORS), never with credentials, and cached for
 * a year: a file never changes under its address (a new upload gets a new one).
 */
class FontFileController extends Controller
{
    /**
     * Client font file
     */
    public function show(string $publicId, string $format): Response
    {
        $font = Font::where('public_id', $publicId)->first();
        $bytes = match (true) {
            $font === null => null,
            $format === 'woff2' => $font->web_size !== null ? Font::disk()->get($font->webPath()) : null,
            default => $format === $font->format ? Font::disk()->get($font->path()) : null,
        };
        abort_if($bytes === null, 404);

        return $this->font($bytes, $format === 'woff2' ? 'font/woff2' : Font::FORMATS[$format]);
    }

    /**
     * Bundled font file
     */
    public function bundled(string $key): Response
    {
        abort_unless(isset(Fonts::WEB[$key]), 404);

        return $this->font((string) file_get_contents(resource_path('fonts/web/'.Fonts::WEB[$key]['file'])), 'font/woff2');
    }

    private function font(string $bytes, string $type): Response
    {
        return response($bytes, 200, [
            'Content-Type' => $type,
            'Cache-Control' => 'public, max-age=31536000, immutable',
            'Access-Control-Allow-Origin' => '*',
            'Cross-Origin-Resource-Policy' => 'cross-origin',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
