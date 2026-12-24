<?php

namespace Tests\Feature\Popups;

use App\Models\Agency;
use App\Models\FormSubmission;
use App\Models\Popup;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

/** The sign-ups a client's pop-up forms collected (FormSubmissionController). */
class SubmissionsTest extends TestCase
{
    use CreatesUsers, FakesBilling, RefreshDatabase;

    private Agency $agency;

    private Workspace $workspace;

    private Popup $popup;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeBilling();
        $this->agency = $this->agency(['name' => 'Northwind Studio']);
        $this->subscribe($this->agency, 'studio');
        $this->workspace = $this->workspaceIn($this->agency, ['name' => 'Aurora Coffee']);
        $this->popup = Popup::factory()->for($this->workspace)->create(['name' => 'Join the list']);
    }

    private function base(?Workspace $workspace = null): string
    {
        $workspace ??= $this->workspace;

        return "/api/agencies/{$workspace->agency->slug}/workspaces/{$workspace->slug}/submissions";
    }

    private static int $seq = 0;

    private function submission(array $attributes = [], ?Workspace $workspace = null): FormSubmission
    {
        $workspace ??= $this->workspace;

        return FormSubmission::create($attributes + [
            'workspace_id' => $workspace->id,
            'agency_id' => $workspace->agency_id,
            'popup_id' => $this->popup->id,
            'popup_name' => 'Join the list',
            'popup_version' => 1,
            'email' => 'ada@example.com',
            'fields' => [
                ['id' => 'EmailField-1', 'type' => 'email', 'label' => 'Email', 'value' => $attributes['email'] ?? 'ada@example.com'],
                ['id' => 'TextField-1', 'type' => 'text', 'label' => 'First name', 'value' => 'Ada'],
                ['id' => 'CheckboxField-1', 'type' => 'checkbox', 'label' => 'Roundup', 'value' => true],
            ],
            'month_seq' => ++self::$seq,
            'included' => true,
        ]);
    }

    public function test_anyone_who_builds_sees_the_sign_ups(): void
    {
        $member = $this->memberOf($this->agency);
        $member->workspaces()->attach($this->workspace);
        $other = Popup::factory()->for($this->workspace)->create();
        $this->submission(['email' => 'ada@example.com']);
        $this->submission(['email' => 'bob@example.com', 'popup_id' => $other->id]);
        $this->submission(['email' => 'cy@example.com', 'consent_text' => 'I agree.', 'consented_at' => now(), 'page' => '/shop']);
        Sanctum::actingAs($member);

        $this->getJson($this->base())->assertOk()
            ->assertJsonCount(3)
            ->assertJsonPath('0.email', 'cy@example.com')
            ->assertJsonPath('0.consent_text', 'I agree.')
            ->assertJsonPath('0.page', '/shop')
            ->assertJsonPath('0.popup_name', 'Join the list')
            ->assertJsonPath('0.fields.2', ['id' => 'CheckboxField-1', 'type' => 'checkbox', 'label' => 'Roundup', 'value' => true]);
        $this->getJson($this->base()."?popup={$other->id}")->assertOk()->assertJsonCount(1)->assertJsonPath('0.email', 'bob@example.com');
        $this->getJson($this->base().'?q=BOB')->assertOk()->assertJsonCount(1);
        $this->getJson($this->base().'?per_page=2')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.total', 3);
        $this->getJson($this->base().'?per_page=500')->assertUnprocessable();

        $this->getJson($this->base().'/overview')->assertOk()
            ->assertExactJson(['visible' => 3, 'held' => 0, 'month' => ['used' => 3, 'limit' => 5000], 'plan_name' => 'Studio']);
    }

    public function test_sign_ups_past_the_limit_are_held_back_until_the_plan_covers_them(): void
    {
        config(['billing.plans.studio.limits.submissions' => 2]);
        $this->submission(['email' => 'a@example.com', 'month_seq' => 1]);
        $this->submission(['email' => 'b@example.com', 'month_seq' => 2]);
        $this->submission(['email' => 'c@example.com', 'month_seq' => 3, 'included' => false]);
        Sanctum::actingAs($this->adminOf($this->agency));

        $this->getJson($this->base())->assertOk()->assertJsonCount(2);
        $this->getJson($this->base().'/overview')->assertOk()->assertJsonPath('visible', 2)->assertJsonPath('held', 1)->assertJsonPath('month', ['used' => 3, 'limit' => 2]);
        $this->assertStringNotContainsString('c@example.com', $this->get($this->base().'/export')->streamedContent());

        // An upgrade shows them.
        config(['billing.plans.studio.limits.submissions' => 5]);
        $this->getJson($this->base())->assertOk()->assertJsonCount(3);
        $this->assertSame(0, FormSubmission::where('included', false)->count());

        // And a downgrade after that does not hide them again.
        config(['billing.plans.studio.limits.submissions' => 1]);
        $this->getJson($this->base())->assertOk()->assertJsonCount(3);
        $this->getJson($this->base().'/overview')->assertOk()->assertJsonPath('held', 0);
    }

    public function test_a_manager_exports_them_as_csv(): void
    {
        $this->submission(['email' => 'ada@example.com', 'consent_text' => 'I agree.', 'consented_at' => now()->setTime(9, 30)]);
        $this->submission([
            'email' => 'bob@example.com',
            'page' => '/shop',
            'fields' => [
                ['id' => 'EmailField-1', 'type' => 'email', 'label' => 'Email', 'value' => 'bob@example.com'],
                ['id' => 'TextField-1', 'type' => 'text', 'label' => 'First name', 'value' => '=HYPERLINK("https://evil.example")'],
                ['id' => 'SelectField-1', 'type' => 'select', 'label' => 'Topic', 'value' => '+Tea'],
            ],
        ]);
        $this->submission([
            'email' => 'cy@example.com',
            'fields' => [
                ['id' => 'EmailField-1', 'type' => 'email', 'label' => 'Email', 'value' => 'cy@example.com'],
                ['id' => 'ConsentField-1', 'type' => 'consent', 'label' => 'I agree to emails.', 'value' => false],
            ],
        ]);
        $admin = $this->adminOf($this->agency);
        Sanctum::actingAs($admin);

        $response = $this->get($this->base().'/export')->assertOk()
            ->assertHeader('Content-Type', 'text/csv; charset=utf-8')
            ->assertDownload('aurora-coffee-sign-ups-'.now()->utc()->format('Y-m-d').'.csv');
        $rows = array_map(str_getcsv(...), array_filter(explode("\n", $response->streamedContent())));

        $this->assertSame(['Signed up (UTC)', 'Email', 'Pop-up', 'Page', 'Consent', 'Consent wording', 'Consented at (UTC)', 'First name', 'Roundup', 'Topic'], $rows[0]);
        $this->assertSame(['ada@example.com', 'Join the list', '', 'Yes', 'I agree.'], array_slice($rows[1], 1, 5));
        $this->assertSame(['Ada', 'Yes', ''], array_slice($rows[1], 7));
        // A cell a spreadsheet would run as a formula starts with an apostrophe.
        $this->assertSame(["'=HYPERLINK(\"https://evil.example\")", '', "'+Tea"], array_slice($rows[2], 7));
        // Asked and left unticked is No, with the wording; never asked is blank.
        $this->assertSame(['No', 'I agree to emails.', ''], array_slice($rows[3], 4, 3));
        $this->assertSame(['', ''], array_slice($rows[2], 4, 2));

        $log = Activity::where('event', 'exported')->sole();
        $this->assertSame([$this->agency->id, 3], [$log->properties['agency_id'], $log->properties['count']]);
        $this->assertSame($admin->id, $log->causer_id);
    }

    public function test_a_manager_deletes_them(): void
    {
        $one = $this->submission(['email' => 'ada@example.com']);
        $this->submission(['email' => 'bob@example.com']);
        $this->submission(['email' => 'bob@example.com', 'included' => false, 'month_seq' => 9999]);
        Sanctum::actingAs($this->ownerOf($this->agency));

        $this->deleteJson($this->base()."/{$one->id}")->assertNoContent();
        // Everything one person sent, held back ones too.
        $this->deleteJson($this->base().'?email='.urlencode(' BOB@example.com '))->assertOk()->assertExactJson(['deleted' => 2]);
        $this->deleteJson($this->base())->assertUnprocessable();

        $this->assertSame(0, FormSubmission::count());
        $logs = Activity::where('event', 'deleted')->where('subject_type', $this->workspace->getMorphClass())->orderBy('id')->get();
        $this->assertSame(['deleted a sign-up', 'deleted 2 sign-ups'], $logs->pluck('description')->all());
        // Never the address.
        $this->assertStringNotContainsString('bob@', $logs->toJson());
    }

    public function test_members_see_but_do_not_export_or_delete(): void
    {
        $member = $this->memberOf($this->agency);
        $member->workspaces()->attach($this->workspace);
        $s = $this->submission();
        Sanctum::actingAs($member);

        $this->get($this->base().'/export')->assertForbidden();
        $this->deleteJson($this->base()."/{$s->id}")->assertForbidden()->assertJsonPath('message', 'Only owners and admins export or delete sign-ups. Ask one of them.');
        $this->deleteJson($this->base().'?email=ada@example.com')->assertForbidden();
        $this->assertSame(1, FormSubmission::count());

        // A member not on this client sees nothing of it.
        Sanctum::actingAs($this->memberOf($this->agency));
        $this->getJson($this->base())->assertNotFound();
    }

    public function test_another_agency_cannot_reach_them(): void
    {
        $s = $this->submission();
        $otherAgency = $this->agency();
        $theirWorkspace = $this->workspaceIn($otherAgency);
        $theirs = $this->submission(['email' => 'theirs@example.com'], $theirWorkspace);

        Sanctum::actingAs($this->ownerOf($otherAgency));
        $this->getJson($this->base())->assertNotFound();
        $this->get($this->base().'/export')->assertNotFound();
        $this->deleteJson($this->base()."/{$s->id}")->assertNotFound();

        // This agency's slug with another agency's client, and another client's sign-up through this one.
        Sanctum::actingAs($this->ownerOf($this->agency));
        $this->getJson("/api/agencies/{$this->agency->slug}/workspaces/{$theirWorkspace->slug}/submissions")->assertNotFound();
        $this->deleteJson($this->base()."/{$theirs->id}")->assertNotFound();
        $this->assertSame(2, FormSubmission::count());
    }

    public function test_the_billing_page_shows_the_months_sign_ups(): void
    {
        $this->submission();
        $this->submission(['created_at' => now()->subMonths(2)]);
        Sanctum::actingAs($this->ownerOf($this->agency));

        $this->getJson("/api/agencies/{$this->agency->slug}/billing")->assertOk()
            ->assertJsonPath('usage.submissions', ['used' => 1, 'limit' => 5000])
            ->assertJsonPath('plans.0.limits.submissions', 1000);
    }

    public function test_deleting_a_pop_up_keeps_its_sign_ups(): void
    {
        $s = $this->submission();
        $this->popup->delete();

        $this->assertNull($s->refresh()->popup_id);
        $this->assertSame('Join the list', $s->popup_name);
    }
}
