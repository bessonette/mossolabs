<?php

namespace App\Models;

use App\Enums\DeliverableFlag;
use App\Enums\DeliverableKind;
use App\Enums\DeliverableStatus;
use Database\Factories\DeliverableFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * A concrete thing owed to the client: an email, a form, a page. Its status is its own:
 * tasks describe the work, a person signs the deliverable off (`approved_by`, `approved_at`).
 * An email can point at the template that is the thing itself (`template_id`).
 *
 * @property int $id
 * @property int $project_id
 * @property int|null $template_id
 * @property string $name
 * @property DeliverableKind $kind
 * @property string|null $description
 * @property DeliverableStatus $status
 * @property Carbon|null $due_on
 * @property int|null $owner_id
 * @property int|null $approved_by
 * @property Carbon|null $approved_at
 * @property int $position
 */
#[Fillable(['name', 'kind', 'description', 'status', 'due_on', 'owner_id', 'template_id', 'position'])]
class Deliverable extends Model
{
    /** @use HasFactory<DeliverableFactory> */
    use HasFactory;

    protected $attributes = ['status' => 'planned', 'kind' => 'other'];

    protected function casts(): array
    {
        return ['kind' => DeliverableKind::class, 'status' => DeliverableStatus::class, 'due_on' => 'date', 'approved_at' => 'datetime'];
    }

    /** @return BelongsTo<Project, $this> */
    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    /** @return HasMany<Task, $this> */
    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class)->orderBy('position')->orderBy('id');
    }

    /** @return BelongsTo<User, $this> */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    /** @return BelongsTo<User, $this> */
    public function approvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    /** @return BelongsTo<Template, $this> */
    public function template(): BelongsTo
    {
        return $this->belongsTo(Template::class);
    }

    /**
     * Where the tasks and the status disagree. $tasks are this deliverable's.
     *
     * @param  Collection<int, Task>  $tasks
     * @return list<DeliverableFlag>
     */
    public function flags(Collection $tasks): array
    {
        $open = $tasks->whereNull('done_at')->count();
        $signedOff = $this->status->signedOff();
        $flags = [];

        if (! $signedOff && $this->status !== DeliverableStatus::InReview && $tasks->isNotEmpty() && $open === 0) {
            $flags[] = DeliverableFlag::ReadyForReview;
        }
        if ($signedOff && $open > 0) {
            $flags[] = DeliverableFlag::OpenTasks;
        }
        if (! $signedOff && $tasks->isEmpty()) {
            $flags[] = DeliverableFlag::NoTasks;
        }
        if (! $signedOff && $this->due_on?->isBefore(today())) {
            $flags[] = DeliverableFlag::Overdue;
        }

        return $flags;
    }
}
