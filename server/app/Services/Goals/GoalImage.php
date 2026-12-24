<?php

namespace App\Services\Goals;

use App\Models\Goal;
use App\Services\Countdowns\CountdownGif;
use App\Services\Fonts\Fonts;
use App\Services\ImageBander;
use App\Support\DrawOnce;
use GdImage;
use Illuminate\Support\Facades\Cache;

/**
 * Draws a goal as a PNG for an email: the bar (or segments, a thermometer, a ring) filled as far
 * as the goal is when the email is opened, its milestones, and its text with the numbers of that
 * moment. The look is the pop-up's Goal element's without its motion (Goal::IMAGE_DEFAULTS), the
 * numbers are worked out as the pop-up does (GoalNumbers), and the fonts are the countdown
 * image's (resources/fonts, CountdownGif::FONTS, or the client's uploads: Fonts::path), so it draws the same everywhere.
 *
 * Drawn at twice the width the email shows it at. Shapes are drawn at four times that and
 * shrunk, so round ends and the ring are smooth; text is drawn at size.
 */
class GoalImage
{
    /**
     * Where a drawing is kept: the goal as it is stored (`DrawOnce::fingerprint`, so a drawing of
     * the old numbers finished after a save is never served), banded or not.
     *
     * @param  array<string, mixed>|null  $stored  raw attributes to key on instead of the current ones
     */
    public static function cacheKey(Goal $goal, bool $banded, ?array $stored = null): string
    {
        $fingerprint = DrawOnce::fingerprint($stored ?? $goal->getAttributes());

        return "goal-png:{$goal->id}:{$fingerprint}:".(int) $banded;
    }

    /**
     * Clears the drawings (banded and live) of the goal as `$stored` holds it.
     *
     * @param  array<string, mixed>  $stored
     */
    public static function forget(Goal $goal, array $stored): void
    {
        foreach ([true, false] as $banded) {
            Cache::forget(self::cacheKey($goal, $banded, $stored));
        }
    }

    public const SCALE = CountdownGif::SCALE;

    /** How much larger the shapes are drawn before they are shrunk. */
    private const K = 4;

    private const INK = '#16171A';

    public function __construct(private readonly ImageBander $bander, private readonly Fonts $fonts) {}

    /**
     * The PNG's bytes. With $banded it carries the "preview" band (a preview, a trial, an agency
     * not on a plan).
     *
     * @param  array<string, mixed>|null  $look  overrides the goal's own look (the dialog's draft)
     */
    public function render(Goal $goal, bool $banded = false, ?array $look = null): string
    {
        $image = $this->draw($goal, Goal::imageLook($look ?? $goal->image));
        if ($banded) {
            $this->bander->drawBand($image);
        }
        ob_start();
        imagepng($image, null, 9);

        return (string) ob_get_clean();
    }

    /** The image's size as an email shows it (half the drawn size). */
    public function displaySize(Goal $goal, ?array $look = null): array
    {
        $image = $this->draw($goal, Goal::imageLook($look ?? $goal->image));

        return ['width' => intdiv(imagesx($image), self::SCALE), 'height' => intdiv(imagesy($image), self::SCALE)];
    }

    /** @param array<string, mixed> $look */
    private function draw(Goal $goal, array $look): GdImage
    {
        $s = self::SCALE;
        $font = $this->fonts->path($look['font'], $goal->workspace_id);
        $width = $look['width'] * $s;
        $pad = (int) round($width * 0.04);
        $size = max(10, min(17, $look['width'] / 34)) * $s;
        $lines = array_values(array_filter([
            GoalNumbers::text($goal, $look['text']),
            GoalNumbers::text($goal, $look['supporters_text']),
        ], fn ($l) => trim($l) !== ''));
        $marks = $look['milestones'] && $look['shape'] !== 'ring' ? GoalNumbers::marks($goal) : [];
        $ctx = ['look' => $look, 'font' => $font, 'width' => $width, 'pad' => $pad, 'size' => $size, 'lines' => $lines, 'marks' => $marks];

        return match ($look['shape']) {
            'thermometer' => $this->thermometer($goal, $ctx),
            'ring' => $this->ring($goal, $ctx),
            default => $this->bar($goal, $ctx),
        };
    }

