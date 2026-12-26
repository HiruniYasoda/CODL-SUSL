<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('groups')) {
            Schema::create('groups', function (Blueprint $table) {
                $table->id();
                $table->foreignId('course_id')->constrained()->onDelete('cascade');
                $table->foreignId('batch_id')->constrained()->onDelete('cascade');
                $table->string('name');
                $table->integer('max_students')->nullable();
                $table->string('status')->default('Active');
                $table->timestamps();

                $table->unique(['batch_id', 'name']);
            });
        }

        if (Schema::hasTable('user_courses') && !Schema::hasColumn('user_courses', 'group_id')) {
            Schema::table('user_courses', function (Blueprint $table) {
                $table->unsignedBigInteger('group_id')->nullable()->after('group');
                $table->index('group_id');
            });
        }

        if (Schema::hasTable('course_applications') && !Schema::hasColumn('course_applications', 'group_id')) {
            Schema::table('course_applications', function (Blueprint $table) {
                $table->unsignedBigInteger('group_id')->nullable()->after('group');
                $table->index('group_id');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('course_applications') && Schema::hasColumn('course_applications', 'group_id')) {
            Schema::table('course_applications', function (Blueprint $table) {
                $table->dropIndex(['group_id']);
                $table->dropColumn('group_id');
            });
        }

        if (Schema::hasTable('user_courses') && Schema::hasColumn('user_courses', 'group_id')) {
            Schema::table('user_courses', function (Blueprint $table) {
                $table->dropIndex(['group_id']);
                $table->dropColumn('group_id');
            });
        }

        Schema::dropIfExists('groups');
    }
};
