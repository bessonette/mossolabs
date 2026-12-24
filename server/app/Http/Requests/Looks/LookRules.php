<?php

namespace App\Http\Requests\Looks;

use App\Enums\LookKind;
use Illuminate\Validation\Rule;

/**
 * A look's settings, by kind: the keys and limits of lib/looks (`countdownStyle`), each value
 * one the renderer would accept. Every key is optional.
 */
class LookRules
{
    /** A colour as the pop-up builder takes it (#rgb, #rrggbb, #rrggbbaa). */
    private const HEX = 'regex:/^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/';

    /** A font stack of plain names, quoted or not (lib/popups/sanitize.ts `font`). */
    private const FONT = "regex:/^\\s*(?:'[A-Za-z0-9 -]+'|[A-Za-z0-9 -]+)(?:\\s*,\\s*(?:'[A-Za-z0-9 -]+'|[A-Za-z0-9 -]+))*\\s*$/";

    /**
     * @return array<string, mixed>
     */
    public static function settings(LookKind $kind, bool $required): array
    {
        return match ($kind) {
            LookKind::Countdown => self::countdown($required),
            LookKind::Goal => self::goal($required),
        };
    }

    /** The settings' keys whose value is a string ('' is "not set"). */
    public const STRINGS = ['font', 'color', 'background', 'border', 'labelColor', 'text', 'supportersText', 'barColor', 'trackColor'];

    /** The settings' keys whose value is a yes or no. */
    private const BOOLEANS = ['split', 'shadow', 'milestones', 'animate'];

    /**
     * @return array<string, mixed>
     */
    private static function countdown(bool $required): array
    {
        $colour = ['sometimes', 'nullable', 'string', self::HEX];

        return [
            'settings' => [$required ? 'required' : 'sometimes', 'array:layout,font,weight,size,color,background,split,radius,border,shadow,gap,digitGap,separator,animate,labelSize,labelColor'],
            'settings.layout' => ['sometimes', Rule::in(['boxes', 'units', 'digits', 'inline'])],
            'settings.font' => ['sometimes', 'nullable', 'string', 'max:200', self::FONT],
            'settings.weight' => ['sometimes', 'integer', 'between:400,900'],
            'settings.size' => ['sometimes', 'integer', 'between:12,96'],
            'settings.color' => $colour,
            'settings.background' => $colour,
            'settings.split' => ['sometimes', 'boolean'],
            'settings.radius' => ['sometimes', 'integer', 'between:0,24'],
            'settings.border' => $colour,
            'settings.shadow' => ['sometimes', 'boolean'],
            'settings.gap' => ['sometimes', 'integer', 'between:0,48'],
            'settings.digitGap' => ['sometimes', 'integer', 'between:0,16'],
            'settings.separator' => ['sometimes', Rule::in(['none', 'colon'])],
            'settings.animate' => ['sometimes', Rule::in(['none', 'flip', 'slide'])],
            'settings.labelSize' => ['sometimes', 'integer', 'between:8,24'],
            'settings.labelColor' => $colour,
        ];
    }

    /**
     * A goal's look as its pop-up element wears it (shape, sizes, texts, colours); the goal's
     * email image takes the keys it has in common (lib/looks/goal.ts `goalImageFromLook`).
     *
     * @return array<string, mixed>
     */
    private static function goal(bool $required): array
    {
        $colour = ['sometimes', 'nullable', 'string', self::HEX];

        return [
            'settings' => [$required ? 'required' : 'sometimes', 'array:shape,segments,length,size,milestones,animate,text,position,supportersText,height,radius,barColor,trackColor,color'],
            'settings.shape' => ['sometimes', Rule::in(['bar', 'segments', 'thermometer', 'ring'])],
            'settings.segments' => ['sometimes', 'integer', 'between:2,20'],
            'settings.length' => ['sometimes', 'integer', 'between:80,400'],
            'settings.size' => ['sometimes', 'integer', 'between:60,240'],
            'settings.milestones' => ['sometimes', 'boolean'],
            'settings.animate' => ['sometimes', 'boolean'],
            'settings.text' => ['sometimes', 'nullable', 'string', 'max:120'],
            'settings.position' => ['sometimes', Rule::in(['above', 'below'])],
            'settings.supportersText' => ['sometimes', 'nullable', 'string', 'max:120'],
            'settings.height' => ['sometimes', 'integer', 'between:4,40'],
            'settings.radius' => ['sometimes', 'integer', 'between:0,20'],
            'settings.barColor' => $colour,
            'settings.trackColor' => $colour,
            'settings.color' => $colour,
        ];
    }

    /**
     * The settings as stored: typed, '' for an unset string (an empty one arrives as null).
     *
     * @param  array<string, mixed>  $settings
     * @return array<string, mixed>
     */
    public static function normal(array $settings): array
    {
        foreach ($settings as $key => $value) {
            $settings[$key] = match (true) {
                in_array($key, self::STRINGS, true) => trim((string) $value),
                // A countdown's `animate` is a word; a goal's is a yes or no.
                in_array($key, self::BOOLEANS, true) && is_bool($value) => $value,
                in_array($key, self::BOOLEANS, true) && in_array($value, [0, 1, '0', '1'], true) => (bool) $value,
                is_numeric($value) => (int) $value,
                default => $value,
            };
        }

        return $settings;
    }
}
