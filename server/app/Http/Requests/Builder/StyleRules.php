<?php

namespace App\Http\Requests\Builder;

/**
 * What a style holds. Every setting is optional: an unset one inherits (an overlay from the
 * brand, the brand from the builder's defaults). Values end up inside MJML attributes and
 * CSS, so they are kept to characters that cannot close either.
 */
class StyleRules
{
    private const COLOR = 'regex:/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/';

    private const VALUE = 'regex:/^[^<>"{};]*$/';

    /**
     * @return array<string, mixed>
     */
    public static function content(): array
    {
        $rules = [
            'css' => ['nullable', 'string', 'max:60000'],
            'settings' => ['sometimes', 'array:colors,fonts,type,button,layout,custom'],

            'settings.colors' => ['sometimes', 'array:background,surface,text,muted,primary,on_primary,link'],

            'settings.fonts' => ['sometimes', 'array:body,heading,web'],
            'settings.fonts.body' => ['nullable', 'string', 'max:200', self::VALUE],
            'settings.fonts.heading' => ['nullable', 'string', 'max:200', self::VALUE],
            'settings.fonts.web' => ['sometimes', 'array', 'max:6'],
            'settings.fonts.web.*' => ['array:name,url'],
            'settings.fonts.web.*.name' => ['required', 'string', 'max:60', self::VALUE],
            'settings.fonts.web.*.url' => ['required', 'string', 'max:500', 'url:https', self::VALUE],

            'settings.type' => ['sometimes', 'array:base_size,line_height,h1,h2,h3'],
            'settings.type.line_height' => ['nullable', 'numeric', 'between:1,3'],

            'settings.button' => ['sometimes', 'array:radius'],
            'settings.button.radius' => ['nullable', 'integer', 'between:0,48'],

            'settings.layout' => ['sometimes', 'array:width,gutter'],
            'settings.layout.width' => ['nullable', 'integer', 'between:320,800'],
            'settings.layout.gutter' => ['nullable', 'integer', 'between:0,64'],

            // Extra variables: {name: "accent", value: "#C92A18"} is var(--accent).
            'settings.custom' => ['sometimes', 'array', 'max:40'],
            'settings.custom.*' => ['array:name,value'],
            'settings.custom.*.name' => ['required', 'string', 'max:40', 'regex:/^[a-z][a-z0-9-]*$/', 'distinct'],
            'settings.custom.*.value' => ['required', 'string', 'max:200', self::VALUE],
        ];

        // Named one by one (not `colors.*`) so the OpenAPI schema is an object with these keys.
        foreach (['background', 'surface', 'text', 'muted', 'primary', 'on_primary', 'link'] as $color) {
            $rules["settings.colors.$color"] = ['nullable', 'string', self::COLOR];
        }
        foreach (['base_size', 'h1', 'h2', 'h3'] as $size) {
            $rules["settings.type.$size"] = ['nullable', 'integer', 'between:8,96'];
        }

        return $rules;
    }
}
