<?php

namespace App\Services\Forms;

/**
 * A pop-up's form as published: which answers a sign-up may carry. The render reads it from
 * the Puck document (client/src/lib/popups/forms.tsx, `formSchema`), as it reads everything
 * else there; PHP only checks that what came back is this shape before it is stored in
 * `popups.published_form`, and then holds every submission to it.
 *
 *   {id, fields: [{id, type: email|text|select|checkbox|consent, label, required, options}]}
 *
 * Exactly one email field; at most one consent (its label is the wording agreed to).
 */
class FormSchema
{
    public const TYPES = ['email', 'text', 'select', 'checkbox', 'consent'];

    /** A label, the consent wording included (client/src/lib/popups/form-schema.ts MAX_LABEL). */
    public const MAX_LABEL = 1000;

    /**
     * The schema, or null when `$form` is not one (the render and this file disagree: a bug,
     * not something the person publishing can fix).
     *
     * @return array{id: string, fields: list<array{id: string, type: string, label: string, required: bool, options: list<string>}>}|null
     */
    public static function from(mixed $form): ?array
    {
        if (! is_array($form) || ! is_string($form['id'] ?? null) || ! self::isId($form['id']) || ! is_array($form['fields'] ?? null) || ! array_is_list($form['fields'])) {
            return null;
        }
        $fields = [];
        $seen = [];
        foreach ($form['fields'] as $f) {
            if (! is_array($f) || ! is_string($f['id'] ?? null) || ! self::isId($f['id']) || isset($seen[$f['id']])
                || ! in_array($f['type'] ?? null, self::TYPES, true) || ! is_string($f['label'] ?? null) || mb_strlen($f['label']) > self::MAX_LABEL
                || ! is_bool($f['required'] ?? null)) {
                return null;
            }
            $options = $f['options'] ?? [];
            if (! is_array($options) || ! array_is_list($options) || count($options) > config('forms.max_options')) {
                return null;
            }
            foreach ($options as $o) {
                if (! is_string($o) || mb_strlen($o) > config('forms.max_text')) {
                    return null;
                }
            }
            $seen[$f['id']] = true;
            $fields[] = [
                'id' => $f['id'],
                'type' => $f['type'],
                // The editor refuses a longer one (form-schema.ts MAX_LABEL), so nothing agreed to is cut.
                'label' => $f['label'],
                'required' => $f['type'] === 'email' || $f['required'],
                'options' => $f['type'] === 'select' ? array_values($options) : [],
            ];
        }
        $count = fn (string $type) => count(array_filter($fields, fn ($f) => $f['type'] === $type));
        if (count($fields) > config('forms.max_fields') || $count('email') !== 1 || $count('consent') > 1) {
            return null;
        }

        return ['id' => $form['id'], 'fields' => $fields];
    }

    private static function isId(string $id): bool
    {
        return preg_match('/^[A-Za-z0-9_-]{1,80}$/', $id) === 1;
    }
}
