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
    private const ALLOWED_GROUP_MANAGER_ROLES = ['super_admin', 'admin', 'director', 'coordinator'];

    private function authorizeGroupManager(Request $request): void
    {
        $user = $request->user();
        if (!$user || !in_array($user->role, self::ALLOWED_GROUP_MANAGER_ROLES, true)) {
            abort(response()->json([
                'message' => 'Unauthorized. Only Course Coordinators, Directors, or Administrators can manage batch groups.'
            ], 403));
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
        $this->authorizeGroupManager($request);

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
            'max_students' => 'nullable|integer|min:1',
            'status' => 'nullable|string|in:Active,Upcoming,Close',
        ]);

        $group = DB::transaction(function () use ($courseId, $batch, $validated) {
            $group = Group::create([
                'course_id' => (int) $courseId,
                'batch_id' => $batch->id,
                'name' => trim($validated['name']),
                'max_students' => $validated['max_students'] ?? null,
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
        $this->authorizeGroupManager($request);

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
            'max_students' => 'nullable|integer|min:1',
            'status' => 'nullable|string|in:Active,Upcoming,Close',
        ]);

        $oldName = $group->name;
        $newName = trim($validated['name']);

        DB::transaction(function () use ($courseId, $batch, $group, $validated, $oldName, $newName) {
            $group->update([
                'name' => $newName,
                'max_students' => $validated['max_students'] ?? $group->max_students,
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

                DB::table('announcements')
                    ->where('course_id', $courseId)
                    ->where('batch', $batch->name)
                    ->where('group', $oldName)
                    ->update(['group' => $newName]);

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
        $this->authorizeGroupManager($request);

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
