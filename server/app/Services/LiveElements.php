<?php

namespace App\Services;

use App\Enums\PopupStatus;
use App\Models\Popup;
use App\Models\Workspace;

/**
 * Which countdowns and goals pop-ups use. An element names one by id in a prop (`Countdown`'s
 * `countdown`, `Goal`'s `goal`); reading those ids is all PHP does with a Puck document here,
 * as PuckDocument only reads its shape.
 */
class LiveElements
{
    /** Element type => [the prop that names it, the key it is listed under]. */
    public const ELEMENTS = ['Countdown' => ['countdown', 'countdowns'], 'Goal' => ['goal', 'goals']];

    /**
     * The ids a document uses, and how many elements name none (or not an id).
     *
     * @param  array<string, mixed>  $doc
     * @return array{countdowns: list<int>, goals: list<int>, unset: array{countdowns: int, goals: int}}
     */
    public static function refs(array $doc): array
    {
        $refs = ['countdowns' => [], 'goals' => [], 'unset' => ['countdowns' => 0, 'goals' => 0]];
        $walk = function (array $content) use (&$walk, &$refs) {
            foreach ($content as $node) {
                if (! is_array($node) || ! is_array($node['props'] ?? null)) {
                    continue;
                }
                $element = self::ELEMENTS[$node['type'] ?? ''] ?? null;
                if ($element !== null) {
                    [$prop, $key] = $element;
                    $id = $node['props'][$prop] ?? null;
                    is_int($id) && $id > 0 ? $refs[$key][] = $id : $refs['unset'][$key]++;
                }
                foreach ($node['props'] as $value) {
                    if (is_array($value) && array_is_list($value)) {
                        $walk($value);
                    }
                }
            }
        };
        $walk($doc['content'] ?? []);

        return [
            'countdowns' => array_values(array_unique($refs['countdowns'])),
            'goals' => array_values(array_unique($refs['goals'])),
            'unset' => $refs['unset'],
        ];
    }

    /**
     * For each countdown and goal of the workspace, the pop-ups that use it: in their draft, or
     * live (as published).
     *
     * @return array{countdowns: array<int, list<array{id: int, name: string, live: bool}>>, goals: array<int, list<array{id: int, name: string, live: bool}>>}
     */
    public function usage(Workspace $workspace): array
    {
        $usage = ['countdowns' => [], 'goals' => []];
        foreach ($workspace->popups()->orderBy('name')->get(['id', 'name', 'status', 'data', 'published_refs']) as $popup) {
            $draft = self::refs($popup->data);
            $live = $popup->status === PopupStatus::Live ? ($popup->published_refs ?? []) : [];
            foreach (['countdowns', 'goals'] as $key) {
                foreach (array_unique([...$draft[$key], ...($live[$key] ?? [])]) as $id) {
                    $usage[$key][$id][] = ['id' => $popup->id, 'name' => $popup->name, 'live' => in_array($id, $live[$key] ?? [], true)];
                }
            }
        }

        return $usage;
    }

    /** Whether a live pop-up of the workspace shows this countdown or goal. */
    public function isLive(Workspace $workspace, string $key, int $id): bool
    {
        return $workspace->popups()->where('status', PopupStatus::Live)->get(['published_refs'])
            ->contains(fn (Popup $p) => in_array($id, $p->published_refs[$key] ?? [], true));
    }
}
