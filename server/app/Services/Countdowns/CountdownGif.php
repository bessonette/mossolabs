<?php

namespace App\Services\Countdowns;

use App\Enums\CountdownAfter;
use App\Enums\CountdownMode;
use App\Models\Countdown;
use App\Services\Fonts\Fonts;
use App\Services\ImageBander;
use App\Support\DrawOnce;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use GdImage;
use Illuminate\Support\Facades\Cache;

/**
 * Draws a countdown as an animated GIF for an email: the time left now, then a frame a second
 * for the next minute (an email cannot run a script, so the image is the clock; whoever opens
 * the email later gets a new image). It stops on its last frame. Outlook on Windows shows only
 * the first, which is still the time left at the open.
 *
 * Drawn at twice the width the email shows it at, so it is sharp on a high-density screen.
 * Every frame after the first covers only the digits that change, cut from the first with the
 * new digit drawn in (so tiles, their split and shadow are drawn once). Fonts are bundled
 * (resources/fonts, open licences), so it draws the same everywhere. Only a countdown to a
 * deadline can be drawn: an evergreen one counts from a visitor's first view, which an image
 * cannot know. The look is the pop-up's (lib/looks/countdown.ts) without its motion: a GIF
 * changes a whole second at a time.
 */
class CountdownGif
{
    public const SCALE = 2;

    /** Frames after the first: a minute of seconds. */
    public const SECONDS = 59;

    /** The bundled fonts, by the key a look names (lib/live-elements.ts lists them with their family names). A look may also name a client's upload, `u:{id}` (Fonts::path). */
    public const FONTS = [
        'sans' => 'DejaVuSans-Bold.ttf',
        'serif' => 'DejaVuSerif-Bold.ttf',
        'mono' => 'DejaVuSansMono-Bold.ttf',
        'lato' => 'Lato-Bold.ttf',
        'lato-black' => 'Lato-Black.ttf',
        'archivo-black' => 'ArchivoBlack-Regular.ttf',
        'anton' => 'Anton-Regular.ttf',
        'bebas-neue' => 'BebasNeue-Regular.ttf',
        'fjalla-one' => 'FjallaOne-Regular.ttf',
        'alfa-slab-one' => 'AlfaSlabOne-Regular.ttf',
        'abril-fatface' => 'AbrilFatface-Regular.ttf',
        'space-mono' => 'SpaceMono-Bold.ttf',
    ];

    public const LAYOUTS = ['plain', 'units', 'digits'];

    /** How much darker a split tile's lower half is (lib/looks/countdown.ts `shade`). */
    private const SHADE = 0.08;

    private const UNIT_SECONDS = ['d' => 86_400, 'h' => 3600, 'm' => 60, 's' => 1];

    public function __construct(private readonly ImageBander $bander, private readonly Fonts $fonts) {}

    /**
     * The start of the window `$now` falls in (`countdowns.gif_window` seconds, aligned to the
     * clock so every app instance asks for the same copy). One drawing serves the window.
     */
    public static function windowStart(CarbonInterface $now): CarbonImmutable
    {
        $window = (int) config('countdowns.gif_window');

        return CarbonImmutable::createFromTimestampUTC(intdiv($now->getTimestamp(), $window) * $window);
    }

    /**
     * Where a window's drawing is kept: the countdown as it is stored (`DrawOnce::fingerprint`, so a
     * drawing of the old timing or look finished after a save is never served), banded or not, and
     * the window.
     *
     * @param  array<string, mixed>|null  $stored  raw attributes to key on instead of the current ones
     */
    public static function cacheKey(Countdown $countdown, bool $banded, CarbonInterface $windowStart, ?array $stored = null): string
    {
        $fingerprint = DrawOnce::fingerprint($stored ?? $countdown->getAttributes());

        return "countdown-gif:{$countdown->id}:{$fingerprint}:".(int) $banded.':'.$windowStart->getTimestamp();
    }

    /**
     * Clears the current window's drawings (banded and live) of the countdown as `$stored` holds it.
     *
     * @param  array<string, mixed>  $stored
     */
    public static function forget(Countdown $countdown, array $stored): void
    {
        $start = self::windowStart(now());
        foreach ([true, false] as $banded) {
            Cache::forget(self::cacheKey($countdown, $banded, $start, $stored));
        }
    }

