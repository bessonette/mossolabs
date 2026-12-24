<?php

namespace App\Services\Forms;

use App\Billing\Entitlements;
use App\Models\Agency;
use App\Models\FormSubmission;
use App\Models\Popup;
use App\Models\Workspace;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\DB;

/**
 * Takes a sign-up from a live pop-up's form (POST /e/{key}/forms/{popup}) and stores it. The
 * caller has checked the origin, that the pop-up is served and that the agency is on a plan.
 * The layers here, in order:
 *
 * - the honeypot (a hidden field people never fill): a filled one is thanked and dropped;
 * - the form token (FormTokens): signed for this pop-up, old enough, not expired, unused;
 * - the answers: only the published form's fields (FormSchema), each its type, text only,
 *   within its length;
 * - ceilings far above any campaign, per pop-up a day and per agency a month (config/forms.php);
 * - Cloudflare Turnstile, when the client turned it on (Turnstile): last before the form token is
 *   used up, because Cloudflare takes each of its tokens once, so a mistake above costs none;
 * - the same email on the same pop-up the same UTC day updates that sign-up.
 *
 * Every sign-up that gets through is kept, over the plan's limit too: one over it is held back
 * (FormSubmission::scopeVisible) until the agency's plan covers it. Nothing caught above
 * counts toward the limit, because nothing caught is stored.
 */
class FormIntake
{
    public function __construct(private readonly FormTokens $tokens, private readonly Turnstile $turnstile) {}

    /**
     * @param  array<string, mixed>  $body  `{token, fields: {id: value}, hp?, page?, turnstile?}`
     * @param  string|null  $ip  The visitor's, passed on to Cloudflare only.
     *
     * @throws FormRefused
     */
    public function accept(Popup $popup, array $body, Entitlements $terms, ?string $ip = null): void
    {
        $schema = FormSchema::from($popup->published_form);
        if ($schema === null) {
            throw new FormRefused(404, 'This form is no longer on the site.');
        }

        // A bot fills every field it finds. It hears what a person would, and nothing is kept.
        if (is_string($body['hp'] ?? null) && $body['hp'] !== '') {
            return;
        }

        $this->checkToken($body['token'] ?? null, $popup, false);
        $answers = $this->answers($schema, $body['fields'] ?? null);
        $this->checkCeilings($popup, $terms);
        $this->checkTurnstile($popup->workspace, $body['turnstile'] ?? null, $ip);
        $this->checkToken($body['token'], $popup, true);

        $this->store($popup, $answers, $this->page($body['page'] ?? null), $terms);
    }

    private function checkToken(mixed $token, Popup $popup, bool $use): void
    {
        $problem = $this->tokens->check($token, $popup, $use);
        match ($problem) {
            null => null,
            'early' => throw new FormRefused(429, 'Wait a moment, then send it again.'),
            'expired' => throw new FormRefused(403, 'This form has expired. Reload the page and try again.'),
            'used' => throw new FormRefused(409, 'This form has already been sent.'),
            default => throw new FormRefused(403, 'This form could not be sent. Reload the page and try again.'),
        };
    }

    private function checkTurnstile(Workspace $workspace, mixed $token, ?string $ip): void
    {
        if (! $workspace->hasTurnstile()) {
            return;
        }
        try {
            $secret = $workspace->turnstile_secret;
        } catch (DecryptException $e) {
            // Saved under another app key: ours to fix (save the keys again), never the visitor's.
            report($e);

            return;
        }
        if ($this->turnstile->verify($secret, $token, $ip) === Turnstile::REFUSED) {
            throw new FormRefused(422, 'Complete the security check, then send it again.');
        }
    }

    /**
     * The answers to the published form's fields, checked. Anything sent for a field the form
     * does not have is dropped.
     *
     * @param  array{id: string, fields: list<array{id: string, type: string, label: string, required: bool, options: list<string>}>}  $schema
     * @return array{email: string, fields: list<array{id: string, type: string, label: string, value: string|bool}>, consent: ?string}
     */
    private function answers(array $schema, mixed $sent): array
    {
        if (! is_array($sent) || ($sent !== [] && array_is_list($sent))) {
            throw new FormRefused(400, 'Send the answers as {"fields": {"field id": value}}.');
        }

        $email = '';
        $fields = [];
        $consent = null;
        $errors = [];
        foreach ($schema['fields'] as $field) {
            $value = $sent[$field['id']] ?? null;
            [$answer, $error] = match ($field['type']) {
                'email' => $this->email($value),
                'text' => $this->text($value, $field['required']),
                'select' => $this->select($value, $field['options'], $field['required']),
                default => $this->tick($value, $field['required'], $field['type']),
            };
            if ($error !== null) {
                $errors[$field['id']] = $error;

                continue;
            }
            if ($field['type'] === 'email') {
                $email = $answer;
            }
            if ($field['type'] === 'consent' && $answer === true) {
                $consent = $field['label'];
            }
            $fields[] = ['id' => $field['id'], 'type' => $field['type'], 'label' => $field['label'], 'value' => $answer];
        }

        if ($errors !== []) {
            throw new FormRefused(422, 'Check the form and send it again.', $errors);
        }

        return ['email' => $email, 'fields' => $fields, 'consent' => $consent];
    }

