<?php

namespace App\Http\Requests\Popups;

use App\Enums\PopupDevices;
use App\Enums\PopupFrequency;
use App\Enums\PopupPages;
use App\Enums\PopupTrigger;
use Illuminate\Validation\Rule;

/**
 * A pop-up's display rules (Popup::DEFAULT_RULES). Written key by key so Scramble reads them.
 * `filled` refuses "": the pop-up routes keep empty strings, and Laravel runs no other rule on
 * one. (Not `required`: Scramble reads that as making `rules` itself required.)
 */
class PopupRules
{
    /**
     * @return array<string, mixed>
     */
    public static function display(): array
    {
        return [
            // The whole set, replaced; a key left out is its default.
            'rules' => ['sometimes', 'array:trigger,delay,scroll,pages,paths,devices,frequency,frequency_days,starts_at,ends_at'],
            'rules.trigger' => ['sometimes', 'filled', Rule::enum(PopupTrigger::class)],
            // Seconds on the page, for `delay`.
            'rules.delay' => ['sometimes', 'filled', 'integer', 'between:0,300'],
            // Percent of the page scrolled, for `scroll`.
            'rules.scroll' => ['sometimes', 'filled', 'integer', 'between:1,100'],
            'rules.pages' => ['sometimes', 'filled', Rule::enum(PopupPages::class)],
            // Paths for `include` / `exclude`: `/shop`, `/shop/*` (`*` is any run of characters).
            'rules.paths' => ['sometimes', 'array', 'list', 'max:20'],
            'rules.paths.*' => ['filled', 'string', 'max:200', 'regex:#^/[^\s<>"\'\\\\]*$#'],
            'rules.devices' => ['sometimes', 'filled', Rule::enum(PopupDevices::class)],
            'rules.frequency' => ['sometimes', 'filled', Rule::enum(PopupFrequency::class)],
            'rules.frequency_days' => ['sometimes', 'filled', 'integer', 'between:1,365'],
            // Optional dates it shows between (ISO 8601, with a time zone).
            'rules.starts_at' => ['sometimes', 'nullable', 'date'],
            'rules.ends_at' => ['sometimes', 'nullable', 'date', Rule::when(fn ($input) => filled(data_get($input, 'rules.starts_at')), ['after:rules.starts_at'])],
        ];
    }
}