    /**
     * The GIF's bytes at $now. With $banded every frame carries the "preview" band (a preview,
     * a trial, an agency not on a plan).
     *
     * @param  array<string, mixed>|null  $look  overrides the countdown's own look (the dialog's draft)
     */
    public function render(Countdown $countdown, CarbonInterface $now, bool $banded = false, ?array $look = null): string
    {
        $look = Countdown::gifLook($look ?? $countdown->gif);
        $look['font_path'] = $this->fonts->path($look['font'], $countdown->workspace_id);
        $layout = $this->layout($look, $this->secondsLeft($countdown, $now));
        $gif = new GifEncoder($layout['width'], $layout['height']);

        $left = $this->secondsLeft($countdown, $now);
        if ($left === null || $left === 0) {
            $gif->add($this->endFrame($countdown, $look, $layout, $banded), exact: $this->exact($look, $banded));

            return $gif->encode();
        }

        // The first frame in full; then each second only the cells that change, pasted from
        // sprites of the ten digits drawn once.
        $animate = str_ends_with($look['units'], 's');
        [$base] = $this->canvas($look, $layout, decorated: true);
        $canvas = $this->copy($base, 0, 0, $layout['width'], $layout['height']);
        $sprites = [];
        $tiles = $look['layout'] !== 'plain';
        $previous = null;
        for ($k = 0; $k <= ($animate ? min(self::SECONDS, $left) : 0); $k++) {
            $value = $left - $k;
            if ($value === 0 && $countdown->after !== CountdownAfter::Zero && $countdown->after !== CountdownAfter::HidePopup) {
                $gif->add($this->endFrame($countdown, $look, $layout, $banded), exact: $this->exact($look, $banded));
                break;
            }
            $cells = $this->cells($value, $look['units'], $layout['digits']);
            $this->paste($canvas, $base, $look, $layout, $sprites, $cells, $previous);
            if ($banded && ($previous === null || $layout['bandTop'] < $layout['digitBottom'])) {
                $this->bander->drawBand($canvas);
            }
            if ($previous === null) {
                $gif->add($this->copy($canvas, 0, 0, $layout['width'], $layout['height']), exact: $this->exact($look, $banded));
            } else {
                [$x0, $x1] = $this->changed($layout, $previous, $cells);
                $inBand = $banded && $layout['bandTop'] < $layout['digitBottom'];
                // A digit on a flat background needs few colours; on a split tile, more.
                $colours = ($tiles ? 48 : 16) * ($inBand ? 4 : 1);
                $gif->add($this->copy($canvas, $x0, $layout['digitTop'], $x1 - $x0, $layout['digitBottom'] - $layout['digitTop']), $x0, $layout['digitTop'], colours: min(256, $colours), exact: $this->exact($look, $inBand));
            }
            $previous = $cells;
        }

        return $gif->encode();
    }

    /** Whole seconds to the deadline, rounded up (zero at the deadline); null if it has none. */
    public function secondsLeft(Countdown $countdown, CarbonInterface $now): ?int
    {
        if ($countdown->mode !== CountdownMode::Deadline || $countdown->ends_at === null) {
            return null;
        }
        $ms = $countdown->ends_at->getTimestampMs() - $now->getTimestampMs();

        return max(0, (int) ceil($ms / 1000));
    }

    /** The image's size as an email shows it (half the drawn size). */
    public function displaySize(Countdown $countdown, CarbonInterface $now, ?array $look = null): array
    {
        $look = Countdown::gifLook($look ?? $countdown->gif);
        $look['font_path'] = $this->fonts->path($look['font'], $countdown->workspace_id);
        $layout = $this->layout($look, $this->secondsLeft($countdown, $now));

        return ['width' => intdiv($layout['width'], self::SCALE), 'height' => intdiv($layout['height'], self::SCALE)];
    }

