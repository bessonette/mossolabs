<?php

namespace Tests\Feature\Workspaces;

use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** A client's own Cloudflare Turnstile keys, in its Settings (TurnstileController). */
class TurnstileTest extends TestCase
{
    use CreatesUsers, RefreshDatabase;

    private const KEYS = ['site_key' => '0x4AAAAAAAsitekey', 'secret' => '0x4AAAAAAAsecretkey'];

    private function url(Workspace $workspace): string
    {
        return "/api/agencies/{$workspace->agency->slug}/workspaces/{$workspace->slug}/turnstile";
    }

    /** Cloudflare, asked about a token that cannot be good with a secret it knows. */
    private function cloudflareKnowsTheSecret(): void
    {
        Http::fake(['challenges.cloudflare.com/*' => Http::response(['success' => false, 'error-codes' => ['invalid-input-response']])]);
    }

    public function test_a_manager_turns_it_on_and_the_secret_is_kept_encrypted_and_never_returned(): void
    {
        $workspace = $this->workspaceIn($this->agency());
        Sanctum::actingAs($this->adminOf($workspace->agency));
        $this->cloudflareKnowsTheSecret();

        $response = $this->putJson($this->url($workspace), self::KEYS)->assertOk()
            ->assertJsonPath('turnstile_site_key', '0x4AAAAAAAsitekey');

        $this->assertStringNotContainsString('secretkey', $response->getContent());
        $stored = DB::table('workspaces')->where('id', $workspace->id)->value('turnstile_secret');
        $this->assertNotSame('0x4AAAAAAAsecretkey', $stored);
        $this->assertSame('0x4AAAAAAAsecretkey', $workspace->fresh()->turnstile_secret);
        $this->assertStringNotContainsString('secretkey', json_encode($workspace->fresh()->toArray()));
        Http::assertSent(fn ($request) => $request['secret'] === '0x4AAAAAAAsecretkey' && $request['response'] === 'mosso-key-check');

        $this->getJson("/api/agencies/{$workspace->agency->slug}/workspaces/{$workspace->slug}")
            ->assertJsonPath('turnstile_site_key', '0x4AAAAAAAsitekey');
    }

    public function test_a_secret_cloudflare_does_not_know_is_refused(): void
    {
        $workspace = $this->workspaceIn($this->agency());
        Sanctum::actingAs($this->ownerOf($workspace->agency));
        // As Cloudflare answers it: a 400, with its verdict in the body.
        Http::fake(['challenges.cloudflare.com/*' => Http::response(['success' => false, 'error-codes' => ['invalid-input-secret']], 400)]);

        $this->putJson($this->url($workspace), self::KEYS)->assertUnprocessable()
            ->assertJsonValidationErrors(['secret' => 'Cloudflare does not recognise this secret key.']);
        $this->assertFalse($workspace->fresh()->hasTurnstile());
    }

    public function test_nothing_is_saved_while_cloudflare_cannot_be_reached(): void
    {
        $workspace = $this->workspaceIn($this->agency());
        Sanctum::actingAs($this->ownerOf($workspace->agency));
        Http::fake(['challenges.cloudflare.com/*' => Http::response('Bad gateway', 502)]);

        $this->putJson($this->url($workspace), self::KEYS)->assertStatus(503)
            ->assertJsonPath('message', 'Cloudflare could not be reached to check the secret key. Try again in a minute.');
        $this->assertFalse($workspace->fresh()->hasTurnstile());
    }

    public function test_the_keys_are_validated(): void
    {
        $workspace = $this->workspaceIn($this->agency());
        Sanctum::actingAs($this->ownerOf($workspace->agency));
        Http::fake();

        $this->putJson($this->url($workspace), [])->assertJsonValidationErrors(['site_key', 'secret']);
        $this->putJson($this->url($workspace), ['site_key' => '0x4AA"<script>', 'secret' => 'a b'])
            ->assertJsonValidationErrors(['site_key' => 'That is not a site key.', 'secret' => 'That is not a secret key.']);
        Http::assertNothingSent();
    }

    public function test_a_manager_turns_it_off(): void
    {
        $workspace = $this->workspaceIn($this->agency());
        $workspace->forceFill(['turnstile_site_key' => 'site', 'turnstile_secret' => 'secret'])->save();
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $this->deleteJson($this->url($workspace))->assertOk()->assertJsonPath('turnstile_site_key', null);

        $fresh = $workspace->fresh();
        $this->assertNull($fresh->turnstile_site_key);
        $this->assertNull($fresh->turnstile_secret);
    }

    public function test_only_this_agencys_managers_change_it(): void
    {
        $workspace = $this->workspaceIn($this->agency());
        $member = $this->memberOf($workspace->agency);
        $workspace->users()->attach($member);
        Http::fake();

        Sanctum::actingAs($member);
        $this->putJson($this->url($workspace), self::KEYS)->assertForbidden();
        $this->deleteJson($this->url($workspace))->assertForbidden();

        Sanctum::actingAs($this->ownerOf($this->agency()));
        $this->putJson($this->url($workspace), self::KEYS)->assertNotFound();
        $this->deleteJson($this->url($workspace))->assertNotFound();

        Http::assertNothingSent();
        $this->assertFalse($workspace->fresh()->hasTurnstile());
    }

    public function test_a_secret_that_no_longer_decrypts_breaks_no_page(): void
    {
        $workspace = $this->workspaceIn($this->agency());
        $workspace->forceFill(['turnstile_site_key' => 'site', 'turnstile_secret' => 'secret'])->save();
        // As if saved under another app key.
        DB::table('workspaces')->where('id', $workspace->id)->update(['turnstile_secret' => 'not-decryptable']);
        Sanctum::actingAs($this->ownerOf($workspace->agency));

        $this->getJson("/api/agencies/{$workspace->agency->slug}/workspaces")->assertOk()->assertJsonPath('0.turnstile_site_key', 'site');
        $this->getJson("/api/agencies/{$workspace->agency->slug}/workspaces/{$workspace->slug}")->assertOk();
    }
}
