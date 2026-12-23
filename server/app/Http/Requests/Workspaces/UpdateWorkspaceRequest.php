<?php

namespace App\Http\Requests\Workspaces;

use Illuminate\Foundation\Http\FormRequest;

/** PATCH /agencies/{agency}/workspaces/{workspace}. The slug never changes. */
class UpdateWorkspaceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // WorkspacePolicy::update, in the controller
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            // Where the client really hosts its images: exports turn `asset:hero.png` into
            // `{image_base_url}/hero.png`. Null to unset.
            'image_base_url' => ['sometimes', 'nullable', 'string', 'max:500', 'url:https', 'regex:/^[^<>"\'\s]*$/'],
            // The client's websites that may load its pop-ups: hostnames, no scheme or path.
            // `*.example.com` is the domain and every subdomain (not `*.com`).
            'embed_domains' => ['sometimes', 'nullable', 'array', 'list', 'max:20'],
            'embed_domains.*' => [
                'string', 'max:253', 'distinct:ignore_case',
                'regex:/^(\*\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i',
                'not_regex:/^\*\.[^.]+$/',
                // Nor a wildcard over a public suffix: anyone can have a site under those.
                function (string $attribute, mixed $value, \Closure $fail) {
                    if (is_string($value) && str_starts_with($value, '*.') && self::isPublicSuffix(substr($value, 2))) {
                        $fail("“{$value}” covers other people’s sites too. Name the client’s own domain: *.example.co.uk.");
                    }
                },
            ],
        ];
    }

    /**
     * Second-level public suffixes (co.uk, com.au, …) and hosting platforms where every
     * subdomain is someone else's site. Not the whole Public Suffix List: the common cases.
     */
    private const PUBLIC_SUFFIXES = [
        'github.io', 'gitlab.io', 'vercel.app', 'netlify.app', 'pages.dev', 'workers.dev', 'web.app',
        'firebaseapp.com', 'herokuapp.com', 'appspot.com', 'azurewebsites.net', 'cloudfront.net',
        'myshopify.com', 'wixsite.com', 'squarespace.com', 'webflow.io', 'wordpress.com', 'blogspot.com',
        'onrender.com', 'fly.dev', 'glitch.me', 'repl.co', 'surge.sh',
    ];

    public static function isPublicSuffix(string $domain): bool
    {
        $domain = strtolower($domain);

        return in_array($domain, self::PUBLIC_SUFFIXES, true)
            // co.uk, com.au, org.nz, ac.jp, gov.br, …
            || preg_match('/^(co|com|org|net|gov|edu|ac|or|ne|go|gob|mil|nom|ltd|plc|sch)\.[a-z]{2}$/', $domain) === 1;
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'embed_domains.max' => 'List at most 20 domains.',
            'embed_domains.*.regex' => '“:input” is not a domain. Write it as shop.example.com or *.example.com, without https:// or a path.',
            'embed_domains.*.not_regex' => '“:input” covers too much. Name the domain: *.example.com.',
            'embed_domains.*.distinct' => '“:input” is listed twice.',
        ];
    }
}
