<?php

namespace App\Models\Concerns;

use App\Models\Workspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Spatie\Activitylog\Models\Activity;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

/**
 * For everything a workspace owns (templates, blocks, styles). Logs create, rename and
 * delete (never the content: an editor saves often, and MJML does not belong in the log),
 * stamped with the agency so AgencyController::activity finds the entries.
 */
trait BelongsToWorkspace
{
    use LogsActivity;

    /** @return BelongsTo<Workspace, $this> */
    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function beforeActivityLogged(Activity $activity, string $event): void
    {
        $activity->properties = collect($activity->properties)
            ->put('agency_id', $this->workspace->agency_id)
            ->put('workspace_id', $this->workspace_id);
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['name'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }
}
