<?php

namespace App\Services;

/**
 * A host name's addresses. Its own class so LinkChecker can decide on the addresses before
 * anything connects, and so tests never touch DNS.
 */
class HostResolver
{
    /**
     * @return list<string> IPv4 and IPv6 addresses; empty when the host does not resolve.
     */
    public function resolve(string $host): array
    {
        $literal = trim($host, '[]');
        if (filter_var($literal, FILTER_VALIDATE_IP) !== false) {
            return [$literal];
        }

        $records = @dns_get_record($host, DNS_A | DNS_AAAA) ?: [];

        return array_values(array_filter(array_map(fn (array $r) => $r['ip'] ?? $r['ipv6'] ?? null, $records)));
    }
}
