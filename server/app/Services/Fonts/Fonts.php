<?php

namespace App\Services\Fonts;

use App\Models\Font;
use App\Services\Countdowns\CountdownGif;
use Illuminate\Support\Str;

/**
 * The fonts a client can use beyond its website's own: the bundled ones (open licences,
 * resources/fonts) and its uploads (Font).
 *
 * - On a website, a pop-up names one by a family of ours, so it is never confused with a font the
 *   site loads itself: `Mosso Anton` (bundled, served as a small Latin web font from
 *   resources/fonts/web) or `Mosso F12` (upload 12). Publishing keeps the ones a pop-up uses
 *   (`published_fonts`), and the embed script loads them. client/src/lib/popups/fonts.ts names them alike.
 * - In an email image, a look names one by key: `anton` (CountdownGif::FONTS) or `u:12`.
 */
class Fonts
{
    /** The bundled fonts served to websites, by key: their family on a site, weight and web file. */
    public const WEB = [
        'lato' => ['family' => 'Mosso Lato', 'weight' => 700, 'file' => 'lato.woff2'],
        'lato-black' => ['family' => 'Mosso Lato Black', 'weight' => 900, 'file' => 'lato-black.woff2'],
        'archivo-black' => ['family' => 'Mosso Archivo Black', 'weight' => 400, 'file' => 'archivo-black.woff2'],
        'anton' => ['family' => 'Mosso Anton', 'weight' => 400, 'file' => 'anton.woff2'],
        'bebas-neue' => ['family' => 'Mosso Bebas Neue', 'weight' => 400, 'file' => 'bebas-neue.woff2'],
        'fjalla-one' => ['family' => 'Mosso Fjalla One', 'weight' => 400, 'file' => 'fjalla-one.woff2'],
        'alfa-slab-one' => ['family' => 'Mosso Alfa Slab One', 'weight' => 400, 'file' => 'alfa-slab-one.woff2'],
        'abril-fatface' => ['family' => 'Mosso Abril Fatface', 'weight' => 400, 'file' => 'abril-fatface.woff2'],
        'space-mono' => ['family' => 'Mosso Space Mono', 'weight' => 700, 'file' => 'space-mono.woff2'],
    ];

    /**
     * The validation rule for an email image's font: a bundled key, or `u:{id}` of one of this
     * workspace's uploads (or of a deleted one).
     *
     * @return list<mixed>
     */
    public static function keyRule(int $workspaceId): array
    {
        return ['sometimes', 'string', function (string $attribute, mixed $value, \Closure $fail) use ($workspaceId) {
            if (! is_string($value)) {
                return; // the `string` rule says so
            }
            if (array_key_exists($value, CountdownGif::FONTS)) {
                return;
            }
            // One of this client's uploads, or one since deleted (a look keeps naming it and draws in
            // sans, so a countdown or goal that used it can still be saved); never another client's.
            if (preg_match('/^u:(\d+)$/', $value, $m)) {
                $font = Font::find((int) $m[1]);
                if ($font === null || $font->workspace_id === $workspaceId) {
                    return;
                }
            }
            $fail('Choose one of the fonts offered.');
        }];
    }

    /** @return list<string> the bundled keys, for an `in` rule where uploads cannot be named */
    public static function bundled(): array
    {
        return array_keys(CountdownGif::FONTS);
    }

    /**
     * The file GD draws a look's font with: a bundled one, or an upload of this workspace copied
     * from the disk to a local cache (GD reads only local files). A font that is no longer there
     * (an upload since deleted) draws in the plain sans serif.
     */
    public function path(string $key, ?int $workspaceId): string
    {
        $fallback = resource_path('fonts/'.CountdownGif::FONTS['sans']);
        if (isset(CountdownGif::FONTS[$key])) {
            return resource_path('fonts/'.CountdownGif::FONTS[$key]);
        }
        if ($workspaceId === null || ! preg_match('/^u:(\d+)$/', $key, $m)) {
            return $fallback;
        }
        $font = Font::where('workspace_id', $workspaceId)->find((int) $m[1]);
        if ($font === null) {
            return $fallback;
        }
        $local = storage_path("app/font-cache/{$font->public_id}.{$font->format}");
        if (is_file($local)) {
            return $local;
        }
        $bytes = Font::disk()->get($font->path());
        if ($bytes === null) {
            return $fallback;
        }
        // Written whole under a name of its own, then renamed into place: two draws at once each
        // write their own copy, and the cache never holds half a file.
        @mkdir(dirname($local), 0775, true);
        $tmp = $local.'.'.Str::random(12).'.tmp';
        if (@file_put_contents($tmp, $bytes) !== strlen($bytes) || ! @rename($tmp, $local)) {
            @unlink($tmp);
        }

        return is_file($local) ? $local : $fallback;
    }

    /**
     * What a website loads for the families a pop-up uses (its render lists them): each one of
     * ours that exists, with its URL and weight. A family not ours, or an upload of another
     * workspace or since deleted, is left out (the pop-up's fallback stack takes over).
     *
     * @param  list<string>  $families
     * @return list<array{family: string, url: string, weight: int}>
     */
    public function forSite(array $families, int $workspaceId): array
    {
        $out = [];
        $byFamily = collect(self::WEB)->mapWithKeys(fn ($f, $key) => [$f['family'] => [...$f, 'key' => $key]]);
        foreach (array_unique($families) as $family) {
            if ($web = $byFamily->get($family)) {
                $out[] = ['family' => $family, 'url' => route('font.bundled', $web['key']), 'weight' => $web['weight']];
            } elseif (preg_match('/^Mosso F(\d+)$/', $family, $m) && ($font = Font::where('workspace_id', $workspaceId)->find((int) $m[1]))) {
                $out[] = ['family' => $family, 'url' => $font->url(), 'weight' => $font->weight];
            }
        }

        return $out;
    }
}
