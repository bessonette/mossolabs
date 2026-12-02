<?php

namespace Tests\Feature\Builder;

use App\Models\Asset;
use App\Models\Workspace;
use App\Services\ImageBander;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;
use ZipArchive;

class AssetsTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const BASE = '/api/agencies/northwind-studio/workspaces/aurora-coffee/assets';

    private Workspace $workspace;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->workspace = $this->workspaceIn($this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);
    }

    /** A solid red image, so any pixel that is not red was drawn by the band. */
    private function image(string $name, int $width = 600, int $height = 300, string $type = 'png'): UploadedFile
    {
        $im = imagecreatetruecolor($width, $height);
        imagefill($im, 0, 0, imagecolorallocate($im, 255, 0, 0));
        ob_start();
        $type === 'png' ? imagepng($im) : imagejpeg($im, null, 95);

        return UploadedFile::fake()->createWithContent($name, ob_get_clean());
    }

    private function pixel(string $bytes, int $x, int $y): array
    {
        $im = imagecreatefromstring($bytes);
        $rgb = imagecolorat($im, $x, $y);

        return [($rgb >> 16) & 0xFF, ($rgb >> 8) & 0xFF, $rgb & 0xFF];
    }

    public function test_upload_stores_a_clean_original_and_a_banded_public_copy(): void
    {
        $member = $this->memberOf($this->workspace->agency);
        $this->workspace->users()->attach($member);
        Sanctum::actingAs($member);

        $response = $this->post(self::BASE, ['file' => $this->image('Hero Image.PNG')], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('name', 'hero-image.png')
            ->assertJsonPath('mime', 'image/png')
            ->assertJsonPath('width', 600)
            ->assertJsonPath('height', 300);
        $this->assertExactKeys(['id', 'name', 'mime', 'size', 'width', 'height', 'url', 'url_expires_at', 'public_url', 'created_at', 'updated_at'], $response);

        $this->forgetAuth(); // the file routes take no token

        // Clean: the signed link returns the original, untouched; without its signature, nothing.
        $clean = $this->get($response->json('url'))->assertOk()->assertHeader('Content-Type', 'image/png')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertSame([255, 0, 0], $this->pixel($clean->streamedContent(), 300, 290));
        $this->get(strtok($response->json('url'), '?'))->assertForbidden();
        $this->travel(Asset::CLEAN_URL_MINUTES + 11)->minutes();
        $this->get($response->json('url'))->assertForbidden();
        $this->travelBack();

        // Public: same size, the top untouched, a dark band across the bottom.
        $public = $this->get($response->json('public_url'))->assertOk()->assertHeader('Content-Type', 'image/png');
        $bytes = $public->streamedContent();
        $this->assertSame([600, 300], array_slice(getimagesizefromstring($bytes), 0, 2));
        $this->assertSame([255, 0, 0], $this->pixel($bytes, 300, 100));
        $this->assertSame([0x16, 0x17, 0x1A], $this->pixel($bytes, 2, 298));
        $this->assertStringContainsString('immutable', $public->headers->get('Cache-Control'));
        $this->get(str_replace('hero-image.png', 'other.png', $response->json('public_url')))->assertNotFound();
    }

    public function test_the_band_fits_small_images_and_keeps_the_type(): void
    {
        $bander = new ImageBander;
        foreach ([[600, 300, 'png', 'image/png'], [40, 20, 'png', 'image/png'], [1200, 800, 'jpg', 'image/jpeg'], [16, 400, 'png', 'image/png']] as [$w, $h, $type, $mime]) {
            $out = $bander->band($this->image("x.$type", $w, $h, $type)->getContent(), $mime);
            $info = getimagesizefromstring($out);
            $this->assertSame([$w, $h, $mime], [$info[0], $info[1], $info['mime']]);
            [$r, $g, $b] = $this->pixel($out, 1, $h - 1);
            $this->assertLessThan(60, max($r, $g, $b), "band missing on {$w}x{$h}");
        }
    }

    public function test_names_are_unique_until_replaced_and_listed_by_name(): void
    {
        Sanctum::actingAs($this->adminOf($this->workspace->agency));

        $first = $this->postJson(self::BASE, ['file' => $this->image('logo.png'), 'name' => 'Brand Logo'])->assertCreated()->assertJsonPath('name', 'brand-logo.png');
        $this->postJson(self::BASE, ['file' => $this->image('a.jpg', 100, 100, 'jpg'), 'name' => 'zebra.png'])->assertCreated()->assertJsonPath('name', 'zebra.jpg'); // the real type wins

        $this->postJson(self::BASE, ['file' => $this->image('brand-logo.png')])->assertJsonValidationErrors('name');
        $second = $this->postJson(self::BASE, ['file' => $this->image('brand-logo.png', 200, 100), 'replace' => true])->assertCreated()->assertJsonPath('width', 200);

        $this->getJson(self::BASE)->assertOk()->assertJsonPath('*.name', ['brand-logo.png', 'zebra.jpg']);
        // Replacing changes the public URL, and the old files and links are gone.
        $this->assertNotSame($first->json('public_url'), $second->json('public_url'));
        $this->get($first->json('public_url'))->assertNotFound();
        $this->get($first->json('url'))->assertNotFound();
        $this->assertCount(4, Storage::disk('local')->allFiles('assets'));

        $this->deleteJson(self::BASE.'/'.$second->json('id'))->assertNoContent();
        $this->get($second->json('public_url'))->assertNotFound();
        $this->assertCount(2, Storage::disk('local')->allFiles('assets'));

        $this->workspace->delete();
        $this->assertCount(0, Storage::disk('local')->allFiles('assets'));
    }

    public function test_only_small_raster_images_within_the_quota(): void
    {
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));

        $this->postJson(self::BASE, [])->assertJsonValidationErrors('file');
        $svg = UploadedFile::fake()->createWithContent('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
        $this->postJson(self::BASE, ['file' => $svg])->assertJsonValidationErrors('file');
        // A script named .png is judged by its content.
        $this->postJson(self::BASE, ['file' => UploadedFile::fake()->createWithContent('x.png', '<?php echo 1;')])->assertJsonValidationErrors('file');
        $this->postJson(self::BASE, ['file' => $this->image('wide.png', 4001, 10)])->assertJsonValidationErrors('file');

        config(['builder.asset_max_kb' => 1]);
        $this->postJson(self::BASE, ['file' => $this->image('big.jpg', 800, 800, 'jpg')])
            ->assertJsonValidationErrors(['file' => 'The image is too large. Keep it under 0 MB.']);
        config(['builder.asset_max_kb' => 2048, 'builder.asset_quota_mb' => 0]);
        $this->postJson(self::BASE, ['file' => $this->image('a.png')])->assertJsonValidationErrors('file');

        $this->assertSame(0, Asset::count());
        $this->assertCount(0, Storage::disk('local')->allFiles('assets'));
    }

    public function test_zip_holds_the_clean_originals(): void
    {
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));
        $this->getJson(self::BASE.'/zip')->assertNotFound();
        $this->postJson(self::BASE, ['file' => $this->image('hero.png')])->assertCreated();

        $file = $this->get(self::BASE.'/zip')->assertOk()->assertHeader('Content-Type', 'application/zip')->baseResponse->getFile();
        $zip = new ZipArchive;
        $zip->open($file->getPathname());
        $this->assertSame('hero.png', $zip->getNameIndex(0));
        $this->assertSame([255, 0, 0], $this->pixel($zip->getFromIndex(0), 300, 299));
    }

    public function test_images_are_reached_only_through_their_own_workspace(): void
    {
        $agency = $this->workspace->agency;
        $lumen = $this->workspaceIn($agency, ['name' => 'Lumen Bank']);
        $asset = Asset::factory()->for($this->workspace)->create(['name' => 'secret.png']);
        $member = $this->memberOf($agency);
        $lumen->users()->attach($member);

        foreach ([$member, $this->ownerOf($this->agency(['name' => 'Other']))] as $user) {
            Sanctum::actingAs($user);
            $this->getJson(self::BASE)->assertNotFound();
            $this->getJson(self::BASE.'/zip')->assertNotFound();
            $this->postJson(self::BASE, ['file' => $this->image('x.png')])->assertNotFound();
            $this->deleteJson(self::BASE."/{$asset->id}")->assertNotFound();
        }
        Sanctum::actingAs($member);
        $this->deleteJson("/api/agencies/northwind-studio/workspaces/lumen-bank/assets/{$asset->id}")->assertNotFound();
        $this->forgetAuth();
        $this->getJson(self::BASE)->assertUnauthorized();
        $this->assertSame(1, Asset::count());
    }

    public function test_managers_set_the_image_base_url(): void
    {
        $url = '/api/agencies/northwind-studio/workspaces/aurora-coffee';
        Sanctum::actingAs($this->adminOf($this->workspace->agency));

        $this->patchJson($url, ['image_base_url' => 'https://cdn.aurora.example/email'])->assertOk()
            ->assertJsonPath('image_base_url', 'https://cdn.aurora.example/email')->assertJsonPath('name', 'Aurora Coffee');
        foreach (['http://cdn.example/x', 'not a url', 'https://cdn.example/"><x'] as $bad) {
            $this->patchJson($url, ['image_base_url' => $bad])->assertJsonValidationErrors('image_base_url');
        }
        $this->patchJson($url, ['image_base_url' => null])->assertOk()->assertJsonPath('image_base_url', null);

        Sanctum::actingAs($this->memberOf($this->workspace->agency));
        $this->patchJson($url, ['image_base_url' => 'https://x.example'])->assertForbidden();
    }
}
