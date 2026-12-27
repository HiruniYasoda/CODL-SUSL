import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

const api = axios.create({
    baseURL: API_BASE_URL,
    timeout: 60000,
    headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    },
});


api.interceptors.request.use((config) => {
    const token = sessionStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
}, (error) => {
    return Promise.reject(error);
});


api.interceptors.response.use((response) => {
    return response;
}, (error) => {
    if (error.response) {
        if (error.response.status === 503 && error.response.data?.maintenance) {
            sessionStorage.clear();
            window.location.reload();
        } else if (error.response.status === 401) {
            const url = error.config?.url || '';
            const isAuthAction = url === '/login' || url.endsWith('/login') || url === '/logout' || url.endsWith('/logout');
            if (!isAuthAction) {
                sessionStorage.clear();
                const isStaff = window.location.pathname.startsWith('/admin') || window.location.pathname.startsWith('/staff');
                window.location.href = isStaff ? '/staff/login' : '/login';
            }
        }
    }
    return Promise.reject(error);
});

interface CacheEntry {
    data: any;
    timestamp: number;
}

const apiCache = new Map<string, CacheEntry>();
const DEFAULT_TTL = 30000; // 30 seconds default TTL
const MAX_CACHE_SIZE = 50; // Keep memory footprint bounded

export const cachedGet = async (url: string, options?: { ttl?: number; forceRefresh?: boolean }) => {
    const ttl = options?.ttl ?? DEFAULT_TTL;
    if (!options?.forceRefresh) {
        const cached = apiCache.get(url);
        const now = Date.now();
        if (cached && (now - cached.timestamp < ttl)) {
            return cached.data;
        }
    }
    const response = await api.get(url);

    // FIFO Eviction Policy to limit memory growth
    if (apiCache.size >= MAX_CACHE_SIZE) {
        const oldestKey = apiCache.keys().next().value;
        if (oldestKey !== undefined) {
            apiCache.delete(oldestKey);
        }
    }

    apiCache.set(url, { data: response.data, timestamp: Date.now() });
    return response.data;
};

export const clearApiCache = (urlPattern?: string) => {
    if (!urlPattern) {
        apiCache.clear();
    } else {
        const keys = Array.from(apiCache.keys());
        keys.forEach(key => {
            if (key.includes(urlPattern)) {
                apiCache.delete(key);
            }
        });
    }
};

export const authService = {
    login: async (credentials: { login: string; password: string }) => {
        const response = await api.post('/login', credentials);
        return response.data;
    },
    register: async (data: { full_name: string; email: string; password: string; password_confirmation: string }) => {
        const response = await api.post('/register', data);
        return response.data;
    },
    logout: async () => {
        const response = await api.post('/logout');
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('user');
        sessionStorage.removeItem('adminRole');
        return response.data;
    },
    getCurrentUser: async () => {
        const response = await api.get('/me');
        return response.data;
    },
    googleLogin: async (credential: string) => {
        const response = await api.post('/auth/google', { credential });
        return response.data;
    },
    forgotPassword: async (email: string) => {
        const response = await api.post('/forgot-password', { email });
        return response.data;
    },
    resetPassword: async (data: any) => {
        const response = await api.post('/reset-password', data);
        return response.data;
    }
};

