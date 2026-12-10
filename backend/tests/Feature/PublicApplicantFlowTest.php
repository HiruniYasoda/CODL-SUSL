<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Course;
use App\Models\CourseApplication;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PublicApplicantFlowTest extends TestCase
{
    use RefreshDatabase;

    private function createSampleCourse(): Course
    {
        $category = Category::create([
            'name' => 'Computing',
            'description' => 'Computing courses',
        ]);

        return Course::create([
            'title' => 'Diploma in Software Engineering',
            'code' => 'DSE',
            'level' => 'Diploma',
            'duration' => '1 Year',
            'category_id' => $category->id,
        ]);
    }

    public function test_public_applicant_can_submit_application_and_track_by_nic(): void
    {
        $course = $this->createSampleCourse();

        $submitResponse = $this->postJson('/api/public/course-applications', [
            'applicant_name' => 'Kasun Perera',
            'display_name' => 'Kasun P.',
            'applicant_email' => 'kasun.applicant@example.com',
            'applicant_nic' => ' 991234567v ',
            'course_id' => $course->id,
            'phone' => '0771234567',
        ]);

        $submitResponse->assertStatus(201)
            ->assertJsonPath('applicant_nic', '991234567V')
            ->assertJsonPath('status', 'pending')
            ->assertJsonPath('is_new_applicant', true);

        $this->assertDatabaseHas('course_applications', [
            'applicant_nic' => '991234567V',
            'user_id' => null,
            'status' => 'pending',
        ]);

        // Track using lowercase/whitespace NIC
        $trackResponse = $this->postJson('/api/public/course-applications/track', [
            'nic' => '991234567v',
        ]);

        $trackResponse->assertStatus(200)
            ->assertJsonPath('application.applicant_nic', '991234567V')
            ->assertJsonPath('application.course.id', $course->id);

        // Unknown NIC returns 404
        $missingResponse = $this->postJson('/api/public/course-applications/track', [
            'nic' => '200099999999',
        ]);

        $missingResponse->assertStatus(404);
    }

    public function test_public_application_rejects_duplicate_nic_and_existing_account_email(): void
    {
        $course = $this->createSampleCourse();

        User::factory()->create([
            'email' => 'existing.student@example.com',
            'nic' => '200012345678',
            'role' => 'student',
        ]);

        CourseApplication::create([
            'applicant_name' => 'Nimali Silva',
            'display_name' => 'Nimali',
            'applicant_email' => 'nimali@example.com',
            'applicant_nic' => '200155566677',
            'course_id' => $course->id,
            'status' => 'pending',
            'approval_level' => 0,
        ]);

        $dupNicResponse = $this->postJson('/api/public/course-applications', [
            'applicant_name' => 'Another User',
            'display_name' => 'Another',
            'applicant_email' => 'another@example.com',
            'applicant_nic' => '200155566677',
            'course_id' => $course->id,
        ]);

        $dupNicResponse->assertStatus(422)
            ->assertJsonPath('field', 'applicant_nic');

        $dupEmailResponse = $this->postJson('/api/public/course-applications', [
            'applicant_name' => 'Test User',
            'display_name' => 'Test',
            'applicant_email' => 'existing.student@example.com',
            'applicant_nic' => '200288899900',
            'course_id' => $course->id,
        ]);

        $dupEmailResponse->assertStatus(422)
            ->assertJsonPath('field', 'applicant_email');
    }
}

