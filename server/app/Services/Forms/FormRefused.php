<?php

namespace App\Services\Forms;

use RuntimeException;

/** A sign-up the form endpoint does not take: the status, a message for the visitor and, for 422, one per field. */
class FormRefused extends RuntimeException
{
    /** @param  array<string, string>  $errors  by field id */
    public function __construct(public readonly int $status, string $message, public readonly array $errors = [])
    {
        parent::__construct($message);
    }
}
