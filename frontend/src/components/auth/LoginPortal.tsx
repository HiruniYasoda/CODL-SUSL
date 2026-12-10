import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, ArrowRight, BookOpen, ArrowLeft, ChevronRight, Eye, EyeOff, FileSearch } from 'lucide-react';
import { authService } from '../../services/apiService';
import { SupportBubble } from '../student-portal/SupportBubble';
import './LoginPortal.css';

export const LoginPortal: React.FC = () => {
    const navigate = useNavigate();

    useEffect(() => {
        const token = sessionStorage.getItem('token');
        const userStr = sessionStorage.getItem('user');
        if (token && userStr) {
            const user = JSON.parse(userStr);
            if (user.role === 'student') {
                navigate('/dashboard', { replace: true });
            } else if (user.role === 'applicant') {
                navigate('/applicant-dashboard', { replace: true });
            } else {
                navigate('/admin/dashboard', { replace: true });
            }
        }
    }, [navigate]);

    const [activeView, setActiveView] = useState<'selection' | 'existing'>('selection');
    const [regNumber, setRegNumber] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        try {
            const data = await authService.login({ login: regNumber, password });

            if (data.user.role !== 'student') {
                try { await authService.logout(); } catch (_) { }
                if (data.user.role === 'applicant') {
                    setError('Applicants can track their application using the Check Application Status section.');
                } else {
                    setError('This portal is for students only. Please use the Staff Portal to sign in.');
                }
                setIsLoading(false);
                return;
            }

            sessionStorage.setItem('token', data.access_token);
            sessionStorage.setItem('user', JSON.stringify(data.user));
            sessionStorage.setItem('adminRole', data.user.role);

            navigate('/dashboard');
        } catch (err: any) {
            setError(err.response?.data?.message || 'Invalid credentials. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <>
            <div className="login-form-container">
                    <div className="welcome-header desktop-only">
                        <h2 className="welcome-title">Welcome to CODL</h2>
                        <p className="welcome-subtitle">
                            {activeView === 'selection'
                                ? 'Please select your relevant portal to continue'
                                : 'Login to your official student workspace'}
                        </p>
                    </div>


                    {activeView === 'selection' && (
                        <div className="auth-cards-wrapper fade-in-up">
                            <div className="auth-card selection-card primary-portal-card" onClick={() => { setError(''); setActiveView('existing'); }}>
                                <div className="auth-card-header" style={{ marginBottom: 0 }}>
                                    <div className="icon-wrapper purple-icon">
                                        <GraduationCap size={20} />
                                    </div>
                                    <div className="header-text" style={{ flexGrow: 1 }}>
                                        <h3>Student Login</h3>
                                        <p>Access student workspace</p>
                                    </div>
                                    <div className="action-chevron">
                                        <ChevronRight size={18} />
                                    </div>
                                </div>
                            </div>

                            <div className="portal-section-divider" aria-hidden="true"></div>

                            <div className="applicant-actions-row">
                                <div className="auth-card selection-card compact-action-card apply-action-card" onClick={() => navigate('/apply')}>
                                    <div className="auth-card-header" style={{ marginBottom: 0 }}>
                                        <div className="icon-wrapper green-icon">
                                            <BookOpen size={20} />
                                        </div>
                                        <div className="header-text" style={{ flexGrow: 1 }}>
                                            <h3>Apply for New Course</h3>
                                            <p>Start a new course application</p>
                                        </div>
                                        <span className="compact-card-cta green-cta">
                                            Apply <ArrowRight size={13} />
                                        </span>
                                    </div>
                                </div>

                                <div className="auth-card selection-card compact-action-card track-action-card" onClick={() => navigate('/track-application')}>
                                    <div className="auth-card-header" style={{ marginBottom: 0 }}>
                                        <div className="icon-wrapper blue-icon">
                                            <FileSearch size={20} />
                                        </div>
                                        <div className="header-text" style={{ flexGrow: 1 }}>
                                            <h3>Check Application Status</h3>
                                            <p>Track status using your NIC</p>
                                        </div>
                                        <span className="compact-card-cta blue-cta">
                                            Track <ArrowRight size={13} />
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeView === 'existing' && (
                        <div className="auth-view-container fade-in-up">
                            <button className="back-selection-btn" onClick={() => { setError(''); setActiveView('selection'); }}>
                                <ArrowLeft size={16} /> Back to Selection
                            </button>

                            <div className="auth-card existing-student-card">
                                <div className="card-top-indicator"></div>
                                <div className="auth-card-header">
                                    <div className="icon-wrapper purple-icon">
                                        <GraduationCap size={20} />
                                    </div>
                                    <div className="header-text">
                                        <h3>Student Login</h3>
                                        <p>Access your student workspace</p>
                                    </div>
                                </div>

                                <form className="auth-form" onSubmit={handleLogin}>
                                    {error && (
                                        <div style={{ color: '#DC2626', background: '#FEF2F2', padding: '10px', borderRadius: '8px', marginBottom: '15px', fontSize: '14px' }}>
                                            {error}
                                        </div>
                                    )}
                                     <div className="form-group">
                                         <label>Registration Number</label>
                                         <input
                                             type="text"
                                             value={regNumber}
                                             onChange={(e) => setRegNumber(e.target.value)}
                                             required
                                             disabled={isLoading}
                                         />
                                     </div>

                                     <div className="form-group">
                                         <label>Password</label>
                                         <div className="password-input-wrapper">
                                             <input
                                                 type={showPassword ? "text" : "password"}
                                                 value={password}
                                                 onChange={(e) => setPassword(e.target.value)}
                                                 required
                                                 disabled={isLoading}
                                             />
                                             <button
                                                 type="button"
                                                 className="password-toggle-btn"
                                                 onClick={() => setShowPassword(!showPassword)}
                                                 tabIndex={-1}
                                                 disabled={isLoading}
                                             >
                                                 {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                             </button>
                                         </div>
                                     </div>


                                    <div className="form-options">
                                        <label className="remember-me">
                                            <input type="checkbox" />
                                            <span>Remember me</span>
                                        </label>
                                         <span 
                                             className="forgot-password" 
                                             onClick={() => navigate('/forgot-password')}
                                             style={{ cursor: 'pointer' }}
                                         >
                                             Forgot Password?
                                         </span>
                                    </div>

                                     <button type="submit" className="btn-primary auth-submit-btn" disabled={isLoading}>
                                         {isLoading ? (
                                             <>
                                                 <span className="btn-spinner"></span>
                                                 <span>Signing In...</span>
                                             </>
                                         ) : (
                                             <>
                                                 <span>Sign In</span>
                                                 <ArrowRight size={18} />
                                             </>
                                         )}
                                     </button>
                                </form>
                            </div>
                        </div>
                    )}



                </div>
                <SupportBubble />
            </>
        );
};
