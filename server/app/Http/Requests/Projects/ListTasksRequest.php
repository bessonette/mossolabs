<?php

namespace App\Http\Requests\Projects;

use App\Enums\WorkStage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** GET /agencies/{agency}/workspaces/{workspace}/tasks: the filters. */
class ListTasksRequest extends FormRequest
{
    /**
     * Before the filters are checked, so someone who cannot open the client gets its 404 whatever
     * they send (a 422 would tell them the client exists).
     */
    public function authorize(): bool
    {
        Gate::authorize('build', $this->route('workspace'));

        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            // open (the default), done, or all.
            'status' => ['sometimes', 'string', Rule::in(['open', 'done', 'all'])],
            // `me`, `none` (unassigned), or a user's id.
            'assignee' => ['sometimes', 'string', 'regex:/^(me|none|[0-9]+)$/'],
            'stage' => ['sometimes', Rule::enum(WorkStage::class)],
            // Open and due before today.
            'overdue' => ['sometimes', 'boolean'],
            // One project of this workspace, whatever its status.
            'project' => ['sometimes', 'integer'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}