    /** @return array{0: string, 1: ?string} */
    private function email(mixed $value): array
    {
        $email = is_string($value) ? mb_strtolower(trim($value)) : '';
        if ($email === '') {
            return ['', 'Enter your email address.'];
        }
        if (strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            return ['', 'Enter a valid email address.'];
        }

        return [$email, null];
    }

    /** One line of text: control characters (line breaks included) become spaces. @return array{0: string, 1: ?string} */
    private function text(mixed $value, bool $required): array
    {
        if ($value !== null && ! is_string($value)) {
            return ['', 'Enter text.'];
        }
        $text = trim((string) preg_replace('/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/u', ' ', (string) $value));
        if ($required && $text === '') {
            return ['', 'Fill this in.'];
        }
        if (mb_strlen($text) > config('forms.max_text')) {
            return ['', 'Keep this under '.config('forms.max_text').' characters.'];
        }

        return [$text, null];
    }

    /** @param  list<string>  $options @return array{0: string, 1: ?string} */
    private function select(mixed $value, array $options, bool $required): array
    {
        if ($value === null || $value === '') {
            return $required ? ['', 'Choose one.'] : ['', null];
        }

        return is_string($value) && in_array($value, $options, true) ? [$value, null] : ['', 'Choose one of the options.'];
    }

    /** A checkbox or the consent box. @return array{0: bool, 1: ?string} */
    private function tick(mixed $value, bool $required, string $type): array
    {
        if ($value !== null && ! is_bool($value)) {
            return [false, 'Tick the box or leave it.'];
        }
        if ($required && $value !== true) {
            return [false, $type === 'consent' ? 'Tick the box to agree.' : 'Tick this to continue.'];
        }

        return [$value === true, null];
    }

    /** The page's path, nothing after it (a query string can hold anything). */
    private function page(mixed $page): ?string
    {
        if (! is_string($page) || ! str_starts_with($page, '/')) {
            return null;
        }
        $path = parse_url($page, PHP_URL_PATH);

        return is_string($path) ? mb_substr($path, 0, 500) : null;
    }

    private function checkCeilings(Popup $popup, Entitlements $terms): void
    {
        $today = FormSubmission::where('popup_id', $popup->id)->where('created_at', '>=', now()->utc()->startOfDay())->count();
        $limit = $terms->limit('submissions');
        $month = $limit === null ? (int) config('forms.monthly_ceiling_unlimited') : $limit * (int) config('forms.monthly_ceiling_multiple');
        $thisMonth = fn () => FormSubmission::where('agency_id', $popup->workspace->agency_id)->where('created_at', '>=', now()->utc()->startOfMonth())->count();

        if ($today >= (int) config('forms.daily_ceiling_per_popup') || $thisMonth() >= $month) {
            report(new \RuntimeException("Sign-up ceiling reached for pop-up {$popup->id}."));

            throw new FormRefused(429, 'Too many sign-ups right now. Try again later.');
        }
    }

    /** @param  array{email: string, fields: list<array{id: string, type: string, label: string, value: string|bool}>, consent: ?string}  $answers */
    private function store(Popup $popup, array $answers, ?string $page, Entitlements $terms): void
    {
        $workspace = $popup->workspace;
        $consent = $answers['consent'] === null ? [] : ['consent_text' => $answers['consent'], 'consented_at' => now()];
        $values = ['fields' => $answers['fields'], 'page' => $page, 'popup_name' => $popup->name, 'popup_version' => $popup->version, ...$consent];

        DB::transaction(function () use ($popup, $workspace, $answers, $values, $terms) {
            // One at a time per agency: each sign-up's place in the month is counted under this lock.
            Agency::whereKey($workspace->agency_id)->lockForUpdate()->first();

            $again = FormSubmission::where('popup_id', $popup->id)->where('email', $answers['email'])
                ->where('created_at', '>=', now()->utc()->startOfDay())->latest('id')->first();
            if ($again !== null) {
                // The same person again today: their latest answers, a consent once given kept.
                $again->update($values);

                return;
            }

            $seq = (int) FormSubmission::where('agency_id', $workspace->agency_id)->where('created_at', '>=', now()->utc()->startOfMonth())->max('month_seq') + 1;
            $limit = $terms->limit('submissions');
            FormSubmission::create([
                ...$values,
                'workspace_id' => $workspace->id,
                'agency_id' => $workspace->agency_id,
                'popup_id' => $popup->id,
                'email' => $answers['email'],
                'month_seq' => $seq,
                'included' => $limit === null || $seq <= $limit,
            ]);

            DB::table('popup_stats')->upsert(
                [['popup_id' => $popup->id, 'workspace_id' => $workspace->id, 'day' => now()->utc()->toDateString(), 'views' => 0, 'clicks' => 0, 'closes' => 0, 'submits' => 1]],
                ['popup_id', 'day'],
                ['submits' => DB::raw('popup_stats.submits + 1')],
            );
        });
    }
}