    /**
     * A bar (or segments) across the width: the first line above it, the milestones' labels
     * and the second line below.
     *
     * @param  array<string, mixed>  $c
     */
    private function bar(Goal $goal, array $c): GdImage
    {
        $s = self::SCALE;
        $look = $c['look'];
        $room = $c['width'] - 2 * $c['pad'];
        $first = trim(GoalNumbers::text($goal, $look['text'])) ?: null;
        $second = trim(GoalNumbers::text($goal, $look['supporters_text'])) ?: null;
        $lineH = (int) ceil($this->box('Hg', $c['font'], $c['size'])[1]);
        $gap = (int) round($lineH * 0.6);
        $labelSize = $c['size'] * 0.78;
        $labelH = (int) ceil($this->box('Hg', $c['font'], $labelSize)[1]);
        $labelled = array_filter($c['marks'], fn ($m) => $m['label'] !== '');

        $barH = $look['height'] * $s;
        $y = $c['pad'];
        $firstBase = $first !== null ? $y + $lineH : null;
        $y += $first !== null ? $lineH + $gap : 0;
        $barTop = $y;
        $y += $barH;
        $labelBase = $labelled ? $y + (int) round($labelH * 0.7) + $labelH : null;
        $y += $labelled ? (int) round($labelH * 0.7) + $labelH : 0;
        $secondBase = $second !== null ? $y + $gap + $lineH : null;
        $y += $second !== null ? $gap + $lineH : 0;
        $height = $y + $c['pad'];
        $height += $height % 2;

        [$image] = $this->canvas($c['width'], $height, $look['background']);
        $this->shape($image, $look, $c['pad'], $barTop, $room, $barH, fn (GdImage $l, int $k) => $this->drawBar($l, $k, $look, $room, $barH, GoalNumbers::share($goal), $c['marks']));

        $ink = $this->colour($image, $look['color']);
        $muted = $this->colour($image, $look['label_color']);
        if ($first !== null) {
            $this->line($image, $first, $c['font'], $c['size'], $c['pad'], $room, $firstBase, $ink);
        }
        if ($labelBase !== null) {
            $right = PHP_INT_MIN;
            foreach ($labelled as $m) {
                [$w] = $this->box($m['label'], $c['font'], $labelSize);
                $x = (int) round(min(max($c['pad'] + $m['at'] * $room - $w / 2, $c['pad']), $c['width'] - $c['pad'] - $w));
                if ($x < $right + 4 * $s) {
                    continue; // would run into the one before
                }
                $this->text($image, $m['label'], $c['font'], $labelSize, $x, $labelBase, $m['reached'] ? $ink : $muted);
                $right = $x + (int) $w;
            }
        }
        if ($second !== null) {
            $this->line($image, $second, $c['font'], $c['size'] * 0.9, $c['pad'], $room, $secondBase, $first !== null ? $muted : $ink);
        }

        return $image;
    }