    /**
     * Where everything goes. The first unit has as many digits as its value needs (2 to 6);
     * the font size is whatever makes the row fill the width (less the gaps a look fixes).
     *
     * @param  array<string, mixed>  $look
     * @return array<string, mixed>
     */
    private function layout(array $look, ?int $left): array
    {
        $font = $look['font_path'];
        $units = str_split($look['units']);
        $first = $left === null ? 0 : $this->parts($left, $look['units'])[$units[0]];
        // As many digits as the largest unit needs now (2880 minutes is four), up to six.
        $digits = min(6, max(2, strlen((string) $first)));
        $counts = array_map(fn ($i) => $i === 0 ? $digits : 2, array_keys($units));
        $kind = $look['layout'];
        $colon = $look['separator'] === 'colon';

        $width = $look['width'] * self::SCALE;
        $pad = (int) round($width * 0.04);

        // Measured at 100pt, then scaled. A cell is wide enough for any digit (the bundled
        // fonts' are all within a few points of a zero); a digit's tile is also never narrow.
        [$zeroW, $zeroH] = $this->box('0', $font, 100);
        $cell100 = match ($kind) {
            'digits' => max($zeroW * 1.3, $zeroH * 0.9),
            'units' => $zeroW * 1.08,
            default => $zeroW * 1.18,
        };
        $tilePad100 = $kind === 'units' ? $zeroW * 0.3 : 0.0;
        // Between units: a share of the size, or the look's gap (with room for a colon).
        $fixedGap = $look['gap'] !== null ? $look['gap'] * self::SCALE : null;
        $sep100 = $fixedGap === null ? $zeroW * 0.62 : ($colon ? $this->box(':', $font, 80)[0] * 1.8 : 0.0);
        $digitGap = $kind === 'digits' ? $look['digit_gap'] * self::SCALE : 0;

        $fixed = ($fixedGap ?? 0) * (count($units) - 1) + $digitGap * (array_sum($counts) - count($units));
        // Gaps never take more than half the row: past that they shrink with it.
        $room = $width - 2 * $pad;
        $squeeze = $fixed > $room / 2 ? $room / 2 / $fixed : 1.0;
        $fixed *= $squeeze;
        $total100 = array_sum($counts) * $cell100 + count($units) * 2 * $tilePad100 + (count($units) - 1) * $sep100;
        $size = 100 * ($room - $fixed) / $total100;

        $cellWidth = $cell100 * $size / 100;
        $tilePad = $tilePad100 * $size / 100;
        $sepWidth = $sep100 * $size / 100 + ($fixedGap ?? 0) * $squeeze;
        $digitGap *= $squeeze;
        $digitHeight = (int) ceil($zeroH * $size / 100);
        // A tile reaches a third of the digits' height above and below them.
        $tileV = $kind === 'plain' ? 0 : (int) round($digitHeight * 0.32);

        $labels = $look['labels'];
        $labelSize = 0.0;
        $labelHeight = 0;
        $groupWidth = fn (int $n) => $n * $cellWidth + 2 * $tilePad + ($n - 1) * $digitGap;
        if ($labels !== null) {
            $labelSize = $size * 0.2;
            foreach ($units as $i => $unit) {
                $fit = $groupWidth($counts[$i]) * 0.96;
                [$w] = $this->box($labels[$unit], $font, $labelSize);
                if ($w > $fit) {
                    $labelSize *= $fit / $w;
                }
            }
            $labelHeight = (int) ceil($this->box('Hg', $font, $labelSize)[1]);
        }

        $baseline = $pad + $tileV + $digitHeight;
        $bottom = $baseline + $tileV;
        $gap = (int) round($digitHeight * 0.36);
        $labelBaseline = $bottom + $gap + (int) ceil($labelHeight * 0.8);
        $height = $bottom + ($labels !== null ? $gap + $labelHeight : 0) + $pad;
        $height += $height % 2;

        $cells = [];
        $groups = [];
        $tiles = [];
        $separators = [];
        $x = $pad;
        foreach ($units as $i => $unit) {
            $start = $x;
            $x += $tilePad;
            for ($d = 0; $d < $counts[$i]; $d++) {
                $cells[] = $x;
                if ($kind === 'digits') {
                    $tiles[] = [$x, $x + $cellWidth];
                }
                $x += $cellWidth + ($d < $counts[$i] - 1 ? $digitGap : 0);
            }
            $x += $tilePad;
            if ($kind === 'units') {
                $tiles[] = [$start, $x];
            }
            $groups[] = ['x0' => $start, 'x1' => $x, 'unit' => $unit];
            if ($i < count($units) - 1) {
                $separators[] = $x;
                $x += $sepWidth;
            }
        }
        $margin = (int) round($digitHeight * 0.12);

        return [
            'width' => $width, 'height' => $height, 'font' => $font, 'size' => $size, 'digits' => $digits,
            'cellWidth' => $cellWidth, 'cells' => $cells, 'groups' => $groups, 'separators' => $separators,
            'sepWidth' => $sepWidth, 'tiles' => $tiles, 'tileTop' => $baseline - $digitHeight - $tileV, 'tileBottom' => $bottom,
            'digitTop' => max(0, $baseline - $digitHeight - $margin),
            'digitBottom' => min($height, $baseline + $margin), 'baseline' => $baseline,
            'labelSize' => $labelSize, 'labelBaseline' => $labelBaseline, 'pad' => $pad,
            'bandTop' => $height - ImageBander::bandHeight($height),
        ];
    }

