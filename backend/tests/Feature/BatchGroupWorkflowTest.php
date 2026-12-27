<?php

namespace Tests\Feature;

use App\Models\Batch;
use App\Models\Category;
use App\Models\Course;
use App\Models\CourseApplication;
use App\Models\Group;
use App\Models\GroupExchangeHistory;
use App\Models\GroupExchangeRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BatchGroupWorkflowTest extends TestCase
{
    use RefreshDatabase;

    private function createCourseWithBatch(): array
    {
        $category = Category::create(['name' => 'Computing', 'description' => 'Tech']);
        $course = Course::create([
            'title' => 'BSc in Software Engineering',
            'code' => 'BSSE',
            'level' => 'Degree',
            'duration' => '3 Years',
            'intake_status' => 'Open',
            'category_id' => $category->id,
        ]);
        $batch = Batch::create([
            'course_id' => $course->id,
            'name' => 'Batch 01',
            'start_date' => '2026-09-01',
            'max_enrollments' => 100,
            'status' => 'Active',
        ]);

        return [$course, $batch];
    }

    public function test_authorized_roles_can_crud_groups_in_groups_table_and_cascade_changes(): void
    {
        $coordinator = User::factory()->create(['role' => 'coordinator']);
        $student = User::factory()->create(['role' => 'student', 'student_number' => '26CODL0001']);
        [$course, $batch] = $this->createCourseWithBatch();

        // Create Group A in `groups` table with group_number, dates, and volume
        $createRes = $this->actingAs($coordinator, 'sanctum')
            ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/groups/create", [
                'name' => 'Group A',
                'group_number' => 'GRP-01',
                'max_students' => 40,
                'start_date' => '2026-09-05',
                'registration_deadline' => '2026-08-25',
                'status' => 'Upcoming',
            ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('name', 'Group A')
            ->assertJsonPath('group_number', 'GRP-01')
            ->assertJsonPath('max_students', 40)
            ->assertJsonPath('start_date', '2026-09-05')
            ->assertJsonPath('registration_deadline', '2026-08-25')
            ->assertJsonPath('status', 'Upcoming');
        $groupA = Group::where('batch_id', $batch->id)->where('name', 'Group A')->first();
        $this->assertNotNull($groupA);
        $this->assertSame(['Group A'], $batch->fresh()->groups);

        // Enroll student into Group A
        $enrollRes = $this->actingAs($coordinator, 'sanctum')
            ->postJson("/api/courses/{$course->id}/enroll", [
                'student_id' => '26CODL0001',
                'batch' => 'Batch 01',
                'group' => 'Group A',
            ]);
        $enrollRes->assertStatus(200)->assertJsonPath('student.group', 'Group A');
        $this->assertDatabaseHas('user_courses', [
            'user_id' => $student->id,
            'course_id' => $course->id,
            'group' => 'Group A',
            'group_id' => $groupA->id,
        ]);

        // Edit Group A details (name, number, volume, dates, status) -> Alpha Group and verify cascade
        $renameRes = $this->actingAs($coordinator, 'sanctum')
            ->putJson("/api/courses/{$course->id}/batches/{$batch->id}/groups/{$groupA->id}", [
                'name' => 'Alpha Group',
                'group_number' => 'GRP-ALPHA',
                'max_students' => 60,
                'start_date' => '2026-09-10',
                'status' => 'Active',
            ]);
        $renameRes->assertStatus(200)
            ->assertJsonPath('name', 'Alpha Group')
            ->assertJsonPath('group_number', 'GRP-ALPHA')
            ->assertJsonPath('max_students', 60)
            ->assertJsonPath('start_date', '2026-09-10')
            ->assertJsonPath('status', 'Active');
        $this->assertSame(['Alpha Group'], $batch->fresh()->groups);
        $this->assertDatabaseHas('user_courses', [
            'user_id' => $student->id,
            'course_id' => $course->id,
            'group' => 'Alpha Group',
            'group_id' => $groupA->id,
        ]);

        // List groups with student count
        $listRes = $this->actingAs($coordinator, 'sanctum')
            ->getJson("/api/courses/{$course->id}/batches/{$batch->id}/groups-list");
        $listRes->assertStatus(200)->assertJsonFragment([
            'name' => 'Alpha Group',
            'students_count' => 1,
        ]);

        // Delete Alpha Group and verify student is unassigned cleanly
        $deleteRes = $this->actingAs($coordinator, 'sanctum')
            ->deleteJson("/api/courses/{$course->id}/batches/{$batch->id}/groups/{$groupA->id}");
        $deleteRes->assertStatus(200);
        $this->assertDatabaseMissing('groups', ['id' => $groupA->id]);
        $this->assertSame([], $batch->fresh()->groups);
        $this->assertDatabaseHas('user_courses', [
            'user_id' => $student->id,
            'course_id' => $course->id,
            'group' => null,
            'group_id' => null,
        ]);
    }

    public function test_unauthorized_roles_cannot_manage_groups_or_resolve_exchange_requests(): void
    {
        $student = User::factory()->create(['role' => 'student']);
        $lecturer = User::factory()->create(['role' => 'lecturer']);
        [$course, $batch] = $this->createCourseWithBatch();

        foreach ([$student, $lecturer] as $actor) {
            $this->actingAs($actor, 'sanctum')
                ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/groups/create", ['name' => 'Group X'])
                ->assertStatus(403);

            $this->actingAs($actor, 'sanctum')
                ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/groups", ['groups' => ['Group X']])
                ->assertStatus(403);

            $this->actingAs($actor, 'sanctum')
                ->putJson("/api/courses/{$course->id}/students/{$student->id}/group", ['group' => 'Group X'])
                ->assertStatus(403);

            $this->actingAs($actor, 'sanctum')
                ->getJson("/api/courses/{$course->id}/batches/{$batch->id}/group-requests")
                ->assertStatus(403);
        }
    }

    public function test_bulk_exchange_and_student_exchange_approval_workflow(): void
    {
        $admin = User::factory()->create(['role' => 'super_admin']);
        $coordinator = User::factory()->create(['role' => 'coordinator']);
        $student1 = User::factory()->create(['role' => 'student', 'student_number' => '26CODL0010']);
        $student2 = User::factory()->create(['role' => 'student', 'student_number' => '26CODL0011']);
        [$course, $batch] = $this->createCourseWithBatch();

        $course->students()->attach($student1->id, ['batch' => 'Batch 01']);
        $course->students()->attach($student2->id, ['batch' => 'Batch 01']);

        // Bulk assign both students via manageGroups
        $bulkRes = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/groups", [
                'groups' => ['Group A', 'Group B'],
                'assignments' => [
                    ['student_id' => $student1->id, 'group' => 'Group A', 'set_batch' => true],
                    ['student_id' => $student2->id, 'group' => 'Group A', 'set_batch' => true],
                ],
            ]);

        $bulkRes->assertStatus(200);
        $groupA = Group::where('batch_id', $batch->id)->where('name', 'Group A')->first();
        $groupB = Group::where('batch_id', $batch->id)->where('name', 'Group B')->first();
        $this->assertNotNull($groupA);
        $this->assertNotNull($groupB);

        $this->assertDatabaseHas('user_courses', [
            'user_id' => $student1->id,
            'group' => 'Group A',
            'group_id' => $groupA->id,
        ]);

        // Student 1 submits an exchange request to Group B
        $exchangeRes = $this->actingAs($student1, 'sanctum')
            ->postJson("/api/student/courses/{$course->id}/exchange-group", [
                'target_group' => 'Group B',
                'reason' => 'Lab schedule conflict',
            ]);
        $exchangeRes->assertStatus(200);

        $req = GroupExchangeRequest::where('user_id', $student1->id)->first();
        $this->assertNotNull($req);
        $this->assertSame('pending', $req->status);

        // Coordinator approves the exchange request
        $resolveRes = $this->actingAs($coordinator, 'sanctum')
            ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/group-requests/{$req->id}/resolve", [
                'action' => 'approve',
                'comment' => 'Approved due to lab schedule',
            ]);
        $resolveRes->assertStatus(200);

        $this->assertDatabaseHas('user_courses', [
            'user_id' => $student1->id,
            'course_id' => $course->id,
            'group' => 'Group B',
            'group_id' => $groupB->id,
        ]);
        $this->assertDatabaseHas('group_exchange_histories', [
            'user_id' => $student1->id,
            'from_group' => 'Group A',
            'to_group' => 'Group B',
            'method' => 'request_approval',
        ]);

        // Capacity enforcement: set Group B max_students = 1 (already has student1)
        $groupB->update(['max_students' => 1]);
        $exchangeRes2 = $this->actingAs($student2, 'sanctum')
            ->postJson("/api/student/courses/{$course->id}/exchange-group", [
                'target_group' => 'Group B',
                'reason' => 'Want full group',
            ]);
        $exchangeRes2->assertStatus(200);
        $req2 = GroupExchangeRequest::where('user_id', $student2->id)->first();

        $listReqRes = $this->actingAs($coordinator, 'sanctum')
            ->getJson("/api/courses/{$course->id}/batches/{$batch->id}/group-requests");
        $listReqRes->assertStatus(200);
        $req2Payload = collect($listReqRes->json('requests'))->firstWhere('id', $req2->id);
        $this->assertTrue((bool) ($req2Payload['target_group_full'] ?? false));

        // Approval should be blocked with 422 when target group is at max capacity
        $this->actingAs($coordinator, 'sanctum')
            ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/group-requests/{$req2->id}/resolve", [
                'action' => 'approve',
            ])
            ->assertStatus(422);

        // Declining a full-group request works cleanly
        $this->actingAs($coordinator, 'sanctum')
            ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/group-requests/{$req2->id}/resolve", [
                'action' => 'reject',
                'comment' => 'Target group is full',
            ])
            ->assertStatus(200);
    }

    public function test_course_application_approval_assigns_group_and_group_id_on_enrollment(): void
    {
        $secretary = User::factory()->create(['role' => 'secretary']);
        $coordinator = User::factory()->create(['role' => 'coordinator']);
        $director = User::factory()->create(['role' => 'director']);
        [$course, $batch] = $this->createCourseWithBatch();
        $batch->syncGroupsTable(['Group A', 'Group B']);
        $groupB = Group::where('batch_id', $batch->id)->where('name', 'Group B')->first();

        $app = CourseApplication::create([
            'applicant_name' => 'Amaya Silva',
            'display_name' => 'Amaya S.',
            'applicant_email' => 'amaya@example.com',
            'applicant_nic' => '200144455566',
            'course_id' => $course->id,
            'batch_id' => $batch->id,
            'status' => 'pending',
            'approval_level' => 0,
            'is_new_applicant' => true,
        ]);

        // Stage 1: Secretary
        $this->actingAs($secretary, 'sanctum')
            ->postJson("/api/course-applications/{$app->id}/approve")
            ->assertStatus(200);

        // Stage 2: Coordinator assigns Group B
        $this->actingAs($coordinator, 'sanctum')
            ->postJson("/api/course-applications/{$app->id}/approve", ['group' => 'Group B'])
            ->assertStatus(200)
            ->assertJsonPath('group', 'Group B');

        // Stage 3: Director completes approval
        $finalRes = $this->actingAs($director, 'sanctum')
            ->postJson("/api/course-applications/{$app->id}/approve");
        $finalRes->assertStatus(200)->assertJsonPath('status', 'approved');

        $enrolledUser = User::where('email', 'amaya@example.com')->first();
        $this->assertNotNull($enrolledUser);
        $this->assertDatabaseHas('user_courses', [
            'user_id' => $enrolledUser->id,
            'course_id' => $course->id,
            'batch' => 'Batch 01',
            'group' => 'Group B',
            'group_id' => $groupB->id,
        ]);
    }

    public function test_multi_group_announcement_targets_selected_groups_and_all_groups(): void
    {
        $coordinator = User::factory()->create(['role' => 'coordinator']);
        $studentA = User::factory()->create(['role' => 'student']);
        $studentB = User::factory()->create(['role' => 'student']);
        $studentC = User::factory()->create(['role' => 'student']);

        $category = Category::create(['name' => 'Computing', 'description' => 'Tech']);
        $course = Course::create([
            'title' => 'BSc IT',
            'code' => 'BSIT',
            'level' => 'Degree',
            'duration' => '3 Years',
            'intake_status' => 'Open',
            'category_id' => $category->id,
            'coordinator_id' => $coordinator->id,
        ]);
        $batch = Batch::create([
            'course_id' => $course->id,
            'name' => 'Batch 01',
            'start_date' => '2026-09-01',
            'max_enrollments' => 100,
            'status' => 'Active',
        ]);
        $batch->syncGroupsTable(['Group A', 'Group B', 'Group C', 'Group D']);

        $course->students()->attach($studentA->id, ['batch' => 'Batch 01', 'group' => 'Group A']);
        $course->students()->attach($studentB->id, ['batch' => 'Batch 01', 'group' => 'Group B']);
        $course->students()->attach($studentC->id, ['batch' => 'Batch 01', 'group' => 'Group C']);

        // Broadcast to 2 of 4 groups: Group A & Group B
        $createMultiRes = $this->actingAs($coordinator, 'sanctum')
            ->postJson('/api/announcements', [
                'course_id' => $course->id,
                'batch' => 'Batch 01',
                'groups' => ['Group A', 'Group B'],
                'title' => 'Lab Split Notice',
                'desc' => 'Only for Group A and B',
                'type' => 'Notice',
            ]);
        $createMultiRes->assertStatus(201)->assertJsonPath('groups', ['Group A', 'Group B']);

        // Broadcast to All Groups
        $this->actingAs($coordinator, 'sanctum')
            ->postJson('/api/announcements', [
                'course_id' => $course->id,
                'batch' => 'Batch 01',
                'groups' => null,
                'title' => 'All Groups Orientation',
                'desc' => 'Mandatory for everyone',
                'type' => 'Important',
            ])
            ->assertStatus(201);

        $listA = $this->actingAs($studentA, 'sanctum')->getJson("/api/announcements?course_id={$course->id}");
        $listA->assertStatus(200);
        $this->assertEqualsCanonicalizing(['Lab Split Notice', 'All Groups Orientation'], collect($listA->json())->pluck('title')->all());

        $listB = $this->actingAs($studentB, 'sanctum')->getJson("/api/announcements?course_id={$course->id}");
        $listB->assertStatus(200);
        $this->assertEqualsCanonicalizing(['Lab Split Notice', 'All Groups Orientation'], collect($listB->json())->pluck('title')->all());

        $listC = $this->actingAs($studentC, 'sanctum')->getJson("/api/announcements?course_id={$course->id}");
        $listC->assertStatus(200);
        $this->assertSame(['All Groups Orientation'], collect($listC->json())->pluck('title')->all());
    }

    public function test_secretary_can_manage_groups_assign_students_and_resolve_exchange_requests(): void
    {
        $secretary = User::factory()->create(['role' => 'secretary']);
        $student = User::factory()->create(['role' => 'student', 'student_number' => '26CODL0099']);
        [$course, $batch] = $this->createCourseWithBatch();
        $course->update(['secretary_id' => $secretary->id]);
        $course->students()->attach($student->id, ['batch' => 'Batch 01']);

        // Secretary creates Group A and Group B
        $this->actingAs($secretary, 'sanctum')
            ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/groups/create", ['name' => 'Group A'])
            ->assertStatus(201);
        $this->actingAs($secretary, 'sanctum')
            ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/groups/create", ['name' => 'Group B'])
            ->assertStatus(201);

        // Secretary assigns student to Group A
        $this->actingAs($secretary, 'sanctum')
            ->putJson("/api/courses/{$course->id}/students/{$student->id}/group", ['group' => 'Group A'])
            ->assertStatus(200)
            ->assertJsonPath('group', 'Group A');

        // Student requests exchange to Group B, Secretary reviews and approves
        $this->actingAs($student, 'sanctum')
            ->postJson("/api/student/courses/{$course->id}/exchange-group", [
                'target_group' => 'Group B',
                'reason' => 'Timetable clash',
            ])
            ->assertStatus(200);

        $req = GroupExchangeRequest::where('user_id', $student->id)->firstOrFail();

        $this->actingAs($secretary, 'sanctum')
            ->getJson("/api/courses/{$course->id}/batches/{$batch->id}/group-requests")
            ->assertStatus(200)
            ->assertJsonFragment(['requested_group' => 'Group B']);

        $this->actingAs($secretary, 'sanctum')
            ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/group-requests/{$req->id}/resolve", [
                'action' => 'approve',
                'comment' => 'Approved by Course Secretary',
            ])
            ->assertStatus(200);

        $this->assertDatabaseHas('user_courses', [
            'user_id' => $student->id,
            'course_id' => $course->id,
            'group' => 'Group B',
        ]);
    }

    public function test_director_cross_course_isolation_and_student_exchange_guards(): void
    {
        $director = User::factory()->create(['role' => 'director']);
        $assignedCoordinator = User::factory()->create(['role' => 'coordinator']);
        $otherCoordinator = User::factory()->create(['role' => 'coordinator']);
        $otherSecretary = User::factory()->create(['role' => 'secretary']);
        $student = User::factory()->create(['role' => 'student', 'student_number' => '26CODL0105']);

        [$course, $batch] = $this->createCourseWithBatch();
        $course->update(['coordinator_id' => $assignedCoordinator->id, 'secretary_id' => $assignedCoordinator->id]);
        $course->students()->attach($student->id, ['batch' => 'Batch 01']);

        // Unassigned coordinator & secretary from other courses are blocked (403)
        foreach ([$otherCoordinator, $otherSecretary] as $outsider) {
            $this->actingAs($outsider, 'sanctum')
                ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/groups/create", ['name' => 'Group Z'])
                ->assertStatus(403);

            $this->actingAs($outsider, 'sanctum')
                ->putJson("/api/courses/{$course->id}/students/{$student->id}/group", ['group' => 'Group A'])
                ->assertStatus(403);
        }

        // Director can manage groups on any course, assign students, and resolve exchange requests
        $this->actingAs($director, 'sanctum')
            ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/groups/create", ['name' => 'Group A', 'status' => 'Active'])
            ->assertStatus(201);
        $this->actingAs($director, 'sanctum')
            ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/groups/create", ['name' => 'Closed Group', 'status' => 'Close'])
            ->assertStatus(201);

        $this->actingAs($director, 'sanctum')
            ->putJson("/api/courses/{$course->id}/students/{$student->id}/group", ['group' => 'Group A'])
            ->assertStatus(200);

        // Student cannot request exchange to same group (422) or closed group (422)
        $this->actingAs($student, 'sanctum')
            ->postJson("/api/student/courses/{$course->id}/exchange-group", ['target_group' => 'Group A'])
            ->assertStatus(422);

        $this->actingAs($student, 'sanctum')
            ->postJson("/api/student/courses/{$course->id}/exchange-group", ['target_group' => 'Closed Group'])
            ->assertStatus(422);
    }

    public function test_server_side_capacity_enforcement_on_direct_assignments_and_approvals(): void
    {
        $coordinator = User::factory()->create(['role' => 'coordinator']);
        $secretary = User::factory()->create(['role' => 'secretary']);
        $director = User::factory()->create(['role' => 'director']);
        $student1 = User::factory()->create(['role' => 'student', 'student_number' => '26CODL0201']);
        $student2 = User::factory()->create(['role' => 'student', 'student_number' => '26CODL0202']);

        [$course, $batch] = $this->createCourseWithBatch();
        $course->update(['coordinator_id' => $coordinator->id, 'secretary_id' => $secretary->id]);

        Group::create([
            'course_id' => $course->id,
            'batch_id' => $batch->id,
            'name' => 'Group A',
            'max_students' => 1,
            'status' => 'Active',
        ]);
        $batch->syncGroupsJsonFromTable();

        $course->students()->attach($student1->id, ['batch' => 'Batch 01']);
        $course->students()->attach($student2->id, ['batch' => 'Batch 01']);

        // 1. Direct bulk manageGroups assigning 2 students into capacity-1 group must fail with 422 and roll back
        $this->actingAs($coordinator, 'sanctum')
            ->postJson("/api/courses/{$course->id}/batches/{$batch->id}/groups", [
                'groups' => ['Group A'],
                'assignments' => [
                    ['student_id' => $student1->id, 'group' => 'Group A', 'set_batch' => true],
                    ['student_id' => $student2->id, 'group' => 'Group A', 'set_batch' => true],
                ],
            ])
            ->assertStatus(422);

        $this->assertDatabaseHas('user_courses', ['user_id' => $student1->id, 'group' => null]);

        // 2. Assign student1 cleanly (fills 1/1)
        $this->actingAs($coordinator, 'sanctum')
            ->putJson("/api/courses/{$course->id}/students/{$student1->id}/group", ['group' => 'Group A'])
            ->assertStatus(200);

        // 3. Direct single assignment of student2 into full Group A fails cleanly with 422
        $this->actingAs($coordinator, 'sanctum')
            ->putJson("/api/courses/{$course->id}/students/{$student2->id}/group", ['group' => 'Group A'])
            ->assertStatus(422);

        // 4. Direct enrollStudent into full Group A also fails with 422
        $student3 = User::factory()->create(['role' => 'student', 'student_number' => '26CODL0203']);
        $this->actingAs($coordinator, 'sanctum')
            ->postJson("/api/courses/{$course->id}/enroll", [
                'student_id' => '26CODL0203',
                'batch' => 'Batch 01',
                'group' => 'Group A',
            ])
            ->assertStatus(422);

        // 5. Application approval assigning full Group A fails cleanly at coordinator stage (422)
        $app = CourseApplication::create([
            'applicant_name' => 'Test Overflow',
            'display_name' => 'Test O.',
            'applicant_email' => 'overflow@example.com',
            'applicant_nic' => '200199988877',
            'course_id' => $course->id,
            'batch_id' => $batch->id,
            'status' => 'pending',
            'approval_level' => 0,
            'is_new_applicant' => true,
        ]);
        $this->actingAs($secretary, 'sanctum')->postJson("/api/course-applications/{$app->id}/approve")->assertStatus(200);
        $this->actingAs($coordinator, 'sanctum')->postJson("/api/course-applications/{$app->id}/approve", ['group' => 'Group A'])->assertStatus(422);
    }
}
