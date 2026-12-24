<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\FormSubmissionResource;
use App\Http\Resources\SubmissionsDeletedResource;
use App\Http\Resources\SubmissionsOverviewResource;
use App\Models\Agency;
use App\Models\FormSubmission;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Sign-ups from the forms in a workspace's pop-ups (FormIntake stores them). Everyone who
 * builds in the workspace sees them (WorkspacePolicy::build); exporting and deleting them,
 * personal data leaving the app or going for good, is a manager's
 * (WorkspacePolicy::manageSubmissions). Only what the agency's plan covers is shown or
 * exported: the rest of a month over its `submissions` limit is kept and counted as `held`.
 */
class FormSubmissionController extends Controller
{
    /**
     * List sign-ups
     *
     * Newest first. `popup` (an id) for one pop-up's, `q` to search the email addresses,
     * `per_page` (max 100) for pages.
     */
    public function index(Request $request, Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);
        $request->validate(['popup' => ['sometimes', 'integer'], 'q' => ['sometimes', 'nullable', 'string', 'max:254'], 'per_page' => ['sometimes', 'integer', 'min:1', 'max:100']]);

        $this->release($agency);
        $query = $this->visible($request, $agency, $workspace)->latest('id');

        return FormSubmissionResource::collection($request->has('per_page') ? $query->paginate((int) $request->query('per_page')) : $query->get());
    }

    /**
     * Sign-up totals
     *
     * For the list's filters (`popup`, `q`): how many are shown and how many are held back by
     * the plan's limit; and the agency's month so far (UTC) against that limit.
     */
    public function overview(Request $request, Agency $agency, Workspace $workspace): SubmissionsOverviewResource
    {
        Gate::authorize('build', $workspace);
        $request->validate(['popup' => ['sometimes', 'integer'], 'q' => ['sometimes', 'nullable', 'string', 'max:254']]);

        $terms = $agency->entitlements();
        $this->release($agency);
        $all = $this->filtered($request, $workspace)->count();
        $visible = $this->visible($request, $agency, $workspace)->count();

        return new SubmissionsOverviewResource([
            'visible' => $visible,
            'held' => $all - $visible,
            'month' => [
                'used' => FormSubmission::where('agency_id', $agency->id)->where('created_at', '>=', now()->utc()->startOfMonth())->count(),
                'limit' => $terms->limit('submissions'),
            ],
            'plan_name' => $terms->planName(),
        ]);
    }

    /**
     * Export sign-ups as CSV
     *
     * Owners and admins. The list's filters apply; one column per question, labelled as the
     * form last asked it. Logged.
     */
    public function export(Request $request, Agency $agency, Workspace $workspace): StreamedResponse
    {
        Gate::authorize('manageSubmissions', $workspace);
        $request->validate(['popup' => ['sometimes', 'integer'], 'q' => ['sometimes', 'nullable', 'string', 'max:254']]);

        $this->release($agency);
        $query = fn () => $this->visible($request, $agency, $workspace)->orderBy('id');

        // The questions, in the order they were first asked; the email and consent have their own columns.
        $columns = [];
        foreach ($query()->select(['id', 'fields'])->lazyById(500) as $s) {
            foreach ($s->fields as $f) {
                if (! in_array($f['type'] ?? null, ['email', 'consent'], true)) {
                    $columns[$f['id']] = $f['label'];
                }
            }
        }

        $count = $query()->count();
        activity()
            ->performedOn($workspace)
            ->causedBy($request->user())
            ->event('exported')
            ->withProperties(['agency_id' => $agency->id, 'workspace_id' => $workspace->id, 'count' => $count])
            ->log('exported sign-ups');

        $name = "{$workspace->slug}-sign-ups-".now()->utc()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($query, $columns) {
            $out = fopen('php://output', 'w');
            fputcsv($out, array_map($this->cell(...), ['Signed up (UTC)', 'Email', 'Pop-up', 'Page', 'Consent', 'Consent wording', 'Consented at (UTC)', ...array_values($columns)]), escape: '');
            foreach ($query()->lazyById(500) as $s) {
                $answers = collect($s->fields)->keyBy('id');
                // Yes, No (the box was there and left unticked) or blank (the form did not ask).
                $asked = collect($s->fields)->firstWhere('type', 'consent');
                $row = [
                    $s->created_at->utc()->format('Y-m-d H:i:s'),
                    $s->email,
                    $s->popup_name,
                    $s->page ?? '',
                    $s->consented_at !== null ? 'Yes' : ($asked !== null ? 'No' : ''),
                    $s->consent_text ?? $asked['label'] ?? '',
                    $s->consented_at?->utc()->format('Y-m-d H:i:s') ?? '',
                ];
                foreach (array_keys($columns) as $id) {
                    $value = $answers[$id]['value'] ?? '';
                    $row[] = is_bool($value) ? ($value ? 'Yes' : 'No') : (string) $value;
                }
                fputcsv($out, array_map($this->cell(...), $row), escape: '');
            }
            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=utf-8', 'Cache-Control' => 'no-store']);
    }

    /**
     * Delete a sign-up
     *
     * Owners and admins. 204.
     */
    public function destroy(Request $request, Agency $agency, Workspace $workspace, FormSubmission $submission): Response
    {
        Gate::authorize('manageSubmissions', $workspace);

        $submission->delete();
        $this->logDeleted($request, $workspace, 1);

        return response()->noContent();
    }

    /**
     * Delete everything one person sent
     *
     * Owners and admins: every sign-up from `email` in this client, held back ones too (for a
     * request to be forgotten). Answers `{deleted}`, the number removed. Logged without the
     * address.
     */
    public function destroyEmail(Request $request, Agency $agency, Workspace $workspace): SubmissionsDeletedResource
    {
        Gate::authorize('manageSubmissions', $workspace);
        $email = mb_strtolower(trim((string) $request->validate(['email' => ['required', 'string', 'max:254']])['email']));

        $deleted = $workspace->submissions()->where('email', $email)->delete();
        if ($deleted > 0) {
            $this->logDeleted($request, $workspace, $deleted);
        }

        return new SubmissionsDeletedResource(['deleted' => $deleted]);
    }

    /**
     * Held-back sign-ups the plan now covers are marked shown, so a smaller plan later does not
     * hide them again (FormSubmission::scopeVisible). Done as they are read: what is shown and
     * exported is exactly what is released.
     */
    private function release(Agency $agency): void
    {
        $limit = $agency->entitlements()->limit('submissions');
        FormSubmission::where('agency_id', $agency->id)->where('included', false)
            ->when($limit !== null, fn (Builder $q) => $q->where('month_seq', '<=', $limit))
            // toBase(): not an edit, so updated_at stays when the person last signed up.
            ->toBase()->update(['included' => true]);
    }

    /** @return Builder<FormSubmission> */
    private function filtered(Request $request, Workspace $workspace): Builder
    {
        return $workspace->submissions()->getQuery()
            ->when($request->query('popup'), fn (Builder $q, $id) => $q->where('popup_id', (int) $id))
            ->when(trim((string) $request->query('q')), fn (Builder $q, string $search) => $q->whereLike('email', '%'.mb_strtolower($search).'%'));
    }

    /** @return Builder<FormSubmission> */
    private function visible(Request $request, Agency $agency, Workspace $workspace): Builder
    {
        return $this->filtered($request, $workspace)->visible($agency->entitlements()->limit('submissions'));
    }

    /** A spreadsheet runs a cell that starts like a formula: start those with an apostrophe. */
    private function cell(string $value): string
    {
        return preg_match('/^[=+\-@\t\r]/', $value) === 1 ? "'".$value : $value;
    }

    private function logDeleted(Request $request, Workspace $workspace, int $count): void
    {
        activity()
            ->performedOn($workspace)
            ->causedBy($request->user())
            ->event('deleted')
            ->withProperties(['agency_id' => $workspace->agency_id, 'workspace_id' => $workspace->id, 'count' => $count])
            ->log($count === 1 ? 'deleted a sign-up' : "deleted {$count} sign-ups");
    }
}
