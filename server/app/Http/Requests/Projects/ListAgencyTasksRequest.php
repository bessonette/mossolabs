<?php

namespace App\Http\Requests\Projects;

use App\Enums\WorkStage;
use App\Models\Workspace;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** GET /agencies/{agency}/tasks: the agency's task board, with ListTasksRequest's filters and `workspace`. */
class ListAgencyTasksRequest extends FormRequest
{
    /** Before the filters are checked, so a non-member gets the agency's 404 whatever they send. */
    public function authorize(): bool
    {
        Gate::authorize('viewAny', [Workspace::class, $this->route('agency')]);

        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            // open (the default: not done), done, all, or one open column (todo, in_progress).
            'status' => ['sometimes', 'string', Rule::in(['open', 'done', 'all', 'todo', 'in_progress'])],
            // With status=all: done tasks only from the last N days (the board's Done column).
            'done_days' => ['sometimes', 'integer', 'min:1', 'max:365'],
            // `me`, `none` (unassigned), or a user's id.
            'assignee' => ['sometimes', 'string', 'regex:/^(me|none|[0-9]+)$/'],
            'stage' => ['sometimes', Rule::enum(WorkStage::class)],
            // Open and due before today.
            'overdue' => ['sometimes', 'boolean'],
            'blocked' => ['sometimes', 'boolean'],
            // One client, by its slug (one the user can open, else nothing is listed).
            'workspace' => ['sometimes', 'string', 'max:120'],
            // One project, whatever its status.
            'project' => ['sometimes', 'integer'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}
