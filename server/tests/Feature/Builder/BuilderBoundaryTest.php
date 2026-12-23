<?php

namespace Tests\Feature\Builder;

use App\Models\Block;
use App\Models\Popup;
use App\Models\Style;
use App\Models\Template;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** Templates, blocks, styles and pop-ups are reached only through their own workspace and agency. */
class BuilderBoundaryTest extends TestCase
{
    use CreatesUsers, RefreshDatabase;

    public function test_nothing_is_reachable_from_outside_the_workspace(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $aurora = $this->workspaceIn($agency, ['name' => 'Aurora Coffee']);
        $lumen = $this->workspaceIn($agency, ['name' => 'Lumen Bank']);
        $other = $this->agency(['name' => 'Other']);
        $theirs = $this->workspaceIn($other, ['name' => 'Their Client']);

        $ids = [
            'templates' => Template::factory()->for($aurora)->create(['name' => 'Secret'])->id,
            'blocks' => Block::factory()->for($aurora)->create(['name' => 'Secret'])->id,
            'styles' => Style::factory()->for($aurora)->create(['name' => 'Secret'])->id,
            'popups' => Popup::factory()->for($aurora)->create(['name' => 'Secret'])->id,
        ];

        $member = $this->memberOf($agency);
        $lumen->users()->attach($member); // in the agency, assigned to another workspace

        $attempts = [
            // A guest of the agency entirely.
            [$this->ownerOf($other), '/api/agencies/northwind-studio/workspaces/aurora-coffee'],
            // An owner elsewhere, using their own agency and workspace with our ids.
            [$this->ownerOf($other), '/api/agencies/other/workspaces/their-client'],
            // A member of this agency who is not assigned to the workspace.
            [$member, '/api/agencies/northwind-studio/workspaces/aurora-coffee'],
            // The same member, through the workspace they do have.
            [$member, '/api/agencies/northwind-studio/workspaces/lumen-bank'],
        ];

        foreach ($attempts as [$user, $prefix]) {
            Sanctum::actingAs($user);
            foreach ($ids as $kind => $id) {
                $this->getJson("$prefix/$kind/$id")->assertNotFound();
                $this->patchJson("$prefix/$kind/$id", ['name' => 'Taken'])->assertNotFound();
                $this->deleteJson("$prefix/$kind/$id")->assertNotFound();
            }
        }

        // Lists and creates in a workspace you cannot open are 404 too.
        Sanctum::actingAs($member);
        foreach (array_keys($ids) as $kind) {
            $this->getJson("/api/agencies/northwind-studio/workspaces/aurora-coffee/$kind")->assertNotFound();
            // A body that would be valid, so this checks the policy and not validation.
            $this->postJson("/api/agencies/northwind-studio/workspaces/aurora-coffee/$kind", ['name' => 'X', 'kind' => 'modal'])->assertNotFound();
            $this->getJson("/api/agencies/northwind-studio/workspaces/lumen-bank/$kind")->assertOk();
        }

        $this->assertSame('Secret', Template::find($ids['templates'])->name);
        $this->assertSame('Secret', Block::find($ids['blocks'])->name);
        $this->assertSame('Secret', Style::find($ids['styles'])->name);
        $this->assertSame('Secret', Popup::find($ids['popups'])->name);
        $this->assertSame(0, $theirs->templates()->count());
    }

    public function test_builder_routes_need_a_token(): void
    {
        $this->workspaceIn($this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);

        foreach (['templates', 'blocks', 'styles', 'popups'] as $kind) {
            $this->getJson("/api/agencies/northwind-studio/workspaces/aurora-coffee/$kind")->assertUnauthorized();
        }
    }
}
