<?php

namespace Tests\Feature\Builder;

use App\Models\Style;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

class StylesTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const BASE = '/api/agencies/northwind-studio/workspaces/aurora-coffee/styles';

    private function workspace()
    {
        return $this->workspaceIn($this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);
    }

    public function test_the_brand_style_always_exists_once_and_comes_first(): void
    {
        $workspace = $this->workspace();
        Style::factory()->for($workspace)->create(['name' => 'Autumn']);
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $this->getJson(self::BASE)->assertOk();
        $response = $this->getJson(self::BASE)->assertOk()
            ->assertJsonPath('*.name', ['Brand', 'Autumn'])
            ->assertJsonPath('*.is_base', [true, false]);
        $this->assertExactKeys(['id', 'name', 'is_base', 'settings', 'css', 'created_at', 'updated_at'], $response, '0');
        $list = $response->json();
        $this->assertSame('', $list[0]['css']);
        $this->assertSame(1, $workspace->styles()->where('is_base', true)->count());

        $this->deleteJson(self::BASE."/{$list[0]['id']}")->assertUnprocessable()->assertJsonPath('message', 'The brand style cannot be deleted.');
        $this->deleteJson(self::BASE."/{$list[1]['id']}")->assertNoContent();
    }

    public function test_settings_keep_only_what_is_set_and_are_replaced_whole(): void
    {
        $workspace = $this->workspace();
        Sanctum::actingAs($this->ownerOf($workspace->agency));

        $id = $this->postJson(self::BASE, [
            'name' => 'Holiday',
            'css' => '.h1 { color: var(--color-primary); }',
            'settings' => [
                'colors' => ['primary' => '#0B6E4F', 'text' => null],
                'fonts' => ['heading' => "Georgia, 'Times New Roman', serif", 'web' => [['name' => 'Lora', 'url' => 'https://fonts.googleapis.com/css2?family=Lora']]],
                'type' => ['h1' => 40, 'line_height' => 1.4, 'h2' => null],
                'button' => ['radius' => null],
                'custom' => [['name' => 'accent', 'value' => '#C92A18']],
            ],
        ])
            ->assertCreated()
            ->assertJsonPath('is_base', false)
            ->assertJsonPath('settings.colors', ['primary' => '#0B6E4F'])
            ->assertJsonPath('settings.type', ['h1' => 40, 'line_height' => 1.4])
            ->assertJsonPath('settings.fonts.web.0.name', 'Lora')
            ->assertJsonPath('settings.custom.0.name', 'accent')
            ->assertJsonMissingPath('settings.button')
            ->json('id');

        // css alone leaves the settings; settings replace the whole object.
        $this->patchJson(self::BASE."/$id", ['css' => null])->assertOk()->assertJsonPath('css', '')->assertJsonPath('settings.type.h1', 40);
        $this->patchJson(self::BASE."/$id", ['settings' => ['layout' => ['width' => 640]]])
            ->assertOk()->assertJsonPath('settings', ['layout' => ['width' => 640]]);
        $this->assertSame('{}', json_encode($this->patchJson(self::BASE."/$id", ['settings' => []])->assertOk()->baseResponse->getData()->settings));
    }

    public function test_setting_values_are_validated(): void
    {
        $workspace = $this->workspace();
        Sanctum::actingAs($this->ownerOf($workspace->agency));

        $bad = [
            'settings.colors.primary' => ['colors' => ['primary' => 'red']],
            'settings.colors' => ['colors' => ['nope' => '#000000']],
            'settings.fonts.body' => ['fonts' => ['body' => 'Arial" /><mj-raw>']],
            'settings.fonts.web.0.url' => ['fonts' => ['web' => [['name' => 'Lora', 'url' => 'http://fonts.example/lora.css']]]],
            'settings.type.h1' => ['type' => ['h1' => 400]],
            'settings.layout.width' => ['layout' => ['width' => 100]],
            'settings.custom.0.name' => ['custom' => [['name' => 'Bad Name', 'value' => 'x']]],
            'settings.custom.0.value' => ['custom' => [['name' => 'accent', 'value' => 'red; } body {']]],
            'settings' => ['unknown' => []],
        ];
        foreach ($bad as $field => $settings) {
            $this->postJson(self::BASE, ['name' => 'X', 'settings' => $settings])->assertJsonValidationErrors($field);
        }
        $this->postJson(self::BASE, ['settings' => []])->assertJsonValidationErrors('name');
        $this->assertSame(0, Style::count());
    }
}
