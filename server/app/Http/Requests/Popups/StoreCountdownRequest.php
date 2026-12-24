<?php

namespace App\Http\Requests\Popups;

use App\Enums\CountdownAfter;
use App\Enums\CountdownMode;
use App\Models\Countdown;
use App\Services\Countdowns\CountdownGif;
use App\Services\Fonts\Fonts;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * POST …/countdowns (and, through UpdateCountdownRequest, PATCH …/countdowns/{countdown}). A PATCH sends only what changes; it is
 * checked as the countdown would be after it (a deadline needs `ends_at`, an evergreen one a
 * `duration`, `after: text` an `ended_text`). `gif`, the email image's look, is replaced whole.
 */
class StoreCountdownRequest extends FormRequest
{
    /** Evergreen lengths: a minute to thirty days. */
    public const MAX_DURATION = 30 * 24 * 3600;

    public function authorize(): bool
    {
        return true; // WorkspacePolicy::build (and ::publish for a live one), in the controller
    }

    protected function prepareForValidation(): void
    {
        $countdown = $this->route('countdown');
        if ($countdown instanceof Countdown) {
            $current = [
                'name' => $countdown->name,
                'mode' => $countdown->mode->value,
                'ends_at' => $countdown->ends_at?->toJSON(),
                'timezone' => $countdown->timezone,
                'duration' => $countdown->duration,
                'after' => $countdown->after->value,
                'ended_text' => $countdown->ended_text,
            ];
            $this->merge([...$current, ...$this->only(array_keys($current))]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'mode' => ['required', Rule::enum(CountdownMode::class)],
            // When a deadline ends: ISO 8601 with a time zone.
            'ends_at' => ['nullable', 'required_if:mode,deadline', 'date'],
            // The zone the deadline was entered in, to show it back the same way.
            'timezone' => ['sometimes', 'string', 'timezone:all_with_bc'],
            // Evergreen: seconds from each visitor's first view, a minute to thirty days.
            'duration' => ['nullable', 'required_if:mode,evergreen', 'integer', 'between:60,'.self::MAX_DURATION],
            'after' => ['required', Rule::enum(CountdownAfter::class)],
            // Shown in place of the numbers when `after` is `text`.
            'ended_text' => ['nullable', 'required_if:after,text', 'string', 'max:120'],
            // How MJML names it (`countdown:slug`): made from the name when not given; fixed.
            'slug' => ['sometimes', 'string', 'max:100', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/',
                Rule::unique('countdowns', 'slug')->where('workspace_id', $this->route('workspace')->id)],
            ...self::gifRules($this->route('workspace')->id),
        ];
    }

    /**
     * The email image's look. Every key is optional (a missing one is the default); `labels`
     * null draws none, and an empty label draws nothing under its unit.
     *
     * @return array<string, mixed>
     */
    public static function gifRules(int $workspaceId): array
    {
        $colour = ['sometimes', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'];

        return [
            'gif' => ['sometimes', 'nullable', 'array:width,font,units,background,color,label_color,labels,layout,tile,split,radius,border,shadow,separator,gap,digit_gap'],
            // The width the email shows it at, in pixels (drawn at twice that).
            'gif.width' => ['sometimes', 'integer', 'between:240,600'],
            // A bundled font (CountdownGif::FONTS), or one of the client's uploads (`u:{id}`).
            'gif.font' => Fonts::keyRule($workspaceId),
            'gif.units' => ['sometimes', Rule::in(['dhms', 'dhm', 'hms', 'ms'])],
            'gif.background' => $colour,
            'gif.color' => $colour,
            'gif.label_color' => $colour,
            'gif.labels' => ['sometimes', 'nullable', 'array:d,h,m,s'],
            'gif.labels.d' => ['sometimes', 'nullable', 'string', 'max:16'],
            'gif.labels.h' => ['sometimes', 'nullable', 'string', 'max:16'],
            'gif.labels.m' => ['sometimes', 'nullable', 'string', 'max:16'],
            'gif.labels.s' => ['sometimes', 'nullable', 'string', 'max:16'],
            'gif.layout' => ['sometimes', Rule::in(CountdownGif::LAYOUTS)],
            'gif.tile' => $colour,
            'gif.split' => ['sometimes', 'boolean'],
            'gif.radius' => ['sometimes', 'integer', 'between:0,24'],
            'gif.border' => ['sometimes', 'nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'gif.shadow' => ['sometimes', 'boolean'],
            'gif.separator' => ['sometimes', Rule::in(['colon', 'none'])],
            'gif.gap' => ['sometimes', 'nullable', 'integer', 'between:0,32'],
            'gif.digit_gap' => ['sometimes', 'integer', 'between:0,12'],
        ];
    }

    /**
     * @param  array<string, mixed>  $gif
     * @return array<string, mixed>
     */
    public static function normalLook(array $gif): array
    {
        $look = Countdown::gifLook($gif);
        if ($look['labels'] !== null) {
            // An emptied label arrives as null (ConvertEmptyStringsToNull): it is no label.
            $look['labels'] = array_map(fn ($l) => (string) $l, $look['labels']);
        }
        foreach (['background', 'color', 'label_color', 'tile', 'border'] as $key) {
            $look[$key] = $look[$key] === null ? null : strtoupper($look[$key]);
        }
        foreach (['split', 'shadow'] as $key) {
            $look[$key] = (bool) $look[$key];
        }
        foreach (['width', 'radius', 'gap', 'digit_gap'] as $key) {
            $look[$key] = $look[$key] === null ? null : (int) $look[$key];
        }

        return $look;
    }

    /** Names in error messages. */
    public function attributes(): array
    {
        return ['ends_at' => 'end', 'ended_text' => 'text after the end'];
    }

    /**
     * What to save: only the fields of its mode (a deadline keeps no duration, and the reverse).
     *
     * @return array<string, mixed>
     */
    public function countdown(): array
    {
        $data = $this->validated();
        $deadline = $data['mode'] === CountdownMode::Deadline->value;

        if (array_key_exists('gif', $data)) {
            // Stored whole and in one key order, so an unchanged look is not a change.
            $data['gif'] = $data['gif'] === null ? null : self::normalLook($data['gif']);
        }

        return [
            ...$data,
            // In UTC: the datetime cast would keep the wall time and drop the offset.
            'ends_at' => $deadline ? CarbonImmutable::parse($data['ends_at'])->utc() : null,
            'duration' => $deadline ? null : $data['duration'],
            'ended_text' => $data['after'] === CountdownAfter::Text->value ? $data['ended_text'] : null,
        ];
    }
}
