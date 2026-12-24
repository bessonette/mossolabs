<?php

namespace App\Http\Resources;

use App\Models\Doc;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A doc in a client's list of knowledge: no body, but its opening words (`excerpt`, the first
 * 200 characters of text, Markdown marks removed). Load `editor`; select `body_start` (the
 * first EXCERPT_SOURCE characters of the body) rather than the whole body.
 *
 * @mixin Doc
 */
class DocSummaryResource extends JsonResource
{
    /** How much of the body the excerpt is made from (the list selects only this much, as `body_start`). */
    public const EXCERPT_SOURCE = 2000;

    /**
     * @scramble-return array{
     *   id: int,
     *   title: string,
     *   excerpt: string,
     *   updated_at: string,
     *   updated_by: array{id: int, name: string}|null,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'excerpt' => self::excerpt((string) ($this->body_start ?? $this->body ?? '')),
            'updated_at' => $this->updated_at?->toJSON(),
            'updated_by' => $this->editor?->only(['id', 'name']),
        ];
    }

    /** The first words of a Markdown body as plain text, on one line. */
    public static function excerpt(string $markdown): string
    {
        $text = preg_replace([
            '/^```.*$/m',                    // code fences
            '/!\[([^\]]*)\]\([^)]*\)/',      // images: their alt text
            '/\[([^\]]*)\]\([^)]*\)/',       // links: their text
            '/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/m', // headings, quotes, list marks
            '/^\s*\[[ xX]\]\s+/m',           // task boxes
            '/[*`~|]+/',                     // emphasis, code, tables
            '/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/u', // _emphasis_, never the one in first_name
        ], ['', '$1', '$1', '', '', '', ''], mb_substr($markdown, 0, self::EXCERPT_SOURCE)) ?? '';

        return mb_strimwidth(trim((string) preg_replace('/\s+/u', ' ', $text)), 0, 200, '…');
    }
}
