<?php

namespace App\Billing;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * The agency's plan does not allow this. Rendered as 402 `{message, code}`; `code` is
 * `read_only` (no plan: nothing can be changed) or `limit_reached` (the plan is full).
 */
class BillingException extends RuntimeException
{
    public const READ_ONLY = 'read_only';

    public const LIMIT_REACHED = 'limit_reached';

    public function __construct(string $message, public readonly string $reason)
    {
        parent::__construct($message);
    }

    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage(), 'code' => $this->reason], 402);
    }
}
