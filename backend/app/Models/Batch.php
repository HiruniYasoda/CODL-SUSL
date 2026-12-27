<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Batch extends Model
{
    use HasFactory;

    protected $fillable = [
        'course_id',
        'name',
        'start_date',
        'registration_deadline',
        'max_enrollments',
        'subtitle',
        'status',
        'instructor_id',
        'materials',
        'groups',
    ];

    protected $casts = [
        'materials' => 'array',
        'groups' => 'array',
    ];

    public function course()
    {
        return $this->belongsTo(Course::class);
    }

    public function instructor()
    {
        return $this->belongsTo(User::class, 'instructor_id');
    }

    public function subjects()
    {
        return $this->belongsToMany(Subject::class, 'batch_subject_instructor')
                    ->withPivot('instructor_id')
                    ->withTimestamps();
    }

    public function groupRecords()
    {
        return $this->hasMany(Group::class);
    }

    /**
     * Synchronize rows in the `groups` table from an ordered array of group names.
     */
    public function syncGroupsTable(array $groupNames): void
    {
        $cleanNames = array_values(array_unique(array_filter(array_map('trim', $groupNames))));

        if (empty($cleanNames)) {
            $this->groupRecords()->delete();
        } else {
            $this->groupRecords()->whereNotIn('name', $cleanNames)->delete();

            foreach ($cleanNames as $idx => $name) {
                $this->groupRecords()->firstOrCreate(
                    ['name' => $name],
                    [
                        'course_id' => $this->course_id,
                        'group_number' => 'GRP-' . str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT),
                        'start_date' => $this->start_date,
                        'registration_deadline' => $this->registration_deadline,
                        'status' => 'Active',
                    ]
                );
            }
        }

        $this->groups = $cleanNames;
        $this->save();
    }

    /**
     * Keep the JSON `groups` column synchronized with the `groups` table rows.
     */
    public function syncGroupsJsonFromTable(): array
    {
        $names = $this->groupRecords()->orderBy('id')->pluck('name')->values()->toArray();
        $this->groups = $names;
        $this->save();

        return $names;
    }
}
