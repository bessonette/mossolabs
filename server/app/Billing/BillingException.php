<?php

namespace App\Billing;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * The agency's plan does not allow this. Rendered as 402 `{message, code}`; `code` is
 * `read_only` (no plan: nothing can be changed), `limit_reached` (the plan is full) or
 * `not_on_trial` (a run-time feature, such as publishing a pop-up, starts with a plan).
 */
class BillingException extends RuntimeException
{
    public const READ_ONLY = 'read_only';

    public const LIMIT_REACHED = 'limit_reached';

    public const NOT_ON_TRIAL = 'not_on_trial';

    public function __construct(string $message, public readonly string $reason)
    {
        parent::__construct($message);
    }

    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage(), 'code' => $this->reason], 402);
    }
}
