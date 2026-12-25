<?php

namespace Database\Factories;

use App\Models\Project;
use App\Models\Task;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * `Task::factory()->for($project)->create(['deliverable_id' => $deliverable->id])`.
 *
 * @extends Factory<Task>
 */
class TaskFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'project_id' => Project::factory(),
            'title' => ucfirst(fake()->unique()->words(3, true)),
        ];
    }

    /** Finished: in the Done column, stamped when (and, optionally, by whom). */
    public function done(mixed $at = null, ?int $by = null): static
    {
        return $this->state(fn () => ['status' => 'done', 'done_at' => $at ?? now(), 'done_by' => $by]);
    }
}
