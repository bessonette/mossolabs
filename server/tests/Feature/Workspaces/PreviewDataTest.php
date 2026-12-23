<?php

namespace Tests\Feature\Workspaces;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

class PreviewDataTest extends TestCase
{
    use CreatesUsers, RefreshDatabase;

    private const URL = '/api/agencies/northwind-studio/workspaces/aurora-coffee/preview-data';

    public function test_whoever_builds_in_a_workspace_sets_its_preview_data(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $workspace = $this->workspaceIn($agency, ['name' => 'Aurora Coffee']);
        $member = $this->memberOf($agency);
        $workspace->users()->attach($member);
        Sanctum::actingAs($member);
        Activity::query()->delete();

        $this->getJson('/api/agencies/northwind-studio/workspaces/aurora-coffee')->assertOk()->assertJsonPath('preview_data', []);

        // Tags are stored as the ESP writes them, values as typed: the client escapes what it shows.
        $data = [['tag' => '{{ first_name }}', 'value' => 'Ada <Lovelace>'], ['tag' => '*|UNSUB|*', 'value' => '']];
        $this->putJson(self::URL, ['preview_data' => $data])->assertOk()->assertJsonPath('preview_data', $data)->assertJsonPath('name', 'Aurora Coffee');
        $this->getJson('/api/agencies/northwind-studio/workspaces/aurora-coffee')->assertJsonPath('preview_data', $data);
        $this->putJson(self::URL, ['preview_data' => []])->assertOk()->assertJsonPath('preview_data', []);
        // What an editor shows is not an event.
        $this->assertSame(0, Activity::count());

        $this->putJson(self::URL, [])->assertJsonValidationErrors('preview_data');
        $this->putJson(self::URL, ['preview_data' => [['tag' => '', 'value' => 'x']]])->assertJsonValidationErrors('preview_data.0.tag');
        $this->putJson(self::URL, ['preview_data' => [['tag' => 'a', 'value' => 'x'], ['tag' => 'a', 'value' => 'y']]])->assertJsonValidationErrors('preview_data.0.tag');
        $this->putJson(self::URL, ['preview_data' => [['tag' => 'a', 'value' => str_repeat('x', 501)]]])->assertJsonValidationErrors('preview_data.0.value');
        $this->putJson(self::URL, ['preview_data' => array_map(fn ($i) => ['tag' => "t$i", 'value' => 'x'], range(1, 51))])->assertJsonValidationErrors('preview_data');
    }

    public function test_it_is_closed_to_people_who_cannot_open_the_workspace(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $workspace = $this->workspaceIn($agency, ['name' => 'Aurora Coffee']);
        $body = ['preview_data' => [['tag' => '{{ x }}', 'value' => 'y']]];

        Sanctum::actingAs($this->memberOf($agency)); // in the agency, not assigned
        $this->putJson(self::URL, $body)->assertNotFound();
        Sanctum::actingAs($this->ownerOf($this->agency(['name' => 'Other'])));
        $this->putJson(self::URL, $body)->assertNotFound();
        $this->assertSame([], $workspace->fresh()->preview_data);
    }
}
