<?php

namespace Tests\Feature\Builder;

use App\Services\HostResolver;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

class LinkChecksTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const URL = '/api/agencies/northwind-studio/workspaces/aurora-coffee/link-checks';

    protected function setUp(): void
    {
        parent::setUp();

        // No DNS in tests: these names resolve to these addresses, everything else to nothing.
        $this->app->instance(HostResolver::class, new class extends HostResolver
        {
            public function resolve(string $host): array
            {
                return [
                    'ok.example' => ['93.184.216.34'],
                    'gone.example' => ['93.184.216.35'],
                    'moved.example' => ['93.184.216.36', '2606:2800:220:1:248:1893:25c8:1946'],
                    'nohead.example' => ['93.184.216.37'],
                    'loop.example' => ['93.184.216.38'],
                    'sneaky.example' => ['93.184.216.39'],
                    'intranet.example' => ['10.0.0.5'],
                    'mixed.example' => ['93.184.216.40', '192.168.1.10'],
                    'six.example' => ['fd00::1'],
                ][$host] ?? parent::resolve(str_contains($host, '.example') ? '' : $host);
            }
        });

        Http::fake(function (Request $request) {
            $url = $request->url();

            return match (true) {
                str_starts_with($url, 'https://ok.example') => Http::response('', 200),
                str_starts_with($url, 'https://gone.example') => Http::response('', 404),
                $url === 'http://moved.example/old' => Http::response('', 301, ['Location' => '/new']),
                $url === 'http://moved.example/new' => Http::response('', 200),
                str_starts_with($url, 'https://nohead.example') => Http::response('', $request->method() === 'HEAD' ? 405 : 206),
                str_starts_with($url, 'https://loop.example') => Http::response('', 302, ['Location' => 'https://loop.example/again']),
                str_starts_with($url, 'https://sneaky.example') => Http::response('', 302, ['Location' => 'http://169.254.169.254/latest/meta-data/']),
                default => Http::response('', 500),
            };
        });
    }

    private function workspace()
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);

        return $this->workspaceIn($agency, ['name' => 'Aurora Coffee']);
    }

    /** @return array<string, array<string, mixed>> by url */
    private function check(array $urls): array
    {
        return collect($this->postJson(self::URL, ['urls' => $urls])->assertOk()->json())->keyBy('url')->all();
    }

    public function test_it_reports_each_address_status_and_where_redirects_end(): void
    {
        $workspace = $this->workspace();
        $member = $this->memberOf($workspace->agency);
        $workspace->users()->attach($member);
        Sanctum::actingAs($member);

        $response = $this->postJson(self::URL, ['urls' => ['https://ok.example/a?x=1', 'https://gone.example/', 'https://nohead.example/']])->assertOk();
        $this->assertExactKeys(['url', 'ok', 'status', 'final_url', 'redirects', 'error'], $response, '0');
        $response->assertJsonPath('*.url', ['https://ok.example/a?x=1', 'https://gone.example/', 'https://nohead.example/'])
            ->assertJsonPath('*.status', [200, 404, 200]) // a server that refuses HEAD is asked with GET
            ->assertJsonPath('*.ok', [true, false, true])
            ->assertJsonPath('*.final_url', [null, null, null]);

        // A relative redirect is followed, one checked hop at a time; an endless one is given up on.
        $results = $this->check(['http://moved.example/old', 'https://loop.example/']);
        $this->assertSame([200, 'http://moved.example/new', 1], [$results['http://moved.example/old']['status'], $results['http://moved.example/old']['final_url'], $results['http://moved.example/old']['redirects']]);
        $this->assertSame('More than 5 redirects.', $results['https://loop.example/']['error']);
        $this->assertFalse($results['https://loop.example/']['ok']);

        // Every request was told not to follow redirects itself, and pinned to the address that was checked.
        Http::assertSent(fn (Request $request) => str_contains($request->url(), 'ok.example') && $request->hasHeader('User-Agent', 'MossoLabs-LinkCheck/1.0'));
    }

    public function test_it_never_calls_an_address_that_is_not_on_the_public_web(): void
    {
        $workspace = $this->workspace();
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $refused = [
            'http://127.0.0.1/',
            'http://localhost/',
            'http://169.254.169.254/latest/meta-data/',
            'http://[::1]/',
            'http://[::ffff:10.0.0.1]/',
            'http://10.1.2.3/admin',
            'http://192.168.0.1/',
            'http://0.0.0.0/',
            'https://intranet.example/',     // a public name with a private address
            'https://mixed.example/',        // one public address, one private
            'https://six.example/',          // a private IPv6 address
            'https://ok.example:8443/',      // another port
            'https://user:secret@ok.example/', // credentials in the address
        ];
        $results = $this->check($refused);
        foreach ($refused as $url) {
            $this->assertSame([null, false, 'Not a public web address.'], [$results[$url]['status'], $results[$url]['ok'], $results[$url]['error']], $url);
        }
        Http::assertNothingSent();

        // A public address that redirects inward: the first hop is asked, the second never is.
        $results = $this->check(['https://sneaky.example/']);
        $this->assertSame('Not a public web address.', $results['https://sneaky.example/']['error']);
        Http::assertSentCount(1);
        Http::assertNotSent(fn (Request $request) => str_contains($request->url(), '169.254.169.254'));

        $this->assertSame('The host does not exist.', $this->check(['https://nowhere.example/'])['https://nowhere.example/']['error']);
    }

    public function test_validation_and_who_may_ask(): void
    {
        $workspace = $this->workspace();
        $agency = $workspace->agency;
        Sanctum::actingAs($this->ownerOf($agency));

        $this->postJson(self::URL, [])->assertJsonValidationErrors('urls');
        $this->postJson(self::URL, ['urls' => ['ftp://ok.example/', 'mailto:a@ok.example', 'file:///etc/passwd', 'ok.example']])
            ->assertJsonValidationErrors(['urls.0', 'urls.1', 'urls.2', 'urls.3']);
        $this->postJson(self::URL, ['urls' => ['https://ok.example/', 'https://ok.example/']])->assertJsonValidationErrors('urls.0');
        $this->postJson(self::URL, ['urls' => array_map(fn ($i) => "https://ok.example/$i", range(1, 41))])->assertJsonValidationErrors('urls');

        // A member not assigned to the workspace, then someone from another agency: neither learns it exists.
        Sanctum::actingAs($this->memberOf($agency));
        $this->postJson(self::URL, ['urls' => ['https://ok.example/']])->assertNotFound();
        Sanctum::actingAs($this->ownerOf($this->agency(['name' => 'Other'])));
        $this->postJson(self::URL, ['urls' => ['https://ok.example/']])->assertNotFound();
        Http::assertNothingSent();
    }
}
