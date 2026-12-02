<?php

namespace Database\Seeders;

use App\Enums\AgencyRole;
use App\Models\Agency;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Local + e2e data. Every seeded user's password is `passwordpassword`
 * (UserFactory::PASSWORD; e2e/fixtures.ts lists the same users).
 *
 * One agency, Northwind Studio, with an owner, an admin and a member, and three client
 * workspaces; the member is assigned to the first only. The staff user belongs to no agency.
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        User::factory()->staff()->create([
            'name' => 'Staff User',
            'email' => 'staff@mossolabs.example',
        ]);

        $owner = User::factory()->create(['name' => 'Owner User', 'email' => 'owner@mossolabs.example']);
        $admin = User::factory()->create(['name' => 'Admin User', 'email' => 'admin@mossolabs.example']);
        $member = User::factory()->create(['name' => 'Member User', 'email' => 'member@mossolabs.example']);

        $agency = Agency::found('Northwind Studio', $owner);
        $agency->addMember($admin, AgencyRole::Admin);
        $agency->addMember($member, AgencyRole::Member);

        $aurora = $agency->workspaces()->create(['name' => 'Aurora Coffee']);
        $agency->workspaces()->create(['name' => 'Fjord Outdoor']);
        $agency->workspaces()->create(['name' => 'Lumen Bank']);

        $aurora->users()->attach($member);
    }
}
