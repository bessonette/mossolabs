<?php

namespace App\Rules;

use App\Models\Popup;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * A Puck document a pop-up may hold: `{root: {props}, content: [node…]}`, where a node is
 * `{type, props: {id, …}}`, `type` one of Popup::COMPONENTS, and every prop is a plain value
 * or a slot (a list of nodes). Nothing else gets through, so the renderer only ever meets the
 * shapes it was written for. Within those shapes values are still just data: the renderer
 * escapes text and checks links, colours and sizes itself.
 */
class PuckDocument implements ValidationRule
{
    /** Encoded size, in bytes. A pop-up is a few hundred. */
    public const MAX_BYTES = 200_000;

    public const MAX_NODES = 200;

    public const MAX_DEPTH = 6;

    private int $nodes = 0;

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $this->nodes = 0;
        $error = $this->check($value);

        if ($error !== null) {
            $fail("The pop-up could not be saved: $error.");
        }
    }

    private function check(mixed $doc): ?string
    {
        if (! is_array($doc) || array_is_list($doc) || ! array_key_exists('root', $doc) || ! array_key_exists('content', $doc)) {
            return 'it is not a Puck document';
        }
        if (array_diff(array_keys($doc), ['root', 'content', 'zones']) !== []) {
            return 'it has keys a pop-up does not use';
        }
        if (($doc['zones'] ?? []) !== []) {
            return 'it uses drop zones, which pop-ups do not support';
        }
        if (strlen((string) json_encode($doc)) > self::MAX_BYTES) {
            return 'it is larger than '.(self::MAX_BYTES / 1000).' KB';
        }

        $root = $doc['root'];
        if (! is_array($root) || array_diff(array_keys($root), ['props']) !== [] || ! is_array($root['props'] ?? [])) {
            return 'its root is not valid';
        }
        foreach ($root['props'] ?? [] as $key => $prop) {
            if (! is_string($key) || ! $this->isPlain($prop)) {
                return "the root setting “{$key}” is not a plain value";
            }
        }

        return $this->checkContent($doc['content'], 1);
    }

    private function checkContent(mixed $content, int $depth): ?string
    {
        if (! is_array($content) || ! array_is_list($content)) {
            return 'its content is not a list';
        }
        if ($depth > self::MAX_DEPTH) {
            return 'it is nested more than '.self::MAX_DEPTH.' deep';
        }

        foreach ($content as $node) {
            if (++$this->nodes > self::MAX_NODES) {
                return 'it has more than '.self::MAX_NODES.' elements';
            }
            if (! is_array($node) || array_diff(array_keys($node), ['type', 'props']) !== [] || ! is_array($node['props'] ?? null)) {
                return 'an element is not valid';
            }
            $type = $node['type'] ?? null;
            if (! in_array($type, Popup::COMPONENTS, true)) {
                return 'it uses an element pop-ups do not have ('.(is_string($type) ? mb_substr($type, 0, 40) : 'no type').')';
            }
            $id = $node['props']['id'] ?? null;
            if (! is_string($id) || preg_match('/^[A-Za-z0-9_-]{1,80}$/', $id) !== 1) {
                return "a {$type} has no valid id";
            }
            foreach ($node['props'] as $key => $prop) {
                if ($this->isPlain($prop)) {
                    continue;
                }
                if (! is_string($key) || ! is_array($prop)) {
                    return "the {$type} setting “{$key}” is not valid";
                }
                if (($error = $this->checkContent($prop, $depth + 1)) !== null) {
                    return $error;
                }
            }
        }

        return null;
    }

    private function isPlain(mixed $value): bool
    {
        return $value === null || is_string($value) || is_int($value) || is_float($value) || is_bool($value);
    }
}
