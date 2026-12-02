<?php

namespace Tests\Feature\Builder;

use App\Models\Block;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

class BlocksTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const BASE = '/api/agencies/northwind-studio/workspaces/aurora-coffee/blocks';

    private function workspace()
    {
        return $this->workspaceIn($this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);
    }

    public function test_create_list_save_and_delete(): void
    {
        $workspace = $this->workspace();
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $this->postJson(self::BASE, ['name' => 'Footer', 'slug' => 'footer', 'mjml' => '<mj-section />'])
            ->assertCreated()->assertJsonPath('slug', 'footer');
        // Without a slug it comes from the name, made unique in the workspace.
        $id = $this->postJson(self::BASE, ['name' => 'Footer'])->assertCreated()->assertJsonPath('slug', 'footer-2')->assertJsonPath('mjml', '')->json('id');

        $list = $this->getJson(self::BASE)->assertOk()->assertJsonPath('*.slug', ['footer', 'footer-2']);
        $this->assertExactKeys(['id', 'name', 'slug', 'description', 'mjml', 'created_at', 'updated_at'], $list, '0');

        $this->patchJson(self::BASE."/$id", ['name' => 'Legal footer', 'mjml' => '<mj-text>©</mj-text>'])
            ->assertOk()->assertJsonPath('name', 'Legal footer')->assertJsonPath('slug', 'footer-2')->assertJsonPath('mjml', '<mj-text>©</mj-text>');

        $this->deleteJson(self::BASE."/$id")->assertNoContent();
        $this->getJson(self::BASE)->assertJsonCount(1);
    }

    public function test_the_slug_is_checked_unique_per_workspace_and_fixed(): void
    {
        $workspace = $this->workspace();
        $block = Block::factory()->for($workspace)->create(['name' => 'Header', 'slug' => 'header']);
        Block::factory()->create(['slug' => 'elsewhere']); // another workspace's slug is free here
        Sanctum::actingAs($this->ownerOf($workspace->agency));

        $this->postJson(self::BASE, ['slug' => 'x'])->assertJsonValidationErrors('name');
        $this->postJson(self::BASE, ['name' => 'X', 'slug' => 'header'])->assertJsonValidationErrors('slug');
        foreach (['Header', '../etc', 'a b', '-a', 'a.mjml'] as $bad) {
            $this->postJson(self::BASE, ['name' => 'X', 'slug' => $bad])->assertJsonValidationErrors('slug');
        }
        $this->postJson(self::BASE, ['name' => 'X', 'slug' => 'elsewhere'])->assertCreated();

        $this->patchJson(self::BASE."/{$block->id}", ['slug' => 'renamed'])->assertJsonValidationErrors('slug');
        $this->assertSame('header', $block->fresh()->slug);
    }
}