    /**
     * Whole units left, largest first; the largest takes what is above it (as lib/embed/live.ts).
     *
     * @return array<string, int>
     */
    private function parts(int $left, string $units): array
    {
        $list = str_split($units);
        $smallest = self::UNIT_SECONDS[end($list)];
        if ($smallest > 1) {
            $left = (int) (ceil($left / $smallest) * $smallest);
        }
        $parts = [];
        foreach ($list as $unit) {
            $parts[$unit] = intdiv($left, self::UNIT_SECONDS[$unit]);
            $left -= $parts[$unit] * self::UNIT_SECONDS[$unit];
        }

        return $parts;
    }

    /** @return list<string> one character a digit cell */
    private function cells(int $left, string $units, int $digits): array
    {
        $out = [];
        foreach (array_values($this->parts($left, $units)) as $i => $value) {
            $n = $i === 0 ? $digits : 2;
            $out = [...$out, ...str_split(str_pad((string) min($value, 10 ** $n - 1), $n, '0', STR_PAD_LEFT))];
        }

        return $out;
    }

    /**
     * The span of cells that differ from the last frame, in pixels.
     *
     * @param  list<string>  $before
     * @param  list<string>  $after
     * @return array{int, int}
     */
    private function changed(array $layout, array $before, array $after): array
    {
        $first = null;
        $last = null;
        foreach ($after as $i => $c) {
            if ($c !== $before[$i]) {
                $first ??= $i;
                $last = $i;
            }
        }
        $first ??= count($after) - 1;
        $last ??= $first;

        return [
            (int) round($layout['cells'][$first]),
            min($layout['width'], (int) round($layout['cells'][$last]) + (int) ceil($layout['cellWidth'])),
        ];
    }

    /**
     * A whole frame showing $cells.
     *
     * @param  list<string>  $cells
     */
    private function frame(array $look, array $layout, array $cells, bool $banded): GdImage
    {
        [$base] = $this->canvas($look, $layout, decorated: true);
        $image = $this->copy($base, 0, 0, $layout['width'], $layout['height']);
        $sprites = [];
        $this->paste($image, $base, $look, $layout, $sprites, $cells, null);
        if ($banded) {
            $this->bander->drawBand($image);
        }

        return $image;
    }

