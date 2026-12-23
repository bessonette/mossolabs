<?php

namespace App\Services;

use GuzzleHttp\Psr7\Uri;
use GuzzleHttp\Psr7\UriResolver;
use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Asks each address whether it answers: its status, and where its redirects end. For the
 * editor's QA view ("is this link dead?").
 *
 * The addresses come from a user, and the request comes from our network, so this is the
 * one place the app can be made to call something on a user's say-so. What it refuses:
 *   - anything but http and https, on ports 80 and 443, without credentials in the address;
 *   - a host that resolves to any address that is not public (loopback, private ranges,
 *     link-local such as the cloud metadata address, IPv6 equivalents). The check is on the
 *     resolved addresses, and the connection is pinned to the address that was checked, so a
 *     name cannot answer "public" here and "internal" a moment later;
 *   - a redirect is never followed by the HTTP client: each hop comes back here and is
 *     checked the same way, five at most.
 * It reads no body (HEAD, then a GET that stops at the headers when the server refuses
 * HEAD), and returns the status only: nothing of what the address serves reaches the user.
 */
class LinkChecker
{
    public const MAX_URLS = 40;

    public const MAX_REDIRECTS = 5;

    private const TIMEOUT = 6;

    public function __construct(private HostResolver $resolver) {}

    /**
     * @param  list<string>  $urls
     * @return list<LinkResult> in the order given
     */
    public function check(array $urls): array
    {
        /** @var array<int, LinkResult> $done */
        $done = [];
        $open = [];
        foreach ($urls as $i => $url) {
            $open[$i] = ['url' => $url, 'hops' => 0, 'method' => 'HEAD'];
        }

        // Each round moves every open address one step: a redirect hop, or HEAD to GET.
        for ($round = 0; $open !== [] && $round < (self::MAX_REDIRECTS + 1) * 2; $round++) {
            $targets = [];
            foreach ($open as $i => $state) {
                $verdict = $this->guard($state['url']);
                if (isset($verdict['refused'])) {
                    $done[$i] = $this->result($urls[$i], $state, error: $verdict['refused']);
                    unset($open[$i]);
                } else {
                    $targets[$i] = $verdict['pin'];
                }
            }
            if ($targets === []) {
                break;
            }

            $responses = Http::pool(function (Pool $pool) use ($open, $targets) {
                foreach ($targets as $i => $pin) {
                    $request = $pool->as((string) $i)
                        ->withoutRedirecting()
                        ->timeout(self::TIMEOUT)
                        ->connectTimeout(4)
                        ->withUserAgent('MossoLabs-LinkCheck/1.0')
                        ->withOptions(['stream' => true, 'curl' => [CURLOPT_RESOLVE => [$pin], CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS]]);
                    $open[$i]['method'] === 'HEAD' ? $request->head($open[$i]['url']) : $request->withHeaders(['Range' => 'bytes=0-0'])->get($open[$i]['url']);
                }
            });

            foreach ($targets as $i => $_) {
                $response = $responses[(string) $i] ?? null;
                $state = $open[$i];
                if (! $response instanceof Response) {
                    $done[$i] = $this->result($urls[$i], $state, error: 'No answer within '.self::TIMEOUT.' seconds.');
                    unset($open[$i]);

                    continue;
                }

                $status = $response->status();
                $location = $response->header('Location');
                if ($status >= 300 && $status < 400 && $location !== '') {
                    if ($state['hops'] >= self::MAX_REDIRECTS) {
                        $done[$i] = $this->result($urls[$i], $state, $status, 'More than '.self::MAX_REDIRECTS.' redirects.');
                        unset($open[$i]);

                        continue;
                    }
                    try {
                        $next = (string) UriResolver::resolve(new Uri($state['url']), new Uri($location));
                    } catch (Throwable) {
                        $done[$i] = $this->result($urls[$i], $state, $status, 'It redirects to an address that cannot be read.');
                        unset($open[$i]);

                        continue;
                    }
                    $open[$i] = ['url' => $next, 'hops' => $state['hops'] + 1, 'method' => 'HEAD'];
                } elseif ($status >= 400 && $state['method'] === 'HEAD') {
                    // Plenty of servers answer HEAD with 403, 404 or 405 and GET with 200.
                    $open[$i]['method'] = 'GET';
                } else {
                    // A partial answer to the one-byte GET is the page being there.
                    $done[$i] = $this->result($urls[$i], $state, $status === 206 ? 200 : $status);
                    unset($open[$i]);
                }
            }
        }

        foreach ($open as $i => $state) {
            $done[$i] = $this->result($urls[$i], $state, error: 'More than '.self::MAX_REDIRECTS.' redirects.');
        }
        ksort($done);

        return array_values($done);
    }

    /**
     * @param  array{url: string, hops: int, method: string}  $state
     */
    private function result(string $url, array $state, ?int $status = null, ?string $error = null): LinkResult
    {
        return new LinkResult($url, $status, $state['hops'] > 0 ? $state['url'] : null, $state['hops'], $error);
    }

    /**
     * `pin`: the `host:port:address` to pin the connection to. `refused`: the reason this
     * address is not one the server will call.
     *
     * @return array{pin: string}|array{refused: string}
     */
    private function guard(string $url): array
    {
        $refused = ['refused' => 'Not a public web address.'];
        $parts = parse_url($url);
        $scheme = strtolower($parts['scheme'] ?? '');
        $host = $parts['host'] ?? '';
        if ($parts === false || ! in_array($scheme, ['http', 'https'], true) || $host === '' || isset($parts['user']) || isset($parts['pass'])) {
            return $refused;
        }
        $port = $parts['port'] ?? ($scheme === 'https' ? 443 : 80);
        if (! in_array($port, [80, 443], true)) {
            return $refused;
        }

        $addresses = $this->resolver->resolve($host);
        if ($addresses === []) {
            return ['refused' => 'The host does not exist.'];
        }
        // Every address, not just the one used: a name with one public and one internal address is refused.
        foreach ($addresses as $address) {
            if (filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE) === false) {
                return $refused;
            }
        }
        $v4 = array_values(array_filter($addresses, fn (string $a) => filter_var($a, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false));

        return ['pin' => trim($host, '[]').':'.$port.':'.($v4[0] ?? $addresses[0])];
    }
}
