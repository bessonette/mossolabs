<?php

namespace Tests\Feature\Popups;

use App\Jobs\MakeWebFont;
use App\Models\Agency;
use App\Models\Countdown;
use App\Models\Font;
use App\Models\Goal;
use App\Models\Popup;
use App\Models\Workspace;
use App\Services\Fonts\WebFont;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

/** A client's fonts: uploads, who may add and delete them, serving them to sites, and using them in pop-ups and email images. */
class FontsTest extends TestCase
{
    use CreatesUsers, FakesBilling, RefreshDatabase;

    private Agency $agency;

    private Workspace $workspace;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        // The WOFF2 copy is the queue's (MakeWebFont); the tests below run it where they need it.
        Queue::fake();
        $this->fakeBilling();
        $this->agency = $this->agency(['name' => 'Northwind Studio']);
        $this->subscribe($this->agency);
        $this->workspace = $this->workspaceIn($this->agency, ['name' => 'Aurora Coffee', 'embed_domains' => ['auroracoffee.example']]);
    }

    protected function tearDown(): void
    {
        // GD's local copies of uploads (Fonts::path); each test's public ids are new.
        foreach (Font::all() as $font) {
            File::delete(storage_path("app/font-cache/{$font->public_id}.{$font->format}"));
        }
        parent::tearDown();
    }

    private function base(string $what = 'fonts', ?Workspace $workspace = null): string
    {
        $workspace ??= $this->workspace;

        return "/api/agencies/{$workspace->agency->slug}/workspaces/{$workspace->slug}/{$what}";
    }

    private static function ttf(string $name = 'Brand.ttf', string $file = 'BebasNeue-Regular.ttf'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, (string) file_get_contents(resource_path("fonts/{$file}")));
    }

    private function upload(array $fields = []): Font
    {
        Sanctum::actingAs($this->adminOf($this->agency));
        $id = $this->post($this->base(), ['file' => self::ttf(), 'name' => 'Aurora Display', 'weight' => 700, 'licence' => '1', ...$fields], ['Accept' => 'application/json'])
            ->assertCreated()->json('id');

        return Font::findOrFail($id);
    }

    public function test_a_manager_uploads_a_font_confirming_the_licence(): void
    {
        $admin = $this->adminOf($this->agency, ['name' => 'Ada Admin']);
        Sanctum::actingAs($admin);

        $response = $this->post($this->base(), ['file' => self::ttf(), 'name' => 'Aurora Display', 'weight' => 700, 'licence' => '1'], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('name', 'Aurora Display')
            ->assertJsonPath('weight', 700)
            ->assertJsonPath('format', 'ttf')
            ->assertJsonPath('licence_confirmed_by.name', 'Ada Admin');
        $font = Font::findOrFail($response->json('id'));
        $response->assertJsonPath('family', "Mosso F{$font->id}")
            ->assertJsonPath('key', "u:{$font->id}")
            ->assertJsonPath('url', url("/f/{$font->public_id}.ttf"));
        $this->assertNotNull($font->licence_confirmed_at);
        Storage::disk('local')->assertExists($font->path());
        $response->assertJsonPath('web_size', null);
        Queue::assertPushed(MakeWebFont::class, fn (MakeWebFont $job) => $job->font->is($font));

        // Everyone who builds sees the list.
        $member = $this->memberOf($this->agency);
        $this->workspace->users()->attach($member);
        Sanctum::actingAs($member);
        $this->getJson($this->base())->assertOk()->assertJsonCount(1)->assertJsonPath('0.name', 'Aurora Display');
    }

    public function test_the_list_says_where_each_font_is_used(): void
    {
        $font = $this->upload();
        $f1 = Font::factory()->for($this->workspace)->create(['name' => 'Other']);
        $popup = fn (string $name, string $family, string $status = 'draft', array $live = []) => Popup::factory()->for($this->workspace)->create([
            'name' => $name, 'kind' => 'modal', 'status' => $status, 'published_fonts' => $live,
            'data' => ['root' => ['props' => ['headingFont' => "'{$family}', sans-serif"]], 'content' => []],
        ]);
        $popup('Winter roast', "Mosso F{$font->id}");
        $popup('Free shipping bar', 'Mosso Anton', 'live', [['family' => "Mosso F{$font->id}", 'url' => $font->url(), 'weight' => 700]]);
        // A family matches whole: `Mosso F{id}0` is another font.
        $popup('Unrelated', "Mosso F{$font->id}0");
        Countdown::factory()->for($this->workspace)->create(['name' => 'Winter sale ends', 'gif' => ['font' => $font->key()]]);
        Goal::factory()->for($this->workspace)->create(['name' => 'Food bank', 'image' => ['font' => $font->key()]]);
        Goal::factory()->for($this->workspace)->create(['name' => 'Other goal', 'image' => ['font' => 'anton']]);

        $list = collect($this->getJson($this->base())->assertOk()->json())->keyBy('id');
        $this->assertSame([
            'popups' => [['id' => Popup::where('name', 'Free shipping bar')->value('id'), 'name' => 'Free shipping bar', 'live' => true], ['id' => Popup::where('name', 'Winter roast')->value('id'), 'name' => 'Winter roast', 'live' => false]],
            'countdowns' => [['id' => Countdown::value('id'), 'name' => 'Winter sale ends']],
            'goals' => [['id' => Goal::where('name', 'Food bank')->value('id'), 'name' => 'Food bank']],
        ], $list[$font->id]['used_by']);
        $this->assertSame(['popups' => [], 'countdowns' => [], 'goals' => []], $list[$f1->id]['used_by']);
    }

    public function test_uploads_are_validated(): void
    {
        Sanctum::actingAs($this->adminOf($this->agency));
        $post = fn (array $fields) => $this->post($this->base(), ['file' => self::ttf(), 'name' => 'Aurora Display', 'licence' => '1', ...$fields], ['Accept' => 'application/json']);

        // The extension says nothing: the bytes have to be a font.
        $post(['file' => UploadedFile::fake()->createWithContent('Brand.ttf', 'not a font at all')])->assertUnprocessable()->assertJsonValidationErrors('file');
        $post(['file' => UploadedFile::fake()->createWithContent('Brand.woff', 'wOFF')])->assertUnprocessable()->assertJsonValidationErrors('file');
        $post(['licence' => ''])->assertUnprocessable()->assertJsonValidationErrors('licence');
        $post(['name' => "Brand'; }"])->assertUnprocessable()->assertJsonValidationErrors('name');
        $post(['weight' => 450])->assertUnprocessable()->assertJsonValidationErrors('weight');

        $post([])->assertCreated();
        $post([])->assertUnprocessable()->assertJsonValidationErrors(['name' => 'already has a font by that name']);
        // The same family at another weight is another font.
        $post(['weight' => 700])->assertCreated();
        $this->assertSame(2, Font::count());
    }

    public function test_a_client_holds_at_most_twenty_fonts(): void
    {
        Font::factory()->for($this->workspace)->count(Font::MAX_PER_WORKSPACE)->sequence(fn ($s) => ['name' => "Font {$s->index}"])->create();
        Sanctum::actingAs($this->adminOf($this->agency));

        $this->post($this->base(), ['file' => self::ttf(), 'name' => 'One more', 'licence' => '1'], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors(['file' => 'the most it can hold']);
        $this->assertSame(Font::MAX_PER_WORKSPACE, Font::count());
    }

    public function test_only_managers_add_and_delete_fonts(): void
    {
        $font = $this->upload();
        $member = $this->memberOf($this->agency);
        $this->workspace->users()->attach($member);
        Sanctum::actingAs($member);

        $this->post($this->base(), ['file' => self::ttf(), 'name' => 'Other', 'licence' => '1'], ['Accept' => 'application/json'])->assertForbidden();
        $this->deleteJson($this->base("fonts/{$font->id}"))->assertForbidden();

        Sanctum::actingAs($this->ownerOf($this->agency));
        $this->deleteJson($this->base("fonts/{$font->id}"))->assertNoContent();
        $this->assertSame(0, Font::count());
        Storage::disk('local')->assertMissing($font->path());
    }

    public function test_another_agency_sees_and_touches_nothing(): void
    {
        $font = $this->upload();
        $other = $this->agency(['name' => 'Elsewhere']);
        $otherWorkspace = $this->workspaceIn($other, ['name' => 'Other client']);
        Sanctum::actingAs($this->ownerOf($other));

        $this->getJson($this->base())->assertNotFound();
        $this->post($this->base(), ['file' => self::ttf(), 'name' => 'Mine', 'licence' => '1'], ['Accept' => 'application/json'])->assertNotFound();
        $this->deleteJson($this->base("fonts/{$font->id}"))->assertNotFound();
        // Its own client's slug with this font's id.
        $this->deleteJson($this->base("fonts/{$font->id}", $otherWorkspace))->assertNotFound();
        $this->assertSame(1, Font::count());
    }

    public function test_font_files_are_served_to_any_site(): void
    {
        $font = $this->upload();

        $this->get("/f/{$font->public_id}.ttf")->assertOk()
            ->assertHeader('Content-Type', 'font/ttf')
            ->assertHeader('Access-Control-Allow-Origin', '*')
            ->assertHeader('Cross-Origin-Resource-Policy', 'cross-origin')
            ->assertHeader('Cache-Control', 'immutable, max-age=31536000, public');
        $this->get("/f/{$font->public_id}.otf")->assertNotFound();
        $this->get('/f/abcdefghijklmnopqrstuvwx.ttf')->assertNotFound();

        $woff = $this->get('/f/b/anton.woff2')->assertOk()->assertHeader('Content-Type', 'font/woff2')->assertHeader('Access-Control-Allow-Origin', '*');
        $this->assertStringStartsWith('wOF2', $woff->getContent());
        $this->get('/f/b/comic-sans.woff2')->assertNotFound();
    }

    public function test_an_email_image_draws_with_the_clients_font(): void
    {
        $font = $this->upload();
        $body = ['current' => 10, 'target' => 100, 'format' => 'number', 'image' => ['text' => '{current} of {target}']];

        // The upload is Bebas Neue, so it draws exactly as the bundled one does.
        $upload = $this->postJson($this->base('goals/preview'), [...$body, 'image' => [...$body['image'], 'font' => $font->key()]])->assertOk()->getContent();
        $bundled = $this->postJson($this->base('goals/preview'), [...$body, 'image' => [...$body['image'], 'font' => 'bebas-neue']])->assertOk()->getContent();
        $sans = $this->postJson($this->base('goals/preview'), [...$body, 'image' => [...$body['image'], 'font' => 'sans']])->assertOk()->getContent();
        $this->assertSame(md5($bundled), md5($upload));
        $this->assertNotSame(md5($sans), md5($upload));

        $this->postJson($this->base('countdowns/preview'), ['mode' => 'deadline', 'ends_at' => now()->addHour()->toJSON(), 'after' => 'zero', 'gif' => ['font' => $font->key()]])
            ->assertOk()->assertHeader('Content-Type', 'image/gif');
    }

    public function test_an_email_image_cannot_name_another_clients_font(): void
    {
        $theirs = Font::factory()->for($this->workspaceIn($this->agency, ['name' => 'Fjord Outdoor']))->create();
        Sanctum::actingAs($this->adminOf($this->agency));

        foreach (["u:{$theirs->id}", 'comic-sans', 'u:'] as $key) {
            $this->postJson($this->base('goals/preview'), ['current' => 1, 'target' => 2, 'format' => 'number', 'image' => ['font' => $key]])
                ->assertUnprocessable()->assertJsonValidationErrors('image.font');
            $this->postJson($this->base('countdowns'), ['name' => "Sale {$key}", 'mode' => 'deadline', 'ends_at' => now()->addHour()->toJSON(), 'after' => 'zero', 'gif' => ['font' => $key]])
                ->assertUnprocessable()->assertJsonValidationErrors('gif.font');
        }
    }

    public function test_a_look_keeps_a_deleted_font_and_draws_in_sans(): void
    {
        $font = $this->upload();
        $goal = Goal::factory()->for($this->workspace)->create(['name' => 'Food bank', 'current' => 10, 'target' => 100, 'image' => ['font' => $font->key()]]);
        $this->deleteJson($this->base("fonts/{$font->id}"))->assertNoContent();

        // The dialog sends the whole look back, the deleted font included: it still saves.
        $this->patchJson($this->base("goals/{$goal->id}"), ['image' => ['font' => $font->key(), 'fill' => '#C8102E']])->assertOk()
            ->assertJsonPath('image.font', $font->key());
        $body = ['current' => 10, 'target' => 100, 'format' => 'number'];
        $deleted = $this->postJson($this->base('goals/preview'), [...$body, 'image' => ['font' => $font->key()]])->assertOk()->getContent();
        $sans = $this->postJson($this->base('goals/preview'), [...$body, 'image' => ['font' => 'sans']])->assertOk()->getContent();
        $this->assertSame(md5($sans), md5($deleted));
    }

    public function test_sites_get_a_woff2_copy_once_it_is_made(): void
    {
        $font = $this->upload();
        $size = $font->size;

        // Made by node from the upload (resources/render/woff2.cjs), about a third of the size.
        (new MakeWebFont($font))->handle(app(WebFont::class));
        $font->refresh();
        $this->assertNotNull($font->web_size);
        $this->assertLessThan($size / 2, $font->web_size);
        $this->assertSame(url("/f/{$font->public_id}.woff2"), $font->url());
        $woff2 = $this->get("/f/{$font->public_id}.woff2")->assertOk()
            ->assertHeader('Content-Type', 'font/woff2')
            ->assertHeader('Access-Control-Allow-Origin', '*')
            ->assertHeader('Cache-Control', 'immutable, max-age=31536000, public');
        $this->assertStringStartsWith('wOF2', $woff2->getContent());
        $this->assertSame($font->web_size, strlen($woff2->getContent()));
        // The original stays where pop-ups published before the copy may still ask for it.
        $this->get("/f/{$font->public_id}.ttf")->assertOk();
        $this->getJson($this->base())->assertJsonPath('0.web_size', $font->web_size)->assertJsonPath('0.url', $font->url());

        // Deleting the font takes both files.
        $this->deleteJson($this->base("fonts/{$font->id}"))->assertNoContent();
        Storage::disk('local')->assertMissing([$font->path(), $font->webPath()]);
        $this->get("/f/{$font->public_id}.woff2")->assertNotFound();
    }

    public function test_without_a_copy_sites_get_the_original(): void
    {
        $font = $this->upload();
        $this->get("/f/{$font->public_id}.woff2")->assertNotFound();

        // A file node cannot convert: the font stays usable as uploaded, and nothing is refused.
        $this->app->instance(WebFont::class, new class extends WebFont
        {
            public function convert(string $bytes): string
            {
                throw new RuntimeException('ConvertTTFToWOFF2 failed');
            }
        });
        (new MakeWebFont($font))->handle(app(WebFont::class));
        $this->assertNull($font->refresh()->web_size);
        $this->assertSame(url("/f/{$font->public_id}.ttf"), $font->url());
        $this->get("/f/{$font->public_id}.woff2")->assertNotFound();

        // `fonts:web` queues every font still without one.
        Queue::fake();
        $this->artisan('fonts:web')->expectsOutput('Queued 1 font.')->assertSuccessful();
        Queue::assertPushed(MakeWebFont::class, 1);
    }

    public function test_a_pop_up_published_before_the_copy_gets_it_at_once(): void
    {
        $font = $this->upload();
        $popup = Popup::factory()->for($this->workspace)->create(['name' => 'Winter sale', 'kind' => 'modal', 'data' => [
            'root' => ['props' => ['headingFont' => "'Mosso F{$font->id}', 'Aurora Display', sans-serif"]],
            'content' => [['type' => 'Heading', 'props' => ['id' => 'Heading-1', 'text' => 'Winter sale']]],
        ]]);
        $this->postJson($this->base("popups/{$popup->id}/publish"))->assertOk();
        $this->assertSame(url("/f/{$font->public_id}.ttf"), $popup->refresh()->published_fonts[0]['url']);

        (new MakeWebFont($font))->handle(app(WebFont::class));

        // The snapshot is unchanged; the config sends the upload's address as it is now.
        $this->assertSame(url("/f/{$font->public_id}.ttf"), $popup->refresh()->published_fonts[0]['url']);
        $this->get("/e/{$this->workspace->embed_key}/config", ['Origin' => 'https://auroracoffee.example'])->assertOk()
            ->assertJsonPath('popups.0.fonts', [['family' => "Mosso F{$font->id}", 'url' => url("/f/{$font->public_id}.woff2"), 'weight' => 700]]);
    }

    public function test_publishing_keeps_the_fonts_a_pop_up_uses_and_the_embed_sends_them(): void
    {
        $font = $this->upload();
        $theirs = Font::factory()->for($this->workspaceIn($this->agency, ['name' => 'Fjord Outdoor']))->create();
        $popup = Popup::factory()->for($this->workspace)->create(['name' => 'Winter sale', 'kind' => 'modal', 'data' => [
            'root' => ['props' => ['font' => "'Mosso Anton', Anton, sans-serif", 'headingFont' => "'Mosso F{$font->id}', 'Aurora Display', sans-serif"]],
            'content' => [
                ['type' => 'Heading', 'props' => ['id' => 'Heading-1', 'text' => 'Winter sale']],
                // Another client's upload is not served here; its fallback shows.
                ['type' => 'Text', 'props' => ['id' => 'Text-1', 'text' => 'Ends Sunday', 'font' => "'Mosso F{$theirs->id}', serif"]],
            ],
        ]]);

        $this->postJson($this->base("popups/{$popup->id}/publish"))->assertOk();

        $expected = [
            ['family' => 'Mosso Anton', 'url' => url('/f/b/anton.woff2'), 'weight' => 400],
            ['family' => "Mosso F{$font->id}", 'url' => $font->url(), 'weight' => 700],
        ];
        $this->assertEqualsCanonicalizing($expected, $popup->refresh()->published_fonts);
        $this->assertStringContainsString("'Mosso Anton'", $popup->published_css);

        $fonts = $this->get("/e/{$this->workspace->embed_key}/config", ['Origin' => 'https://auroracoffee.example'])->assertOk()->json('popups.0.fonts');
        $this->assertEqualsCanonicalizing($expected, $fonts);
    }
}