    /**
     * A thermometer: an upright tube on a bulb, the milestones' labels beside it and the lines
     * beside those, in the middle of its height.
     *
     * @param  array<string, mixed>  $c
     */
    private function thermometer(Goal $goal, array $c): GdImage
    {
        $s = self::SCALE;
        $look = $c['look'];
        $tube = max(8, $look['height']) * $s;
        $bulb = (int) round($tube * 2.2);
        $length = $look['length'] * $s;
        $shapeW = $bulb;
        $shapeH = $length + $bulb;
        $height = $shapeH + 2 * $c['pad'];
        $height += $height % 2;

        $labelSize = $c['size'] * 0.78;
        $labelled = array_filter($c['marks'], fn ($m) => $m['label'] !== '');
        $labelsW = 0;
        foreach ($labelled as $m) {
            $labelsW = max($labelsW, (int) ceil($this->box($m['label'], $c['font'], $labelSize)[0]));
        }
        $labelsW = min($labelsW, (int) round($c['width'] * 0.35));
        $lineW = 0;
        foreach ($c['lines'] as $i => $line) {
            $lineW = max($lineW, (int) ceil($this->box($line, $c['font'], $c['size'] * ($i ? 0.9 : 1))[0]));
        }
        $gap = 12 * $s;
        $content = $shapeW + ($labelsW ? $gap + $labelsW : 0) + ($c['lines'] ? $gap + $lineW : 0);
        $x0 = $content < $c['width'] - 2 * $c['pad'] ? (int) round(($c['width'] - $content) / 2) : $c['pad'];
        if ($c['lines']) {
            $x0 = $c['pad'];
        }

        [$image] = $this->canvas($c['width'], $height, $look['background']);
        $top = $c['pad'];
        $this->shape($image, $look, $x0, $top, $shapeW, $shapeH, fn (GdImage $l, int $k) => $this->drawThermometer($l, $k, $look, $tube, $bulb, $length, GoalNumbers::share($goal), $c['marks']));

        $ink = $this->colour($image, $look['color']);
        $muted = $this->colour($image, $look['label_color']);
        $labelX = $x0 + $shapeW + $gap;
        $labelH = $this->box('Hg', $c['font'], $labelSize)[1];
        // From the top down; one that would run into the label above it is left out.
        $last = PHP_INT_MIN;
        foreach (array_reverse($labelled) as $m) {
            $base = (int) round($top + $length - $m['at'] * $length + $labelH / 2);
            if ($base < $last + $labelH + 2 * $s) {
                continue;
            }
            $this->line($image, $m['label'], $c['font'], $labelSize, $labelX, $labelsW, $base, $m['reached'] ? $ink : $muted);
            $last = $base;
        }
        $textX = $labelX + ($labelsW ? $labelsW + $gap : 0);
        $this->lines($image, $c, $textX, $c['width'] - $c['pad'] - $textX, $top + (int) round($length / 2), $ink, $muted);

        return $image;
    }

    /**
     * A ring filled clockwise from the top, the percent in the middle, the lines beside it.
     *
     * @param  array<string, mixed>  $c
     */
    private function ring(Goal $goal, array $c): GdImage
    {
        $s = self::SCALE;
        $look = $c['look'];
        // Never wider than the image, and with text beside it, leaving that text near half the room.
        $room = $c['width'] - 2 * $c['pad'];
        $d = min($look['size'] * $s, (int) floor($c['lines'] ? $room * 0.55 : $room));
        $stroke = min((int) round($d / 4), max(4, $look['height']) * $s);
        $height = $d + 2 * $c['pad'];
        $height += $height % 2;
        $x0 = $c['lines'] ? $c['pad'] : (int) round(($c['width'] - $d) / 2);

        [$image] = $this->canvas($c['width'], $height, $look['background']);
        $this->shape($image, $look, $x0, $c['pad'], $d, $d, fn (GdImage $l, int $k) => $this->drawRing($l, $k, $look, $d, $stroke, GoalNumbers::percent($goal)));

        $ink = $this->colour($image, $look['color']);
        $muted = $this->colour($image, $look['label_color']);
        $percent = ((int) floor(GoalNumbers::percent($goal) * 100)).'%';
        $inner = $d - 2 * $stroke;
        $pSize = $d * 0.2;
        [$pw, $ph] = $this->box($percent, $c['font'], $pSize);
        if ($pw > $inner * 0.8) {
            $pSize *= $inner * 0.8 / $pw;
            [$pw, $ph] = $this->box($percent, $c['font'], $pSize);
        }
        $this->text($image, $percent, $c['font'], $pSize, (int) round($x0 + ($d - $pw) / 2), (int) round($c['pad'] + ($d + $ph) / 2), $ink);
        $textX = $x0 + $d + 16 * $s;
        $this->lines($image, $c, $textX, $c['width'] - $c['pad'] - $textX, $c['pad'] + (int) round($d / 2), $ink, $muted);

        return $image;
    }

