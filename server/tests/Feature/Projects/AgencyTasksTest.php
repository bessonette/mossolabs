<?php

namespace Tests\Feature\Projects;

use App\Models\Agency;
use App\Models\Project;
use App\Models\Task;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** The agency's task board: tasks across the clients a person can open (AgencyTaskController). */
class AgencyTasksTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private Agency $agency;

    private Workspace $aurora;

    private Workspace $fjord;

    private string $url = '/api/agencies/northwind-studio/tasks';

    protected function setUp(): void
    {
        parent::setUp();
        $this->agency = $this->agency(['name' => 'Northwind Studio']);
        $this->aurora = $this->workspaceIn($this->agency, ['name' => 'Aurora Coffee']);
        $this->fjord = $this->workspaceIn($this->agency, ['name' => 'Fjord Outdoor']);
        $this->travelTo('2027-03-10 12:00:00');
    }

    /** @return list<string> */
    private function titles(string $query = ''): array
    {
        return array_column($this->getJson($this->url.$query)->assertOk()->json(), 'title');
    }

    public function test_managers_see_every_client_and_members_only_theirs(): void
    {
        $aurora = Project::factory()->for($this->aurora)->create(['name' => 'Winter launch']);
        Task::factory()->for($aurora)->create(['title' => 'Write it', 'due_on' => '2027-03-11']);
        Task::factory()->for(Project::factory()->for($this->fjord)->create())->create(['title' => 'Shoot it', 'due_on' => '2027-03-12']);
        Task::factory()->for(Project::factory()->for($this->fjord)->create(['status' => 'completed']))->create(['title' => 'Old work']);
        Task::factory()->for(Project::factory()->for($this->workspaceIn($this->agency()))->create())->create(['title' => 'Elsewhere']);

        Sanctum::actingAs($this->adminOf($this->agency));
        $this->assertSame(['Write it', 'Shoot it'], $this->titles());
        $response = $this->getJson($this->url)->assertOk();
        $this->assertExactKeys(['id', 'title', 'status', 'stage', 'due_on', 'assignee', 'done', 'done_at', 'done_by', 'workspace', 'project', 'deliverable', 'blocked_by'], $response, '0');
        $response->assertJsonPath('0.workspace', ['slug' => 'aurora-coffee', 'name' => 'Aurora Coffee'])
            ->assertJsonPath('0.project.name', 'Winter launch');

        $member = $this->memberOf($this->agency);
        $this->aurora->users()->attach($member);
        Sanctum::actingAs($member);
        $this->assertSame(['Write it'], $this->titles());
        // Naming a client they cannot open shows nothing, the same as one that does not exist.
        $this->assertSame([], $this->titles('?workspace=fjord-outdoor'));
        $this->assertSame([], $this->titles('?workspace=nowhere'));
    }

    public function test_the_columns_and_filters(): void
    {
        $owner = $this->ownerOf($this->agency);
        $project = Project::factory()->for($this->aurora)->create();
        $other = Project::factory()->for($this->fjord)->create();
        Task::factory()->for($project)->create(['title' => 'To do', 'due_on' => '2027-03-09', 'stage' => 'copy']);
        Task::factory()->for($project)->create(['title' => 'Doing', 'status' => 'in_progress', 'assignee_id' => $owner->id, 'due_on' => '2027-03-11']);
        Task::factory()->for($project)->done(now()->subDays(3))->create(['title' => 'Done this week']);
        Task::factory()->for($project)->done(now()->subDays(20))->create(['title' => 'Done last month']);
        Task::factory()->for($other)->create(['title' => 'Fjord', 'due_on' => '2027-03-12', 'stage' => 'design']);
        Sanctum::actingAs($owner);

        $this->assertSame(['To do', 'Fjord'], $this->titles('?status=todo'));
        $this->assertSame(['Doing'], $this->titles('?status=in_progress'));
        $this->assertSame(['To do', 'Doing', 'Fjord'], $this->titles());
        // The board: what is open, and what was done in the last two weeks.
        $this->assertSame(['To do', 'Doing', 'Fjord', 'Done this week'], $this->titles('?status=all&done_days=14'));
        $this->assertCount(5, $this->titles('?status=all'));

        $this->assertSame(['Fjord'], $this->titles('?workspace=fjord-outdoor'));
        $this->assertSame(['Doing'], $this->titles("?workspace=aurora-coffee&project={$project->id}&assignee=me"));
        $this->assertSame(['Fjord'], $this->titles('?stage=design'));
        $this->assertSame(['To do'], $this->titles('?overdue=1'));
        $this->getJson($this->url.'?per_page=2')->assertOk()->assertJsonPath('meta.total', 3);

        $this->getJson($this->url.'?status=blocked&done_days=0&workspace[]=x&per_page=500')
            ->assertJsonValidationErrors(['status', 'done_days', 'workspace', 'per_page']);
    }

    public function test_outsiders_get_not_found(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency()));
        $this->getJson($this->url)->assertNotFound();
        $this->getJson($this->url.'?status=nonsense')->assertNotFound();
    }
}
