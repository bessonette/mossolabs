<?php

namespace Tests\Feature\Popups;

use App\Enums\PopupStatus;
use App\Models\Agency;
use App\Models\FormSubmission;
use App\Models\Popup;
use App\Models\PopupStat;
use App\Models\Workspace;
use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

/** Sign-up forms: publishing one (PopupPublisher) and the public side (EmbedFormController, FormIntake). */
class FormsTest extends TestCase
{
    use CreatesUsers, FakesBilling, RefreshDatabase;

    private const ORIGIN = 'https://auroracoffee.example';

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeBilling();
    }

    /** A form as the render reads it (FormSchema). */
    private const FORM = ['id' => 'Form-1', 'fields' => [
        ['id' => 'EmailField-1', 'type' => 'email', 'label' => 'Email', 'required' => true, 'options' => []],
        ['id' => 'TextField-1', 'type' => 'text', 'label' => 'First name', 'required' => false, 'options' => []],
        ['id' => 'SelectField-1', 'type' => 'select', 'label' => 'Interested in', 'required' => true, 'options' => ['Coffee', 'Tea']],
        ['id' => 'CheckboxField-1', 'type' => 'checkbox', 'label' => 'Monthly roundup', 'required' => false, 'options' => []],
        ['id' => 'ConsentField-1', 'type' => 'consent', 'label' => 'I agree to receive emails.', 'required' => true, 'options' => []],
    ]];

    private const ANSWERS = ['EmailField-1' => ' Ada@Example.COM ', 'TextField-1' => 'Ada', 'SelectField-1' => 'Tea', 'CheckboxField-1' => true, 'ConsentField-1' => true];

    private function setUpWorkspace(?Agency $agency = null, string $plan = 'studio'): Workspace
    {
        if ($agency === null) {
            $agency = $this->agency();
            $this->subscribe($agency, $plan);
        }

        return $this->workspaceIn($agency, ['embed_domains' => ['auroracoffee.example']]);
    }

    /** A live pop-up with a form, as PopupPublisher leaves it. */
    private function formPopup(Workspace $workspace, array $attributes = []): Popup
    {
        $popup = Popup::factory()->for($workspace)->create(['name' => 'Join the list', 'kind' => 'modal']);
        $popup->forceFill($attributes + [
            'status' => PopupStatus::Live,
            'published_html' => '<div class="mp-popup"><form data-mp-form="Form-1"></form></div>',
            'published_css' => '',
            'published_kind' => 'modal',
            'published_rules' => Popup::DEFAULT_RULES,
            'published_form' => self::FORM,
            'published_hash' => 'x',
            'version' => 2,
            'published_at' => now(),
        ])->save();

        return $popup;
    }

    private function token(Popup $popup, string $origin = self::ORIGIN): TestResponse
    {
        return $this->get("/e/{$popup->workspace->embed_key}/forms/{$popup->id}/token", ['Origin' => $origin]);
    }

    /** A token old enough to use. */
    private function readyToken(Popup $popup): string
    {
        $token = $this->token($popup)->assertOk()->json('token');
        $this->travel(3)->seconds();

        return $token;
    }

    private function send(Popup $popup, array $body, string $origin = self::ORIGIN): TestResponse
    {
        return $this->call('POST', "/e/{$popup->workspace->embed_key}/forms/{$popup->id}", [], [], [], [
            'HTTP_ORIGIN' => $origin,
            'CONTENT_TYPE' => 'text/plain',
        ], json_encode($body));
    }

    private function signUp(Popup $popup, array $answers = self::ANSWERS, array $extra = []): TestResponse
    {
        return $this->send($popup, ['token' => $this->readyToken($popup), 'fields' => $answers, 'page' => '/shop/beans?email=ada@example.com', ...$extra]);
    }

    public function test_publishing_keeps_the_forms_fields(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = Popup::factory()->for($workspace)->create(['kind' => 'modal', 'data' => ['root' => ['props' => []], 'content' => [
            ['type' => 'Form', 'props' => ['id' => 'Form-1', 'button' => 'Join', 'done' => 'Thanks', 'fields' => [
                ['type' => 'EmailField', 'props' => ['id' => 'EmailField-1', 'label' => 'Email', 'placeholder' => '']],
                ['type' => 'SelectField', 'props' => ['id' => 'SelectField-1', 'label' => 'Topic', 'options' => "Coffee\n\nTea\nCoffee", 'required' => true]],
                ['type' => 'ConsentField', 'props' => ['id' => 'ConsentField-1', 'text' => 'I agree.', 'required' => true]],
            ]]],
        ]]]);
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $this->postJson("/api/agencies/{$workspace->agency->slug}/workspaces/{$workspace->slug}/popups/{$popup->id}/publish")->assertOk();

        $popup->refresh();
        $this->assertSame(['id' => 'Form-1', 'fields' => [
            ['id' => 'EmailField-1', 'type' => 'email', 'label' => 'Email', 'required' => true, 'options' => []],
            ['id' => 'SelectField-1', 'type' => 'select', 'label' => 'Topic', 'required' => true, 'options' => ['Coffee', 'Tea']],
            ['id' => 'ConsentField-1', 'type' => 'consent', 'label' => 'I agree.', 'required' => true, 'options' => []],
        ]], $popup->published_form);
        $this->assertStringContainsString('data-mp-form="Form-1"', $popup->published_html);
        $this->assertStringContainsString('name="mp_hp"', $popup->published_html);
        $this->assertStringNotContainsString('style=', $popup->published_html);
    }

    public function test_an_incomplete_form_is_not_published(): void
    {
        $workspace = $this->setUpWorkspace();
        Sanctum::actingAs($this->adminOf($workspace->agency));
        $publish = fn (array $content) => $this->postJson("/api/agencies/{$workspace->agency->slug}/workspaces/{$workspace->slug}/popups/".
            Popup::factory()->for($workspace)->create(['data' => ['root' => ['props' => []], 'content' => $content]])->id.'/publish');

        $publish([['type' => 'Form', 'props' => ['id' => 'Form-1', 'fields' => [['type' => 'TextField', 'props' => ['id' => 'TextField-1', 'label' => 'Name']]]]]])
            ->assertStatus(422)->assertJsonPath('errors.popup.0', fn ($m) => str_contains($m, 'Add an Email field'));
        $publish([['type' => 'EmailField', 'props' => ['id' => 'EmailField-1', 'label' => 'Email']]])
            ->assertStatus(422)->assertJsonPath('errors.popup.0', 'Put every form field inside the form.');
        $this->assertSame(0, Popup::where('status', 'live')->count());
    }

    public function test_a_visitor_signs_up(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->formPopup($workspace);

        $token = $this->token($popup)->assertOk()
            ->assertHeader('Access-Control-Allow-Origin', self::ORIGIN)
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('turnstile', null)
            ->json('token');
        $this->travel(3)->seconds();

        $response = $this->send($popup, ['token' => $token, 'hp' => '', 'page' => '/shop/beans?email=ada@example.com', 'fields' => [...self::ANSWERS, 'Injected-1' => 'nope']])
            ->assertOk()->assertExactJson(['ok' => true])
            ->assertHeader('Access-Control-Allow-Origin', self::ORIGIN);
        $this->assertNull($response->headers->get('Access-Control-Allow-Credentials'));

        $s = FormSubmission::sole();
        $this->assertSame([$workspace->id, $workspace->agency_id, $popup->id, 'Join the list', 2], [$s->workspace_id, $s->agency_id, $s->popup_id, $s->popup_name, $s->popup_version]);
        $this->assertSame('ada@example.com', $s->email);
        // The page without its query string; only the published form's fields.
        $this->assertSame('/shop/beans', $s->page);
        $this->assertSame(['EmailField-1', 'TextField-1', 'SelectField-1', 'CheckboxField-1', 'ConsentField-1'], array_column($s->fields, 'id'));
        $this->assertSame(['Ada', 'Tea', true], [$s->fields[1]['value'], $s->fields[2]['value'], $s->fields[3]['value']]);
        $this->assertSame('I agree to receive emails.', $s->consent_text);
        $this->assertNotNull($s->consented_at);
        $this->assertSame([1, true], [$s->month_seq, $s->included]);
        $this->assertSame(1, PopupStat::where('popup_id', $popup->id)->sole()->submits);

        // A token is good once.
        $this->send($popup, ['token' => $token, 'fields' => self::ANSWERS])->assertStatus(409);
    }

    public function test_a_token_must_be_a_moment_old_and_not_expired(): void
    {
        $popup = $this->formPopup($this->setUpWorkspace());
        $token = $this->token($popup)->json('token');

        $this->send($popup, ['token' => $token, 'fields' => self::ANSWERS])->assertStatus(429)->assertJsonPath('message', 'Wait a moment, then send it again.');
        // Refused for being early, it is still good once it is old enough.
        $this->travel(3)->seconds();
        $this->send($popup, ['token' => $token, 'fields' => self::ANSWERS])->assertOk();

        $old = $this->token($popup)->json('token');
        $this->travel(61)->minutes();
        $this->send($popup, ['token' => $old, 'fields' => self::ANSWERS])->assertStatus(403)->assertJsonPath('message', fn ($m) => str_contains($m, 'expired'));
        $this->assertSame(1, FormSubmission::count());
    }

    public function test_a_token_is_for_its_own_pop_up_only(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->formPopup($workspace);
        $other = $this->formPopup($workspace);
        $token = $this->readyToken($other);

        $this->send($popup, ['token' => $token, 'fields' => self::ANSWERS])->assertStatus(403);
        $this->send($popup, ['token' => substr($token, 0, -2).'xx', 'fields' => self::ANSWERS])->assertStatus(403);
        $this->send($popup, ['token' => 'not-a-token', 'fields' => self::ANSWERS])->assertStatus(403);
        $this->send($popup, ['fields' => self::ANSWERS])->assertStatus(403);
        $this->assertSame(0, FormSubmission::count());
    }

    public function test_a_filled_honeypot_is_thanked_and_dropped(): void
    {
        $popup = $this->formPopup($this->setUpWorkspace());

        $this->signUp($popup, extra: ['hp' => 'https://spam.example'])->assertOk()->assertExactJson(['ok' => true]);

        $this->assertSame(0, FormSubmission::count());
        $this->assertSame(0, PopupStat::count());
    }

    public function test_answers_are_checked_against_the_form(): void
    {
        $popup = $this->formPopup($this->setUpWorkspace());
        $token = $this->readyToken($popup);
        $send = fn (array $fields) => $this->send($popup, ['token' => $token, 'fields' => $fields]);

        $send(['EmailField-1' => 'not an email', 'SelectField-1' => 'Juice', 'ConsentField-1' => false, 'TextField-1' => str_repeat('a', 501)])
            ->assertStatus(422)
            ->assertJsonPath('errors.EmailField-1', 'Enter a valid email address.')
            ->assertJsonPath('errors.SelectField-1', 'Choose one of the options.')
            ->assertJsonPath('errors.ConsentField-1', 'Tick the box to agree.')
            ->assertJsonPath('errors.TextField-1', 'Keep this under 500 characters.');
        $send([])->assertStatus(422)
            ->assertJsonPath('errors.EmailField-1', 'Enter your email address.')
            ->assertJsonPath('errors.SelectField-1', 'Choose one.');
        $send(['EmailField-1' => 'ada@example.com', 'SelectField-1' => 'Tea', 'ConsentField-1' => 'yes', 'CheckboxField-1' => ['x']])->assertStatus(422)
            ->assertJsonPath('errors.ConsentField-1', 'Tick the box or leave it.');
        $send(['a', 'b'])->assertStatus(400);
        $this->assertSame(0, FormSubmission::count());

        // A refused sign-up does not use the token up. Text is one line of text.
        $send([...self::ANSWERS, 'TextField-1' => "  Ada\n\u{202E}Lovelace\t "])->assertOk();
        $this->assertSame('Ada Lovelace', FormSubmission::sole()->fields[1]['value']);
    }

    public function test_a_body_that_is_not_a_sign_up_is_refused(): void
    {
        $popup = $this->formPopup($this->setUpWorkspace());
        $post = fn (string $body) => $this->call('POST', "/e/{$popup->workspace->embed_key}/forms/{$popup->id}", [], [], [], ['HTTP_ORIGIN' => self::ORIGIN, 'CONTENT_TYPE' => 'text/plain'], $body);

        $post('')->assertStatus(400);
        $post('[1,2]')->assertStatus(400);
        $post(json_encode(['token' => 'x', 'fields' => ['EmailField-1' => str_repeat('a', 20_000)]]))->assertStatus(400);
    }

    public function test_the_same_person_on_the_same_day_updates_their_sign_up(): void
    {
        $popup = $this->formPopup($this->setUpWorkspace());

        $this->signUp($popup)->assertOk();
        $this->signUp($popup, [...self::ANSWERS, 'EmailField-1' => 'ADA@example.com', 'TextField-1' => 'Ada L.', 'ConsentField-1' => true])->assertOk();
        $this->assertSame(1, FormSubmission::count());
        $this->assertSame('Ada L.', FormSubmission::sole()->fields[1]['value']);
        $this->assertSame(1, PopupStat::sole()->submits);

        $this->travelTo(now()->utc()->addDay()->startOfDay()->addHour());
        $this->signUp($popup)->assertOk();
        $this->assertSame(2, FormSubmission::count());
        $this->assertSame([1, 2], FormSubmission::orderBy('id')->pluck('month_seq')->all());
    }

    public function test_only_a_listed_site_and_a_served_form_take_sign_ups(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->formPopup($workspace);

        $this->token($popup, 'https://elsewhere.example')->assertForbidden();
        $this->send($popup, ['fields' => self::ANSWERS], 'https://elsewhere.example')->assertForbidden();

        $paused = $this->formPopup($workspace, ['status' => PopupStatus::Paused]);
        $noForm = $this->formPopup($workspace, ['published_form' => null]);
        $ended = $this->formPopup($workspace, ['published_rules' => [...Popup::DEFAULT_RULES, 'ends_at' => now()->subHour()->toJSON()]]);
        foreach ([$paused, $noForm, $ended] as $p) {
            $this->token($p)->assertNotFound()->assertHeader('Access-Control-Allow-Origin', self::ORIGIN);
        }

        // Another client's pop-up, through this client's key.
        $theirs = $this->formPopup($this->setUpWorkspace());
        $this->get("/e/{$workspace->embed_key}/forms/{$theirs->id}/token", ['Origin' => self::ORIGIN])->assertNotFound();
        $this->get('/e/unknownkey123/forms/1/token', ['Origin' => self::ORIGIN])->assertNotFound();
    }

    public function test_no_sign_ups_without_a_plan(): void
    {
        $trial = Agency::found('Trial Studio', $this->memberOf($this->agency()));
        $lapsed = $this->agency();
        foreach ([$trial, $lapsed] as $agency) {
            $popup = $this->formPopup($this->setUpWorkspace($agency));
            $this->token($popup)->assertNotFound();
        }
    }

    public function test_past_the_plans_limit_sign_ups_are_kept_but_held_back(): void
    {
        config(['billing.plans.studio.limits.submissions' => 2]);
        $workspace = $this->setUpWorkspace();
        $popup = $this->formPopup($workspace);

        foreach (['a', 'b', 'c'] as $who) {
            $this->signUp($popup, [...self::ANSWERS, 'EmailField-1' => "$who@example.com"])->assertOk();
        }

        $this->assertSame([true, true, false], FormSubmission::orderBy('id')->pluck('included')->all());
        $this->assertSame(2, FormSubmission::visible(2)->count());
        $this->assertSame(3, FormSubmission::visible(3)->count());
        $this->assertSame(3, FormSubmission::visible(null)->count());
        // A smaller limit later never hides what was shown.
        $this->assertSame(2, FormSubmission::visible(1)->count());
    }

    public function test_ceilings_stop_a_flood(): void
    {
        config(['forms.daily_ceiling_per_popup' => 1]);
        $popup = $this->formPopup($this->setUpWorkspace());

        $this->signUp($popup)->assertOk();
        $this->signUp($popup, [...self::ANSWERS, 'EmailField-1' => 'bob@example.com'])->assertStatus(429);
        $this->assertSame(1, FormSubmission::count());

        config(['forms.daily_ceiling_per_popup' => 100, 'billing.plans.studio.limits.submissions' => 1, 'forms.monthly_ceiling_multiple' => 2]);
        $this->signUp($popup, [...self::ANSWERS, 'EmailField-1' => 'bob@example.com'])->assertOk();
        $this->signUp($popup, [...self::ANSWERS, 'EmailField-1' => 'cy@example.com'])->assertStatus(429);
        $this->assertSame(2, FormSubmission::count());
    }

    public function test_sign_ups_are_rate_limited_per_visitor_and_site(): void
    {
        $popup = $this->formPopup($this->setUpWorkspace());

        for ($i = 0; $i < 10; $i++) {
            $this->send($popup, ['fields' => []])->assertStatus(403);
        }
        $this->send($popup, ['fields' => []])->assertStatus(429);
    }

    public function test_old_sign_ups_are_pruned(): void
    {
        $popup = $this->formPopup($this->setUpWorkspace());
        $this->signUp($popup)->assertOk();
        $this->travel(13)->months();
        $this->signUp($popup, [...self::ANSWERS, 'EmailField-1' => 'new@example.com'])->assertOk();

        $this->artisan('model:prune', ['--model' => [FormSubmission::class]])->assertSuccessful();

        $this->assertSame(['new@example.com'], FormSubmission::pluck('email')->all());
    }

    /** A pop-up whose client turned Turnstile on, with Cloudflare answering $answer. */
    private function turnstilePopup(array|\Closure|PromiseInterface $answer = ['success' => true]): Popup
    {
        $workspace = $this->setUpWorkspace();
        $workspace->forceFill(['turnstile_site_key' => '0x4AAAAAAAsitekey', 'turnstile_secret' => '0x4AAAAAAAsecret'])->save();
        Http::fake(['challenges.cloudflare.com/*' => is_array($answer) ? Http::response($answer) : $answer]);

        return $this->formPopup($workspace);
    }

    public function test_with_turnstile_on_the_token_answer_names_the_site_key(): void
    {
        $popup = $this->turnstilePopup();

        $this->token($popup)->assertOk()->assertJsonPath('turnstile', '0x4AAAAAAAsitekey');
    }

    public function test_with_turnstile_on_cloudflare_checks_each_sign_up(): void
    {
        $popup = $this->turnstilePopup();

        $this->signUp($popup, extra: ['turnstile' => 'cf-token'])->assertOk();

        $this->assertSame(1, FormSubmission::count());
        Http::assertSent(fn ($request) => $request->url() === 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
            && $request['secret'] === '0x4AAAAAAAsecret' && $request['response'] === 'cf-token' && $request['remoteip'] === '127.0.0.1');
    }

    public function test_a_sign_up_without_a_good_turnstile_token_is_refused_and_can_be_sent_again(): void
    {
        $popup = $this->turnstilePopup(fn ($request) => Http::response($request['response'] === 'good'
            ? ['success' => true]
            : ['success' => false, 'error-codes' => ['invalid-input-response']]));
        $token = $this->readyToken($popup);

        // A 422 without field errors: the form token is still good, so the script keeps it.
        $this->send($popup, ['token' => $token, 'fields' => self::ANSWERS])->assertStatus(422)
            ->assertExactJson(['message' => 'Complete the security check, then send it again.']);
        $this->send($popup, ['token' => $token, 'fields' => self::ANSWERS, 'turnstile' => str_repeat('x', 2049)])->assertStatus(422);
        Http::assertNothingSent();
        $this->send($popup, ['token' => $token, 'fields' => self::ANSWERS, 'turnstile' => 'bad'])->assertStatus(422);
        $this->assertSame(0, FormSubmission::count());

        // The form token was not used up: with a good check the same form goes through.
        $this->send($popup, ['token' => $token, 'fields' => self::ANSWERS, 'turnstile' => 'good'])->assertOk();
        $this->assertSame(1, FormSubmission::count());
    }

    public function test_turnstile_is_asked_only_once_everything_else_passed(): void
    {
        $popup = $this->turnstilePopup();

        $this->signUp($popup, [...self::ANSWERS, 'EmailField-1' => 'nope'], ['turnstile' => 'cf-token'])->assertStatus(422);
        $this->signUp($popup, extra: ['turnstile' => 'cf-token', 'hp' => 'spam'])->assertOk();

        Http::assertNothingSent();
        $this->assertSame(0, FormSubmission::count());
    }

    public function test_when_cloudflare_cannot_answer_the_sign_up_is_kept(): void
    {
        $this->turnstilePopup(fn () => throw new ConnectionException('timed out'));
        $popup = Popup::sole();
        $this->signUp($popup, extra: ['turnstile' => 'cf-token'])->assertOk();

        // A secret that stopped working is ours to fix, not the visitor's.
        Http::fake(['challenges.cloudflare.com/*' => Http::response(['success' => false, 'error-codes' => ['invalid-input-secret']], 400)]);
        $this->signUp($popup, [...self::ANSWERS, 'EmailField-1' => 'bo@example.com'], ['turnstile' => 'cf-token'])->assertOk();

        // An answer with no verdict (a proxy's error page).
        Http::fake(['challenges.cloudflare.com/*' => Http::response('<html>Bad gateway</html>', 502)]);
        $this->signUp($popup, [...self::ANSWERS, 'EmailField-1' => 'cy@example.com'], ['turnstile' => 'cf-token'])->assertOk();

        // A secret saved under another app key.
        DB::table('workspaces')->where('id', $popup->workspace_id)->update(['turnstile_secret' => 'not-decryptable']);
        $this->token($popup)->assertOk()->assertJsonPath('turnstile', '0x4AAAAAAAsitekey');
        $this->signUp($popup, [...self::ANSWERS, 'EmailField-1' => 'di@example.com'], ['turnstile' => 'cf-token'])->assertOk();

        $this->assertSame(4, FormSubmission::count());
    }

    public function test_a_refusal_that_comes_with_an_error_status_is_still_a_refusal(): void
    {
        $popup = $this->turnstilePopup(Http::response(['success' => false, 'error-codes' => ['invalid-input-response']], 400));

        $this->signUp($popup, extra: ['turnstile' => 'garbage'])->assertStatus(422);

        $this->assertSame(0, FormSubmission::count());
    }
}
