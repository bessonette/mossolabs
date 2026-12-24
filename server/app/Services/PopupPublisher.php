<?php

namespace App\Services;

use App\Enums\PopupStatus;
use App\Models\Popup;
use App\Models\User;
use App\Services\Fonts\Fonts;
use App\Services\Forms\FormSchema;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Puts a pop-up on the client's website and takes it down. Publishing renders the draft
 * (document, kind, rules) into the snapshot the embed serves; nothing else changes what is
 * live. Both are logged by hand (they are not a plain model change). Who may do it and
 * whether the plan allows it are the caller's to check (WorkspacePolicy::publish,
 * Entitlements::ensureCanRun).
 */
class PopupPublisher
{
    public function __construct(private readonly PopupRenderer $renderer, private readonly Fonts $fonts) {}

    public function publish(Popup $popup, User $user): Popup
    {
        $workspace = $popup->workspace;
        if ($workspace->embed_domains === []) {
            throw ValidationException::withMessages(['popup' => 'Add the client’s website under Settings first: pop-ups only load on the domains listed there.']);
        }
        if ($popup->data['content'] === []) {
            throw ValidationException::withMessages(['popup' => 'The pop-up is empty. Add something to it first.']);
        }
        $refs = $this->liveRefs($popup);

        try {
            ['html' => $html, 'css' => $css, 'form' => $form, 'problems' => $problems, 'fonts' => $families] = $this->renderer->render($popup->data, $popup->kind);
            if ($problems !== []) {
                throw ValidationException::withMessages(['popup' => $problems[0]]);
            }
            $schema = $form === null ? null : FormSchema::from($form);
            if ($form !== null && $schema === null) {
                throw new RenderFailed('The render returned a form FormSchema does not accept.');
            }
        } catch (RenderFailed $e) {
            report($e);
            // Nothing the person publishing can fix: say so, keep the draft, keep what is live.
            throw new HttpException(503, 'The pop-up could not be prepared for the site, so nothing was published. Try again in a minute.', $e);
        }

        // The fonts of ours it names, with where a site loads each (a family no longer there is left out).
        $fonts = $this->fonts->forSite($families, $popup->workspace_id);

        DB::transaction(function () use ($popup, $user, $html, $css, $refs, $schema, $fonts) {
            $popup->forceFill([
                'status' => PopupStatus::Live,
                'published_html' => $html,
                'published_css' => $css,
                'published_rules' => $popup->rules,
                'published_kind' => $popup->kind,
                'published_refs' => $refs,
                // What a sign-up through its form may carry (FormIntake holds each to it).
                'published_form' => $schema,
                'published_fonts' => $fonts,
                'published_hash' => $popup->draftHash(),
                'version' => $popup->version + 1,
                'published_at' => now(),
                'published_by' => $user->id,
            ])->save();

            $this->log($popup, $user, 'published');
        });

        return $popup;
    }

    /** Off the site; the snapshot is kept, and publishing again puts the current draft up. */
    public function pause(Popup $popup, User $user): Popup
    {
        if ($popup->status !== PopupStatus::Live) {
            throw ValidationException::withMessages(['popup' => 'Only a live pop-up can be paused.']);
        }

        DB::transaction(function () use ($popup, $user) {
            $popup->forceFill(['status' => PopupStatus::Paused])->save();
            $this->log($popup, $user, 'paused');
        });

        return $popup;
    }

    /**
     * The countdowns and goals the draft shows, each one of this workspace's: the embed sends
     * their values as they are when a visitor loads the page, so the snapshot keeps only ids.
     *
     * @return array{countdowns: list<int>, goals: list<int>}
     */
    private function liveRefs(Popup $popup): array
    {
        $refs = LiveElements::refs($popup->data);
        foreach (['countdowns' => 'countdown', 'goals' => 'goal'] as $key => $noun) {
            $found = $popup->workspace->{$key}()->whereIn('id', $refs[$key])->count();
            if ($refs['unset'][$key] > 0 || $found !== count($refs[$key])) {
                throw ValidationException::withMessages(['popup' => "Choose a {$noun} for each {$noun} in the pop-up: one has none, or was deleted."]);
            }
        }

        return ['countdowns' => $refs['countdowns'], 'goals' => $refs['goals']];
    }

    private function log(Popup $popup, User $user, string $event): void
    {
        activity()
            ->performedOn($popup)
            ->causedBy($user)
            ->event($event)
            ->withProperties(['agency_id' => $popup->workspace->agency_id, 'workspace_id' => $popup->workspace_id, 'name' => $popup->name, 'version' => $popup->version])
            ->log("{$event} pop-up");
    }
}
