<?php

/*
 * The checklist a new deliverable starts with, by kind: one task per line, with the stage
 * whose date it takes from the project (App\Enums\WorkStage). `other` starts empty.
 */
return [
    'checklists' => [
        'email' => [
            ['stage' => 'copy', 'title' => 'Write the copy'],
            ['stage' => 'design', 'title' => 'Design the email'],
            ['stage' => 'build', 'title' => 'Build the email'],
            ['stage' => 'review', 'title' => 'QA and internal review'],
        ],
        'landing_page' => [
            ['stage' => 'copy', 'title' => 'Write the copy'],
            ['stage' => 'design', 'title' => 'Design the page'],
            ['stage' => 'build', 'title' => 'Build the page'],
            ['stage' => 'review', 'title' => 'QA and internal review'],
        ],
        'form' => [
            ['stage' => 'build', 'title' => 'Build the form'],
            ['stage' => 'review', 'title' => 'Test a submission'],
        ],
        'graphic' => [
            ['stage' => 'design', 'title' => 'Design the graphic'],
            ['stage' => 'review', 'title' => 'Internal review'],
        ],
        'other' => [],
    ],
];