export const userService = {
    getAll: async () => {
        const response = await api.get('/users');
        return response.data;
    },
    getById: async (id: string | number) => {
        const response = await api.get(`/users/${id}`);
        return response.data;
    },
    create: async (data: any) => {
        const response = await api.post('/users', data);
        return response.data;
    },
    update: async (id: string, data: any) => {
        const response = await api.put(`/users/${id}`, data);
        return response.data;
    },
    resetPassword: async (id: string) => {
        const response = await api.post(`/users/${id}/reset-password`);
        return response.data;
    },
    updateProfile: async (data: any) => {
        const response = await api.put('/profile', data);
        return response.data;
    },
    uploadAvatar: async (file: File) => {
        const formData = new FormData();
        formData.append('avatar', file);
        const response = await api.post('/profile/avatar', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    },
    changePassword: async (data: { current_password: string; password: string; password_confirmation: string }) => {
        const response = await api.put('/profile/password', data);
        return response.data;
    },
    delete: async (id: string) => {
        const response = await api.delete(`/users/${id}`);
        return response.data;
    },
    bulkDelete: async (ids: string[]) => {
        const response = await api.post('/users/bulk-delete', {
            ids: ids.map(id => Number(id))
        });
        return response.data;
    },
    searchStudents: async (query: string) => {
        const response = await api.get('/admin/track-students/search', { params: { q: query } });
        return response.data;
    },
    getStudentTrackingDetails: async (id: string) => {
        const response = await api.get(`/admin/track-students/${id}/details`);
        return response.data;
    }
};

export const categoryService = {
    getAll: async () => {
        const response = await api.get('/categories');
        return response.data;
    }
};

export const courseService = {
    getAll: async () => {
        const response = await api.get('/courses');
        return response.data;
    },
    getPublicCourses: async () => {
        const response = await api.get('/public/courses');
        return response.data;
    },
    getById: async (id: string, options?: { refresh?: boolean }) => {
        return cachedGet(`/courses/${id}`, { forceRefresh: options?.refresh });
    },
    create: async (data: any) => {
        const response = await api.post('/courses', data);
        return response.data;
    },
    update: async (id: string, data: any) => {
        const response = await api.put(`/courses/${id}`, data);
        return response.data;
    },
    delete: async (id: string) => {
        const response = await api.delete(`/courses/${id}`);
        return response.data;
    },
    getStudentCourses: async (options?: { refresh?: boolean }) => {
        return cachedGet('/student/courses', { forceRefresh: options?.refresh });
    },
    getEnrolledStudents: async (courseId: string) => {
        const response = await api.get(`/courses/${courseId}/students`);
        return response.data;
    },
    enrollStudent: async (courseId: string, data: { student_id: string; batch?: string; group?: string }) => {
        const response = await api.post(`/courses/${courseId}/enroll`, data);
        return response.data;
    },
    updateStudentGroup: async (courseId: string | number, studentId: string | number, group: string | null) => {
        const response = await api.put(`/courses/${courseId}/students/${studentId}/group`, { group });
        return response.data;
    },
    exchangeStudentGroup: async (courseId: string | number, data: { target_group: string; reason?: string }) => {
        const response = await api.post(`/student/courses/${courseId}/exchange-group`, data);
        return response.data;
    },
    unenrollStudent: async (courseId: string, studentId: string) => {
        const response = await api.delete(`/courses/${courseId}/students/${studentId}`);
        return response.data;
    },
    getCourseMaterials: async (courseId: string, options?: { refresh?: boolean }) => {
        return cachedGet(`/student/courses/${courseId}/materials`, { forceRefresh: options?.refresh });
    },
    getManageCourseData: async (courseId: string, options?: { signal?: AbortSignal; refresh?: boolean }) => {
        const response = await api.get(`/manage-course/${courseId}`, {
            signal: options?.signal,
            params: options?.refresh ? { refresh: 'true' } : undefined
        });
        return response.data;
    },
    getStudentExaminationsData: async (courseId: string, options?: { refresh?: boolean }) => {
        return cachedGet(`/student/courses/${courseId}/examinations-data`, { forceRefresh: options?.refresh, ttl: 15000 });
    },
    getDashboardOverview: async (options?: { refresh?: boolean }) => {
        return cachedGet('/student/dashboard-overview', { forceRefresh: options?.refresh, ttl: 15000 });
    }
};

export const batchService = {
    getByCourse: async (courseId: string) => {
        const response = await api.get(`/courses/${courseId}/batches`);
        return response.data;
    },
    getMaterials: async (courseId: string | number, batchId: string | number) => {
        const response = await api.get(`/courses/${courseId}/batches/${batchId}/materials`);
        return response.data;
    },
    create: async (courseId: string, data: any) => {
        const response = await api.post(`/courses/${courseId}/batches`, data);
        return response.data;
    },
    update: async (courseId: string, batchId: string | number, data: any) => {
        const response = await api.put(`/courses/${courseId}/batches/${batchId}`, data);
        return response.data;
    },
    delete: async (courseId: string, batchId: string | number) => {
        const response = await api.delete(`/courses/${courseId}/batches/${batchId}`);
        return response.data;
    },
    uploadMaterial: async (batchId: string | number, file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const response = await api.post(`/batches/${batchId}/upload-material`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        clearApiCache('materials');
        return response.data;
    },
    manageGroups: async (courseId: string | number, batchId: string | number, data: { groups: string[]; assignments?: { student_id: string | number; group: string | null; set_batch?: boolean }[] }) => {
        const response = await api.post(`/courses/${courseId}/batches/${batchId}/groups`, data);
        return response.data;
    },
    getGroupRequests: async (courseId: string | number, batchId: string | number) => {
        const response = await api.get(`/courses/${courseId}/batches/${batchId}/group-requests`);
        return response.data;
    },
    resolveGroupRequest: async (courseId: string | number, batchId: string | number, requestId: string | number, data: { action: 'approve' | 'reject'; comment?: string }) => {
        const response = await api.post(`/courses/${courseId}/batches/${batchId}/group-requests/${requestId}/resolve`, data);
        return response.data;
    }
};

export const groupService = {
    getByBatch: async (courseId: string | number, batchId: string | number) => {
        const response = await api.get(`/courses/${courseId}/batches/${batchId}/groups-list`);
        return response.data;
    },
    create: async (courseId: string | number, batchId: string | number, data: { name: string; group_number?: string | null; max_students?: number | null; start_date?: string | null; registration_deadline?: string | null; status?: string }) => {
        const response = await api.post(`/courses/${courseId}/batches/${batchId}/groups/create`, data);
        return response.data;
    },
    update: async (courseId: string | number, batchId: string | number, groupId: string | number, data: { name: string; group_number?: string | null; max_students?: number | null; start_date?: string | null; registration_deadline?: string | null; status?: string }) => {
        const response = await api.put(`/courses/${courseId}/batches/${batchId}/groups/${groupId}`, data);
        return response.data;
    },
    delete: async (courseId: string | number, batchId: string | number, groupId: string | number) => {
        const response = await api.delete(`/courses/${courseId}/batches/${batchId}/groups/${groupId}`);
        return response.data;
    }
};

export const courseApplicationService = {
    getAll: async (params?: any) => {
        const response = await api.get('/course-applications', { params });
        return response.data;
    },
    getMyApplications: async () => {
        const response = await api.get('/course-applications/my');
        return response.data;
    },
    getById: async (id: string) => {
        const response = await api.get(`/course-applications/${id}`);
        return response.data;
    },
    create: async (data: any) => {
        const response = await api.post('/course-applications', data);
        return response.data;
    },
    createPublic: async (data: any) => {
        const response = await api.post('/public/course-applications', data);
        return response.data;
    },
    trackByNic: async (nic: string) => {
        const response = await api.post('/public/course-applications/track', { nic });
        return response.data;
    },
    checkNicPublic: async (nic: string) => {
        const response = await api.post('/public/course-applications/check-nic', { nic });
        return response.data;
    },
    approve: async (id: string, data?: { comment?: string; documents_verified?: any; group?: string | null }) => {
        const response = await api.post(`/course-applications/${id}/approve`, data);
        return response.data;
    },
    reject: async (id: string, data?: any) => {
        const response = await api.post(`/course-applications/${id}/reject`, data);
        return response.data;
    },
    verifyDocs: async (id: string, documentsVerified: any) => {
        const response = await api.put(`/course-applications/${id}/verify-docs`, { documents_verified: documentsVerified });
        return response.data;
    },
    checkNic: async (nic: string) => {
        const response = await api.post('/course-applications/check-nic', { nic });
        return response.data;
    },
    delete: async (id: string) => {
        const response = await api.delete(`/course-applications/${id}`);
        return response.data;
    }
};

export const databaseTableService = {
    getTables: async () => {
        const response = await api.get('/admin/tables');
        return response.data;
    },
    getTableData: async (tableName: string) => {
        const response = await api.get(`/admin/tables/${tableName}`);
        return response.data;
    },
    deleteRecord: async (tableName: string, id: any) => {
        const response = await api.delete(`/admin/tables/${tableName}/${id}`);
        return response.data;
    }
};

export const letterRequestService = {
    getAll: async () => {
        const response = await api.get('/letter-requests');
        return response.data;
    },
    create: async (data: any) => {
        const response = await api.post('/letter-requests', data);
        return response.data;
    },
    approve: async (id: string | number, data?: { comment?: string }) => {
        const response = await api.post(`/letter-requests/${id}/approve`, data);
        return response.data;
    },
    reject: async (id: string | number, data?: { comment?: string }) => {
        const response = await api.post(`/letter-requests/${id}/reject`, data);
        return response.data;
    },
    updateStatus: async (id: string | number, status: string) => {
        const response = await api.patch(`/letter-requests/${id}/status`, { status });
        return response.data;
    }
};

export const examApplicationService = {
    getAll: async () => {
        const response = await api.get('/exam-applications');
        return response.data;
    },
    create: async (data: any) => {
        const response = await api.post('/exam-applications', data);
        clearApiCache('examinations-data');
        return response.data;
    },
    update: async (id: string | number, data: any) => {
        const response = await api.put(`/exam-applications/${id}`, data);
        return response.data;
    },
    getMyApplications: async () => {
        const response = await api.get('/student/exam-applications');
        return response.data;
    },
    delete: async (id: string | number) => {
        const response = await api.delete(`/exam-applications/${id}`);
        clearApiCache('examinations-data');
        return response.data;
    }
};

export const examService = {
    getByCourse: async (courseId: string) => {
        const response = await api.get(`/courses/${courseId}/exams`);
        return response.data;
    },
    create: async (courseId: string, data: any) => {
        const response = await api.post(`/courses/${courseId}/exams`, data);
        return response.data;
    },
    update: async (id: string | number, data: any) => {
        const response = await api.put(`/exams/${id}`, data);
        return response.data;
    },
    delete: async (id: string | number) => {
        const response = await api.delete(`/exams/${id}`);
        return response.data;
    },
    uploadTimetable: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const response = await api.post('/exams/upload-timetable', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    }
};

export const postponementRequestService = {
    getAll: async () => {
        const response = await api.get('/postponement-requests');
        return response.data;
    },
    create: async (data: any) => {
        const response = await api.post('/postponement-requests', data);
        clearApiCache('examinations-data');
        return response.data;
    },
    update: async (id: string | number, data: any) => {
        const response = await api.put(`/postponement-requests/${id}`, data);
        return response.data;
    },
    getMyRequests: async () => {
        const response = await api.get('/student/postponement-requests');
        return response.data;
    },
    delete: async (id: string | number) => {
        const response = await api.delete(`/postponement-requests/${id}`);
        clearApiCache('examinations-data');
        return response.data;
    }
};

export const reattemptRequestService = {
    getAll: async () => {
        const response = await api.get('/reattempt-requests');
        return response.data;
    },
    create: async (data: any) => {
        const response = await api.post('/reattempt-requests', data);
        clearApiCache('examinations-data');
        return response.data;
    },
    update: async (id: string | number, data: any) => {
        const response = await api.put(`/reattempt-requests/${id}`, data);
        return response.data;
    },
    getMyRequests: async () => {
        const response = await api.get('/student/reattempt-requests');
        return response.data;
    },
    delete: async (id: string | number) => {
        const response = await api.delete(`/reattempt-requests/${id}`);
        clearApiCache('examinations-data');
        return response.data;
    }
};

export const examResultService = {
    getAll: async () => {
        const response = await api.get('/exam-results');
        return response.data;
    },
    create: async (data: {
        course_id: number;
        subject_id: number;
        exam_id?: number | null;
        batch: string;
        semester: string;
        min_repeat_grade?: string;
        grades: { user_id: number; grade: string }[];
    }) => {
        const response = await api.post('/exam-results', data);
        return response.data;
    },
    getMyResults: async () => {
        const response = await api.get('/exam-results/my');
        return response.data;
    },
    getByExam: async (examId: number | string) => {
        const response = await api.get(`/exam-results/exam/${examId}`);
        return response.data;
    },
};

export const announcementService = {
    getAll: async (params?: any) => {
        const response = await api.get('/announcements', { params });
        return response.data;
    },
    create: async (data: FormData | {
        course_id?: number | null;
        batch?: string | null;
        group?: string | null;
        groups?: string[] | null;
        title: string;
        desc: string;
        type: string;
        file?: File | null;
        attachment_url?: string | null;
        attachment_name?: string | null;
        attachment_size?: string | null;
    }) => {
        let payload: any = data;
        let config: any = {};
        if (!(data instanceof FormData) && (data as any).file) {
            const formData = new FormData();
            Object.entries(data).forEach(([key, value]) => {
                if (value !== null && value !== undefined) {
                    if (Array.isArray(value)) {
                        value.forEach(item => formData.append(`${key}[]`, String(item)));
                    } else {
                        formData.append(key, value as any);
                    }
                }
            });
            payload = formData;
            config = { headers: { 'Content-Type': 'multipart/form-data' } };
        } else if (data instanceof FormData) {
            config = { headers: { 'Content-Type': 'multipart/form-data' } };
        }
        const response = await api.post('/announcements', payload, config);
        return response.data;
    },
    delete: async (id: string | number) => {
        const response = await api.delete(`/announcements/${id}`);
        return response.data;
    }
};

export const systemSettingService = {
    getSettings: async () => {
        const response = await api.get('/admin/system-settings');
        return response.data;
    },
    updateSettings: async (data: any) => {
        const response = await api.post('/admin/system-settings', data);
        return response.data;
    },
    uploadLogo: async (file: File) => {
        const formData = new FormData();
        formData.append('logo', file);
        const response = await api.post('/admin/system-settings/logo', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    }
};

export const backupService = {
    getBackups: async () => {
        const response = await api.get('/admin/backups');
        return response.data;
    },
    runBackup: async () => {
        const response = await api.post('/admin/backups/run');
        return response.data;
    },
    downloadBackup: async (filename: string) => {
        const response = await api.get(`/admin/backups/download/${filename}`, {
            responseType: 'blob',
        });
        const url = window.URL.createObjectURL(new Blob([response.data]));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
    },
    deleteBackup: async (filename: string) => {
        const response = await api.delete(`/admin/backups/${filename}`);
        return response.data;
    }
};

export const activityLogService = {
    getAll: async () => {
        const response = await api.get('/admin/activity-logs');
        return response.data;
    }
};

export const statsService = {
    getFullDashboardData: async () => {
        const response = await api.get('/admin/dashboard-full');
        return response.data;
    },
    getAdminStats: async () => {
        const response = await api.get('/admin/stats');
        return response.data;
    },
    getSystemHealthStats: async (timeframe: string) => {
        const response = await api.get(`/admin/health-stats?timeframe=${timeframe}`);
        return response.data;
    }
};

export const aiAnalysisService = {
    analyzeCourse: async (courseId: number | string) => {
        const response = await api.post('/admin/ai-analysis', { course_id: Number(courseId) });
        return response.data;
    }
};

export const aiAnalyticsService = {
    getPrograms: async () => {
        const response = await api.get('/admin/ai-analytics/programs');
        return response.data;
    },
    getGlobalOverview: async () => {
        const response = await api.get('/admin/ai-analytics/global-overview');
        return response.data;
    },
    getCommonOverview: async () => {
        const response = await api.get('/admin/ai-analytics/common/overview');
        return response.data;
    },
    getCommonDrilldown: async (field: string) => {
        const response = await api.get(`/admin/ai-analytics/common/drilldown?field=${encodeURIComponent(field)}`);
        return response.data;
    },
    getOverview: async (courseId: string) => {
        const response = await api.get(`/admin/ai-analytics/${courseId}/overview`);
        return response.data;
    },
    getStudentInterest: async (courseId: string) => {
        const response = await api.get(`/admin/ai-analytics/${courseId}/student-demand`);
        return response.data;
    },
    getIndustryGap: async (courseId: string) => {
        const response = await api.get(`/admin/ai-analytics/${courseId}/industry-demand`);
        return response.data;
    },
    getSkillGap: async (courseId: string) => {
        const response = await api.get(`/admin/ai-analytics/${courseId}/skill-gap`);
        return response.data;
    },
    getEmergingTechnologies: async (courseId: string) => {
        const response = await api.get(`/admin/ai-analytics/${courseId}/emerging-technologies`);
        return response.data;
    },
    getRecommendations: async (courseId: string) => {
        const response = await api.get(`/admin/ai-analytics/${courseId}/recommendations`);
        return response.data;
    },
    getAcademicEntryRequirements: async (courseId: string) => {
        const response = await api.get(`/admin/ai-analytics/${courseId}/academic-entry`);
        return response.data;
    },
    getSurveys: async () => {
        const response = await api.get('/admin/ai-analytics/surveys');
        return response.data;
    },
    createSurvey: async (data: { survey_type: 'student' | 'industry'; data: any }) => {
        const response = await api.post('/admin/ai-analytics/surveys', data);
        return response.data;
    },
    syncGoogleSheet: async (data?: { type?: 'student' | 'industry'; url?: string }) => {
        const response = await api.post('/admin/ai-analytics/sync-sheet', data || {}, {
            timeout: 300000
        });
        return response.data;
    },
    getSyncStatus: async () => {
        const response = await api.get('/admin/ai-analytics/sync-status');
        return response.data;
    },
    getGeographyData: async () => {
        const response = await api.get('/admin/ai-analytics/geography');
        return response.data;
    },
    getGeographySkills: async (field: string, province?: string, educationLevel?: string) => {
        const params = new URLSearchParams({ field });
        if (province) params.append('province', province);
        if (educationLevel) params.append('education_level', educationLevel);
        const response = await api.get(`/admin/ai-analytics/geography/skills?${params.toString()}`);
        return response.data;
    },
    getIndustrySkills: async (field: string) => {
        const response = await api.get(`/admin/ai-analytics/industry/skills?field=${encodeURIComponent(field)}`);
        return response.data;
    },
    getUniversityOpportunities: async () => {
        const response = await api.get('/admin/ai-analytics/university-opportunities');
        return response.data;
    },
};

export const curriculumAlignmentService = {
    extractCourseSkills: async (courseId: string | number) => {
        const response = await api.post('/admin/skills/extract', { course_id: courseId });
        return response.data;
    },
    getSkills: async (params?: any) => {
        const response = await api.get('/admin/skills', { params });
        return response.data;
    },
    updateSkillCategory: async (id: string | number, category: string) => {
        const response = await api.put(`/admin/skills/${id}/category`, { category });
        return response.data;
    },
    submitIndustrySurvey: async (data: any) => {
        const response = await api.post('/public/survey/industry', data);
        return response.data;
    },
    getIndustrySurveyStats: async (isAdmin = false) => {
        const response = await api.get(isAdmin ? '/admin/survey/industry-stats' : '/public/survey/industry-stats');
        return response.data;
    },
    submitStudentSurvey: async (data: any) => {
        const response = await api.post('/public/survey/student', data);
        return response.data;
    },
    getStudentSurveyStats: async (isAdmin = false) => {
        const response = await api.get(isAdmin ? '/admin/survey/student-stats' : '/public/survey/student-stats');
        return response.data;
    },
    getAiInsights: async (courseId: string | number) => {
        const response = await api.get(`/admin/courses/${courseId}/ai-insights`);
        return response.data;
    },
    generateAiRecommendations: async (courseId: string | number) => {
        const response = await api.post(`/admin/courses/${courseId}/ai-recommendations`);
        return response.data;
    }
};

export const studentInterestService = {
    submit: async (data: any) => {
        const response = await api.post('/student-interests', data);
        return response.data;
    },
    getConfig: async () => {
        const response = await api.get('/student-interests/config');
        return response.data;
    },
    saveConfig: async (data: any) => {
        const response = await api.post('/admin/student-interests/config', data);
        return response.data;
    },
    deleteConfig: async (id: string | number) => {
        const response = await api.delete(`/admin/student-interests/config/${id}`);
        return response.data;
    },
    getTeachingMethods: async () => {
        const response = await api.get('/student-interests/teaching-methods');
        return response.data;
    },
    saveTeachingMethod: async (data: any) => {
        const response = await api.post('/admin/student-interests/teaching-methods', data);
        return response.data;
    },
    deleteTeachingMethod: async (id: string | number) => {
        const response = await api.delete(`/admin/student-interests/teaching-methods/${id}`);
        return response.data;
    },
    getUniversityOpportunities: async () => {
        const response = await api.get('/student-interests/university-opportunities');
        return response.data;
    },
    saveUniversityOpportunity: async (data: any) => {
        const response = await api.post('/admin/student-interests/university-opportunities', data);
        return response.data;
    },
    deleteUniversityOpportunity: async (id: string | number) => {
        const response = await api.delete(`/admin/student-interests/university-opportunities/${id}`);
        return response.data;
    }
};

export const industryAnalysisService = {
    submit: async (data: any) => {
        const response = await api.post('/industry-analysis', data);
        return response.data;
    },
    getSectors: async () => {
        const response = await api.get('/industry-analysis/sectors');
        return response.data;
    },
    saveSector: async (data: any) => {
        const response = await api.post('/admin/industry-analysis/sectors', data);
        return response.data;
    },
    deleteSector: async (id: string | number) => {
        const response = await api.delete(`/admin/industry-analysis/sectors/${id}`);
        return response.data;
    },
    getConfig: async () => {
        const response = await api.get('/industry-analysis/config');
        return response.data;
    },
    saveConfig: async (data: any) => {
        const response = await api.post('/admin/industry-analysis/config', data);
        return response.data;
    },
    deleteConfig: async (id: string | number) => {
        const response = await api.delete(`/admin/industry-analysis/config/${id}`);
        return response.data;
    }
};

export default api;

