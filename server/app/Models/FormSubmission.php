<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\MassPrunable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * A sign-up from a pop-up's form on the client's site (FormIntake writes them). Personal data:
 * shown to whoever builds in the workspace, exported and deleted by managers, and deleted
 * automatically after `forms.retention_months` (model:prune).
 *
 * `fields` is every answer as it was asked: `[{id, type, label, value}]` (FormSchema's types), the label as the form
 * had it then, so a later edit to the form does not change what someone agreed to.
 *
 * @property int $id
 * @property int $workspace_id
 * @property int $agency_id
 * @property int|null $popup_id
 * @property string $popup_name
 * @property int $popup_version
 * @property string $email
 * @property list<array{id: string, type: string, label: string, value: string|bool}> $fields
 * @property string|null $consent_text
 * @property Carbon|null $consented_at
 * @property string|null $page
 * @property int $month_seq
 * @property bool $included
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
class FormSubmission extends Model
{
    // Not BelongsToWorkspace: a visitor's sign-up is not an activity-log event, and an
    // email address does not belong in the log.
    use MassPrunable;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'fields' => 'array',
            'consented_at' => 'datetime',
            'popup_version' => 'integer',
            'month_seq' => 'integer',
            'included' => 'boolean',
        ];
    }

    /**
     * What the plan lets the agency see: everything that was within its limit when it came
     * in or has been shown since (`included`), and whatever the limit it has now covers (an
     * upgrade shows what was held back). The sign-ups API marks those shown as it reads them
     * (FormSubmissionController::release), so a downgrade never hides what was shown. Null:
     * unlimited.
     *
     * @param  Builder<FormSubmission>  $query
     */
    public function scopeVisible(Builder $query, ?int $limit): void
    {
        if ($limit !== null) {
            $query->where(fn (Builder $q) => $q->where('included', true)->orWhere('month_seq', '<=', $limit));
        }
    }

    /**
     * Older than the retention period.
     *
     * @return Builder<FormSubmission>
     */
    public function prunable(): Builder
    {
        return static::where('created_at', '<', now()->subMonths((int) config('forms.retention_months')));
    }

    /** @return BelongsTo<Workspace, $this> */
    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    /** @return BelongsTo<Popup, $this> */
    public function popup(): BelongsTo
    {
        return $this->belongsTo(Popup::class);
    }
}
