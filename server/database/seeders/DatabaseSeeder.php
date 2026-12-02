<?php

namespace Database\Seeders;

use App\Enums\AgencyRole;
use App\Models\Agency;
use App\Models\Asset;
use App\Models\User;
use App\Models\Workspace;
use App\Services\AssetStore;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;

/**
 * Local + e2e data. Every seeded user's password is `passwordpassword`
 * (UserFactory::PASSWORD; e2e/fixtures.ts lists the same users).
 *
 * One agency, Northwind Studio, with an owner, an admin and a member, and three client
 * workspaces; the member is assigned to the first only, and that one (Aurora Coffee) has a
 * brand style, a Holiday overlay, three blocks, an image (hero.jpg) and two templates. The staff user belongs to
 * no agency.
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // A fresh database: image files left from the last one belong to nobody.
        Asset::disk()->deleteDirectory(config('builder.assets_prefix'));

        User::factory()->staff()->create([
            'name' => 'Staff User',
            'email' => 'staff@mossolabs.example',
        ]);

        $owner = User::factory()->create(['name' => 'Owner User', 'email' => 'owner@mossolabs.example']);
        $admin = User::factory()->create(['name' => 'Admin User', 'email' => 'admin@mossolabs.example']);
        $member = User::factory()->create(['name' => 'Member User', 'email' => 'member@mossolabs.example']);

        $agency = Agency::found('Northwind Studio', $owner);
        // On a staff grant with no end, so the dev and e2e data never go read-only.
        $agency->grants()->create(['plan' => 'agency', 'note' => 'Seeded demo agency']);
        $agency->addMember($admin, AgencyRole::Admin);
        $agency->addMember($member, AgencyRole::Member);

        $aurora = $agency->workspaces()->create(['name' => 'Aurora Coffee']);
        $agency->workspaces()->create(['name' => 'Fjord Outdoor']);
        $agency->workspaces()->create(['name' => 'Lumen Bank']);

        $aurora->users()->attach($member);

        $this->builder($aurora);
    }

    /** A brand style, a holiday overlay, nested blocks and two templates (one wearing the overlay). */
    private function builder(Workspace $workspace): void
    {
        $workspace->brand()->update([
            'settings' => [
                'colors' => ['background' => '#F3EEE7', 'text' => '#2B211B', 'muted' => '#7A6A5E', 'primary' => '#7B3F1D'],
                'fonts' => ['heading' => "Georgia, 'Times New Roman', serif"],
                'type' => ['h1' => 34],
                'button' => ['radius' => 2],
                'custom' => [['name' => 'accent', 'value' => '#C8873A']],
            ],
            'css' => ".eyebrow { letter-spacing: 2px; text-transform: uppercase; color: var(--accent); }\n@media (max-width: 480px) {\n  .stack-center div { text-align: center !important; }\n}\n",
        ]);

        $holiday = $workspace->styles()->create([
            'name' => 'Holiday',
            'settings' => [
                'colors' => ['background' => '#0F3B2E', 'primary' => '#B3261E'],
                'custom' => [['name' => 'accent', 'value' => '#B3261E']],
            ],
            'css' => ".eyebrow { letter-spacing: 3px; }\n",
        ]);

        // A generated picture (no binary in the repo), uploaded the way a person would.
        $picture = imagecreatetruecolor(1200, 600);
        for ($y = 0; $y < 600; $y++) {
            imageline($picture, 0, $y, 1200, $y, imagecolorallocate($picture, 200 - intdiv(80 * $y, 600), 135 - intdiv(60 * $y, 600), 58));
        }
        imagefilledellipse($picture, 840, 270, 300, 300, imagecolorallocate($picture, 243, 238, 231));
        ob_start();
        imagejpeg($picture, null, 85);
        app(AssetStore::class)->store($workspace, UploadedFile::fake()->createWithContent('hero.jpg', ob_get_clean()));

        $workspace->blocks()->create([
            'name' => 'Wordmark',
            'slug' => 'wordmark',
            'description' => 'The name, set in the heading font. Used by the header.',
            'mjml' => "<mj-text mj-class=\"h2\" align=\"center\" color=\"var(--color-primary)\">Aurora Coffee</mj-text>\n",
        ]);
        $workspace->blocks()->create([
            'name' => 'Header',
            'slug' => 'header',
            'mjml' => "<mj-section mj-class=\"surface\" padding=\"24px 0 8px\">\n  <mj-column>\n    <mj-include path=\"wordmark\" />\n    <mj-divider border-color=\"var(--accent)\" />\n  </mj-column>\n</mj-section>\n",
        ]);
        $workspace->blocks()->create([
            'name' => 'Footer',
            'slug' => 'footer',
            'mjml' => "<mj-section padding=\"24px 0\">\n  <mj-column>\n    <mj-text mj-class=\"muted\" align=\"center\" font-size=\"13px\">Aurora Coffee, 12 Harbour Street, Bergen<br /><a href=\"https://example.com/unsubscribe\">Unsubscribe</a></mj-text>\n  </mj-column>\n</mj-section>\n",
        ]);

        $email = fn (string $eyebrow, string $headline, string $body, string $cta) => <<<MJML
            <mjml>
              <mj-body>
                <mj-include path="header" />
                <mj-section mj-class="surface" padding="16px 0 32px">
                  <mj-column>
                    <mj-image src="asset:hero.jpg" alt="" padding="0 0 16px" />
                    <mj-text css-class="eyebrow" font-size="12px">$eyebrow</mj-text>
                    <mj-text mj-class="h1">$headline</mj-text>
                    <mj-text>$body</mj-text>
                    <mj-button href="https://example.com">$cta</mj-button>
                  </mj-column>
                </mj-section>
                <mj-include path="footer" />
              </mj-body>
            </mjml>

            MJML;

        $workspace->templates()->create([
            'name' => 'Welcome',
            'subject' => 'Welcome to Aurora Coffee',
            'preheader' => 'Your first bag ships this week.',
            'mjml' => $email('Welcome', 'Good coffee, on a schedule.', 'Thanks for subscribing. Your first bag is roasted on Monday and ships the same day.', 'See your subscription'),
        ]);
        $workspace->templates()->create([
            'name' => 'December offer',
            'subject' => 'A winter roast, for three weeks only',
            'style_id' => $holiday->id,
            'mjml' => $email('Limited roast', 'The winter roast is back.', 'Dark chocolate, orange peel, a long finish. Roasted until 23 December.', 'Order the winter roast'),
        ]);
    }
}