    /**
     * Puts the digits that differ from $previous (all of them without one) on $image. Each
     * cell's digit is drawn once ($sprites keeps it) on that cell of $base, the frame without
     * digits, so it carries its tile; a split tile's line is drawn back over the digit.
     *
     * @param  array<string, GdImage>  $sprites
     * @param  list<string>  $cells
     * @param  list<string>|null  $previous
     */
    private function paste(GdImage $image, GdImage $base, array $look, array $layout, array &$sprites, array $cells, ?array $previous): void
    {
        $w = (int) ceil($layout['cellWidth']);
        $top = $layout['digitTop'];
        $h = $layout['digitBottom'] - $top;
        $line = $this->splitLine($look, $layout);
        foreach ($cells as $i => $c) {
            if ($previous !== null && $previous[$i] === $c) {
                continue;
            }
            $x = (int) round($layout['cells'][$i]);
            $sprite = $sprites["{$i}:{$c}"] ??= (function () use ($base, $look, $layout, $x, $top, $w, $h, $c, $line, $i) {
                $sprite = $this->copy($base, $x, $top, min($w, $layout['width'] - $x), $h);
                $this->centred($sprite, $c, $layout['font'], $layout['size'], $layout['cells'][$i] - $x, $layout['cellWidth'], $layout['baseline'] - $top, $this->colour($sprite, $look['color']));
                if ($line !== null) {
                    imagecopy($sprite, $base, 0, $line[0] - $top, $x, $line[0], imagesx($sprite), $line[1]);
                }

                return $sprite;
            })();
            imagecopy($image, $sprite, $x, $top, 0, 0, imagesx($sprite), imagesy($sprite));
        }
    }

    /** @return array{int, int}|null where a split tile's line is: its top and its height */
    private function splitLine(array $look, array $layout): ?array
    {
        if ($look['layout'] === 'plain' || ! $look['split']) {
            return null;
        }

        return [(int) round(($layout['tileTop'] + $layout['tileBottom']) / 2), self::SCALE];
    }

    /**
     * The colours a frame must keep exactly: the look's, and the band's.
     *
     * @return list<string>
     */
    private function exact(array $look, bool $banded): array
    {
        $tiles = [];
        if ($look['layout'] !== 'plain') {
            $tiles = [$look['tile'], ...($look['split'] ? [self::shade($look['tile'], self::SHADE), self::shade($look['tile'], 1 - (1 - self::SHADE) * 0.86)] : []), ...($look['border'] ? [$look['border']] : [])];
        }

        return [$look['background'], $look['color'], $look['label_color'], ...$tiles, ...($banded ? ['#16171A', '#FFFFFF'] : [])];
    }

    private function copy(GdImage $from, int $x, int $y, int $w, int $h): GdImage
    {
        $part = imagecreatetruecolor($w, $h);
        imagecopy($part, $from, 0, 0, $x, $y, $w, $h);

        return $part;
    }

    /** What it shows once the deadline has passed: zeros, its text, or nothing (the background). */
    private function endFrame(Countdown $countdown, array $look, array $layout, bool $banded): GdImage
    {
        $after = $countdown->mode === CountdownMode::Deadline ? $countdown->after : CountdownAfter::Hide;
        if ($after === CountdownAfter::Zero || $after === CountdownAfter::HidePopup) {
            return $this->frame($look, $layout, $this->cells(0, $look['units'], $layout['digits']), $banded);
        }

        [$image, $fg] = $this->canvas($look, $layout);
        $text = trim((string) $countdown->ended_text);
        if ($after === CountdownAfter::Text && $text !== '') {
            $size = $layout['size'] * 0.5;
            [$w, $h] = $this->box($text, $layout['font'], $size);
            $room = $layout['width'] - 2 * $layout['pad'];
            if ($w > $room) {
                $size *= $room / $w;
                [, $h] = $this->box($text, $layout['font'], $size);
            }
            $this->centred($image, $text, $layout['font'], $size, 0, $layout['width'], (int) round(($layout['height'] + $h) / 2), $fg);
        }
        if ($banded) {
            $this->bander->drawBand($image);
        }

        return $image;
    }

