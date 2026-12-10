<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UserBulkDeleteTest extends TestCase
{
    use RefreshDatabase;

    public function test_super_admin_can_bulk_delete_non_protected_users(): void
    {
        $admin = User::factory()->create(['role' => 'super_admin']);
        $otherSuperAdmin = User::factory()->create(['role' => 'super_admin']);
        $studentA = User::factory()->create(['role' => 'student']);
        $studentB = User::factory()->create(['role' => 'student']);
        $lecturer = User::factory()->create(['role' => 'lecturer']);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/users/bulk-delete', [
                'ids' => [$studentA->id, $studentB->id, $otherSuperAdmin->id, $admin->id],
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('skipped_count', 2)
            ->assertJsonCount(2, 'deleted_ids');

        $this->assertDatabaseMissing('users', ['id' => $studentA->id]);
        $this->assertDatabaseMissing('users', ['id' => $studentB->id]);
        $this->assertDatabaseHas('users', ['id' => $otherSuperAdmin->id]);
        $this->assertDatabaseHas('users', ['id' => $admin->id]);
        $this->assertDatabaseHas('users', ['id' => $lecturer->id]);
    }

    public function test_bulk_delete_rejects_when_only_protected_users_are_selected(): void
    {
        $admin = User::factory()->create(['role' => 'super_admin']);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/users/bulk-delete', [
                'ids' => [$admin->id],
            ]);

        $response->assertStatus(422);
        $this->assertDatabaseHas('users', ['id' => $admin->id]);
    }

    public function test_unauthorized_role_cannot_bulk_delete_users(): void
    {
        $student = User::factory()->create(['role' => 'student']);
        $target = User::factory()->create(['role' => 'applicant']);

        $response = $this->actingAs($student, 'sanctum')
            ->postJson('/api/users/bulk-delete', [
                'ids' => [$target->id],
            ]);

        $response->assertStatus(403);
        $this->assertDatabaseHas('users', ['id' => $target->id]);
    }
}

