<?php

namespace App\Services\Countdowns;

use GdImage;
use RuntimeException;

/**
 * Joins GD images into one animated GIF (GIF89a). GD writes a single frame, so each frame is
 * written by imagegif() and its image data (palette and LZW-compressed pixels) is lifted out
 * and put after a graphic control extension with the frame's delay.
 *
 * A frame may be smaller than the canvas and placed at an offset: it draws over what is there
 * (disposal "do not dispose"), so a countdown's later frames carry only the digits that change.
 * No loop extension: it plays once and stops on its last frame.
 */
class GifEncoder
{
    /** @var list<string> */
    private array $frames = [];

    private ?string $globalPalette = null;

    private int $globalSize = 0;

    public function __construct(private readonly int $width, private readonly int $height) {}

    /**
     * Add a frame drawn at ($left, $top), shown for $delay hundredths of a second. A true-colour
     * image is reduced to $colours (no dithering): a frame of two colours and their anti-aliased
     * edges needs few, and each frame carries its own palette. GD's reduction shifts colours a
     * little (white comes out 252,254,252, a box on a white email), so the $exact ones (hex)
     * are put back as they were.
     *
     * @param  list<string>  $exact
     */
    public function add(GdImage $image, int $left = 0, int $top = 0, int $delay = 100, int $colours = 256, array $exact = []): void
    {
        if (imageistruecolor($image)) {
            imagetruecolortopalette($image, false, $colours);
            $taken = [];
            foreach ($exact as $hex) {
                [$r, $g, $b] = sscanf(ltrim($hex, '#'), '%02x%02x%02x');
                $index = imagecolorclosest($image, $r, $g, $b);
                $near = imagecolorsforindex($image, $index);
                // Only a colour the frame has (a far one is another colour, not a shifted one), and
                // each palette entry once: two near colours must not both claim one entry.
                if (! isset($taken[$index]) && abs($near['red'] - $r) + abs($near['green'] - $g) + abs($near['blue'] - $b) <= 24) {
                    imagecolorset($image, $index, $r, $g, $b);
                    $taken[$index] = true;
                }
            }
        }
        ob_start();
        imagegif($image);
        $part = self::read((string) ob_get_clean());

        // The first frame's palette is the global one; the rest carry their own.
        $local = true;
        if ($this->frames === []) {
            $this->globalPalette = $part['palette'];
            $this->globalSize = $part['size'];
            $local = false;
        }

        $transparent = $part['transparent'];
        $gce = "\x21\xF9\x04".chr((1 << 2) | ($transparent !== null ? 1 : 0)).pack('v', $delay).chr($transparent ?? 0)."\x00";
        $descriptor = "\x2C".pack('vvvv', $left, $top, $part['width'], $part['height'])
            .($local ? chr(0x80 | $part['size']).$part['palette'] : "\x00");

        $this->frames[] = $gce.$descriptor.$part['data'];
    }

    public function count(): int
    {
        return count($this->frames);
    }

    public function encode(): string
    {
        if ($this->frames === []) {
            throw new RuntimeException('A GIF needs a frame.');
        }

        return 'GIF89a'
            .pack('vv', $this->width, $this->height).chr(0x80 | $this->globalSize)."\x00\x00"
            .$this->globalPalette
            .implode('', $this->frames)
            ."\x3B";
    }

    /**
     * The parts of a one-frame GIF that GD wrote.
     *
     * @return array{width: int, height: int, palette: string, size: int, transparent: ?int, data: string}
     */
    private static function read(string $gif): array
    {
        $at = 6;
        $packed = ord($gif[$at + 4]);
        $at += 7;
        $palette = '';
        $size = 0;
        if ($packed & 0x80) {
            $size = $packed & 0x07;
            $palette = substr($gif, $at, 3 * (2 << $size));
            $at += strlen($palette);
        }

        $transparent = null;
        while (($gif[$at] ?? "\x3B") === "\x21") {
            if ($gif[$at + 1] === "\xF9" && (ord($gif[$at + 3]) & 1)) {
                $transparent = ord($gif[$at + 6]);
            }
            $at += 2;
            while (($len = ord($gif[$at])) !== 0) {
                $at += $len + 1;
            }
            $at++;
        }

        if (($gif[$at] ?? '') !== "\x2C") {
            throw new RuntimeException('GD wrote a GIF this encoder cannot read.');
        }
        ['w' => $width, 'h' => $height] = unpack('vx/vy/vw/vh', substr($gif, $at + 1, 8));
        $imagePacked = ord($gif[$at + 9]);
        $at += 10;
        if ($imagePacked & 0x80) {
            $size = $imagePacked & 0x07;
            $palette = substr($gif, $at, 3 * (2 << $size));
            $at += strlen($palette);
        }

        // The LZW code size, then sub-blocks to the empty one.
        $start = $at++;
        while (($len = ord($gif[$at])) !== 0) {
            $at += $len + 1;
        }

        return [
            'width' => $width, 'height' => $height, 'palette' => $palette, 'size' => $size,
            'transparent' => $transparent, 'data' => substr($gif, $start, $at + 1 - $start),
        ];
    }
}