    /**
     * The background, and with $decorated what never changes: the tiles (their shadow first),
     * the separators and the labels.
     *
     * @return array{GdImage, int} the image and the digit colour
     */
    private function canvas(array $look, array $layout, bool $decorated = false): array
    {
        $image = imagecreatetruecolor($layout['width'], $layout['height']);
        imagefilledrectangle($image, 0, 0, $layout['width'], $layout['height'], $this->colour($image, $look['background']));
        $fg = $this->colour($image, $look['color']);
        if ($decorated) {
            if ($look['layout'] !== 'plain') {
                if ($look['shadow']) {
                    $this->shadows($image, $look, $layout);
                }
                foreach ($layout['tiles'] as [$x0, $x1]) {
                    $this->tile($image, $look, $layout, $x0, $x1);
                }
            }
            // Outside the tiles a colon is in the labels' colour (the digits' may be the background's).
            $sep = $look['layout'] === 'plain' ? $fg : $this->colour($image, $look['label_color']);
            foreach ($look['separator'] === 'colon' ? $layout['separators'] : [] as $x) {
                $this->centred($image, ':', $layout['font'], $layout['size'] * 0.8, $x, $layout['sepWidth'], $layout['baseline'] - (int) round($layout['size'] * 0.06), $sep);
            }
            if ($look['labels'] !== null) {
                $muted = $this->colour($image, $look['label_color']);
                foreach ($layout['groups'] as $g) {
                    $this->centred($image, $look['labels'][$g['unit']], $layout['font'], $layout['labelSize'], $g['x0'], $g['x1'] - $g['x0'], $layout['labelBaseline'], $muted);
                }
            }
        }

        return [$image, $fg];
    }

    /**
     * One tile from $x0 to $x1: its border, its colour and, split, a darker lower half with a
     * line between. Rounded corners are drawn again at four times the size and shrunk, so they
     * are smooth (only the corners: a whole tile at that size is slow to draw).
     */
    private function tile(GdImage $image, array $look, array $layout, float $x0, float $x1): void
    {
        $left = (int) round($x0);
        $top = $layout['tileTop'];
        $w = (int) round($x1) - $left;
        $h = $layout['tileBottom'] - $top;
        $radius = min($look['radius'] * self::SCALE, intdiv(min($w, $h), 2));
        $line = $this->splitLine($look, $layout);
        $shape = ['w' => $w, 'h' => $h, 'radius' => $radius, 'mid' => $line === null ? null : $line[0] - $top, 'line' => $line[1] ?? 0];

        $layer = $this->tileLayer($look, $shape, 1, 0, 0, $w, $h);
        if ($radius > 0) {
            $k = 4;
            $r = $radius + 1;
            foreach ([[0, 0], [$w - $r, 0], [0, $h - $r], [$w - $r, $h - $r]] as [$cx, $cy]) {
                $corner = $this->tileLayer($look, $shape, $k, $cx * $k, $cy * $k, $r * $k, $r * $k);
                imagecopyresampled($layer, $corner, $cx, $cy, 0, 0, $r, $r, $r * $k, $r * $k);
            }
        }
        imagealphablending($image, true);
        imagecopy($image, $layer, $left, $top, 0, 0, $w, $h);
    }

    /**
     * The tile drawn at $k times its size, on a transparent ground: the part $cw by $ch from
     * ($ox, $oy).
     *
     * @param  array{w: int, h: int, radius: int, mid: int|null, line: int}  $shape
     */
    private function tileLayer(array $look, array $shape, int $k, int $ox, int $oy, int $cw, int $ch): GdImage
    {
        $layer = imagecreatetruecolor($cw, $ch);
        imagealphablending($layer, false);
        imagesavealpha($layer, true);
        imagefilledrectangle($layer, 0, 0, $cw, $ch, imagecolorallocatealpha($layer, 0, 0, 0, 127));
        $fill = fn (int $inset, int $r, string $hex) => $this->rounded($layer, $inset - $ox, $inset - $oy, $shape['w'] * $k - $inset - $ox, $shape['h'] * $k - $inset - $oy, $r, $this->colour($layer, $hex));

        $b = 0;
        if ($look['border']) {
            $fill(0, $shape['radius'] * $k, $look['border']);
            $b = self::SCALE * $k;
        }
        $r = max(0, $shape['radius'] * $k - $b);
        if ($shape['mid'] === null) {
            $fill($b, $r, $look['tile']);

            return $layer;
        }
        $fill($b, $r, self::shade($look['tile'], self::SHADE));
        $mid = $shape['mid'] * $k - $oy;
        if ($mid > 0) {
            imagesetclip($layer, 0, 0, $cw - 1, min($ch, $mid) - 1);
            $fill($b, $r, $look['tile']);
            imagesetclip($layer, 0, 0, $cw - 1, $ch - 1);
        }
        // The line: the lower half's colour, 14% darker (the pop-up's rgba(0,0,0,.14) over it).
        imagefilledrectangle($layer, $b - $ox, $mid, $shape['w'] * $k - $b - 1 - $ox, $mid + $shape['line'] * $k - 1, $this->colour($layer, self::shade($look['tile'], 1 - (1 - self::SHADE) * 0.86)));

        return $layer;
    }

