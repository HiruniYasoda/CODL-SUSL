<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Course;
use App\Models\Batch;
use App\Models\ActivityLog;
use App\Http\Controllers\CourseController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

class UserController extends Controller
{
    public function index(Request $request)
    {
        $query = User::query();
        if ($request->has('role')) {
            $query->where('role', $request->role);
        }

        if ($request->boolean('with_courses', false) || $request->input('role') === 'student') {
            $query->with('courses:id,title,code');
        }

        // Select only basic columns to optimize list response payload
        $query->select([
            'id',
            'student_number',
            'full_name',
            'display_name',
            'email',
            'role',
            'status',
            'phone',
            'avatar',
            'nic',
            'created_at',
            'updated_at',
            'last_login'
        ]);

        $query->orderBy('created_at', 'desc');

        if ($request->has('page')) {
            return response()->json($query->paginate(15));
        }

        return response()->json($query->get());
    }

    public function show($id)
    {
        $user = User::with('courses:id,title,code')->findOrFail($id);
        return response()->json($user);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'student_number' => 'required|string|unique:users',
            'full_name' => 'required|string',
            'email' => 'required|email|unique:users',
            'nic' => 'required|string|unique:users',
            'role' => 'required|string',
            'status' => 'required|string',
            'phone' => 'nullable|string',
            'password' => 'required|string|min:6',
        ]);

        $user = User::create($validated);
        return response()->json($user, 201);
    }

    public function update(Request $request, $id)
    {
        $user = User::findOrFail($id);
        $validated = $request->validate([
            'student_number' => 'required|string|unique:users,student_number,' . $id,
            'full_name' => 'required|string',
            'email' => 'required|email|unique:users,email,' . $id,
            'nic' => 'required|string|unique:users,nic,' . $id,
            'role' => 'required|string',
            'status' => 'required|string',
            'phone' => 'nullable|string',
            'dob' => 'nullable|date',
            'sex' => 'nullable|string',
            'civil_status' => 'nullable|string',
            'address' => 'nullable|string',
            'whatsapp' => 'nullable|string',
            'ol_year' => 'nullable|string',
            'ol_index' => 'nullable|string',
            'ol_subjects' => 'nullable|array',
            'al_year' => 'nullable|string',
            'al_index' => 'nullable|string',
            'al_subjects' => 'nullable|array',
            'other_qualifications' => 'nullable|string',
            'display_name' => 'nullable|string',
        ]);

        if ($request->filled('password')) {
            $validated['password'] = $request->password;
        }

        $user->update($validated);
        return response()->json($user);
    }

    public function destroy(Request $request, $id)
    {
        $user = User::findOrFail($id);
        $authUser = $request->user();

        if ($user->role === 'super_admin') {
            return response()->json(['message' => 'Super Administrators cannot be deleted.'], 403);
        }

        if ($authUser && (int) $user->id === (int) $authUser->id) {
            return response()->json(['message' => 'You cannot delete your own account.'], 422);
        }

        \Illuminate\Support\Facades\DB::transaction(function () use ($user) {
            $this->deleteUserWithRelations($user);
        });

        return response()->json(['message' => 'User deleted successfully']);
    }

    public function bulkDestroy(Request $request)
    {
        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|exists:users,id',
        ]);

        $authUser = $request->user();
        $requestedIds = array_values(array_unique(array_map('intval', $validated['ids'])));
        $users = User::whereIn('id', $requestedIds)->get();

        $deletable = $users->filter(function (User $user) use ($authUser) {
            if ($user->role === 'super_admin') {
                return false;
            }
            if ($authUser && (int) $user->id === (int) $authUser->id) {
                return false;
            }
            return true;
        })->values();

        if ($deletable->isEmpty()) {
            return response()->json([
                'message' => 'None of the selected accounts can be deleted (Super Administrators and your own account are protected).',
            ], 422);
        }

        \Illuminate\Support\Facades\DB::transaction(function () use ($deletable) {
            foreach ($deletable as $user) {
                $this->deleteUserWithRelations($user);
            }
        });

        $deletedIds = $deletable->pluck('id')->map(fn ($id) => (int) $id)->all();
        $skippedCount = count($requestedIds) - count($deletedIds);

        return response()->json([
            'message' => count($deletedIds) . ' user(s) deleted successfully.',
            'deleted_ids' => $deletedIds,
            'skipped_count' => $skippedCount,
        ]);
    }

    private function deleteUserWithRelations(User $user): void
    {
        // Detach user courses
        $user->courses()->detach();

        // Delete associated application records
        \App\Models\CourseApplication::where('user_id', $user->id)
            ->orWhere('applicant_email', $user->email)
            ->delete();

        // Delete exam, letter, postponement, and reattempt requests
        \App\Models\ExamApplication::where('user_id', $user->id)->delete();
        \App\Models\LetterRequest::where('user_id', $user->id)->delete();
        \App\Models\PostponementRequest::where('user_id', $user->id)->delete();
        \App\Models\ReattemptRequest::where('user_id', $user->id)->delete();

        // Delete student grades and activity logs
        \App\Models\StudentGrade::where('user_id', $user->id)->delete();
        \App\Models\ActivityLog::where('user_id', $user->id)->delete();

        // Delete student interests and surveys
        \App\Models\StudentInterest::where('email', $user->email)->delete();
        \Illuminate\Support\Facades\DB::table('student_surveys')
            ->where('email', $user->email)
            ->delete();

        // Delete the user record
        $user->delete();
    }

    public function getStudentCourses(Request $request)
    {
        $user = $request->user();
        $courses = $user->courses()->with('batches:id,course_id,name,groups')->get();

        $pendingRequests = \App\Models\GroupExchangeRequest::where('user_id', $user->id)
            ->where('status', 'pending')
            ->get()
            ->keyBy('course_id');

        $courses->each(function ($course) use ($pendingRequests) {
            $course->pending_group_request = $pendingRequests->get($course->id);
        });

        return response()->json($courses);
    }

    public function exchangeStudentGroup(Request $request, $courseId)
    {
        $user = $request->user();

        $validated = $request->validate([
            'target_group' => 'required|string|max:100',
            'reason' => 'nullable|string|max:500',
        ]);

        $enrollment = \Illuminate\Support\Facades\DB::table('user_courses')
            ->where('user_id', $user->id)
            ->where('course_id', $courseId)
            ->first();

        if (!$enrollment) {
            return response()->json(['message' => 'You are not enrolled in this course.'], 404);
        }

        $course = Course::findOrFail($courseId);
        $batchName = $enrollment->batch;

        // Verify target group exists in batch groups if batch is configured
        $batch = null;
        if ($batchName) {
            $batch = Batch::where('course_id', $courseId)
                ->where('name', $batchName)
                ->first();
        }

        $targetGroup = trim($validated['target_group']);

        if ($enrollment->group && strcasecmp(trim((string) $enrollment->group), $targetGroup) === 0) {
            return response()->json(['message' => "You are already assigned to {$targetGroup}."], 422);
        }

        if ($batch && !empty($batch->groups)) {
            $allowedGroups = is_array($batch->groups) ? $batch->groups : json_decode($batch->groups, true);
            if (!in_array($targetGroup, (array)$allowedGroups)) {
                return response()->json(['message' => "Group '{$targetGroup}' does not exist for {$batchName}."], 422);
            }
        }

        if ($batch) {
            $targetGroupRecord = \App\Models\Group::where('batch_id', $batch->id)->where('name', $targetGroup)->first();
            if ($targetGroupRecord && strcasecmp((string) $targetGroupRecord->status, 'Close') === 0) {
                return response()->json(['message' => "Cannot request exchange to {$targetGroup}: this group is currently closed."], 422);
            }
        }

        $exchangeRequest = \App\Models\GroupExchangeRequest::updateOrCreate(
            [
                'user_id' => $user->id,
                'course_id' => $courseId,
                'status' => 'pending',
            ],
            [
                'batch_id' => $batch ? $batch->id : null,
                'batch_name' => $batchName,
                'current_group' => $enrollment->group,
                'requested_group' => $targetGroup,
                'reason' => $validated['reason'] ?? null,
            ]
        );

        ActivityLog::log(
            $user->id,
            "Submitted group exchange request",
            "Student {$user->full_name} (" . ($user->student_number ?: $user->id) . ") requested group exchange from " . ($enrollment->group ?: 'Unassigned') . " to {$targetGroup} in {$course->title} ({$batchName}). Reason: " . ($validated['reason'] ?? 'None provided'),
            'user'
        );

        return response()->json([
            'message' => "Group exchange request submitted successfully! Awaiting staff approval.",
            'pending_request' => $exchangeRequest,
            'current_group' => $enrollment->group,
            'batch' => $batchName
        ]);
    }

    public function getCourseMaterials(Request $request, $courseId)
    {
        $user = $request->user();
        
        $enrollment = \Illuminate\Support\Facades\DB::table('user_courses')
            ->where('user_id', $user->id)
            ->where('course_id', $courseId)
            ->first();
            
        if (!$enrollment || !$enrollment->batch) {
            return response()->json([], 200);
        }
        
        $batch = \App\Models\Batch::where('course_id', $courseId)
            ->where('name', $enrollment->batch)
            ->first();
            
        if (!$batch) {
            return response()->json([], 200);
        }
        
        return response()->json($batch->materials ?: [], 200);
    }

    public function getStudentApplications(Request $request)
    {
        $user = $request->user();
        return response()->json(\App\Models\CourseApplication::where('applicant_email', $user->email)->get());
    }

    public function updateProfile(Request $request)
    {
        $user = $request->user();
        
        $validated = $request->validate([
            'full_name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email,' . $user->id,
            'display_name' => 'nullable|string|max:255',
            'phone' => 'nullable|string|max:20',
            'dob' => 'nullable|date',
            'sex' => 'nullable|string|max:20',
            'civil_status' => 'nullable|string|max:30',
            'address' => 'nullable|string',
            'district' => 'nullable|string|max:100',
            'employment_title' => 'nullable|string|max:255',
            'official_address' => 'nullable|string',
            'ol_subjects' => 'nullable|array',
            'al_subjects' => 'nullable|array',
            'whatsapp' => 'nullable|string|max:20',
            'home_phone' => 'nullable|string|max:20',
            'guardian_phone' => 'nullable|string|max:20',
            'avatar' => 'nullable|string',
        ]);

        if ($user->role === 'student') {
            $validated['full_name'] = $user->full_name;
            $validated['dob'] = $user->dob ? $user->dob->format('Y-m-d') : null;
            $validated['sex'] = $user->sex;
            $validated['civil_status'] = $user->civil_status;
            $validated['address'] = $user->address;
            $validated['district'] = $user->district;
            $validated['ol_subjects'] = $user->ol_subjects;
            $validated['al_subjects'] = $user->al_subjects;
            $validated['home_phone'] = $user->home_phone;
            $validated['guardian_phone'] = $user->guardian_phone;
        }

        $user->update($validated);

        return response()->json([
            'message' => 'Profile updated successfully',
            'user' => $user
        ]);
    }

    public function uploadAvatar(Request $request)
    {
        $request->validate([
            'avatar' => 'required|image|mimes:jpeg,png,jpg,gif,webp|max:2048',
        ]);

        $user = $request->user();


        if ($user->avatar) {
            $oldFilename = basename($user->avatar);
            if (Storage::disk('public')->exists('avatars/' . $oldFilename)) {
                Storage::disk('public')->delete('avatars/' . $oldFilename);
            }
        }

        $file = $request->file('avatar');
        $filename = 'avatar_' . $user->id . '_' . time() . '.' . $file->getClientOriginalExtension();
        $path = $file->storeAs('avatars', $filename, 'public');

        $url = asset('storage/' . $path);
        $user->avatar = $url;
        $user->save();

        return response()->json([
            'message' => 'Avatar uploaded successfully',
            'avatar_url' => $url,
            'user' => $user
        ]);
    }

    public function changePassword(Request $request)
    {
        $request->validate([
            'current_password' => 'required|string',
            'password' => 'required|string|min:8|confirmed',
        ]);

        $user = $request->user();

        if (!Hash::check($request->current_password, $user->password)) {
            return response()->json([
                'message' => 'Current password is incorrect.',
                'errors' => ['current_password' => ['Current password is incorrect.']]
            ], 422);
        }

        $user->password = Hash::make($request->password);
        $user->save();

        return response()->json([
            'message' => 'Password changed successfully.'
        ]);
    }

    public function getStudentExaminationsData(Request $request, $courseId)
    {
        $user = $request->user();
        $userId = $user ? $user->id : 'guest';
        
        $version = \Illuminate\Support\Facades\Cache::get("manage_course_version_{$courseId}", 1);
        $cacheKey = "student_exams_data_{$courseId}_{$userId}_v{$version}";
        
        $data = \Illuminate\Support\Facades\Cache::remember($cacheKey, 120, function () use ($request, $courseId, $user) {
            $enrollment = \Illuminate\Support\Facades\DB::table('user_courses')
                ->where('user_id', $user->id)
                ->where('course_id', $courseId)
                ->first();
                
            $studentBatch = ($enrollment && $enrollment->batch) ? $enrollment->batch : 'Batch 01';
            
            $exams = \App\Models\Exam::where('course_id', $courseId)->latest()->get();
            
            $myApplications = \App\Models\ExamApplication::where('user_id', $user->id)
                ->where('course_id', $courseId)
                ->with('user')
                ->latest()
                ->get();
                
            $postponements = \App\Models\PostponementRequest::where('user_id', $user->id)
                ->where('course_id', $courseId)
                ->with(['user', 'assignedExam'])
                ->latest()
                ->get();
                
            $reattempts = \App\Models\ReattemptRequest::where('user_id', $user->id)
                ->where('course_id', $courseId)
                ->with(['user', 'subject', 'assignedExam'])
                ->latest()
                ->get();
                
            return [
                'student_batch' => $studentBatch,
                'exams' => $exams,
                'my_applications' => $myApplications,
                'postponement_requests' => $postponements,
                'reattempt_requests' => $reattempts,
            ];
        });
        
        return response()->json($data);
    }

    public function resetPassword($id)
    {
        $user = User::findOrFail($id);

        if (empty($user->nic)) {
            return response()->json(['message' => 'User does not have an associated NIC number.'], 422);
        }

        $user->password = $user->nic; 
        $user->save();

        return response()->json(['message' => 'Password reset successfully.']);
    }

    public function searchStudents(Request $request)
    {
        $q = $request->query('q');
        if (empty($q)) {
            return response()->json([]);
        }

        $students = User::where(function($query) use ($q) {
                $query->where('full_name', 'like', "%{$q}%")
                      ->orWhere('student_number', 'like', "%{$q}%")
                      ->orWhere('email', 'like', "%{$q}%")
                      ->orWhere('nic', 'like', "%{$q}%");
            })
            ->where('role', 'student')
            ->with('courses')
            ->take(20)
            ->get();

        return response()->json($students);
    }

    public function getStudentTrackingDetails(Request $request, $id)
    {
        $user = User::with('courses')->findOrFail($id);

        $examApplications = \App\Models\ExamApplication::where('user_id', $user->id)
            ->with(['course', 'user:id,full_name,student_number'])
            ->get();

        $letterRequests = \App\Models\LetterRequest::where('user_id', $user->id)
            ->with(['course', 'user:id,full_name,student_number'])
            ->get();

        $reattemptRequests = \App\Models\ReattemptRequest::where('user_id', $user->id)
            ->with(['course', 'user:id,full_name,student_number', 'subject'])
            ->get();

        $postponementRequests = \App\Models\PostponementRequest::where('user_id', $user->id)
            ->with(['course', 'user:id,full_name,student_number', 'assignedExam'])
            ->get();

        $examResults = \App\Models\ExamResult::whereHas('grades', function ($query) use ($user) {
                $query->where('user_id', $user->id);
            })
            ->with(['course', 'subject', 'lecturer', 'grades' => function ($query) use ($user) {
                $query->where('user_id', $user->id)->with('user:id,full_name,student_number');
            }])
            ->get();

        $courses = \App\Models\Course::whereIn('id', $user->courses->pluck('id'))
            ->with(['secretary', 'coordinator', 'semesters.subjects', 'subjects'])
            ->get();

        return response()->json([
            'examApplications' => $examApplications,
            'letterRequests' => $letterRequests,
            'reattemptRequests' => $reattemptRequests,
            'postponementRequests' => $postponementRequests,
            'examResults' => $examResults,
            'courses' => $courses,
        ]);
    }

    public function getStudentDashboardOverview(Request $request)
    {
        $user = $request->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthorized'], 401);
        }

        $courses = $user->courses()->withPivot('batch')->get();

        $pendingApplications = \App\Models\CourseApplication::where('applicant_email', $user->email)
            ->where('status', 'pending')
            ->with(['course', 'batch'])
            ->get();

        $notificationsData = [];
        foreach ($courses as $course) {
            $materials = [];
            $batchName = $course->pivot->batch;
                
            if ($batchName) {
                $batch = \App\Models\Batch::where('course_id', $course->id)
                    ->where('name', $batchName)
                    ->first();
                if ($batch) {
                    $materials = $batch->materials ?: [];
                }
            }

            $studentBatch = $batchName ?: 'Batch 01';
            
            $version = \Illuminate\Support\Facades\Cache::get("manage_course_version_{$course->id}", 1);
            $cacheKey = "student_exams_data_{$course->id}_{$user->id}_v{$version}";
            
            $examData = \Illuminate\Support\Facades\Cache::remember($cacheKey, 120, function () use ($course, $user, $studentBatch) {
                $exams = \App\Models\Exam::where('course_id', $course->id)->latest()->get();
                $myApplications = \App\Models\ExamApplication::where('user_id', $user->id)
                    ->where('course_id', $course->id)
                    ->with('user')
                    ->latest()
                    ->get();
                $postponements = \App\Models\PostponementRequest::where('user_id', $user->id)
                    ->where('course_id', $course->id)
                    ->with(['user', 'assignedExam'])
                    ->latest()
                    ->get();
                $reattempts = \App\Models\ReattemptRequest::where('user_id', $user->id)
                    ->where('course_id', $course->id)
                    ->with(['user', 'subject', 'assignedExam'])
                    ->latest()
                    ->get();

                return [
                    'student_batch' => $studentBatch,
                    'exams' => $exams,
                    'my_applications' => $myApplications,
                    'postponement_requests' => $postponements,
                    'reattempt_requests' => $reattempts,
                ];
            });

            $notificationsData[$course->id] = [
                'materials' => $materials,
                'examData' => $examData
            ];
        }

        return response()->json([
            'courses' => $courses,
            'pendingApplications' => $pendingApplications,
            'notificationsData' => $notificationsData,
        ]);
    }
}