    /** The lines, left aligned at $x, centred on $middle; the second smaller and muted. */
    private function lines(GdImage $image, array $c, int $x, int $room, int $middle, int $ink, int $muted): void
    {
        if (! $c['lines'] || $room <= 0) {
            return;
        }
        $lineH = $this->box('Hg', $c['font'], $c['size'])[1];
        $gap = $lineH * 0.6;
        $total = count($c['lines']) * $lineH + (count($c['lines']) - 1) * $gap;
        $base = $middle - $total / 2 + $lineH;
        foreach ($c['lines'] as $i => $line) {
            $this->line($image, $line, $c['font'], $c['size'] * ($i ? 0.9 : 1), $x, $room, (int) round($base), $i ? $muted : $ink);
            $base += $lineH + $gap;
        }
    }

    /**
     * Draws a shape $w by $h at ($x, $y): $paint draws it on the background at self::K times
     * the size, then it is shrunk into place.
     *
     * @param  callable(GdImage, int): void  $paint
     */
    private function shape(GdImage $image, array $look, int $x, int $y, int $w, int $h, callable $paint): void
    {
        $k = self::K;
        $layer = imagecreatetruecolor($w * $k, $h * $k);
        imagefilledrectangle($layer, 0, 0, $w * $k, $h * $k, $this->colour($layer, $look['background']));
        $paint($layer, $k);
        imagecopyresampled($image, $layer, $x, $y, 0, 0, $w, $h, $w * $k, $h * $k);
    }

    /**
     * The bar at $k times: the track, the fill to $share, the marks. Segments are the bar cut into
     * blocks with a gap between, the fill running through them.
     *
     * @param  list<array{at: float, label: string, reached: bool}>  $marks
     */
    private function drawBar(GdImage $l, int $k, array $look, int $w, int $h, float $share, array $marks): void
    {
        $s = self::SCALE * $k;
        $W = $w * $k;
        $H = $h * $k;
        $r = min($look['radius'] * $s, intdiv($H, 2));
        $track = $this->colour($l, $look['track']);
        $fill = $this->colour($l, $look['fill']);
        $fillTo = (int) round($share * $W);

        if ($look['shape'] === 'segments') {
            $n = max(2, $look['segments']);
            $gap = 3 * $s;
            $seg = ($W - $gap * ($n - 1)) / $n;
            $sr = min($r, (int) floor($seg / 2));
            for ($i = 0; $i < $n; $i++) {
                $a = (int) round($i * ($seg + $gap));
                $b = (int) round($a + $seg);
                $this->rounded($l, $a, 0, $b, $H, $sr, $track);
                if ($fillTo > $a) {
                    imagesetclip($l, 0, 0, min($fillTo, $b) - 1, $H - 1);
                    $this->rounded($l, $a, 0, $b, $H, $sr, $fill);
                    imagesetclip($l, 0, 0, $W - 1, $H - 1);
                }
            }
        } else {
            $this->rounded($l, 0, 0, $W, $H, $r, $track);
            if ($fillTo > 0) {
                $this->rounded($l, 0, 0, max($fillTo, min($W, 2 * $r)), $H, $r, $fill);
            }
        }
        foreach ($marks as $m) {
            $x = (int) round($m['at'] * $W);
            imagefilledrectangle($l, $x - $s, 0, $x + $s - 1, $H - 1, $this->markColour($l, $look, $m['reached']));
        }
    }

    /** @param list<array{at: float, label: string, reached: bool}> $marks */
    private function drawThermometer(GdImage $l, int $k, array $look, int $tube, int $bulb, int $length, float $share, array $marks): void
    {
        $s = self::SCALE * $k;
        [$T, $B, $L] = [$tube * $k, $bulb * $k, $length * $k];
        $cx = intdiv($B, 2);
        $track = $this->colour($l, $look['track']);
        $fill = $this->colour($l, $look['fill']);
        $left = $cx - intdiv($T, 2);
        // The tube runs into the bulb; the bulb is always full (the mercury's reservoir).
        $this->rounded($l, $left, 0, $left + $T, $L + intdiv($B, 2), intdiv($T, 2), $track);
        imagefilledellipse($l, $cx, $L + intdiv($B, 2), $B, $B, $fill);
        $level = (int) round($L - $share * $L);
        if ($share > 0) {
            $this->rounded($l, $left, $level, $left + $T, $L + intdiv($B, 2), $share >= 1 ? intdiv($T, 2) : 0, $fill);
        }
        foreach ($marks as $m) {
            $y = (int) round($L - $m['at'] * $L);
            imagefilledrectangle($l, $left, $y - $s, $left + $T - 1, $y + $s - 1, $this->markColour($l, $look, $m['reached']));
        }
    }

