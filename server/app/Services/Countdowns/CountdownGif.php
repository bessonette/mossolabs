<?php

namespace App\Services\Countdowns;

use App\Enums\CountdownAfter;
use App\Enums\CountdownMode;
use App\Models\Countdown;
use App\Services\ImageBander;
use Carbon\CarbonInterface;
use GdImage;

/**
 * Draws a countdown as an animated GIF for an email: the time left now, then a frame a second
 * for the next minute (an email cannot run a script, so the image is the clock; whoever opens
 * the email later gets a new image). It stops on its last frame. Outlook on Windows shows only
 * the first, which is still the time left at the open.
 *
 * Drawn at twice the width the email shows it at, so it is sharp on a high-density screen.
 * Every frame after the first covers only the digits that change. Fonts are bundled
 * (resources/fonts), so it draws the same everywhere. Only a countdown to a deadline can be
 * drawn: an evergreen one counts from a visitor's first view, which an image cannot know.
 */
class CountdownGif
{
    public const SCALE = 2;

    /** Frames after the first: a minute of seconds. */
    public const SECONDS = 59;

    public const FONTS = [
        'sans' => 'DejaVuSans-Bold.ttf',
        'serif' => 'DejaVuSerif-Bold.ttf',
        'mono' => 'DejaVuSansMono-Bold.ttf',
    ];

    private const UNIT_SECONDS = ['d' => 86_400, 'h' => 3600, 'm' => 60, 's' => 1];

    public function __construct(private readonly ImageBander $bander) {}