    /**
     * The tiles' shadow (the pop-up's 0 2px 6px at 28% black): drawn at a quarter of the size,
     * blurred, and stretched back over the background, which is all the image has yet.
     */
    private function shadows(GdImage $image, array $look, array $layout): void
    {
        $f = 4;
        $w = (int) ceil($layout['width'] / $f);
        $h = (int) ceil($layout['height'] / $f);
        $small = imagecreatetruecolor($w, $h);
        imagefilledrectangle($small, 0, 0, $w, $h, $this->colour($small, $look['background']));
        $dark = $this->colour($small, self::shade($look['background'], 0.28));
        $drop = 2 * self::SCALE;
        foreach ($layout['tiles'] as [$x0, $x1]) {
            $this->rounded($small, (int) round($x0 / $f), (int) round(($layout['tileTop'] + $drop) / $f), (int) round($x1 / $f), (int) round(($layout['tileBottom'] + $drop) / $f), (int) round($look['radius'] * self::SCALE / $f), $dark);
        }
        for ($i = 0; $i < 4; $i++) {
            imagefilter($small, IMG_FILTER_GAUSSIAN_BLUR);
        }
        imagecopyresampled($image, $small, 0, 0, 0, 0, $w * $f, $h * $f, $w, $h);
    }

    /** A filled rectangle from ($x0, $y0) up to, not including, ($x1, $y1), its corners rounded by $r. */
    private function rounded(GdImage $image, int $x0, int $y0, int $x1, int $y1, int $r, int $colour): void
    {
        $r = min($r, intdiv(min($x1 - $x0, $y1 - $y0), 2));
        if ($r <= 0) {
            imagefilledrectangle($image, $x0, $y0, $x1 - 1, $y1 - 1, $colour);

            return;
        }
        imagefilledrectangle($image, $x0 + $r, $y0, $x1 - 1 - $r, $y1 - 1, $colour);
        imagefilledrectangle($image, $x0, $y0 + $r, $x1 - 1, $y1 - 1 - $r, $colour);
        foreach ([[$x0 + $r, $y0 + $r], [$x1 - 1 - $r, $y0 + $r], [$x0 + $r, $y1 - 1 - $r], [$x1 - 1 - $r, $y1 - 1 - $r]] as [$cx, $cy]) {
            imagefilledellipse($image, $cx, $cy, 2 * $r, 2 * $r, $colour);
        }
    }

    /** $hex darkened towards black by $amount (0 to 1), as lib/looks/countdown.ts does it. */
    public static function shade(string $hex, float $amount): string
    {
        [$r, $g, $b] = sscanf(ltrim($hex, '#'), '%02x%02x%02x');
        $k = 1 - max(0, min(1, $amount));

        return sprintf('#%02X%02X%02X', (int) round($r * $k), (int) round($g * $k), (int) round($b * $k));
    }

    private function colour(GdImage $image, string $hex): int
    {
        [$r, $g, $b] = sscanf(ltrim($hex, '#'), '%02x%02x%02x');

        return imagecolorallocate($image, $r, $g, $b);
    }

    private function centred(GdImage $image, string $text, string $font, float $size, float $x, float $width, int $baseline, int $colour): void
    {
        $box = imagettfbbox($size, 0, $font, $text);
        $w = $box[2] - $box[0];
        imagettftext($image, $size, 0, (int) round($x + ($width - $w) / 2 - $box[0]), $baseline, $colour, $font, $text);
    }

    /** @return array{float, float} the width and the height above the baseline */
    private function box(string $text, string $font, float $size): array
    {
        $box = imagettfbbox($size, 0, $font, $text);

        return [(float) ($box[2] - $box[0]), (float) ($box[1] - $box[7])];
    }
}
