<?php

namespace App\Http\Requests\Builder;

use App\Models\Workspace;
use Illuminate\Validation\Rule;

/** The fields a template has besides its name. */
class TemplateRules
{
    /** MJML source, in characters. Well above any real email (Gmail clips HTML at 102 KB). */
    public const MAX_MJML = 500_000;

    /**
     * @return array<string, mixed>
     */
    public static function optional(Workspace $workspace): array
    {
        return [
            'subject' => ['nullable', 'string', 'max:255'],
            'preheader' => ['nullable', 'string', 'max:255'],
            'mjml' => ['nullable', 'string', 'max:'.self::MAX_MJML],
            // An overlay of THIS workspace (never the brand style, which always applies).
            'style_id' => [
                'nullable', 'integer',
                Rule::exists('styles', 'id')->where('workspace_id', $workspace->id)->where('is_base', false),
            ],
        ];
    }
}