    /**
     * The GIF's bytes at $now. With $banded every frame carries the "preview" band (a preview,
     * a trial, an agency not on a plan).
     *
     * @param  array<string, mixed>|null  $look  overrides the countdown's own look (the dialog's draft)
     */
    public function render(Countdown $countdown, CarbonInterface $now, bool $banded = false, ?array $look = null): string
    {
        $look = Countdown::gifLook($look ?? $countdown->gif);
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
        $sprites = $this->sprites($look, $layout);
        [$canvas] = $this->canvas($look, $layout, decorated: true);
        $previous = null;
        for ($k = 0; $k <= ($animate ? min(self::SECONDS, $left) : 0); $k++) {
            $value = $left - $k;
            if ($value === 0 && $countdown->after !== CountdownAfter::Zero && $countdown->after !== CountdownAfter::HidePopup) {
                $gif->add($this->endFrame($countdown, $look, $layout, $banded), exact: $this->exact($look, $banded));
                break;
            }
            $cells = $this->cells($value, $look['units'], $layout['digits']);
            $this->paste($canvas, $layout, $sprites, $cells, $previous);
            if ($banded && ($previous === null || $layout['bandTop'] < $layout['digitBottom'])) {
                $this->bander->drawBand($canvas);
            }
            if ($previous === null) {
                $gif->add($this->copy($canvas, 0, 0, $layout['width'], $layout['height']), exact: $this->exact($look, $banded));
            } else {
                [$x0, $x1] = $this->changed($layout, $previous, $cells);
                $gif->add($this->copy($canvas, $x0, $layout['digitTop'], $x1 - $x0, $layout['digitBottom'] - $layout['digitTop']), $x0, $layout['digitTop'], colours: $banded && $layout['bandTop'] < $layout['digitBottom'] ? 64 : 16, exact: $this->exact($look, $banded && $layout['bandTop'] < $layout['digitBottom']));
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
        $layout = $this->layout(Countdown::gifLook($look ?? $countdown->gif), $this->secondsLeft($countdown, $now));

        return ['width' => intdiv($layout['width'], self::SCALE), 'height' => intdiv($layout['height'], self::SCALE)];
    }

    /**
     * Where everything goes. The first unit has as many digits as its value needs (2 to 6);
     * the font size is whatever makes the digits fill the width.
     *
     * @param  array<string, mixed>  $look
     * @return array{width: int, height: int, font: string, size: float, digits: int, cellWidth: float, cells: list<float>, groups: list<array{x0: float, x1: float, unit: string}>, separators: list<float>, digitTop: int, digitBottom: int, baseline: int, labelSize: float, labelBaseline: int, pad: int}
     */
    private function layout(array $look, ?int $left): array
    {
        $font = resource_path('fonts/'.self::FONTS[$look['font']]);
        $units = str_split($look['units']);
        $first = $left === null ? 0 : $this->parts($left, $look['units'])[$units[0]];
        // As many digits as the largest unit needs now (2880 minutes is four), up to six.
        $digits = min(6, max(2, strlen((string) $first)));

        $width = $look['width'] * self::SCALE;
        $pad = (int) round($width * 0.04);

        // Measured at 100pt, then scaled: every bundled font's digits are the same width.
        [$zeroW, $zeroH] = $this->box('0', $font, 100);
        $cell100 = $zeroW * 1.18;
        $sep100 = $zeroW * 0.62;
        $total100 = ($digits + 2 * (count($units) - 1)) * $cell100 + (count($units) - 1) * $sep100;
        $size = 100 * ($width - 2 * $pad) / $total100;

        $cellWidth = $cell100 * $size / 100;
        $sepWidth = $sep100 * $size / 100;
        $digitHeight = (int) ceil($zeroH * $size / 100);

        $labels = $look['labels'];
        $labelSize = 0.0;
        $labelHeight = 0;
        if ($labels !== null) {
            $labelSize = $size * 0.2;
            foreach ($units as $i => $unit) {
                $room = ($i === 0 ? $digits : 2) * $cellWidth * 0.96;
                [$w] = $this->box($labels[$unit], $font, $labelSize);
                if ($w > $room) {
                    $labelSize *= $room / $w;
                }
            }
            $labelHeight = (int) ceil($this->box('Hg', $font, $labelSize)[1]);
        }

        $digitTop = $pad;
        $baseline = $digitTop + $digitHeight;
        $gap = (int) round($digitHeight * 0.36);
        $labelBaseline = $baseline + $gap + (int) ceil($labelHeight * 0.8);
        $height = $baseline + ($labels !== null ? $gap + $labelHeight : 0) + $pad;
        $height += $height % 2;

        $cells = [];
        $groups = [];
        $separators = [];
        $x = $pad;
        foreach ($units as $i => $unit) {
            $start = $x;
            for ($d = 0; $d < ($i === 0 ? $digits : 2); $d++) {
                $cells[] = $x;
                $x += $cellWidth;
            }
            $groups[] = ['x0' => $start, 'x1' => $x, 'unit' => $unit];
            if ($i < count($units) - 1) {
                $separators[] = $x;
                $x += $sepWidth;
            }
        }

        return [
            'width' => $width, 'height' => $height, 'font' => $font, 'size' => $size, 'digits' => $digits,
            'cellWidth' => $cellWidth, 'cells' => $cells, 'groups' => $groups, 'separators' => $separators,
            'sepWidth' => $sepWidth, 'digitTop' => max(0, $digitTop - (int) round($digitHeight * 0.12)),
            'digitBottom' => min($height, $baseline + (int) round($digitHeight * 0.12)), 'baseline' => $baseline,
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
        [$image] = $this->canvas($look, $layout, decorated: true);
        $this->paste($image, $layout, $this->sprites($look, $layout), $cells, null);
        if ($banded) {
            $this->bander->drawBand($image);
        }

        return $image;
    }

    /**
     * Each digit drawn once in a cell of the digit row, on the background.
     *
     * @return array<string, GdImage>
     */
    private function sprites(array $look, array $layout): array
    {
        $w = (int) ceil($layout['cellWidth']);
        $h = $layout['digitBottom'] - $layout['digitTop'];
        $out = [];
        foreach (str_split('0123456789') as $digit) {
            $sprite = imagecreatetruecolor($w, $h);
            imagefilledrectangle($sprite, 0, 0, $w, $h, $this->colour($sprite, $look['background']));
            $this->centred($sprite, $digit, $layout['font'], $layout['size'], 0, $layout['cellWidth'], $layout['baseline'] - $layout['digitTop'], $this->colour($sprite, $look['color']));
            $out[$digit] = $sprite;
        }

        return $out;
    }

    /**
     * Puts the digits that differ from $previous (all of them without one) on $image.
     *
     * @param  array<string, GdImage>  $sprites
     * @param  list<string>  $cells
     * @param  list<string>|null  $previous
     */
    private function paste(GdImage $image, array $layout, array $sprites, array $cells, ?array $previous): void
    {
        foreach ($cells as $i => $c) {
            if ($previous === null || $previous[$i] !== $c) {
                $sprite = $sprites[$c];
                imagecopy($image, $sprite, (int) round($layout['cells'][$i]), $layout['digitTop'], 0, 0, imagesx($sprite), imagesy($sprite));
            }
        }
    }

    /**
     * The colours a frame must keep exactly: the look's, and the band's.
     *
     * @return list<string>
     */
    private function exact(array $look, bool $banded): array
    {
        return [$look['background'], $look['color'], $look['label_color'], ...($banded ? ['#16171A', '#FFFFFF'] : [])];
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
     * The background, and with $decorated what never changes: the separators and the labels.
     *
     * @return array{GdImage, int} the image and the digit colour
     */
    private function canvas(array $look, array $layout, bool $decorated = false): array
    {
        $image = imagecreatetruecolor($layout['width'], $layout['height']);
        imagefilledrectangle($image, 0, 0, $layout['width'], $layout['height'], $this->colour($image, $look['background']));
        $fg = $this->colour($image, $look['color']);
        if ($decorated) {
            foreach ($layout['separators'] as $x) {
                $this->centred($image, ':', $layout['font'], $layout['size'] * 0.8, $x, $layout['sepWidth'], $layout['baseline'] - (int) round($layout['size'] * 0.06), $fg);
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
