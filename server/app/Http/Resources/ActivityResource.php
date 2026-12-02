<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Str;
use Spatie\Activitylog\Models\Activity;

/**
 * One activity-log entry (spatie/laravel-activitylog). `event` is created / updated /
 * deleted for model changes (LogsActivity) or a custom name for hand-written entries;
 * `changes` holds the logged attributes after (`attributes`) and before (`old`) the
 * change; `properties` holds what a hand-written entry recorded. Load `causer`.
 *
 * @mixin Activity
 */
class ActivityResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   event: ?string,
     *   description: string,
     *   causer: array{id: int, name: string}|null,
     *   subject: array{type: string, id: int}|null,
     *   changes: array{attributes?: array<string, mixed>, old?: array<string, mixed>},
     *   properties: array<string, mixed>,
     *   created_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        $causer = $this->causer instanceof User ? $this->causer : null;
        $changes = collect($this->attribute_changes ?? [])->only(['attributes', 'old'])->all();

        return [
            'id' => $this->id,
            'event' => $this->event,
            'description' => $this->description,
            'causer' => $causer ? ['id' => $causer->id, 'name' => $causer->name] : null,
            // An object even when empty (`{}`, not `[]`), as documented.
            // Which record: `type` is the model's short name ("agency", "workspace", "invite", "user").
            'subject' => $this->subject_type !== null
                ? ['type' => Str::snake(class_basename($this->subject_type)), 'id' => (int) $this->subject_id]
                : null,
            'changes' => (object) $changes,
            // What a hand-written entry recorded (e.g. `name`, `old`, `role` for member_role_changed).
            'properties' => (object) collect($this->properties ?? [])->except('agency_id')->all(),
            'created_at' => $this->created_at?->toJSON(),
        ];
    }
}
