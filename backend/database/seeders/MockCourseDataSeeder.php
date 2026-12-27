<?php

namespace Database\Seeders;

use App\Models\Batch;
use App\Models\Course;
use App\Models\User;
use Illuminate\Database\Seeder;

class MockCourseDataSeeder extends Seeder
{
    /**
     * Seed realistic mock intake batches and staff assignments across all CODL courses.
     */
    public function run(): void
    {
        if (Course::count() < 20) {
            $this->call([
                CategorySeeder::class,
                RealCoursesSeeder::class,
            ]);
        }

        $coordinators = User::where('role', 'coordinator')->pluck('id')->values();
        $secretaries = User::where('role', 'secretary')->pluck('id')->values();
        $lecturers = User::where('role', 'lecturer')->pluck('id')->values();

        $courses = Course::with('batches')->orderBy('id')->get();
        $createdOrUpdatedBatches = 0;

        foreach ($courses as $index => $course) {
            // Assign coordinator and secretary round-robin if missing
            $updates = [];
            if (!$course->coordinator_id && $coordinators->isNotEmpty()) {
                $updates['coordinator_id'] = $coordinators[$index % $coordinators->count()];
            }
            if (!$course->secretary_id && $secretaries->isNotEmpty()) {
                $updates['secretary_id'] = $secretaries[$index % $secretaries->count()];
            }
            if (!empty($updates)) {
                $course->update($updates);
            }

            $instructorId = $lecturers->isNotEmpty()
                ? $lecturers[$index % $lecturers->count()]
                : null;

            $existingCount = $course->batches->count();

            // Give courses with no batches a current Active batch
            if ($existingCount === 0) {
                Batch::updateOrCreate(
                    [
                        'course_id' => $course->id,
                        'name' => 'Batch 01',
                    ],
                    [
                        'start_date' => '2026-09-15',
                        'registration_deadline' => '2026-09-01',
                        'max_enrollments' => min($course->max_students ?? 60, 60),
                        'subtitle' => 'Ongoing Academic Cohort',
                        'status' => 'Active',
                        'instructor_id' => $instructorId,
                        'groups' => ['Group A', 'Group B'],
                    ]
                );
                $createdOrUpdatedBatches++;
                $nextBatchNumber = 2;
            } else {
                // Find next available sequential batch number
                $maxNum = 0;
                foreach ($course->batches as $b) {
                    if (preg_match('/(\d+)/', $b->name, $m)) {
                        $maxNum = max($maxNum, (int) $m[1]);
                    }
                }
                $nextBatchNumber = max($maxNum, $existingCount) + 1;
            }

            // Ensure every course has an Upcoming 2027 intake batch if none exists yet
            $hasFutureUpcoming = $course->batches()
                ->where('status', 'Upcoming')
                ->where(function ($q) {
                    $q->whereNull('registration_deadline')
                        ->orWhere('registration_deadline', '>=', now()->toDateString());
                })
                ->exists();

            if (!$hasFutureUpcoming) {
                $batchLabel = sprintf('Batch %02d', $nextBatchNumber);
                $deadlineDay = 10 + ($index % 18); // Feb 10..Feb 27, 2027
                $startDay = 5 + ($index % 20);     // Mar 05..Mar 24, 2027

                Batch::updateOrCreate(
                    [
                        'course_id' => $course->id,
                        'name' => $batchLabel,
                    ],
                    [
                        'start_date' => sprintf('2027-03-%02d', $startDay),
                        'registration_deadline' => sprintf('2027-02-%02d', $deadlineDay),
                        'max_enrollments' => min($course->max_students ?? 80, 80),
                        'subtitle' => '2027 Academic Intake — Registration Open',
                        'status' => 'Upcoming',
                        'instructor_id' => $instructorId,
                        'groups' => ['Group A', 'Group B'],
                    ]
                );
                $createdOrUpdatedBatches++;
            }
        }

        $this->command?->info("Seeded/updated {$createdOrUpdatedBatches} mock course batches across {$courses->count()} courses.");
    }
}
