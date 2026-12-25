<?php

namespace App\Models;

use App\Enums\ProjectStatus;
use App\Enums\WorkStage;
use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\ProjectFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * A job for a client: what is owed (deliverables) and the work to make it (tasks). The two
 * are counted apart: a project is as far along as its deliverables are signed off, whatever
 * its tasks say. `brief` is the brief as text; `code` the agency's job number.
 * `stage_dates` holds one date per WorkStage ("copy due"), given to each new checklist task.
 *
 * @property int $id
 * @property int $workspace_id
 * @property string $name
 * @property string|null $code
 * @property string|null $brief
 * @property ProjectStatus $status
 * @property Carbon|null $due_on
 * @property array<string, string> $stage_dates
 * @property int|null $owner_id
 */
#[Fillable(['name', 'code', 'brief', 'status', 'due_on', 'stage_dates', 'owner_id'])]
class Project extends Model
{
    /** @use HasFactory<ProjectFactory> */
    use BelongsToWorkspace, HasFactory;

    protected $attributes = ['status' => 'active'];

    protected function casts(): array
    {
        return ['status' => ProjectStatus::class, 'due_on' => 'date'];
    }

    /**
     * The stages that have a date, by stage. Always an array; unknown keys and empty dates are dropped.
     *
     * @return Attribute<array<string, string>, array<string, mixed>|null>
     */
    protected function stageDates(): Attribute
    {
        return Attribute::make(
            get: fn (?string $json) => $json === null ? [] : json_decode($json, true),
            set: function (?array $dates) {
                $known = array_flip(array_column(WorkStage::cases(), 'value'));
                $set = array_filter(array_intersect_key($dates ?? [], $known), fn ($v) => $v !== null && $v !== '');

                return $set === [] ? null : json_encode($set);
            },
        );
    }

    /** The date set for a stage of work ("copy due"), which a new task of that stage takes. */
    public function stageDate(?string $stage): ?string
    {
        return $stage === null ? null : ($this->stage_dates[$stage] ?? null);
    }

    /** @return HasMany<Deliverable, $this> */
    public function deliverables(): HasMany
    {
        return $this->hasMany(Deliverable::class)->orderBy('position')->orderBy('id');
    }

    /** Every task, of a deliverable or of the project alone. @return HasMany<Task, $this> */
    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class)->orderBy('position')->orderBy('id');
    }

    /** @return BelongsTo<User, $this> */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    /** Everything ProjectResource reads. */
    public function loadForResource(): static
    {
        return $this->load(['workspace', 'owner', 'tasks.assignee', 'tasks.doneBy', 'tasks.blockers', 'deliverables.owner', 'deliverables.approvedBy', 'deliverables.template']);
    }

    /**
     * The two counts, kept apart. Needs `tasks` and `deliverables` loaded.
     *
     * @return array{deliverables: int, deliverables_done: int, tasks: int, tasks_done: int}
     */
    public function progress(): array
    {
        return [
            'deliverables' => $this->deliverables->count(),
            'deliverables_done' => $this->deliverables->filter(fn (Deliverable $d) => $d->status->signedOff())->count(),
            'tasks' => $this->tasks->count(),
            'tasks_done' => $this->tasks->whereNotNull('done_at')->count(),
        ];
    }
}
