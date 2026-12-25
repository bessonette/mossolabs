<?php

namespace Database\Seeders;

use App\Billing\Usage;
use App\Enums\AgencyRole;
use App\Enums\TaskStatus;
use App\Jobs\MakeWebFont;
use App\Models\Agency;
use App\Models\Asset;
use App\Models\Countdown;
use App\Models\CountdownStat;
use App\Models\Font;
use App\Models\FormSubmission;
use App\Models\Popup;
use App\Models\PopupStat;
use App\Models\User;
use App\Models\Workspace;
use App\Services\AssetStore;
use App\Services\PopupPublisher;
use App\Services\ProjectBuilder;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

/**
 * Local + e2e data. Every seeded user's password is `passwordpassword`
 * (UserFactory::PASSWORD; e2e/fixtures.ts lists the same users).
 *
 * One agency, Northwind Studio, with an owner, an admin and a member, and three client
 * workspaces; the member is assigned to the first only, and that one (Aurora Coffee) has a
 * brand style, a Holiday overlay, three blocks, an image (hero.jpg), two templates, pop-ups, a project and two docs (Brand voice, Sending details), and its website is auroracoffee.example. The staff user belongs to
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

        // Its website, so its pop-ups can be published (the e2e fake site serves this host).
        $aurora = $agency->workspaces()->create(['name' => 'Aurora Coffee', 'embed_domains' => ['auroracoffee.example']]);
        $agency->workspaces()->create(['name' => 'Fjord Outdoor']);
        $agency->workspaces()->create(['name' => 'Lumen Bank']);

        $aurora->users()->attach($member);

        $this->font($aurora, $owner);
        $this->builder($aurora);
        $this->project($aurora, $admin, $member);
        $this->knowledge($aurora, $admin);

        // The bar is live (rendered by the real pop-up render, like a publish from the editor).
        $bar = app(PopupPublisher::class)->publish($aurora->popups()->where('kind', 'bar_top')->sole(), $admin);
        // The coffee club's form is live too, with a few sign-ups.
        $club = app(PopupPublisher::class)->publish($aurora->popups()->where('name', 'Coffee club')->sole(), $admin);
        $this->signUps($club);
        foreach (range(5, 1) as $ago) {
            // One sign-up a day (signUps) from a couple of hundred showings.
            PopupStat::create(['popup_id' => $club->id, 'workspace_id' => $aurora->id, 'day' => now()->utc()->subDays($ago), 'views' => 160 + $ago * 17, 'clicks' => 0, 'closes' => 90 + $ago * 9, 'submits' => 1]);
        }
        // A month of numbers for it (Stats), as if it had been live that long.
        $terms = $agency->forgetEntitlements()->entitlements();
        foreach (range(29, 0) as $ago) {
            $views = 300 + (int) round(150 * sin($ago / 2)) + ($ago % 7 < 2 ? 120 : 0);
            PopupStat::create([
                'popup_id' => $bar->id, 'workspace_id' => $aurora->id, 'day' => now()->utc()->subDays($ago),
                'views' => $views, 'clicks' => intdiv($views * 3, 100), 'closes' => intdiv($views * 2, 5),
            ]);
            // The billed meter counts a visitor once a day per pop-up: fewer than the showings.
            $billed = intdiv($views * 7, 10);
            DB::table('agency_usage')->insert([
                'agency_id' => $agency->id, 'meter' => Usage::VIEWS, 'day' => now()->utc()->subDays($ago)->toDateString(), 'quantity' => $billed,
                'billable' => $terms->billsUsage() ? $billed : 0, 'included' => $terms->limit(Usage::VIEWS),
            ]);
        }
    }

    /**
     * One project in each state worth seeing: a deliverable signed off, one whose tasks are
     * all done and nobody has reviewed (flagged), one under way and linked to its template,
     * and a form that is not an email.
     */
    private function project(Workspace $workspace, User $admin, User $member): void
    {
        $day = fn (int $n) => today()->addDays($n)->toDateString();

        $project = app(ProjectBuilder::class)->create($workspace, [
            'name' => 'Winter roast launch',
            'code' => '2612-01',
            'owner_id' => $admin->id,
            'due_on' => $day(21),
            'stage_dates' => ['copy' => $day(-7), 'design' => $day(3), 'build' => $day(10), 'review' => $day(14)],
            'brief' => "Purpose\nIntroduce the winter roast to subscribers and sell the first three weeks of it.\n\nDeliverables\nEmail 1, announcement: the roast is back, with tasting notes. CTA: Order the winter roast.\nEmail 2, last call: three days before the roast ends. CTA: Order before the 23rd.\nGift form: a short order form for sending a bag as a gift.\n\nAudience\nActive subscribers.\n\nWord count\nEmails: 150 to 200 words.",
            'deliverables' => [
                ['name' => 'Email 1: announcement', 'kind' => 'email', 'due_on' => $day(7), 'owner_id' => $member->id, 'description' => 'The roast is back, with tasting notes. CTA: Order the winter roast.'],
                ['name' => 'Email 2: last call', 'kind' => 'email', 'due_on' => $day(18), 'owner_id' => $member->id, 'description' => 'Three days before the roast ends. CTA: Order before the 23rd.'],
                ['name' => 'Gift form', 'kind' => 'form', 'due_on' => $day(7), 'description' => 'A short order form for sending a bag as a gift.'],
                ['name' => 'Tasting notes card', 'kind' => 'graphic', 'due_on' => $day(-2)],
            ],
        ]);
        $project->tasks()->create(['title' => 'Kickoff call with Aurora', 'assignee_id' => $admin->id])
            ->forceFill(['status' => 'done', 'done_at' => now()->subDays(10), 'done_by' => $admin->id])->save();

        [$first, $second, $form, $card] = $project->deliverables()->get()->all();
        $tick = fn ($tasks) => $tasks->each(fn ($task) => $task->markDone(true, $member));

        // Under way, and the thing itself is in the builder.
        $first->update(['status' => 'in_progress', 'template_id' => $workspace->templates()->where('name', 'December offer')->value('id')]);
        $tick($first->tasks()->limit(2)->get());
        $tick($second->tasks()->limit(1)->get());
        // Someone is on the next task of each email: the board has something in progress.
        foreach ([$first, $second] as $email) {
            $email->tasks()->whereNull('done_at')->orderBy('position')->first()?->setStatus(TaskStatus::InProgress, $member);
        }
        // Every task done, still "in progress": ready for review.
        $form->update(['status' => 'in_progress']);
        $tick($form->tasks()->get());
        // Signed off.
        $tick($card->tasks()->get());
        app(ProjectBuilder::class)->updateDeliverable($card, ['status' => 'approved'], $admin);
    }

    /** A brand style, a holiday overlay, nested blocks and two templates (one wearing the overlay). */
    /** Two docs of knowledge: how the client writes, and where its emails go out from. */
    private function knowledge(Workspace $workspace, User $admin): void
    {
        $docs = [
            'Brand voice' => <<<'MD'
                ## Tone

                Warm, plain and a little dry. Write like the barista who knows your order, not like a bank.

                - Sentence case in subject lines; no exclamation marks.
                - Say "coffee", never "beverage". Roasts are named, not numbered.
                - Prices always with the currency: **$14 a bag**.

                ## Words we avoid

                | Avoid | Say |
                | --- | --- |
                | Indulge | Enjoy |
                | Artisanal | Small-batch |

                Questions go to Mia Lund, head of marketing.
                MD,
            'Sending details' => <<<'MD'
                Aurora sends from **Klaviyo**.

                - From: Aurora Coffee <hello@auroracoffee.example>
                - Reply-to: support@auroracoffee.example
                - Images live on `https://cdn.auroracoffee.example/email/`
                - Merge tags: `{{ first_name|default:"friend" }}`

                Test sends go to the *Internal* list before anything reaches a customer.
                See the [Klaviyo docs](https://help.klaviyo.com/) for the tag syntax.
                MD,
        ];

        foreach ($docs as $title => $body) {
            $workspace->docs()->make(['title' => $title, 'body' => $body])
                ->forceFill(['created_by' => $admin->id, 'updated_by' => $admin->id])->save();
        }
    }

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

        $email = fn (string $eyebrow, string $headline, string $body, string $cta, string $href = 'https://example.com') => <<<MJML
            <mjml>
              <mj-body>
                <mj-include path="header" />
                <mj-section mj-class="surface" padding="16px 0 32px">
                  <mj-column>
                    <mj-image src="asset:hero.jpg" alt="" padding="0 0 16px" />
                    <mj-text css-class="eyebrow" font-size="12px">$eyebrow</mj-text>
                    <mj-text mj-class="h1">$headline</mj-text>
                    <mj-text>$body</mj-text>
                    <mj-button href="$href">$cta</mj-button>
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
            // One link, set once: the button and the sentence both follow var(--cta-url).
            'variables' => [['name' => 'cta-url', 'value' => 'https://example.com/winter-roast']],
            'mjml' => $email('Limited roast', 'The winter roast is back.', 'Dark chocolate, orange peel, a long finish. <a href="var(--cta-url)">Roasted until 23 December.</a>', 'Order the winter roast', 'var(--cta-url)'),
        ]);
        $this->popups($workspace);
    }

    /**
     * The client's own display font, as a manager uploads it (the licence confirmed): Abril Fatface
     * (OFL, bundled for email images) under the brand's name, with its WOFF2 copy for the site.
     * The winter roast's headings use it.
     */
    private function font(Workspace $workspace, User $owner): void
    {
        $bytes = (string) file_get_contents(resource_path('fonts/AbrilFatface-Regular.ttf'));
        $font = new Font(['name' => 'Aurora Display', 'weight' => 400]);
        $font->forceFill([
            'workspace_id' => $workspace->id, 'format' => 'ttf', 'size' => strlen($bytes),
            'licence_confirmed_by' => $owner->id, 'licence_confirmed_at' => now(),
        ])->save();
        Font::disk()->put($font->path(), $bytes);
        MakeWebFont::dispatchSync($font);
    }

    /**
     * A pop-up and a bar, as the Puck editor saves them (see client/src/lib/popups), and the
     * countdown and goal the pop-up shows.
     */
    private function popups(Workspace $workspace): void
    {
        $countdown = $workspace->countdowns()->create([
            'name' => 'Winter roast ends', 'mode' => 'deadline', 'ends_at' => now()->setTimezone('America/New_York')->addDays(10)->setTime(23, 59)->utc(),
            'timezone' => 'America/New_York', 'after' => 'hide_popup',
            // Its email image in the brand's colours, opened in emails for the past week.
            'gif' => [...Countdown::GIF_DEFAULTS, 'background' => '#FFFFFF', 'color' => '#2B211B', 'label_color' => '#7A6A5E', 'font' => 'serif'],
        ]);
        foreach (range(1, 7) as $daysAgo) {
            CountdownStat::create(['countdown_id' => $countdown->id, 'day' => now()->utc()->subDays($daysAgo)->toDateString(), 'opens' => 900 - $daysAgo * 110]);
        }
        $workspace->countdowns()->create(['name' => 'First-visit offer', 'mode' => 'evergreen', 'duration' => 900, 'after' => 'text', 'ended_text' => 'The offer has ended.']);
        $goal = $workspace->goals()->create(['name' => 'Coffee for the food bank', 'current' => 3120, 'target' => 5000, 'format' => 'currency', 'currency' => 'USD']);

        $brandFont = $workspace->fonts()->where('name', 'Aurora Display')->first();
        // As the editor's font field writes it (clientFontStack).
        $headingFont = $brandFont ? "'{$brandFont->family()}', 'Aurora Display', sans-serif" : '';
        $root = fn (array $props) => ['props' => [
            'background' => '#FFFFFF', 'color' => '#16171A', 'font' => '', 'headingFont' => '',
            'width' => 480, 'padding' => 32, 'align' => 'left', 'close' => true, ...$props,
        ]];
        $button = fn (string $id, string $label, string $href, array $props = []) => ['type' => 'Button', 'props' => [
            'id' => $id, 'label' => $label, 'href' => $href, 'background' => '#C92A18', 'color' => '#FFFFFF',
            'radius' => 0, 'align' => '', 'full' => false, ...$props,
        ]];

        $workspace->popups()->create([
            'name' => 'Winter roast',
            'kind' => 'modal',
            'data' => [
                'root' => $root(['headingFont' => $headingFont]),
                'content' => [
                    ['type' => 'Heading', 'props' => ['id' => 'Heading-winter', 'text' => 'The winter roast is back', 'level' => 'h2', 'color' => '', 'align' => '']],
                    ['type' => 'Text', 'props' => ['id' => 'Text-winter', 'text' => "Dark chocolate, orange peel, a long finish.\nRoasted until 23 December.", 'size' => 16, 'color' => '', 'align' => '']],
                    ['type' => 'Countdown', 'props' => [
                        'id' => 'Countdown-winter', 'countdown' => $countdown->id, 'units' => 'dhms', 'labels' => true,
                        'dayLabel' => 'Days', 'hourLabel' => 'Hours', 'minuteLabel' => 'Minutes', 'secondLabel' => 'Seconds',
                        'size' => 28, 'color' => '', 'labelColor' => '', 'background' => '#F6F6F3', 'align' => '',
                    ]],
                    ['type' => 'Goal', 'props' => [
                        'id' => 'Goal-winter', 'goal' => $goal->id, 'text' => '{current} raised for the food bank of {target}', 'position' => 'below',
                        'height' => 8, 'barColor' => '#C92A18', 'trackColor' => '', 'color' => '', 'radius' => 0, 'align' => '',
                    ]],
                    $button('Button-winter', 'Order the winter roast', 'https://example.com/winter-roast'),
                ],
            ],
        ]);
        $workspace->popups()->create([
            'name' => 'Free shipping bar',
            'kind' => 'bar_top',
            'data' => [
                'root' => $root(['background' => '#16171A', 'color' => '#F6F6F3', 'padding' => 12, 'align' => 'center']),
                'content' => [
                    ['type' => 'Text', 'props' => ['id' => 'Text-shipping', 'text' => 'Free shipping on orders over $40.', 'size' => 15, 'color' => '', 'align' => '']],
                    $button('Button-shipping', 'Shop coffee', 'https://example.com/shop', ['background' => '#F6F6F3', 'color' => '#16171A']),
                ],
            ],
        ]);
        $workspace->popups()->create([
            'name' => 'Coffee club',
            'kind' => 'slide_in',
            'rules' => ['trigger' => 'scroll', 'scroll' => 40],
            'data' => [
                'root' => $root(['width' => 360, 'padding' => 24]),
                'content' => [
                    ['type' => 'Heading', 'props' => ['id' => 'Heading-club', 'text' => 'Join the coffee club', 'level' => 'h3', 'color' => '', 'align' => '']],
                    ['type' => 'Text', 'props' => ['id' => 'Text-club', 'text' => 'New roasts first, and ten percent off your first bag.', 'size' => 15, 'color' => '', 'align' => '']],
                    ['type' => 'Form', 'props' => [
                        'id' => 'Form-club', 'layout' => 'stacked', 'labels' => 'above', 'button' => 'Join the club',
                        'buttonBackground' => '#C92A18', 'buttonColor' => '#FFFFFF', 'radius' => 0, 'full' => true,
                        'fieldBackground' => '', 'fieldColor' => '', 'fieldBorder' => '',
                        'done' => "You're in. Your code is on its way.",
                        'fields' => [
                            ['type' => 'EmailField', 'props' => ['id' => 'EmailField-club', 'label' => 'Email', 'placeholder' => 'you@example.com']],
                            ['type' => 'TextField', 'props' => ['id' => 'TextField-club', 'label' => 'First name', 'placeholder' => '', 'required' => false, 'kind' => 'given-name']],
                            ['type' => 'SelectField', 'props' => ['id' => 'SelectField-club', 'label' => 'Brews with', 'options' => "Pour-over\nEspresso\nFrench press", 'placeholder' => 'Choose…', 'required' => false]],
                            ['type' => 'ConsentField', 'props' => ['id' => 'ConsentField-club', 'text' => 'I agree to receive emails from Aurora Coffee. I can unsubscribe at any time.', 'required' => true]],
                        ],
                    ]],
                ],
            ],
        ]);
    }

    /** A week of sign-ups through the coffee club's form, as FormIntake stores them. */
    private function signUps(Popup $club): void
    {
        $consent = 'I agree to receive emails from Aurora Coffee. I can unsubscribe at any time.';
        $people = [['maya@example.com', 'Maya', 'Pour-over'], ['jonas@example.com', 'Jonas', 'Espresso'], ['ines@example.com', 'Inés', ''], ['tom@example.com', '', 'French press'], ['priya@example.com', 'Priya', 'Pour-over']];
        foreach ($people as $i => [$email, $name, $brew]) {
            $at = now()->subDays(5 - $i)->setTime(9 + $i * 2, 14);
            FormSubmission::forceCreate([
                'workspace_id' => $club->workspace_id, 'agency_id' => $club->workspace->agency_id, 'popup_id' => $club->id,
                'popup_name' => $club->name, 'popup_version' => $club->version, 'email' => $email,
                'fields' => [
                    ['id' => 'EmailField-club', 'type' => 'email', 'label' => 'Email', 'value' => $email],
                    ['id' => 'TextField-club', 'type' => 'text', 'label' => 'First name', 'value' => $name],
                    ['id' => 'SelectField-club', 'type' => 'select', 'label' => 'Brews with', 'value' => $brew],
                    ['id' => 'ConsentField-club', 'type' => 'consent', 'label' => $consent, 'value' => true],
                ],
                'consent_text' => $consent, 'consented_at' => $at, 'page' => $i % 2 ? '/shop' : '/',
                'month_seq' => $i + 1, 'included' => true, 'created_at' => $at, 'updated_at' => $at,
            ]);
        }
    }
}
