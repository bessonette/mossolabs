<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * `staff`: the caller must carry the global `users.is_staff` flag. Runs after
 * `auth:sanctum` (routes/api.php `staff/*`); 403 `{message: "Staff only."}` otherwise.
 */
class EnsureStaff
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->user()?->is_staff) {
            return response()->json(['message' => 'Staff only.'], 403);
        }

        return $next($request);
    }
}
