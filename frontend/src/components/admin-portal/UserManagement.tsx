import React, { useState, useEffect } from 'react';
import {
    Users, Search, UserPlus, Edit3, Trash2,
    Eye, X, Download, Save,
    Shield, Key,
    Mail, Phone, Calendar, BookOpen, AlertCircle,
    MoreVertical, Hash, Clock, CheckCircle2, XCircle, FileText, AlertTriangle,
    User as UserIcon
} from 'lucide-react';
import { type User, getFullAvatarUrl } from '../../data/mockAdminData';
import { userService, courseApplicationService } from '../../services/apiService';
import { toast } from '../../utils/toast';
import './UserManagement.css';


const mapUser = (user: any): User => ({
    id: String(user.id),
    fullName: user.full_name,
    displayName: user.display_name || '',
    email: user.email,
    nic: user.nic,
    phone: user.phone || '',
    role: user.role,
    status: user.status,
    studentNumber: user.student_number,
    avatar: user.avatar ? getFullAvatarUrl(user.avatar) : `https://ui-avatars.com/api/?name=${encodeURIComponent(user.full_name)}&background=random`,
    joinDate: user.created_at ? user.created_at.split('T')[0] : 'N/A',
    lastLogin: user.updated_at || new Date().toISOString(),
    courses: user.courses ? user.courses.map((c: any) => c.title || c.code) : []
});

