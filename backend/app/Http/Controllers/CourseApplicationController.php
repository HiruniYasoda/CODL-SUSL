<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use App\Models\CourseApplication;
use App\Models\Course;
use App\Models\Batch;
use App\Models\Group;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class CourseApplicationController extends Controller
{
     
    public function index(Request $request)
    {
        $user = $request->user();

        $query = CourseApplication::with([
            'course:id,title,code',
            'batch:id,name,course_id,groups',
            'user:id,full_name,display_name,email,student_number',
            'secretaryApprover:id,full_name',
            'coordinatorApprover:id,full_name',
            'directorApprover:id,full_name',
        ]);


        if ($user && $user->role === 'secretary') {
            $courseIds = Course::where('secretary_id', $user->id)->pluck('id');
            $query->whereIn('course_id', $courseIds);
        } elseif ($user && $user->role === 'coordinator') {
            $courseIds = Course::where('coordinator_id', $user->id)->pluck('id');
            $query->whereIn('course_id', $courseIds)->where('approval_level', '>=', 1);
        } elseif ($user && $user->role === 'director') {
            $query->where('approval_level', '>=', 2);
        }

        if ($request->has('course_id')) {
            $query->where('course_id', $request->course_id);
        }
        if ($request->has('batch_id')) {
            $query->where('batch_id', $request->batch_id);
        }
        if ($request->has('status')) {
            $query->where('status', $request->status);
        }

        $query->orderBy('created_at', 'desc');

        if ($request->has('page')) {
            return response()->json($query->paginate(15));
        }

        return response()->json($query->get());
    }

     
    public function myApplications(Request $request)
    {
        $user = $request->user();
        $apps = CourseApplication::with(['course', 'batch'])
            ->where(function ($query) use ($user) {
                $query->where('user_id', $user->id)
                      ->orWhere('applicant_email', $user->email);
            })
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json($apps);
    }

     
    public function show($id)
    {
        $application = CourseApplication::with(['course', 'batch', 'user',
            'secretaryApprover', 'coordinatorApprover', 'directorApprover'])
            ->findOrFail($id);

        return response()->json($application);
    }

     
    public function store(Request $request)
    {
        $validated = $request->validate([
            'applicant_name' => 'required|string|max:255',
            'display_name' => 'required|string|max:255',
            'applicant_email' => 'required|email|max:255',
            'applicant_nic' => 'required|string|max:20',
            'course_id' => 'required|exists:courses,id',
            'batch_id' => 'nullable|exists:batches,id',
            'phone' => 'nullable|string|max:20',
            'whatsapp' => 'nullable|string|max:20',
            'home_phone' => 'nullable|string|max:20',
            'guardian_phone' => 'nullable|string|max:20',
            'district' => 'nullable|string|max:100',
            'dob' => 'nullable|date',
            'sex' => 'nullable|string|max:10',
            'civil_status' => 'nullable|string|max:20',
            'address' => 'nullable|string',
            'employment_title' => 'nullable|string|max:255',
            'official_address' => 'nullable|string',
            'ol_subjects' => 'nullable|array',
            'ol_year' => 'nullable|string|max:10',
            'ol_index' => 'nullable|string|max:30',
            'al_subjects' => 'nullable|array',
            'al_year' => 'nullable|string|max:10',
            'al_index' => 'nullable|string|max:30',
            'other_qualifications' => 'nullable|string',
        ]);

        $validated['applicant_nic'] = strtoupper(trim($validated['applicant_nic']));
        $user = $request->user('sanctum') ?? $request->user();
        $userId = $user ? $user->id : null;


        $existingUser = User::whereRaw('LOWER(nic) = ?', [strtolower($validated['applicant_nic'])])
            ->where('role', 'student')
            ->when($userId, function ($q) use ($userId) {
                return $q->where('id', '!=', $userId);
            })
            ->first();

        if ($existingUser) {
            return response()->json([
                'message' => 'This NIC number is already associated with an existing student account.',
                'field' => 'applicant_nic'
            ], 422);
        }

        if (!$userId) {
            $existingEmailUser = User::where('email', $validated['applicant_email'])
                ->where('role', '!=', 'applicant')
                ->first();

            if ($existingEmailUser) {
                return response()->json([
                    'message' => 'This email address is already associated with an existing account. Please log in to apply.',
                    'field' => 'applicant_email'
                ], 422);
            }
        }


        $existingApp = CourseApplication::whereRaw('LOWER(applicant_nic) = ?', [strtolower($validated['applicant_nic'])])
            ->whereIn('status', ['pending', 'approved'])
            ->when($userId, function ($q) use ($userId) {
                return $q->where('user_id', '!=', $userId);
            })
            ->first();

        if ($existingApp) {
            return response()->json([
                'message' => 'An application with this NIC number already exists.',
                'field' => 'applicant_nic'
            ], 422);
        }


        if ($userId) {
            $existingUserApp = CourseApplication::where('user_id', $userId)
                ->where('course_id', $validated['course_id'])
                ->whereIn('status', ['pending', 'approved'])
                ->first();

            if ($existingUserApp) {
                return response()->json([
                    'message' => 'You already have a pending or approved application for this course.'
                ], 422);
            }
        }

        $isNewApplicant = true;
        if ($user && $user->role === 'student') {
            $isNewApplicant = false;
        }

        $application = CourseApplication::create([
            ...$validated,
            'user_id' => $userId,
            'status' => 'pending',
            'approval_level' => 0,
            'is_new_applicant' => $isNewApplicant,
        ]);

        \App\Http\Controllers\CourseController::clearManageCourseCache($validated['course_id']);

        return response()->json(
            $application->load(['course', 'batch']),
            201
        );
    }

     
    public function checkNic(Request $request)
    {
        $request->validate(['nic' => 'required|string|max:20']);
        $nic = strtolower(trim($request->nic));

        $existsInUsers = User::whereRaw('LOWER(nic) = ?', [$nic])
            ->where('role', 'student')
            ->exists();

        $existsInApps = CourseApplication::whereRaw('LOWER(applicant_nic) = ?', [$nic])
            ->whereIn('status', ['pending', 'approved'])
            ->exists();

        return response()->json([
            'exists' => $existsInUsers || $existsInApps,
            'message' => ($existsInUsers || $existsInApps)
                ? 'This NIC is already in use.'
                : 'NIC is available.'
        ]);
    }

    /**
     * Publicly look up course application status by NIC number.
     */
    public function trackByNic(Request $request)
    {
        $request->validate([
            'nic' => 'required|string|max:20',
        ]);

        $nic = strtolower(trim($request->input('nic')));

        $applications = CourseApplication::with(['course', 'batch'])
            ->whereRaw('LOWER(applicant_nic) = ?', [$nic])
            ->orderBy('created_at', 'desc')
            ->get();

        if ($applications->isEmpty()) {
            return response()->json([
                'message' => 'No application found for the provided NIC number.'
            ], 404);
        }

        return response()->json([
            'application' => $applications->first(),
            'applications' => $applications,
        ]);
    }

     
    public function approve(Request $request, $id)
    {
        $result = DB::transaction(function () use ($request, $id) {
            $application = CourseApplication::with(['course', 'batch'])
                ->lockForUpdate()
                ->findOrFail($id);
            
            if ($application->status !== 'pending') {
                return response()->json(['message' => 'This application is already ' . $application->status . ' and cannot be modified.'], 422);
            }

            $user = $request->user();
            $comment = $request->input('comment', '');
            $documentsVerified = $request->input('documents_verified');

            if ($user && $user->role === 'super_admin') {
                return response()->json(['message' => 'Super Admin can only view applications and cannot perform approvals.'], 403);
            }

            $currentLevel = $application->approval_level;
            $nextLevel = $currentLevel + 1;

            if ($nextLevel > 3) {
                return response()->json(['message' => 'Application is already fully approved.'], 400);
            }


            if ($documentsVerified) {
                $application->documents_verified = $documentsVerified;
            }


            switch ($nextLevel) {
                case 1:
                    if ($user->role !== 'secretary') {
                        return response()->json(['message' => 'Only a Course Secretary can perform Stage 1 approval.'], 403);
                    }
                    $application->approved_by_secretary = $user->id;
                    $application->secretary_comment = $comment;
                    $application->secretary_approved_at = now();
                    $application->approval_level = 1;
                    $application->status = 'pending'; 
                    break;
                case 2:
                    if ($user->role !== 'coordinator') {
                        return response()->json(['message' => 'Only a Course Coordinator can perform Stage 2 approval.'], 403);
                    }
                    $application->approved_by_coordinator = $user->id;
                    $application->coordinator_comment = $comment;
                    $application->coordinator_approved_at = now();
                    if ($request->has('group')) {
                        $assignedGroup = $request->input('group') ? trim((string) $request->input('group')) : null;
                        $targetGroupRecord = ($assignedGroup && $application->batch_id)
                            ? Group::where('batch_id', $application->batch_id)->where('name', $assignedGroup)->lockForUpdate()->first()
                            : null;
                        if ($targetGroupRecord) {
                            $targetGroupRecord->ensureCapacityForAdditional(1, $application->user_id ? (int) $application->user_id : null);
                        }
                        $application->group = $assignedGroup;
                        $application->group_id = $targetGroupRecord ? $targetGroupRecord->id : null;
                    }
                    $application->approval_level = 2;
                    $application->status = 'pending';
                    break;
                case 3:
                    if ($user->role !== 'director') {
                        return response()->json(['message' => 'Only the Director can perform Stage 3 approval.'], 403);
                    }
                    $application->approved_by_director = $user->id;
                    $application->director_comment = $comment;
                    $application->director_approved_at = now();
                    if ($request->has('group') && $request->input('group') !== null && $request->input('group') !== '') {
                        $assignedGroup = trim((string) $request->input('group'));
                        $targetGroupRecord = $application->batch_id
                            ? Group::where('batch_id', $application->batch_id)->where('name', $assignedGroup)->lockForUpdate()->first()
                            : null;
                        $application->group = $assignedGroup;
                        $application->group_id = $targetGroupRecord ? $targetGroupRecord->id : null;
                    }
                    $application->approval_level = 3;
                    $application->status = 'approved';

                    $newUser = null;
                    if ($application->is_new_applicant) {

                        $studentNumber = $this->generateStudentNumber($application);
                        $application->generated_student_number = $studentNumber;


                        $existingUser = User::where('email', $application->applicant_email)->first();
                        if ($existingUser) {
                            $existingUser->update([
                                'student_number' => $studentNumber,
                                'full_name' => $application->applicant_name,
                                'display_name' => $application->display_name,

                                'password' => $application->applicant_nic,
                                'nic' => $application->applicant_nic,
                                'role' => 'student',
                                'status' => 'active',
                                'phone' => $application->phone,
                                'whatsapp' => $application->whatsapp,
                                'home_phone' => $application->home_phone,
                                'guardian_phone' => $application->guardian_phone,
                                'dob' => $application->dob,
                                'sex' => $application->sex,
                                'civil_status' => $application->civil_status,
                                'address' => $application->address,
                                'district' => $application->district,
                                'employment_title' => $application->employment_title,
                                'official_address' => $application->official_address,
                                'ol_subjects' => $application->ol_subjects,
                                'ol_year' => $application->ol_year,
                                'ol_index' => $application->ol_index,
                                'al_subjects' => $application->al_subjects,
                                'al_year' => $application->al_year,
                                'al_index' => $application->al_index,
                            ]);
                            $newUser = $existingUser;
                        } else {

                            $newUser = User::create([
                                'student_number' => $studentNumber,
                                'full_name' => $application->applicant_name,
                                'display_name' => $application->display_name,
                                'email' => $application->applicant_email,
                                'password' => $application->applicant_nic, 
                                'nic' => $application->applicant_nic,
                                'role' => 'student',
                                'status' => 'active',
                                'phone' => $application->phone,
                                'whatsapp' => $application->whatsapp,
                                'home_phone' => $application->home_phone,
                                'guardian_phone' => $application->guardian_phone,
                                'dob' => $application->dob,
                                'sex' => $application->sex,
                                'civil_status' => $application->civil_status,
                                'address' => $application->address,
                                'district' => $application->district,
                                'employment_title' => $application->employment_title,
                                'official_address' => $application->official_address,
                                'ol_subjects' => $application->ol_subjects,
                                'ol_year' => $application->ol_year,
                                'ol_index' => $application->ol_index,
                                'al_subjects' => $application->al_subjects,
                                'al_year' => $application->al_year,
                                'al_index' => $application->al_index,
                            ]);
                        }
                    } else {

                        $newUser = User::find($application->user_id);
                        if (!$newUser) {
                            $newUser = User::where('email', $application->applicant_email)->first();
                        }
                        if ($newUser) {
                            $application->generated_student_number = $newUser->student_number;
                        }
                    }

                    if ($newUser) {
                        $batchName = $application->batch ? $application->batch->name : null;
                        $targetGroupRecord = null;
                        if ($application->batch_id && $application->group) {
                            $targetGroupRecord = Group::where('batch_id', $application->batch_id)
                                ->where('name', $application->group)
                                ->lockForUpdate()
                                ->first();
                            if ($targetGroupRecord) {
                                $targetGroupRecord->ensureCapacityForAdditional(1, (int) $newUser->id);
                            }
                        }
                        $groupId = $targetGroupRecord ? $targetGroupRecord->id : $application->group_id;
                        $newUser->courses()->syncWithoutDetaching([
                            $application->course_id => [
                                'batch' => $batchName,
                                'group' => $application->group ?? null,
                                'group_id' => $groupId,
                            ]
                        ]);
                        $application->group_id = $groupId;
                        $application->user_id = $newUser->id;
                    }
                    break;
            }

            $application->save();

            // Return data needed for post-transaction side-effects
            return [
                'response' => $application->load(['course', 'batch', 'user', 'secretaryApprover', 'coordinatorApprover', 'directorApprover']),
                'course_id' => $application->course_id,
                'user_id' => $user->id,
                'next_level' => $nextLevel,
                'applicant_name' => $application->applicant_name,
                'app_id' => $application->id,
                'course_code' => $application->course ? $application->course->code : 'N/A',
            ];
        });

        // If the transaction returned a JSON response (error), return it directly
        if ($result instanceof \Illuminate\Http\JsonResponse) {
            return $result;
        }

        // ── Side-effects OUTSIDE the transaction (no lock held) ──
        \App\Http\Controllers\CourseController::clearManageCourseCache($result['course_id']);

        $targetDesc = "Application #{$result['app_id']} ({$result['applicant_name']}) for course {$result['course_code']}";
        \App\Models\ActivityLog::log(
            $result['user_id'],
            "Approved Stage {$result['next_level']} of Course Application",
            $targetDesc,
            'approval'
        );

        return response()->json($result['response']);
    }

     
    public function reject(Request $request, $id)
    {
        $result = DB::transaction(function () use ($request, $id) {
            $application = CourseApplication::lockForUpdate()->findOrFail($id);
            
            if ($application->status !== 'pending') {
                return response()->json(['message' => 'This application is already ' . $application->status . ' and cannot be modified.'], 422);
            }

            $user = $request->user();
            $comment = $request->input('comment', '');

            if ($user && $user->role === 'super_admin') {
                return response()->json(['message' => 'Super Admin can only view applications and cannot perform rejections.'], 403);
            }

            $nextLevel = $application->approval_level + 1;
            switch ($nextLevel) {
                case 1:
                    if ($user->role !== 'secretary') {
                        return response()->json(['message' => 'Only a Course Secretary can perform Stage 1 rejection.'], 403);
                    }
                    $application->approved_by_secretary = $user->id;
                    $application->secretary_comment = $comment;
                    $application->secretary_approved_at = now();
                    break;
                case 2:
                    if ($user->role !== 'coordinator') {
                        return response()->json(['message' => 'Only a Course Coordinator can perform Stage 2 rejection.'], 403);
                    }
                    $application->approved_by_coordinator = $user->id;
                    $application->coordinator_comment = $comment;
                    $application->coordinator_approved_at = now();
                    break;
                case 3:
                    if ($user->role !== 'director') {
                        return response()->json(['message' => 'Only the Director can perform Stage 3 rejection.'], 403);
                    }
                    $application->approved_by_director = $user->id;
                    $application->director_comment = $comment;
                    $application->director_approved_at = now();
                    break;
            }

            $application->status = 'rejected';
            $application->save();

            return [
                'response' => $application,
                'course_id' => $application->course_id,
                'user_id' => $user->id,
                'next_level' => $nextLevel,
                'applicant_name' => $application->applicant_name,
                'app_id' => $application->id,
                'course_code' => optional($application->course)->code ?? 'N/A',
            ];
        });

        if ($result instanceof \Illuminate\Http\JsonResponse) {
            return $result;
        }

        // ── Side-effects OUTSIDE the transaction (no lock held) ──
        \App\Http\Controllers\CourseController::clearManageCourseCache($result['course_id']);

        $targetDesc = "Application #{$result['app_id']} ({$result['applicant_name']}) for course {$result['course_code']}";
        \App\Models\ActivityLog::log(
            $result['user_id'],
            "Rejected Course Application (Stage {$result['next_level']})",
            $targetDesc,
            'approval'
        );

        return response()->json($result['response']);
    }

     
    public function updateDocumentsVerified(Request $request, $id)
    {


        $application = CourseApplication::with('course')->findOrFail($id);
        $documentsVerified = $request->input('documents_verified');
        $user = $request->user();
 
        if (is_array($documentsVerified)) {
            $application->documents_verified = $documentsVerified;
            $application->save();


            $targetDesc = "Application #{$application->id} ({$application->applicant_name}) for course " . ($application->course ? $application->course->code : 'N/A');
            \App\Models\ActivityLog::log(
                $user->id,
                "Verified application documents",
                $targetDesc,
                'approval'
            );
        }
 
        return response()->json($application);
    }

     
    private function generateStudentNumber(CourseApplication $application): string
    {
        $year = date('y'); 
        $prefix = "{$year}CODL";


        $users = User::where('student_number', 'like', $prefix . '%')
            ->lockForUpdate()
            ->get();

        $maxSeq = 0;
        foreach ($users as $u) {
            $seqStr = substr($u->student_number, strlen($prefix));
            if (is_numeric($seqStr)) {
                $seq = (int)$seqStr;
                if ($seq > $maxSeq) {
                    $maxSeq = $seq;
                }
            }
        }

        $nextSeq = $maxSeq + 1;
        return $prefix . str_pad($nextSeq, 4, '0', STR_PAD_LEFT);
    }

     
    public function destroy(Request $request, $id)
    {
        $user = $request->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthorized.'], 401);
        }

        $application = CourseApplication::findOrFail($id);
        $courseId = $application->course_id;

        $isSuperAdmin = $user->role === 'super_admin';
        $isCourseSecretary = $user->role === 'secretary' && $application->course && $application->course->secretary_id === $user->id;

        if (!$isSuperAdmin && !$isCourseSecretary) {
            return response()->json(['message' => 'Unauthorized. Only Super Admin or the Course Secretary can delete applications.'], 403);
        }

        $application->delete();
        \App\Http\Controllers\CourseController::clearManageCourseCache($courseId);

        return response()->json(['message' => 'Application deleted successfully.']);
    }
}
