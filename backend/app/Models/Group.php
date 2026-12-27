<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

class Group extends Model
{
    use HasFactory;

    protected $fillable = [
        'course_id',
        'batch_id',
        'name',
        'group_number',
        'max_students',
        'start_date',
        'registration_deadline',
        'status',
    ];

    public function course()
    {
        return $this->belongsTo(Course::class);
    }

    public function batch()
    {
        return $this->belongsTo(Batch::class);
    }

    public function students()
    {
        return $this->belongsToMany(User::class, 'user_courses', 'group_id', 'user_id')
            ->withPivot('batch', 'group', 'group_id')
            ->withTimestamps();
    }

    /**
     * Count distinct enrolled students currently assigned to this group.
     */
    public function enrolledStudentCount(?int $excludeUserId = null): int
    {
        $batchName = $this->batch ? $this->batch->name : Batch::where('id', $this->batch_id)->value('name');
        $groupId = $this->id;
        $groupName = $this->name;

        $query = DB::table('user_courses')
            ->where('course_id', $this->course_id)
            ->where(function ($q) use ($groupId, $batchName, $groupName) {
                $q->where('group_id', $groupId)
                    ->orWhere(function ($q2) use ($batchName, $groupName) {
                        $q2->where('group', $groupName);
                        if ($batchName) {
                            $q2->where('batch', $batchName);
                        }
                    });
            });

        if ($excludeUserId !== null) {
            $query->where('user_id', '!=', $excludeUserId);
        }

        return $query->distinct()->count('user_id');
    }

    /**
     * Enforce `max_students` limit cleanly, aborting with HTTP 422 if capacity would be exceeded.
     */
    public function ensureCapacityForAdditional(int $incomingCount = 1, ?int $excludeUserId = null): void
    {
        if ($this->max_students === null || $incomingCount <= 0) {
            return;
        }

        $max = (int) $this->max_students;
        $currentCount = $this->enrolledStudentCount($excludeUserId);

        if ($currentCount + $incomingCount > $max) {
            abort(response()->json([
                'message' => "Cannot assign to {$this->name}: capacity reached ({$currentCount}/{$max})."
            ], 422));
        }
    }
}
