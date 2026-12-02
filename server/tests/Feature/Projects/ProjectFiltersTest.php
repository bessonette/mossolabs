<?php

namespace Tests\Feature\Projects;

use App\Enums\ProjectStatus;
use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** GET /projects?q=&status=&per_page= */
class ProjectFiltersTest extends TestCase
{
    use CreatesUsers, RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = $this->memberUser();
        Sanctum::actingAs($this->user);
    }

    private function project(array $attributes): Project
    {
        return Project::factory()->for($this->user, 'owner')->create($attributes);
    }

    public function test_q_matches_name_or_description_case_insensitively(): void
    {
        $byName = $this->project(['name' => 'Website Relaunch', 'description' => null]);
        $byDescription = $this->project(['name' => 'Q3', 'description' => 'Plan the WEBSITE copy']);
        $this->project(['name' => 'Payroll', 'description' => 'Nothing to see']);

        $ids = $this->getJson('/api/projects?q=website')->assertOk()->json('*.id');

        $this->assertEqualsCanonicalizing([$byName->id, $byDescription->id], $ids);
    }

    public function test_status_filters_and_is_validated(): void
    {
        $active = $this->project(['status' => ProjectStatus::Active]);
        $this->project(['status' => ProjectStatus::Draft]);

        $this->getJson('/api/projects?status=active')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.id', $active->id);

        $this->getJson('/api/projects?status=nope')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('status');
    }

    public function test_q_and_status_combine(): void
    {
        $hit = $this->project(['name' => 'Alpha launch', 'status' => ProjectStatus::Active]);
        $this->project(['name' => 'Alpha draft', 'status' => ProjectStatus::Draft]);

        $this->getJson('/api/projects?q=alpha&status=active')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.id', $hit->id);
    }

    public function test_without_per_page_the_list_is_a_plain_array(): void
    {
        $this->project([]);

        $response = $this->getJson('/api/projects')->assertOk();

        $this->assertTrue(array_is_list($response->json()));
    }

    public function test_per_page_returns_a_paginator_envelope(): void
    {
        Project::factory()->for($this->user, 'owner')->count(3)->create();

        $this->getJson('/api/projects?per_page=2&status=')
            ->assertOk()
            ->assertJsonStructure(['data', 'links', 'meta' => ['current_page', 'last_page', 'per_page', 'total']])
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.per_page', 2)
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.last_page', 2);

        $this->getJson('/api/projects?per_page=2&page=2')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_per_page_is_capped_at_100(): void
    {
        $this->getJson('/api/projects?per_page=101')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('per_page');

        $this->getJson('/api/projects?per_page=0')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('per_page');
    }
}