export const UserManagement: React.FC = () => {
    const [searchTerm, setSearchTerm] = useState('');
    const [roleFilter, setRoleFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showDetailModal, setShowDetailModal] = useState(false);
    const [selectedUser, setSelectedUser] = useState<User | null>(null);
    const [users, setUsers] = useState<User[]>([]);
    const [isEditMode, setIsEditMode] = useState(false);
    const [editFormData, setEditFormData] = useState<User | null>(null);
    const [openMenuId, setOpenMenuId] = useState<string | null>(null);
    const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);
    const [userToReset, setUserToReset] = useState<User | null>(null);
    const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
    const [userToDelete, setUserToDelete] = useState<User | null>(null);
    const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
    const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);

    const [showApprovalStagesModal, setShowApprovalStagesModal] = useState(false);
    const [applicantStagesUser, setApplicantStagesUser] = useState<User | null>(null);
    const [stagesLoading, setStagesLoading] = useState(false);
    const [applicantApplication, setApplicantApplication] = useState<any | null>(null);

    const [newUser, setNewUser] = useState({
        fullName: '',
        displayName: '',
        email: '',
        nic: '',
        phone: '',
        role: 'student'
    });
    const [isLoading, setIsLoading] = useState(false);

    const roles = [
        { key: 'all', label: 'All Roles', plural: 'All Users' },
        { key: 'super_admin', label: 'Super Admin', plural: 'Super Admins', color: '#DC2626' },
        { key: 'director', label: 'Director', plural: 'Directors', color: '#9333EA' },
        { key: 'coordinator', label: 'Course Coordinator', plural: 'Course Coordinators', color: '#2563EB' },
        { key: 'secretary', label: 'Course Secretary', plural: 'Course Secretaries', color: '#0891B2' },
        { key: 'lecturer', label: 'Lecturer', plural: 'Lecturers', color: '#4F46E5' },
        { key: 'student', label: 'Student', plural: 'Students', color: '#059669' },
        { key: 'applicant', label: 'Applicant', plural: 'Applicants', color: '#EA580C' },
    ];

    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchUsers = async () => {
        setIsLoading(true);
        try {
            const data = await userService.getAll();
            setUsers(data.map(mapUser));
        } catch (err) {
            console.error('Failed to fetch users:', err);
        } finally {
            setIsLoading(false);
        }
    };

    const getRoleStyle = (role: string) => {
        const found = roles.find(r => r.key === role);
        const color = found?.color || '#64748B';
        return { bg: `${color}15`, text: color };
    };

    const getRoleLabel = (role: string) => {
        if (role === 'coordinator') return 'Course Coordinator';
        if (role === 'secretary') return 'Course Secretary';
        return role.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase());
    };

    const currentUserId = (() => {
        try {
            const raw = sessionStorage.getItem('user');
            return raw ? String(JSON.parse(raw).id) : null;
        } catch {
            return null;
        }
    })();

    const isUserDeletable = (user: User) =>
        user.role !== 'super_admin' && String(user.id) !== currentUserId;

    const filteredUsers = users.filter(user => {
        const nameMatch = (user.fullName || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
                          (user.displayName || '').toLowerCase().includes(searchTerm.toLowerCase()) || false;
        const emailMatch = user.email?.toLowerCase().includes(searchTerm.toLowerCase()) || false;
        const idMatch = user.studentNumber?.toLowerCase().includes(searchTerm.toLowerCase()) || false;

        const matchesSearch = nameMatch || emailMatch || idMatch;
        const matchesRole = roleFilter === 'all' || user.role === roleFilter;
        const matchesStatus = statusFilter === 'all' || user.status === statusFilter;
        return matchesSearch && matchesRole && matchesStatus;
    });

    const deletableFilteredUsers = filteredUsers.filter(isUserDeletable);
    const selectedVisibleCount = deletableFilteredUsers.filter(u => selectedUserIds.includes(u.id)).length;
    const allVisibleSelected = deletableFilteredUsers.length > 0 && selectedVisibleCount === deletableFilteredUsers.length;
    const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

    const toggleSelectUser = (user: User) => {
        if (!isUserDeletable(user)) return;
        setSelectedUserIds(prev =>
            prev.includes(user.id) ? prev.filter(id => id !== user.id) : [...prev, user.id]
        );
    };

    const toggleSelectAllVisible = () => {
        const visibleIds = deletableFilteredUsers.map(u => u.id);
        if (allVisibleSelected) {
            setSelectedUserIds(prev => prev.filter(id => !visibleIds.includes(id)));
        } else {
            setSelectedUserIds(prev => Array.from(new Set([...prev, ...visibleIds])));
        }
    };

    const generateStudentNumber = (role: string) => {
        const yearDigits = new Date().getFullYear().toString().slice(-2);



        const roleUsers = users.filter(u => u.role === role);
        const nextNum = String(roleUsers.length + 1).padStart(4, '0');

        switch (role) {
            case 'super_admin':
                return `CODL/SA${nextNum}`;
            case 'director':
                return `CODL/DR${nextNum}`;
            case 'coordinator':
                return `CODL/CC${nextNum}`;
            case 'secretary':
                return `CODL/CS${nextNum}`;
            case 'lecturer':
                return `CODL/LC${nextNum}`;
            case 'student':
                return `${yearDigits}CODL${nextNum}`;
            case 'applicant':
                return `CODL/AP${nextNum}`;
            default:
                return `CODL/UN${nextNum}`; 
        }
    };

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        const studentNumber = generateStudentNumber(newUser.role);

        try {
            const payload = {
                full_name: newUser.fullName,
                display_name: (newUser.role === 'student' || newUser.role === 'applicant') ? newUser.displayName : undefined,
                email: newUser.email,
                nic: newUser.nic,
                phone: newUser.phone,
                role: newUser.role,
                status: 'active',
                student_number: studentNumber,
                password: newUser.nic 
            };

            await userService.create(payload);
            toast.success(`User created in Cloud DB!\n\nRegistration Number: ${studentNumber}\nDefault Password: ${newUser.nic}`, { title: 'Account Created' });
            setShowCreateModal(false);
            setNewUser({ fullName: '', displayName: '', email: '', nic: '', phone: '', role: 'student' });
            fetchUsers(); 
        } catch (err: any) {
            toast.error(err.response?.data?.message || 'Failed to create user');
        } finally {
            setIsLoading(false);
        }
    };

    const handleEditChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setEditFormData(prev => prev ? { ...prev, [name]: value } : null);
    };

    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editFormData) return;
        setIsLoading(true);

        try {
            const payload = {
                full_name: editFormData.fullName,
                display_name: (editFormData.role === 'student' || editFormData.role === 'applicant') ? editFormData.displayName : undefined,
                email: editFormData.email,
                nic: editFormData.nic,
                phone: editFormData.phone,
                role: editFormData.role,
                status: editFormData.status,
                student_number: editFormData.studentNumber
            };

            await userService.update(editFormData.id, payload);
            toast.success('User updated successfully!');
            setIsEditMode(false);
            setShowDetailModal(false);
            fetchUsers(); 
        } catch (err: any) {
            toast.error(err.response?.data?.message || 'Failed to update user');
        } finally {
            setIsLoading(false);
        }
    };

    const triggerResetPassword = (user: User) => {
        if (user.role === 'super_admin') {
            toast.error('Super Administrators cannot be modified.');
            return;
        }
        setUserToReset(user);
        setShowResetConfirmModal(true);
        setOpenMenuId(null);
    };

    const handleConfirmResetPassword = async () => {
        if (!userToReset) return;
        setIsLoading(true);
        try {
            await userService.resetPassword(userToReset.id);
            toast.success('Password reset successfully!');
            setShowResetConfirmModal(false);
            setUserToReset(null);
        } catch (err: any) {
            toast.error(err.response?.data?.message || 'Failed to reset password');
        } finally {
            setIsLoading(false);
        }
    };

    const triggerDeleteUser = (user: User) => {
        if (user.role === 'super_admin') {
            toast.error('Super Administrators cannot be deleted.');
            return;
        }
        setUserToDelete(user);
        setShowDeleteConfirmModal(true);
        setOpenMenuId(null);
    };

    const handleConfirmDeleteUser = async () => {
        if (!userToDelete) return;
        setIsLoading(true);
        try {
            await userService.delete(userToDelete.id);
            setUsers(prev => prev.filter(u => u.id !== userToDelete.id));
            setSelectedUserIds(prev => prev.filter(id => id !== userToDelete.id));
            toast.success('User deleted successfully');
            setShowDeleteConfirmModal(false);
            setUserToDelete(null);
        } catch (err: any) {
            console.error('Delete failed:', err);
            toast.error(err.response?.data?.message || 'Failed to delete user. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    const selectedUsersForBulkDelete = users.filter(u => selectedUserIds.includes(u.id));

    const handleConfirmBulkDelete = async () => {
        if (selectedUserIds.length === 0) return;
        setIsLoading(true);
        try {
            const res = await userService.bulkDelete(selectedUserIds);
            const deletedIds: string[] = (res.deleted_ids || selectedUserIds).map((id: any) => String(id));
            setUsers(prev => prev.filter(u => !deletedIds.includes(u.id)));
            setSelectedUserIds(prev => prev.filter(id => !deletedIds.includes(id)));
            toast.success(res.message || `${deletedIds.length} user(s) deleted successfully.`);
            setShowBulkDeleteModal(false);
        } catch (err: any) {
            console.error('Bulk delete failed:', err);
            toast.error(err.response?.data?.message || 'Failed to delete selected users. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleViewApprovalStages = async (user: User) => {
        setApplicantStagesUser(user);
        setShowApprovalStagesModal(true);
        setStagesLoading(true);
        setOpenMenuId(null);
        setApplicantApplication(null);
        try {
            const apps = await courseApplicationService.getAll();
            const app = apps.find((a: any) =>
                String(a.user_id) === String(user.id) ||
                a.applicant_email?.toLowerCase() === user.email?.toLowerCase() ||
                a.applicant_nic === user.nic
            );
            setApplicantApplication(app || null);
        } catch (err) {
            console.error('Failed to fetch applicant application stages:', err);
            toast.error('Failed to load approval stages.');
        } finally {
            setStagesLoading(false);
        }
    };

    const handleChangeRoleAction = async (user: User) => {
        if (user.role === 'super_admin') {
            toast.error('Super Administrators cannot be modified.');
            return;
        }
        try {
            setIsLoading(true);
            const fullUser = await userService.getById(user.id);
            const mapped = mapUser(fullUser);
            setSelectedUser(mapped);
            setEditFormData({ ...mapped });
            setIsEditMode(true);
            setShowDetailModal(true);
            setOpenMenuId(null);
        } catch (err) {
            console.error("Failed to fetch user details for editing:", err);
            toast.error("Failed to load user details");
        } finally {
            setIsLoading(false);
        }
    };

    const handleExportUsers = () => {
        if (users.length === 0) {
            toast.error("No users to export");
            return;
        }

        const headers = ['Registration Number', 'Full Name', 'Display Name', 'Email', 'NIC', 'Phone', 'Role', 'Status', 'Joined Date'];

        const csvRows = users.map(user => [
            `"${user.studentNumber || ''}"`,
            `"${user.fullName?.replace(/"/g, '""') || ''}"`,
            `"${user.displayName?.replace(/"/g, '""') || ''}"`,
            `"${user.email || ''}"`,
            `"${user.nic || ''}"`,
            `"${user.phone || ''}"`,
            `"${user.role || ''}"`,
            `"${user.status || ''}"`,
            `"${user.joinDate || ''}"`
        ]);


        const csvContent = [headers.join(','), ...csvRows.map(row => row.join(','))].join('\n');


        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `users_export_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        toast.success("Users exported successfully as CSV!");
    };

    return (
        <div className="um-container">
            { }
            <div className="admin-page-header">
                <div>
                    <h1 className="admin-page-title">User Management</h1>
                    <p className="admin-page-subtitle">Manage all users, create accounts, and assign roles across the system.</p>
                </div>
                <div className="admin-header-actions">
                    <button className="admin-btn-outline" onClick={handleExportUsers}>
                        <Download size={16} /> Export
                    </button>
                    <button className="admin-btn-primary" onClick={() => setShowCreateModal(true)}>
                        <UserPlus size={16} /> Create User
                    </button>
                </div>
            </div>

            { }
            <div className="um-stats-row">
                {roles.filter(r => r.key !== 'all').map(role => {
                    const count = users.filter(u => u.role === role.key).length;
                    return (
                        <div
                            className={`um-stat-chip ${roleFilter === role.key ? 'active' : ''}`}
                            key={role.key}
                            onClick={() => setRoleFilter(roleFilter === role.key ? 'all' : role.key)}
                            style={{
                                borderColor: roleFilter === role.key ? role.color : undefined,
                                background: roleFilter === role.key ? `${role.color}10` : undefined,
                            }}
                        >
                            <span className="um-stat-count" style={{ color: role.color }}>{count}</span>
                            <span className="um-stat-label">{(role as any).plural || `${role.label}s`}</span>
                        </div>
                    );
                })}
            </div>

            { }
            <div className="um-filters">
                <div className="um-search">
                    <Search size={18} className="um-search-icon" />
                    <input
                        type="text"
                        placeholder="Search by name, email, or student number..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                    {searchTerm && (
                        <button className="um-clear" onClick={() => setSearchTerm('')}><X size={14} /></button>
                    )}
                </div>

                <div className="um-filter-group">
                    <select
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                        className="um-select"
                    >
                        {roles.map(r => (
                            <option key={r.key} value={r.key}>{r.label}</option>
                        ))}
                    </select>

                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="um-select"
                    >
                        <option value="all">All Status</option>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                        <option value="suspended">Suspended</option>
                    </select>
                </div>
            </div>

            { }
            <div className="um-table-card">
                <div className="um-table-header">
                    <h3><Users size={18} /> All Users ({filteredUsers.length})</h3>
                    {selectedUserIds.length > 0 && (
                        <div className="um-bulk-actions-bar">
                            <span className="um-bulk-selected-count">
                                {selectedUserIds.length} user{selectedUserIds.length === 1 ? '' : 's'} selected
                            </span>
                            <button
                                type="button"
                                className="um-bulk-clear-btn"
                                onClick={() => setSelectedUserIds([])}
                                disabled={isLoading}
                            >
                                Clear
                            </button>
                            <button
                                type="button"
                                className="um-bulk-delete-btn"
                                onClick={() => setShowBulkDeleteModal(true)}
                                disabled={isLoading}
                            >
                                <Trash2 size={15} /> Delete Selected ({selectedUserIds.length})
                            </button>
                        </div>
                    )}
                </div>

                <div className="um-table-wrapper">
                    <table className="um-table">
                        <thead>
                            <tr>
                                <th className="um-checkbox-col">
                                    <input
                                        type="checkbox"
                                        className="um-checkbox"
                                        checked={allVisibleSelected}
                                        ref={(el) => {
                                            if (el) el.indeterminate = someVisibleSelected;
                                        }}
                                        onChange={toggleSelectAllVisible}
                                        disabled={deletableFilteredUsers.length === 0}
                                        title={deletableFilteredUsers.length === 0 ? 'No deletable users in current view' : 'Select all deletable users in view'}
                                        aria-label="Select all deletable users"
                                    />
                                </th>
                                <th>User</th>
                                <th>ID</th>
                                <th>Role</th>
                                <th>Status</th>
                                <th>Last Login</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredUsers.map((user) => {
                                const roleStyle = getRoleStyle(user.role);
                                const canDelete = isUserDeletable(user);
                                const isChecked = selectedUserIds.includes(user.id);
                                return (
                                    <tr key={user.id} className={isChecked ? 'um-row-selected' : ''}>
                                        <td className="um-checkbox-col">
                                            <input
                                                type="checkbox"
                                                className="um-checkbox"
                                                checked={isChecked}
                                                onChange={() => toggleSelectUser(user)}
                                                disabled={!canDelete}
                                                title={!canDelete ? (user.role === 'super_admin' ? 'Super Administrators cannot be deleted' : 'You cannot delete your own account') : `Select ${user.fullName}`}
                                                aria-label={`Select ${user.fullName}`}
                                            />
                                        </td>
                                        <td>
                                            <div className="um-user-cell">
                                                <img src={user.avatar} alt={user.fullName} className="um-user-avatar" loading="lazy" />
                                                <div>
                                                    <span className="um-user-name">
                                                        {(user.role === 'student' || user.role === 'applicant') 
                                                            ? (user.displayName || user.fullName) 
                                                            : user.fullName}
                                                    </span>
                                                    <span className="um-user-email">{user.email}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="um-user-id">{user.studentNumber}</td>
                                        <td>
                                            <span className="um-role-badge" style={{ background: roleStyle.bg, color: roleStyle.text }}>
                                                {getRoleLabel(user.role)}
                                            </span>
                                        </td>
                                        <td>
                                            <span className={`um-status-badge ${user.status}`}>
                                                <span className="um-status-dot"></span>
                                                {user.status}
                                            </span>
                                        </td>
                                        <td className="um-last-login">
                                            {new Date(user.lastLogin).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                        </td>
                                        <td style={{ position: 'relative', zIndex: openMenuId === user.id ? 50 : undefined }}>
                                            <div className="um-actions">
                                                <button
                                                    className="um-action-btn"
                                                    title="View Details"
                                                    onClick={async () => {
                                                        try {
                                                            setIsLoading(true);
                                                            const fullUser = await userService.getById(user.id);
                                                            setSelectedUser(mapUser(fullUser));
                                                            setShowDetailModal(true);
                                                        } catch (err) {
                                                            console.error("Failed to fetch user details:", err);
                                                            toast.error("Failed to load user details");
                                                        } finally {
                                                            setIsLoading(false);
                                                        }
                                                    }}
                                                >
                                                    <Eye size={15} />
                                                </button>
                                                {user.role !== 'super_admin' && (
                                                    <button
                                                        className={`um-action-btn ${openMenuId === user.id ? 'active' : ''}`}
                                                        onClick={() => setOpenMenuId(openMenuId === user.id ? null : user.id)}
                                                    >
                                                        <MoreVertical size={18} />
                                                    </button>
                                                )}
                                            </div>

                                            {openMenuId === user.id && (
                                                <>
                                                    <div className="um-menu-overlay" onClick={() => setOpenMenuId(null)} />
                                                    <div className="um-dropdown-menu">
                                                        {user.role !== 'applicant' && (
                                                            <>
                                                                <button onClick={() => triggerResetPassword(user)}>
                                                                    <Key size={14} /> Reset Password
                                                                </button>
                                                                <button onClick={() => handleChangeRoleAction(user)}>
                                                                    <Edit3 size={14} /> Change Role
                                                                </button>
                                                                <div className="um-menu-divider" />
                                                            </>
                                                        )}
                                                        {user.role === 'applicant' && (
                                                            <>
                                                                <button onClick={() => handleViewApprovalStages(user)}>
                                                                    <Clock size={14} /> View Progress
                                                                </button>
                                                                <div className="um-menu-divider" />
                                                            </>
                                                        )}
                                                        <button className="delete" onClick={() => triggerDeleteUser(user)}>
                                                            <Trash2 size={14} /> Delete Account
                                                        </button>
                                                    </div>
                                                </>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>

                    {isLoading ? (
                        <div className="um-loading">
                            <div className="um-spinner"></div>
                            <p>Loading users...</p>
                        </div>
                    ) : filteredUsers.length === 0 ? (
                        <div className="um-empty">
                            <Users size={40} />
                            <p>No users match your search criteria</p>
                        </div>
                    ) : null}
                </div>
            </div>

            { }
            {showCreateModal && (
                <div className="um-modal-overlay" onClick={() => setShowCreateModal(false)}>
                    <div className="um-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="um-modal-header">
                            <div>
                                <h2>Create New User</h2>
                                <p>Fill in the details to create a new user account. Registration number will be auto-generated.</p>
                            </div>
                            <button className="um-modal-close" onClick={() => setShowCreateModal(false)}>
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleCreateUser}>
                            <div className="um-modal-body">
                                <div className="um-info-banner">
                                    <AlertCircle size={16} />
                                    <span>Registration number will be auto-generated. The NIC number will be used as the default password.</span>
                                </div>

                                <div className="um-form-grid">
                                    <div className="um-form-group full-width">
                                        <label>Full Name</label>
                                        <input
                                            type="text"
                                            placeholder="Enter full name"
                                            value={newUser.fullName}
                                            onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                                            required
                                        />
                                    </div>

                                    {(newUser.role === 'student' || newUser.role === 'applicant') && (
                                        <div className="um-form-group full-width">
                                            <label>Display Name</label>
                                            <input
                                                type="text"
                                                placeholder="Enter display name (optional)"
                                                value={newUser.displayName}
                                                onChange={(e) => setNewUser({ ...newUser, displayName: e.target.value })}
                                            />
                                        </div>
                                    )}

                                    <div className="um-form-group">
                                        <label>NIC Number</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. 200012345678"
                                            value={newUser.nic}
                                            onChange={(e) => setNewUser({ ...newUser, nic: e.target.value })}
                                            required
                                        />
                                        <span className="um-form-hint">Used as default password</span>
                                    </div>

                                    <div className="um-form-group">
                                        <label>Email Address</label>
                                        <input
                                            type="email"
                                            placeholder="user@example.com"
                                            value={newUser.email}
                                            onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                                            required
                                        />
                                    </div>

                                    <div className="um-form-group">
                                        <label>Phone Number</label>
                                        <input
                                            type="tel"
                                            placeholder="07XXXXXXXX"
                                            value={newUser.phone}
                                            onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                                            required
                                        />
                                    </div>

                                    <div className="um-form-group">
                                        <label>Role</label>
                                        <select
                                            value={newUser.role}
                                            onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                                            required
                                        >
                                            {roles.filter(r => r.key !== 'all').map(r => (
                                                <option key={r.key} value={r.key}>{r.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="um-auto-gen-preview">
                                    <div className="um-gen-item">
                                        <Hash size={14} />
                                        <span className="um-gen-label">Auto-Generated Reg No:</span>
                                        <span className="um-gen-value">{generateStudentNumber(newUser.role)}</span>
                                    </div>
                                    <div className="um-gen-item">
                                        <Shield size={14} />
                                        <span className="um-gen-label">Default Password:</span>
                                        <span className="um-gen-value">{newUser.nic || '(NIC Number)'}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="um-modal-footer-integrated">
                                <button type="button" className="um-btn-cancel" onClick={() => setShowCreateModal(false)} disabled={isLoading}>Cancel</button>
                                <button type="submit" className="um-btn-create" disabled={isLoading}>
                                    {isLoading ? 'Creating...' : <><UserPlus size={16} /> Create User Account</>}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            { }
            {showDetailModal && selectedUser && (
                <div className="um-modal-overlay" onClick={() => setShowDetailModal(false)}>
                    <div className="um-modal detail-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="um-modal-header">
                            <h2>{isEditMode ? 'Edit User Profile' : 'User Profile'}</h2>
                            <button className="um-modal-close" onClick={() => {
                                setShowDetailModal(false);
                                setIsEditMode(false);
                            }}>
                                <X size={20} />
                            </button>
                        </div>

                        <div className="um-modal-body">
                            {isEditMode && editFormData ? (
                                <form id="edit-user-form" onSubmit={handleSaveEdit}>
                                    <div className="um-detail-profile" style={{ marginBottom: '32px' }}>
                                        <img src={editFormData.avatar} alt={editFormData.fullName} className="um-detail-avatar" />
                                        <div className="um-detail-info" style={{ flex: 1 }}>
                                            <div className="cm-form-group" style={{ marginBottom: '12px', width: '100%' }}>
                                                <label>Full Name</label>
                                                <input
                                                    type="text"
                                                    name="fullName"
                                                    value={editFormData.fullName}
                                                    onChange={handleEditChange}
                                                    className="admin-input"
                                                    required
                                                />
                                            </div>
                                            {(editFormData.role === 'student' || editFormData.role === 'applicant') && (
                                                <div className="cm-form-group" style={{ marginBottom: '12px', width: '100%' }}>
                                                    <label>Display Name</label>
                                                    <input
                                                        type="text"
                                                        name="displayName"
                                                        value={editFormData.displayName || ''}
                                                        onChange={handleEditChange}
                                                        className="admin-input"
                                                        placeholder="Enter display name"
                                                    />
                                                </div>
                                            )}
                                            <div style={{ display: 'flex', gap: '12px' }}>
                                                <div className="cm-form-group" style={{ flex: 1 }}>
                                                    <label>Role</label>
                                                    <select
                                                        name="role"
                                                        value={editFormData.role}
                                                        onChange={handleEditChange}
                                                        className="admin-input"
                                                    >
                                                        {roles.filter(r => r.key !== 'all').map(r => (
                                                            <option key={r.key} value={r.key}>{r.label}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div className="cm-form-group" style={{ flex: 1 }}>
                                                    <label>Status</label>
                                                    <select
                                                        name="status"
                                                        value={editFormData.status}
                                                        onChange={handleEditChange}
                                                        className="admin-input"
                                                    >
                                                        <option value="active">Active</option>
                                                        <option value="inactive">Inactive</option>
                                                        <option value="suspended">Suspended</option>
                                                    </select>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="um-detail-grid">
                                        <div className="um-detail-item edit-field">
                                            <span className="um-dl"><Mail size={14} /> Email Address</span>
                                            <input
                                                type="email"
                                                name="email"
                                                value={editFormData.email}
                                                onChange={handleEditChange}
                                                className="admin-input"
                                                required
                                            />
                                        </div>
                                        <div className="um-detail-item edit-field">
                                            <span className="um-dl"><Phone size={14} /> Phone Number</span>
                                            <input
                                                type="tel"
                                                name="phone"
                                                value={editFormData.phone}
                                                onChange={handleEditChange}
                                                className="admin-input"
                                            />
                                        </div>
                                        <div className="um-detail-item edit-field">
                                            <span className="um-dl"><Shield size={14} /> NIC Number</span>
                                            <input
                                                type="text"
                                                name="nic"
                                                value={editFormData.nic}
                                                onChange={handleEditChange}
                                                className="admin-input"
                                            />
                                        </div>
                                    </div>
                                </form>
                            ) : (
                                <>
                                    <div className="um-detail-profile">
                                        <img src={selectedUser.avatar} alt={selectedUser.fullName} className="um-detail-avatar" />
                                        <div className="um-detail-info">
                                            <h3>
                                                {(selectedUser.role === 'student' || selectedUser.role === 'applicant') 
                                                    ? (selectedUser.displayName || selectedUser.fullName) 
                                                    : selectedUser.fullName}
                                            </h3>
                                            <span className="um-detail-id">{selectedUser.studentNumber}</span>
                                            <div className="um-detail-badges">
                                                <span className="um-role-badge" style={{
                                                    background: getRoleStyle(selectedUser.role).bg,
                                                    color: getRoleStyle(selectedUser.role).text
                                                }}>
                                                    {getRoleLabel(selectedUser.role)}
                                                </span>
                                                <span className={`um-status-badge ${selectedUser.status}`}>
                                                    <span className="um-status-dot"></span>
                                                    {selectedUser.status}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="um-detail-grid">
                                        <div className="um-detail-item">
                                            <span className="um-dl"><UserIcon size={14} /> Full Name</span>
                                            <span className="um-dv">{selectedUser.fullName}</span>
                                        </div>
                                        <div className="um-detail-item">
                                            <span className="um-dl"><Mail size={14} /> Email</span>
                                            <span className="um-dv">{selectedUser.email}</span>
                                        </div>
                                        <div className="um-detail-item">
                                            <span className="um-dl"><Phone size={14} /> Phone</span>
                                            <span className="um-dv">{selectedUser.phone || <span className="um-not-provided">Not Provided</span>}</span>
                                        </div>
                                        <div className="um-detail-item">
                                            <span className="um-dl"><Shield size={14} /> NIC</span>
                                            <span className="um-dv">{selectedUser.nic || <span className="um-not-provided">Not Provided</span>}</span>
                                        </div>
                                        <div className="um-detail-item">
                                            <span className="um-dl"><Calendar size={14} /> Joined</span>
                                            <span className="um-dv">{selectedUser.joinDate}</span>
                                        </div>
                                        <div className="um-detail-item">
                                            <span className="um-dl"><Calendar size={14} /> Last Login</span>
                                            <span className="um-dv">{new Date(selectedUser.lastLogin).toLocaleString()}</span>
                                        </div>
                                    </div>

                                    {selectedUser.courses.length > 0 && (
                                        <div className="um-detail-courses">
                                            <h4><BookOpen size={16} /> Enrolled Courses</h4>
                                            <div className="um-dc-list">
                                                {selectedUser.courses.map((course, idx) => (
                                                    <div className="um-dc-item" key={idx}>
                                                        <BookOpen size={14} />
                                                        <span>{course}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {isEditMode && (
                            <div className="um-modal-footer-integrated">
                                <button type="button" className="um-btn-cancel" onClick={() => setIsEditMode(false)} disabled={isLoading}>Discard Changes</button>
                                <button type="submit" form="edit-user-form" className="um-btn-create" style={{ background: 'linear-gradient(to right, #2563EB, #1D4ED8)' }} disabled={isLoading}>
                                    {isLoading ? 'Saving...' : <><Save size={16} /> Save Changes</>}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            { }
            {showResetConfirmModal && userToReset && (
                <div className="um-modal-overlay" onClick={() => { setShowResetConfirmModal(false); setUserToReset(null); }}>
                    <div className="um-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
                        <div className="um-modal-header" style={{ padding: '20px 24px' }}>
                            <div>
                                <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#1E293B', fontSize: '18px', fontWeight: 700 }}>
                                    <Key size={20} style={{ color: 'var(--primary-color)' }} /> Confirm Reset Password
                                </h2>
                                <p style={{ fontSize: '13px', color: '#64748B', marginTop: '4px', margin: 0 }}>
                                    Are you sure you want to reset this user's password?
                                </p>
                            </div>
                            <button className="um-modal-close" onClick={() => { setShowResetConfirmModal(false); setUserToReset(null); }}>
                                <X size={20} />
                            </button>
                        </div>
                        <div className="um-modal-body" style={{ padding: '20px 24px' }}>
                            <div className="um-info-banner" style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', color: '#475569', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start', margin: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <AlertCircle size={16} style={{ color: '#F59E0B' }} />
                                    <span style={{ fontWeight: 600 }}>Account Details</span>
                                </div>
                                <div style={{ paddingLeft: '24px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    <span><strong>Name:</strong> {userToReset.fullName} {((userToReset.role === 'student' || userToReset.role === 'applicant') && userToReset.displayName) ? `(${userToReset.displayName})` : ''}</span>
                                    <span><strong>Registration ID:</strong> {userToReset.studentNumber || 'N/A'}</span>
                                    <span><strong>Default Password (NIC):</strong> {userToReset.nic || <span style={{ fontStyle: 'italic', color: '#94A3B8' }}>Not Provided</span>}</span>
                                </div>
                            </div>
                        </div>
                        <div className="um-modal-footer-integrated" style={{ padding: '16px 24px' }}>
                            <button type="button" className="um-btn-cancel" style={{ height: '40px', minWidth: '100px', padding: '0 20px' }} onClick={() => { setShowResetConfirmModal(false); setUserToReset(null); }} disabled={isLoading}>
                                Cancel
                            </button>
                            <button type="button" className="um-btn-create" style={{ height: '40px', minWidth: '160px', padding: '0 20px', background: 'linear-gradient(135deg, var(--primary-color), var(--primary-hover))' }} onClick={handleConfirmResetPassword} disabled={isLoading}>
                                {isLoading ? 'Resetting...' : 'Reset Password'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Account Confirmation Modal */}
            {showDeleteConfirmModal && userToDelete && (
                <div className="um-modal-overlay" onClick={() => { setShowDeleteConfirmModal(false); setUserToDelete(null); }}>
                    <div className="um-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
                        <div className="um-modal-header" style={{ padding: '20px 24px' }}>
                            <div>
                                <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#1E293B', fontSize: '18px', fontWeight: 700 }}>
                                    <Trash2 size={20} style={{ color: '#EF4444' }} /> Confirm Delete Account
                                </h2>
                                <p style={{ fontSize: '13px', color: '#64748B', marginTop: '4px', margin: 0 }}>
                                    Are you sure you want to delete this account? <strong>This action cannot be undone.</strong>
                                </p>
                            </div>
                            <button className="um-modal-close" onClick={() => { setShowDeleteConfirmModal(false); setUserToDelete(null); }}>
                                <X size={20} />
                            </button>
                        </div>
                        <div className="um-modal-body" style={{ padding: '20px 24px' }}>
                            <div className="um-info-banner" style={{ background: '#FEF2F2', border: '1px solid #FEE2E2', color: '#991B1B', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start', margin: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <AlertCircle size={16} style={{ color: '#EF4444' }} />
                                    <span style={{ fontWeight: 600 }}>Account Details</span>
                                </div>
                                <div style={{ paddingLeft: '24px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    <span><strong>Name:</strong> {userToDelete.fullName} {((userToDelete.role === 'student' || userToDelete.role === 'applicant') && userToDelete.displayName) ? `(${userToDelete.displayName})` : ''}</span>
                                    <span><strong>Registration ID:</strong> {userToDelete.studentNumber || 'N/A'}</span>
                                    <span><strong>Role:</strong> {userToDelete.role.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}</span>
                                </div>
                            </div>
                        </div>
                        <div className="um-modal-footer-integrated" style={{ padding: '16px 24px' }}>
                            <button type="button" className="um-btn-cancel" style={{ height: '40px', minWidth: '100px', padding: '0 20px' }} onClick={() => { setShowDeleteConfirmModal(false); setUserToDelete(null); }} disabled={isLoading}>
                                Cancel
                            </button>
                            <button type="button" className="um-btn-create" style={{ height: '40px', minWidth: '160px', padding: '0 20px', background: 'linear-gradient(135deg, #EF4444, #DC2626)', boxShadow: '0 6px 16px rgba(239, 68, 68, 0.25)' }} onClick={handleConfirmDeleteUser} disabled={isLoading}>
                                {isLoading ? 'Deleting...' : 'Delete Account'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Bulk Delete Accounts Confirmation Modal */}
            {showBulkDeleteModal && selectedUsersForBulkDelete.length > 0 && (
                <div className="um-modal-overlay" onClick={() => !isLoading && setShowBulkDeleteModal(false)}>
                    <div className="um-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
                        <div className="um-modal-header" style={{ padding: '20px 24px' }}>
                            <div>
                                <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#1E293B', fontSize: '18px', fontWeight: 700 }}>
                                    <Trash2 size={20} style={{ color: '#EF4444' }} /> Confirm Bulk Delete ({selectedUsersForBulkDelete.length})
                                </h2>
                                <p style={{ fontSize: '13px', color: '#64748B', marginTop: '4px', margin: 0 }}>
                                    Are you sure you want to delete these <strong>{selectedUsersForBulkDelete.length}</strong> selected accounts? <strong>This action cannot be undone.</strong>
                                </p>
                            </div>
                            <button className="um-modal-close" onClick={() => !isLoading && setShowBulkDeleteModal(false)}>
                                <X size={20} />
                            </button>
                        </div>
                        <div className="um-modal-body" style={{ padding: '20px 24px' }}>
                            <div className="um-info-banner" style={{ background: '#FEF2F2', border: '1px solid #FEE2E2', color: '#991B1B', display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'stretch', margin: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <AlertCircle size={16} style={{ color: '#EF4444', flexShrink: 0 }} />
                                    <span style={{ fontWeight: 600 }}>Accounts Selected for Permanent Deletion</span>
                                </div>
                                <div className="um-bulk-delete-list">
                                    {selectedUsersForBulkDelete.map(u => (
                                        <div key={u.id} className="um-bulk-delete-item">
                                            <span>
                                                <strong>{(u.role === 'student' || u.role === 'applicant') ? (u.displayName || u.fullName) : u.fullName}</strong>
                                                {u.studentNumber ? ` (${u.studentNumber})` : ''}
                                            </span>
                                            <span className="um-bulk-delete-role">{getRoleLabel(u.role)}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                        <div className="um-modal-footer-integrated" style={{ padding: '16px 24px' }}>
                            <button type="button" className="um-btn-cancel" style={{ height: '40px', minWidth: '100px', padding: '0 20px' }} onClick={() => setShowBulkDeleteModal(false)} disabled={isLoading}>
                                Cancel
                            </button>
                            <button type="button" className="um-btn-create" style={{ height: '40px', minWidth: '180px', padding: '0 20px', background: 'linear-gradient(135deg, #EF4444, #DC2626)', boxShadow: '0 6px 16px rgba(239, 68, 68, 0.25)' }} onClick={handleConfirmBulkDelete} disabled={isLoading}>
                                {isLoading ? 'Deleting...' : `Delete ${selectedUsersForBulkDelete.length} User${selectedUsersForBulkDelete.length === 1 ? '' : 's'}`}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Applicant Approval Stages Modal */}
            {showApprovalStagesModal && applicantStagesUser && (
                <div className="um-modal-overlay" onClick={() => { setShowApprovalStagesModal(false); setApplicantStagesUser(null); }}>
                    <div className="um-modal" style={{ maxWidth: '560px' }} onClick={(e) => e.stopPropagation()}>
                        <div className="um-modal-header">
                            <div>
                                <h2>Application Approval Progress</h2>
                                <p>Track the verification and approval stages completed for this applicant.</p>
                            </div>
                            <button className="um-modal-close" onClick={() => { setShowApprovalStagesModal(false); setApplicantStagesUser(null); }}>
                                <X size={20} />
                            </button>
                        </div>
                        <div className="um-modal-body">
                            {stagesLoading ? (
                                <div className="um-loading" style={{ padding: '40px 0' }}>
                                    <div className="um-spinner"></div>
                                    <p>Loading approval stages...</p>
                                </div>
                            ) : (
                                <>
                                    <div className="um-applicant-card">
                                        <div className="um-applicant-card-col">
                                            <h4>Applicant Details</h4>
                                            <span style={{ fontSize: '13px', color: '#1E293B', fontWeight: 600 }}>
                                                {(applicantStagesUser.role === 'student' || applicantStagesUser.role === 'applicant') 
                                                    ? (applicantStagesUser.displayName || applicantStagesUser.fullName) 
                                                    : applicantStagesUser.fullName}
                                            </span>
                                            <span style={{ fontSize: '12px', color: '#64748B' }}>{applicantStagesUser.email}</span>
                                            <span style={{ fontSize: '12px', color: '#64748B' }}>NIC: {applicantStagesUser.nic || 'N/A'}</span>
                                        </div>
                                        <div className="um-applicant-card-col">
                                            <h4>Application Details</h4>
                                            {applicantApplication ? (
                                                <>
                                                    <span style={{ fontSize: '13px', color: '#1E293B', fontWeight: 600 }}>{applicantApplication.course?.title || 'Unknown Course'}</span>
                                                    <span style={{ fontSize: '12px', color: '#64748B' }}>Batch: {applicantApplication.batch?.name || 'N/A'}</span>
                                                    <span style={{ fontSize: '12px', color: '#64748B' }}>
                                                        Current Status: <strong style={{ color: applicantApplication.status === 'rejected' ? '#EF4444' : (applicantApplication.status === 'approved' || (applicantApplication.approval_level || 0) === 3 ? '#10B981' : '#F59E0B') }}>
                                                            {applicantApplication.status === 'rejected' ? 'Rejected' : (applicantApplication.status === 'approved' || (applicantApplication.approval_level || 0) === 3 ? 'Approved' : 'In Review')}
                                                        </strong>
                                                    </span>
                                                </>
                                            ) : (
                                                <span style={{ fontSize: '12px', color: '#94A3B8', fontStyle: 'italic' }}>No application data</span>
                                            )}
                                        </div>
                                    </div>

                                    {!applicantApplication ? (
                                        <div className="um-info-banner" style={{ background: '#FFFBEB', border: '1px solid #FDE68A', color: '#B45309', margin: 0 }}>
                                            <AlertTriangle size={16} />
                                            <span>No active application record was found for this applicant user.</span>
                                        </div>
                                    ) : (
                                        <div className="um-stages-timeline">
                                            {(() => {
                                                const approvalLevel = applicantApplication.approval_level || 0;
                                                const isRejected = applicantApplication.status === 'rejected';

                                                const steps = [
                                                    {
                                                        id: 1,
                                                        title: 'Application Submitted',
                                                        description: 'The course application has been successfully submitted online.',
                                                        date: applicantApplication.created_at ? new Date(applicantApplication.created_at).toLocaleDateString() : 'N/A',
                                                        status: 'completed',
                                                        icon: <FileText size={16} />
                                                    },
                                                    {
                                                        id: 2,
                                                        title: 'Document Verification (Secretary)',
                                                        description: 'Initial review of documents and academic requirements.',
                                                        date: approvalLevel >= 1 ? new Date(applicantApplication.secretary_approved_at || Date.now()).toLocaleDateString() : 'Pending',
                                                        status: isRejected && approvalLevel === 0 ? 'rejected' : (approvalLevel >= 1 ? 'completed' : 'pending'),
                                                        icon: <Clock size={16} />,
                                                        approver: applicantApplication.secretary_approver?.full_name,
                                                        comment: isRejected && approvalLevel === 0 ? applicantApplication.secretary_comment : null
                                                    },
                                                    {
                                                        id: 3,
                                                        title: 'Coordinator Approval',
                                                        description: 'Academic qualification and intake review by the Course Coordinator.',
                                                        date: approvalLevel >= 2 ? new Date(applicantApplication.coordinator_approved_at || Date.now()).toLocaleDateString() : 'Pending',
                                                        status: isRejected && approvalLevel === 1 ? 'rejected' : (approvalLevel >= 2 ? 'completed' : 'pending'),
                                                        icon: <Clock size={16} />,
                                                        approver: applicantApplication.coordinator_approver?.full_name,
                                                        comment: isRejected && approvalLevel === 1 ? applicantApplication.coordinator_comment : null
                                                    },
                                                    {
                                                        id: 4,
                                                        title: 'Final Director Approval & Account Generation',
                                                        description: 'Final sign-off by Director and automatic user account generation.',
                                                        date: approvalLevel >= 3 ? new Date(applicantApplication.director_approved_at || Date.now()).toLocaleDateString() : 'Pending',
                                                        status: isRejected && approvalLevel === 2 ? 'rejected' : (approvalLevel >= 3 ? 'completed' : 'pending'),
                                                        icon: <Shield size={16} />,
                                                        approver: applicantApplication.director_approver?.full_name,
                                                        comment: isRejected && approvalLevel === 2 ? applicantApplication.director_comment : null
                                                    }
                                                ];

                                                return steps.map((step) => (
                                                    <div className="um-timeline-item" key={step.id}>
                                                        <div className="um-timeline-indicator">
                                                            <div className={`um-timeline-circle ${step.status}`}>
                                                                {step.status === 'completed' ? <CheckCircle2 size={16} /> : (step.status === 'rejected' ? <XCircle size={16} /> : step.icon)}
                                                            </div>
                                                            <div className="um-timeline-line"></div>
                                                        </div>
                                                        <div className="um-timeline-content">
                                                            <div className="um-timeline-header">
                                                                <span className="um-timeline-title">{step.title}</span>
                                                                <span className={`um-timeline-status-badge ${step.status}`}>{step.status}</span>
                                                            </div>
                                                            <p className="um-timeline-desc">{step.description}</p>
                                                            <div className="um-timeline-meta">
                                                                <span>Date: <strong>{step.date}</strong></span>
                                                                {step.approver && (
                                                                    <span>Reviewed By: <strong>{step.approver}</strong></span>
                                                                )}
                                                            </div>
                                                            {step.comment && (
                                                                <div className="um-timeline-comment-box rejected">
                                                                    <strong>Rejection Reason:</strong> {step.comment}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                ));
                                            })()}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                        <div className="um-modal-footer-integrated" style={{ padding: '16px 28px' }}>
                            <button type="button" className="um-btn-cancel" style={{ height: '40px', minWidth: '100px', padding: '0 20px', marginLeft: 'auto' }} onClick={() => { setShowApprovalStagesModal(false); setApplicantStagesUser(null); }}>
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
