<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('groups')) {
            Schema::table('groups', function (Blueprint $table) {
                if (!Schema::hasColumn('groups', 'group_number')) {
                    $table->string('group_number', 50)->nullable()->after('name');
                }
                if (!Schema::hasColumn('groups', 'start_date')) {
                    $table->date('start_date')->nullable()->after('max_students');
                }
                if (!Schema::hasColumn('groups', 'registration_deadline')) {
                    $table->date('registration_deadline')->nullable()->after('start_date');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('groups')) {
            Schema::table('groups', function (Blueprint $table) {
                $dropCols = [];
                foreach (['group_number', 'start_date', 'registration_deadline'] as $col) {
                    if (Schema::hasColumn('groups', $col)) {
                        $dropCols[] = $col;
                    }
                }
                if (!empty($dropCols)) {
                    $table->dropColumn($dropCols);
                }
            });
        }
    }
};
