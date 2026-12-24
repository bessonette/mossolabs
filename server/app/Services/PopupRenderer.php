<?php

namespace App\Services;

use App\Enums\PopupKind;
use Illuminate\Process\Exceptions\ProcessTimedOutException;
use Illuminate\Support\Facades\Process;

/**
 * Renders a pop-up's Puck document to the HTML and CSS a client's page gets: the same
 * components the editor draws (client/src/lib/popups), bundled into resources/render/popup.cjs
 * and run with Node, one short-lived process per publish. PHP never renders the document.
 */
class PopupRenderer
{
    /**
     * @param  array<string, mixed>  $doc
     *                                     `form` is the document's form as FormSchema reads it (null without one), `problems`
     *                                     what stops the document from being published (a form with no email field, a field
     *                                     outside a form), in words for the person publishing.
     *                                     `fonts` the families of ours it names (`Mosso Anton`, `Mosso F12`).
     * @return array{html: string, css: string, form: mixed, problems: list<string>, fonts: list<string>}
     */
    public function render(array $doc, PopupKind $kind): array
    {
        try {
            $result = Process::timeout(config('builder.render_timeout'))
                ->input(json_encode(['doc' => $doc, 'kind' => $kind->value], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE))
                ->run([config('builder.node'), '--max-old-space-size=256', resource_path('render/popup.cjs')]);
        } catch (ProcessTimedOutException) {
            throw new RenderFailed('The render took too long.');
        }

        $out = json_decode($result->output(), true);

        if (! is_array($out) || isset($out['error']) || $result->failed() || ! is_string($out['html'] ?? null) || ! is_string($out['css'] ?? null)) {
            throw new RenderFailed('The pop-up could not be rendered: '.($out['error'] ?? trim($result->errorOutput()) ?: 'the render process did not answer.'));
        }

        $problems = is_array($out['problems'] ?? null) ? array_values(array_filter($out['problems'], 'is_string')) : [];

        $fonts = is_array($out['fonts'] ?? null) ? array_values(array_filter($out['fonts'], fn ($f) => is_string($f) && preg_match('/^Mosso [A-Za-z0-9 -]+$/', $f))) : [];

        return ['html' => $out['html'], 'css' => $out['css'], 'form' => $out['form'] ?? null, 'problems' => $problems, 'fonts' => $fonts];
    }
}
