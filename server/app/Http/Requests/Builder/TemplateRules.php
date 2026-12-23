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
     * A variable's value lands in an attribute or in text, wherever the MJML says var(--name):
     * so nothing that closes an attribute or opens a tag. ESP tags ({{ url }}, *|URL|*) pass.
     */
    private const VALUE = 'regex:/^[^<>"]*$/';

    /**
     * @return array<string, mixed>
     */
    public static function variables(): array
    {
        return [
            'variables' => ['nullable', 'array', 'list', 'max:50'],
            'variables.*' => ['array:name,value'],
            'variables.*.name' => ['required', 'string', 'max:40', 'regex:/^[a-z][a-z0-9-]*$/', 'distinct'],
            'variables.*.value' => ['present', 'nullable', 'string', 'max:2000', self::VALUE],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function utm(): array
    {
        // Named one by one (not `utm.*`, not a loop) so the OpenAPI schema is an object with these keys.
        return [
            'utm' => ['nullable', 'array:source,medium,campaign,term,content'],
            'utm.source' => ['nullable', 'string', 'max:120', self::VALUE],
            'utm.medium' => ['nullable', 'string', 'max:120', self::VALUE],
            'utm.campaign' => ['nullable', 'string', 'max:120', self::VALUE],
            'utm.term' => ['nullable', 'string', 'max:120', self::VALUE],
            'utm.content' => ['nullable', 'string', 'max:120', self::VALUE],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function optional(Workspace $workspace): array
    {
        return [
            ...self::variables(),
            ...self::utm(),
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
