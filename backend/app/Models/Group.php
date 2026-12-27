<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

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
}
