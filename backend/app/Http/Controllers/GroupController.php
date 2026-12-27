<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Batch;
use App\Models\Course;
use App\Models\CourseApplication;
use App\Models\Group;
use App\Models\GroupExchangeRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class GroupController extends Controller
{
    private const ALLOWED_GROUP_MANAGER_ROLES = ['super_admin', 'admin', 'director', 'coordinator', 'secretary'];

    private function authorizeGroupManager(Request $request, $courseId = null): void
    {
        $user = $request->user();
        if (!$user || !in_array($user->role, self::ALLOWED_GROUP_MANAGER_ROLES, true)) {
            abort(response()->json([
                'message' => 'Unauthorized. Only Course Coordinators, Course Secretaries, Directors, or Administrators can manage batch groups.'
            ], 403));
        }

        if ($courseId !== null && in_array($user->role, ['coordinator', 'secretary'], true)) {
            $course = Course::find($courseId);
            if ($course) {
                $ownerColumn = $user->role === 'coordinator' ? 'coordinator_id' : 'secretary_id';
                if ($course->{$ownerColumn} !== null && (int) $course->{$ownerColumn} !== (int) $user->id) {
                    abort(response()->json([
                        'message' => 'Unauthorized. You are not assigned to manage groups for this course.'
                    ], 403));
                }
            }
        }
    }

    /**
     * List all groups configured for a specific course batch.
     */
    public function index(Request $request, $courseId, $batchId)
    {
        $batch = Batch::where('course_id', $courseId)->findOrFail($batchId);

        // Backfill relational `groups` rows if legacy JSON `groups` exists
        if ($batch->groupRecords()->count() === 0 && !empty($batch->groups)) {
            $batch->syncGroupsTable((array) $batch->groups);
        }

        $groups = $batch->groupRecords()->orderBy('id')->get();

        $enrollments = DB::table('user_courses')
            ->where('course_id', $courseId)
            ->where(function ($q) use ($batch) {
                $q->where('batch', $batch->name)->orWhereNull('batch');
            })
            ->select('group', 'group_id')
            ->get();

        $groups->each(function (Group $group) use ($enrollments) {
            $group->students_count = $enrollments->filter(function ($e) use ($group) {
                return (int) $e->group_id === (int) $group->id || $e->group === $group->name;
            })->count();
        });

        return response()->json($groups);
    }

    /**
     * Create a new group inside a batch.
     */
    public function store(Request $request, $courseId, $batchId)
    {
        $this->authorizeGroupManager($request, $courseId);

        $batch = Batch::where('course_id', $courseId)->findOrFail($batchId);

        if ($batch->groupRecords()->count() === 0 && !empty($batch->groups)) {
            $batch->syncGroupsTable((array) $batch->groups);
        }

        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'max:100',
                Rule::unique('groups')->where(fn ($q) => $q->where('batch_id', $batch->id)),
            ],
            'group_number' => 'nullable|string|max:50',
            'max_students' => 'nullable|integer|min:1',
            'start_date' => 'nullable|date',
            'registration_deadline' => 'nullable|date',
            'status' => 'nullable|string|in:Active,Upcoming,Close',
        ]);

        $nextGroupNumber = 'GRP-' . str_pad((string) ($batch->groupRecords()->count() + 1), 2, '0', STR_PAD_LEFT);
        $groupNumber = isset($validated['group_number']) && trim($validated['group_number']) !== ''
            ? trim($validated['group_number'])
            : $nextGroupNumber;

        $group = DB::transaction(function () use ($courseId, $batch, $validated, $groupNumber) {
            $group = Group::create([
                'course_id' => (int) $courseId,
                'batch_id' => $batch->id,
                'name' => trim($validated['name']),
                'group_number' => $groupNumber,
                'max_students' => $validated['max_students'] ?? null,
                'start_date' => $validated['start_date'] ?? $batch->start_date,
                'registration_deadline' => $validated['registration_deadline'] ?? $batch->registration_deadline,
                'status' => $validated['status'] ?? 'Active',
            ]);

            $batch->syncGroupsJsonFromTable();

            return $group;
        });

        $group->students_count = 0;

        CourseController::clearManageCourseCache((int) $courseId);

        if ($user = $request->user()) {
            ActivityLog::log(
                $user->id,
                "Created group {$group->name}",
                "Batch: {$batch->name} in course ID {$courseId}",
                'course'
            );
        }

        return response()->json($group, 201);
    }

    /**
     * Update or rename a group inside a batch and cascade its name across assignments.
     */
    public function update(Request $request, $courseId, $batchId, $groupId)
    {
        $this->authorizeGroupManager($request, $courseId);

        $batch = Batch::where('course_id', $courseId)->findOrFail($batchId);
        $group = Group::where('batch_id', $batch->id)->where('course_id', $courseId)->findOrFail($groupId);

        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'max:100',
                Rule::unique('groups')
                    ->where(fn ($q) => $q->where('batch_id', $batch->id))
                    ->ignore($group->id),
            ],
            'group_number' => 'nullable|string|max:50',
            'max_students' => 'nullable|integer|min:1',
            'start_date' => 'nullable|date',
            'registration_deadline' => 'nullable|date',
            'status' => 'nullable|string|in:Active,Upcoming,Close',
        ]);

        $oldName = $group->name;
        $newName = trim($validated['name']);

        DB::transaction(function () use ($courseId, $batch, $group, $validated, $oldName, $newName) {
            $group->update([
                'name' => $newName,
                'group_number' => array_key_exists('group_number', $validated)
                    ? ($validated['group_number'] !== null && trim($validated['group_number']) !== '' ? trim($validated['group_number']) : null)
                    : $group->group_number,
                'max_students' => array_key_exists('max_students', $validated) ? $validated['max_students'] : $group->max_students,
                'start_date' => array_key_exists('start_date', $validated) ? $validated['start_date'] : $group->start_date,
                'registration_deadline' => array_key_exists('registration_deadline', $validated) ? $validated['registration_deadline'] : $group->registration_deadline,
                'status' => $validated['status'] ?? $group->status,
            ]);

            if ($oldName !== $newName) {
                DB::table('user_courses')
                    ->where('course_id', $courseId)
                    ->where('batch', $batch->name)
                    ->where(function ($q) use ($group, $oldName) {
                        $q->where('group_id', $group->id)->orWhere('group', $oldName);
                    })
                    ->update(['group' => $newName, 'group_id' => $group->id]);

                CourseApplication::where('course_id', $courseId)
                    ->where('batch_id', $batch->id)
                    ->where(function ($q) use ($group, $oldName) {
                        $q->where('group_id', $group->id)->orWhere('group', $oldName);
                    })
                    ->update(['group' => $newName, 'group_id' => $group->id]);

                \App\Models\Announcement::where('course_id', $courseId)
                    ->where('batch', $batch->name)
                    ->where(function ($q) use ($oldName) {
                        $q->where('group', $oldName)
                            ->orWhereJsonContains('groups', $oldName);
                    })
                    ->get()
                    ->each(function ($ann) use ($oldName, $newName) {
                        $groupsArr = is_array($ann->groups) ? $ann->groups : ($ann->group ? [$ann->group] : []);
                        $updatedGroups = array_values(array_unique(array_map(
                            fn ($g) => $g === $oldName ? $newName : $g,
                            $groupsArr
                        )));
                        $ann->update([
                            'groups' => !empty($updatedGroups) ? $updatedGroups : null,
                            'group' => !empty($updatedGroups) ? implode(', ', $updatedGroups) : null,
                        ]);
                    });

                GroupExchangeRequest::where('course_id', $courseId)
                    ->where('batch_id', $batch->id)
                    ->where('current_group', $oldName)
                    ->update(['current_group' => $newName]);

                GroupExchangeRequest::where('course_id', $courseId)
                    ->where('batch_id', $batch->id)
                    ->where('requested_group', $oldName)
                    ->update(['requested_group' => $newName]);
            }

            $batch->syncGroupsJsonFromTable();
        });

        CourseController::clearManageCourseCache((int) $courseId);

        if ($user = $request->user()) {
            ActivityLog::log(
                $user->id,
                "Updated group {$newName}",
                "Batch: {$batch->name} in course ID {$courseId}",
                'course'
            );
        }

        return response()->json($group->fresh());
    }

    /**
     * Delete a group and unassign any students currently placed in it.
     */
    public function destroy(Request $request, $courseId, $batchId, $groupId)
    {
        $this->authorizeGroupManager($request, $courseId);

        $batch = Batch::where('course_id', $courseId)->findOrFail($batchId);
        $group = Group::where('batch_id', $batch->id)->where('course_id', $courseId)->findOrFail($groupId);
        $groupName = $group->name;

        DB::transaction(function () use ($courseId, $batch, $group, $groupName) {
            DB::table('user_courses')
                ->where('course_id', $courseId)
                ->where(function ($q) use ($group, $groupName, $batch) {
                    $q->where('group_id', $group->id)
                        ->orWhere(function ($q2) use ($groupName, $batch) {
                            $q2->where('batch', $batch->name)->where('group', $groupName);
                        });
                })
                ->update(['group' => null, 'group_id' => null]);

            CourseApplication::where('course_id', $courseId)
                ->where('batch_id', $batch->id)
                ->where(function ($q) use ($group, $groupName) {
                    $q->where('group_id', $group->id)->orWhere('group', $groupName);
                })
                ->update(['group' => null, 'group_id' => null]);

            $group->delete();

            $batch->syncGroupsJsonFromTable();
        });

        CourseController::clearManageCourseCache((int) $courseId);

        if ($user = $request->user()) {
            ActivityLog::log(
                $user->id,
                "Deleted group {$groupName}",
                "Batch: {$batch->name} in course ID {$courseId}",
                'course'
            );
        }

        return response()->json(['message' => 'Group deleted successfully.']);
    }
}
