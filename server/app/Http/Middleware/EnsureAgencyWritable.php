<?php

namespace App\Http\Middleware;

use App\Models\Agency;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * An agency with no plan (trial over, subscription ended) is read-only: its people can
 * still open and export everything, and delete things, but not create or edit. On the
 * `agencies/{agency}` group; billing routes are exempt so an owner can fix it, and so is
 * pausing a pop-up (taking something off a client's site is like deleting it).
 *
 * Only members are told (402): for anyone else the request goes on to the policy, which
 * answers 404 as it always does, so this reveals nothing about agencies you are not in.
 */
class EnsureAgencyWritable
{
    public function handle(Request $request, Closure $next): Response
    {
        $agency = $request->route('agency');

        if ($agency instanceof Agency
            && ! in_array($request->method(), ['GET', 'HEAD', 'OPTIONS', 'DELETE'], true)
            && ! $request->routeIs('billing.*', 'popups.pause')
            && $request->user() && $agency->roleOf($request->user()) !== null) {
            $agency->entitlements()->ensureWritable();
        }

        return $next($request);
    }
}