    private function drawRing(GdImage $l, int $k, array $look, int $d, int $stroke, float $percent): void
    {
        $D = $d * $k;
        $c = intdiv($D, 2);
        imagefilledellipse($l, $c, $c, $D, $D, $this->colour($l, $look['track']));
        if ($percent >= 1) {
            imagefilledellipse($l, $c, $c, $D, $D, $this->colour($l, $look['fill']));
        } elseif (($end = (int) round(-90 + 360 * $percent)) > -90) {
            // GD fills a whole circle when the two angles are equal: under half a degree draws nothing.
            imagefilledarc($l, $c, $c, $D, $D, -90, $end, $this->colour($l, $look['fill']), IMG_ARC_PIE);
        }
        imagefilledellipse($l, $c, $c, $D - 2 * $stroke * $k, $D - 2 * $stroke * $k, $this->colour($l, $look['background']));
    }

    /** A milestone's mark: pale over the fill once passed, dark over the track before (the pop-up's colours, blended). */
    private function markColour(GdImage $l, array $look, bool $reached): int
    {
        return $this->colour($l, $reached ? self::mix($look['fill'], '#FFFFFF', 0.9) : self::mix($look['track'], self::INK, 0.45));
    }

    /** $a with $amount (0 to 1) of $b over it. */
    public static function mix(string $a, string $b, float $amount): string
    {
        $x = sscanf(ltrim($a, '#'), '%02x%02x%02x');
        $y = sscanf(ltrim($b, '#'), '%02x%02x%02x');

        return sprintf('#%02X%02X%02X', ...array_map(fn ($i) => (int) round($x[$i] + ($y[$i] - $x[$i]) * $amount), [0, 1, 2]));
    }

    /** @return array{GdImage} */
    private function canvas(int $w, int $h, string $background): array
    {
        $image = imagecreatetruecolor($w, $h);
        imagefilledrectangle($image, 0, 0, $w, $h, $this->colour($image, $background));

        return [$image];
    }

    /** A line of text from $x, made smaller if it is wider than $room. */
    private function line(GdImage $image, string $text, string $font, float $size, int $x, int $room, int $baseline, int $colour): void
    {
        [$w] = $this->box($text, $font, $size);
        if ($w > $room && $w > 0) {
            $size *= $room / $w;
        }
        $this->text($image, $text, $font, $size, $x, $baseline, $colour);
    }

    private function text(GdImage $image, string $text, string $font, float $size, int $x, int $baseline, int $colour): void
    {
        $box = imagettfbbox($size, 0, $font, $text);
        imagettftext($image, $size, 0, $x - $box[0], $baseline, $colour, $font, $text);
    }

    /** A filled rectangle from ($x0, $y0) up to, not including, ($x1, $y1), its corners rounded by $r. */
    private function rounded(GdImage $image, int $x0, int $y0, int $x1, int $y1, int $r, int $colour): void
    {
        $r = min($r, intdiv(min($x1 - $x0, $y1 - $y0), 2));
        if ($x1 <= $x0 || $y1 <= $y0) {
            return;
        }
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

    private function colour(GdImage $image, string $hex): int
    {
        [$r, $g, $b] = sscanf(ltrim($hex, '#'), '%02x%02x%02x');

        return imagecolorallocate($image, $r, $g, $b);
    }

    /** @return array{float, float} the width and the height above the baseline */
    private function box(string $text, string $font, float $size): array
    {
        if ($text === '') {
            return [0.0, 0.0];
        }
        $box = imagettfbbox($size, 0, $font, $text);

        return [(float) ($box[2] - $box[0]), (float) ($box[1] - $box[7])];
    }
}
