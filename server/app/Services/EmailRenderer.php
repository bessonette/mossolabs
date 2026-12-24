<?php

namespace App\Services;

use App\Enums\CountdownMode;
use App\Models\Asset;
use App\Models\Countdown;
use App\Models\Goal;
use App\Models\Style;
use App\Models\Workspace;
use Illuminate\Process\Exceptions\ProcessTimedOutException;
use Illuminate\Support\Facades\Process;

/**
 * Renders MJML on the server the way the editor does in the browser: the same assembly
 * code (client/src/lib/mjml: blocks, brand style, overlay, variables) and the same MJML
 * compiler, bundled into resources/render/render.cjs and run with Node, one short-lived
 * process per render. PHP never parses, evaluates or interpolates the MJML itself.
 *
 * The process gets the source and the workspace's blocks and styles on stdin and answers
 * on stdout. It reads no files and opens no connections, whatever the MJML says.
 */
class EmailRenderer
{
    /**
     * @param  list<array{name: string, value: string}>  $variables  the email's own var(--name) values
     * @param  array<string, string>  $utm  campaign tracking added to every link
     */
    public function render(Workspace $workspace, string $mjml, ?Style $overlay = null, ?string $subject = null, ?string $preheader = null, array $variables = [], array $utm = []): RenderResult
    {
        $out = $this->run([
            'op' => 'render',
            'mjml' => $mjml,
            'blocks' => $workspace->blocks()->get(['slug', 'mjml'])->map->only(['slug', 'mjml'])->all(),
            'subject' => $subject,
            'preheader' => $preheader,
            'variables' => $variables,
            'utm' => (object) $utm,
            // A server render never gets the clean images: its output leaves the app (a test
            // send, an agent), so it points at the public, banded copies.
            'assets' => $workspace->assets()->get()->map(fn (Asset $a) => ['name' => $a->name, 'url' => $a->publicUrl()])->all(),
            // Countdowns and goals the same way: the preview image (banded, not counted).
            'countdowns' => $workspace->countdowns()->get()->map(fn (Countdown $c) => [
                'slug' => $c->slug,
                'url' => $c->mode === CountdownMode::Deadline ? route('countdown.image', [$c->public_id, 'preview' => 1]) : null,
            ])->all(),
            'goals' => $workspace->goals()->get(['slug', 'public_id'])->map(fn (Goal $g) => [
                'slug' => $g->slug,
                'url' => route('goal.image', [$g->public_id, 'preview' => 1]),
            ])->all(),
            ...$this->styles($workspace, $overlay),
        ]);

        return new RenderResult($out['html'] ?? '', $out['warnings'] ?? [], $out['issues'] ?? [], $out['text'] ?? '');
    }

    /**
     * The variables (`var(--name)`) and mj-class names an email in this workspace can use,
     * with the values they resolve to under the brand style and, if given, an overlay.
     *
     * @return array{variables: array<string, string>, classes: list<string>}
     */
    public function describe(Workspace $workspace, ?Style $overlay = null): array
    {
        $out = $this->run(['op' => 'describe', ...$this->styles($workspace, $overlay)]);

        return ['variables' => $out['variables'] ?? [], 'classes' => $out['classes'] ?? []];
    }

    /**
     * @return array{brand: array<string, mixed>, overlay: array<string, mixed>|null}
     */
    private function styles(Workspace $workspace, ?Style $overlay): array
    {
        $sheet = fn (Style $style) => ['settings' => (object) $style->settings, 'css' => $style->css ?? ''];

        return ['brand' => $sheet($workspace->brand()), 'overlay' => $overlay ? $sheet($overlay) : null];
    }

    /**
     * @param  array<string, mixed>  $request
     * @return array<string, mixed>
     */
    private function run(array $request): array
    {
        try {
            $result = Process::timeout(config('builder.render_timeout'))
                ->input(json_encode($request, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE))
                ->run([config('builder.node'), '--max-old-space-size=256', resource_path('render/render.cjs')]);
        } catch (ProcessTimedOutException) {
            throw new RenderFailed('The render took too long.');
        }

        $out = json_decode($result->output(), true);

        if (! is_array($out) || isset($out['error']) || $result->failed()) {
            throw new RenderFailed('The email could not be rendered: '.($out['error'] ?? trim($result->errorOutput()) ?: 'the render process did not answer.'));
        }

        return $out;
    }
}
