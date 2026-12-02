<?php

namespace Database\Seeders;

use App\Enums\ProjectStatus;
use App\Models\Project;
use App\Models\User;
use Database\Factories\UserFactory;
use Illuminate\Database\Seeder;

/**
 * Local + e2e data. Every seeded user's password is `passwordpassword`
 * (UserFactory::PASSWORD; e2e/fixtures.ts lists the same users).
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(RolesSeeder::class);

        User::factory()->staff()->create([
            'name' => 'Staff User',
            'email' => 'staff@acme.example',
        ]);

        $admin = User::factory()->admin()->create([
            'name' => 'Admin User',
            'email' => 'admin@acme.example',
        ]);

        $member = User::factory()->member()->create([
            'name' => 'Member User',
            'email' => 'member@acme.example',
        ]);

        $this->projectsFor($admin, [
            ['Website relaunch', 'New marketing site and docs.', ProjectStatus::Active],
            ['Quarterly report', 'Numbers and narrative for the board.', ProjectStatus::Draft],
        ]);

        $this->projectsFor($member, [
            ['Onboarding checklist', 'First-week tasks for new hires.', ProjectStatus::Active],
            ['Customer interviews', null, ProjectStatus::Draft],
            ['Legacy importer', 'Retired after the 2.0 migration.', ProjectStatus::Archived],
        ]);
    }

    /** @param  list<array{0: string, 1: ?string, 2: ProjectStatus}>  $rows */
    private function projectsFor(User $owner, array $rows): void
    {
        foreach ($rows as [$name, $description, $status]) {
            Project::factory()->for($owner, 'owner')->create([
                'name' => $name,
                'description' => $description,
                'status' => $status,
            ]);
        }
    }
}
