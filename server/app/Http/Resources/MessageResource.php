<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A bare confirmation: `{message}`. Used where the outcome is the whole answer
 * (logout, forgot/reset password, password change).
 */
class MessageResource extends JsonResource
{
    public function __construct(string $message)
    {
        parent::__construct($message);
    }

    /**
     * @scramble-return array{
     *   message: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'message' => $this->resource,
        ];
    }
}
