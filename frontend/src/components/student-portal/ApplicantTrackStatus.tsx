import React, { useEffect, useState } from 'react';
import { FileText, Clock, ShieldAlert, CheckCircle2, ArrowLeft, XCircle, Search, FileSearch, ChevronDown, Calendar, Layers, GraduationCap, ClipboardCheck } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ContentLoader } from '../common/ContentLoader';
import { courseApplicationService } from '../../services/apiService';
import { toast } from '../../utils/toast';
import './ApplicantDashboard.css';

export const ApplicantTrackStatus: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const locationState = (location.state as { nic?: string; application?: any; justSubmitted?: boolean } | null) || null;
    const isAuthenticated = Boolean(sessionStorage.getItem('token') && sessionStorage.getItem('user'));
    const [applications, setApplications] = useState<any[]>(
        locationState?.application ? [locationState.application] : []
    );
    const [expandedAppId, setExpandedAppId] = useState<string | number | null>(
        locationState?.application?.id ?? null
    );
    const [nicInput, setNicInput] = useState<string>(locationState?.nic || sessionStorage.getItem('trackedNic') || '');
    const [lookupError, setLookupError] = useState<string>('');
    const [isSearching, setIsSearching] = useState<boolean>(false);
    const [isLoading, setIsLoading] = useState(!locationState?.application);

    const handleDownloadApplication = async (app: any) => {
        if (!app) return;


        const { default: jsPDF } = await import('jspdf');
        const { default: html2canvas } = await import('html2canvas');

        const olRows = (app.ol_subjects || [])
            .map((sub: any) => `<tr><td>${sub.subject}</td><td style="text-align:center; font-weight:bold;">${sub.grade}</td></tr>`)
            .join('');

        const alRows = (app.al_subjects || [])
            .map((sub: any) => `<tr><td>${sub.subject}</td><td style="text-align:center; font-weight:bold;">${sub.grade}</td></tr>`)
            .join('');

        const olTableContent = olRows || `<tr><td colspan="2" style="text-align:center; color:#64748b;">No subjects recorded</td></tr>`;
        const alTableContent = alRows || `<tr><td colspan="2" style="text-align:center; color:#64748b;">No subjects recorded</td></tr>`;

        const otherQualificationsHTML = app.other_qualifications
            ? `
            <div class="section-title">Other Qualifications</div>
            <div class="value" style="border:none; padding:8px 0; line-height:1.6;">${app.other_qualifications}</div>
            `
            : '';

        const appId = `APP-${new Date(app.created_at).getFullYear()}-${app.id.toString().padStart(4, '0')}`;
        const submissionDate = new Date(app.created_at).toLocaleDateString();


        const sharedStyles = `
        .section-title {
            font-size: 12px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            border-bottom: 1px solid #cbd5e1;
            padding-bottom: 4px;
            margin-top: 20px;
            margin-bottom: 12px;
            color: #1e293b;
        }
        .grid-2 {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 12px 20px;
        }
        .grid-3 {
            display: grid;
            grid-template-columns: 1fr 1fr 1fr;
            gap: 12px 20px;
        }
        .field { margin-bottom: 6px; }
        .field.full-width { grid-column: span 2; }
        .label {
            font-weight: 600;
            color: #475569;
            font-size: 10px;
            text-transform: uppercase;
            margin-bottom: 2px;
            display: block;
        }
        .value {
            font-size: 12px;
            color: #0f172a;
            padding: 4px 0;
            border-bottom: 1px dotted #e2e8f0;
            min-height: 18px;
        }
        table { width: 100%; border-collapse: collapse; margin-top: 8px; margin-bottom: 12px; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; font-size: 12px; }
        th { background-color: #f8fafc; font-weight: 600; color: #334155; font-size: 10px; text-transform: uppercase; }
        .qual-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
        .declaration { margin-top: 30px; border: 1px solid #e2e8f0; padding: 15px; border-radius: 6px; background-color: #f8fafc; }
        .declaration p { margin: 0 0 12px 0; text-align: justify; font-size: 11px; color: #475569; line-height: 1.5; }
        .sig-block { display: flex; justify-content: space-between; margin-top: 25px; }
        .sig-line { width: 180px; border-top: 1px solid #0f172a; text-align: center; padding-top: 4px; font-size: 11px; font-weight: 500; }
        .office-use { margin-top: 30px; border: 2px dashed #cbd5e1; padding: 15px; border-radius: 6px; }
        .office-use h4 { margin: 0 0 12px 0; text-transform: uppercase; font-size: 11px; font-weight: 700; color: #1e293b; text-align: center; }
        `;


        const createPageContainer = (htmlContent: string) => {
            const el = document.createElement('div');
            el.style.position = 'fixed';
            el.style.left = '-9999px';
            el.style.top = '0';
            el.style.width = '794px';
            el.style.background = '#fff';
            el.style.zIndex = '-1';
            el.innerHTML = `
<div style="font-family: 'Inter', Arial, Helvetica, sans-serif; color: #0f172a; line-height: 1.5; padding: 40px; font-size: 13px;">
    <style>${sharedStyles}</style>
    ${htmlContent}
</div>`;
            return el;
        };


        const page1 = createPageContainer(`
    <div style="text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 15px; margin-bottom: 25px;">
        <h1 style="font-size: 18px; font-weight: 800; margin: 0; text-transform: uppercase; letter-spacing: 0.5px;">Centre for Open and Distance Learning</h1>
        <h2 style="font-size: 13px; font-weight: 600; margin: 5px 0 0 0; color: #475569;">Sabaragamuwa University of Sri Lanka</h2>
        <h3 style="font-size: 11px; font-weight: 700; margin: 15px 0 0 0; text-transform: uppercase; color: #0f172a; background: #f1f5f9; display: inline-block; padding: 6px 16px; border-radius: 4px;">Application for Admission</h3>
    </div>

    <div style="display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 12px; color: #475569;">
        <div><strong>Application Ref:</strong> ${appId}</div>
        <div><strong>Date Submitted:</strong> ${submissionDate}</div>
    </div>

    <div class="section-title">Applied Course Details</div>
    <div class="grid-2">
        <div class="field full-width">
            <span class="label">Course Title</span>
            <div class="value">${app.course?.title || 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">Course Code</span>
            <div class="value">${app.course?.code || 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">Preferred Batch</span>
            <div class="value">${app.batch?.name || 'N/A'}</div>
        </div>
    </div>

    <div class="section-title">Personal Information</div>
    <div class="grid-2">
        <div class="field full-width">
            <span class="label">Full Name</span>
            <div class="value">${app.applicant_name || 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">Display Name</span>
            <div class="value">${app.display_name || 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">NIC Number</span>
            <div class="value">${app.applicant_nic || 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">Email Address</span>
            <div class="value">${app.applicant_email || 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">Primary Phone</span>
            <div class="value">${app.phone || 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">WhatsApp Number</span>
            <div class="value">${app.whatsapp || 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">Home Phone</span>
            <div class="value">${app.home_phone || 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">Guardian Phone</span>
            <div class="value">${app.guardian_phone || 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">Date of Birth</span>
            <div class="value">${app.dob ? app.dob.split('T')[0] : 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">Gender / Sex</span>
            <div class="value">${app.sex || 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">Civil Status</span>
            <div class="value">${app.civil_status || 'N/A'}</div>
        </div>
        <div class="field">
            <span class="label">District</span>
            <div class="value">${app.district || 'N/A'}</div>
        </div>
        <div class="field full-width">
            <span class="label">Home Address</span>
            <div class="value">${app.address || 'N/A'}</div>
        </div>
    </div>

    <div class="section-title">Employment Information</div>
    <div class="grid-2">
        <div class="field">
            <span class="label">Designation / Job Title</span>
            <div class="value">${app.employment_title || 'Not Employed'}</div>
        </div>
        <div class="field">
            <span class="label">Official Address</span>
            <div class="value">${app.official_address || 'N/A'}</div>
        </div>
    </div>
        `);


        const page2 = createPageContainer(`
    <div style="text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 15px; margin-bottom: 25px;">
        <h1 style="font-size: 18px; font-weight: 800; margin: 0; text-transform: uppercase; letter-spacing: 0.5px;">Centre for Open and Distance Learning</h1>
        <h2 style="font-size: 13px; font-weight: 600; margin: 5px 0 0 0; color: #475569;">Sabaragamuwa University of Sri Lanka</h2>
    </div>

    <div style="display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 11px; color: #94a3b8;">
        <div>Application Ref: ${appId}</div>
        <div>Page 2</div>
    </div>

    <div class="section-title">Academic Qualifications</div>
    <div class="qual-grid">
        <div>
            <div style="font-weight:700; font-size:12px; margin-bottom:5px; color:#1e293b;">G.C.E. O/L Examination</div>
            <div style="font-size:11px; color:#64748b; margin-bottom:8px;">Year: ${app.ol_year || 'N/A'} &nbsp;&bull;&nbsp; Index No: ${app.ol_index || 'N/A'}</div>
            <table>
                <thead><tr><th>Subject</th><th style="width:60px; text-align:center;">Grade</th></tr></thead>
                <tbody>${olTableContent}</tbody>
            </table>
        </div>
        <div>
            <div style="font-weight:700; font-size:12px; margin-bottom:5px; color:#1e293b;">G.C.E. A/L Examination</div>
            <div style="font-size:11px; color:#64748b; margin-bottom:8px;">Year: ${app.al_year || 'N/A'} &nbsp;&bull;&nbsp; Index No: ${app.al_index || 'N/A'}</div>
            <table>
                <thead><tr><th>Subject</th><th style="width:60px; text-align:center;">Grade</th></tr></thead>
                <tbody>${alTableContent}</tbody>
            </table>
        </div>
    </div>

    ${otherQualificationsHTML}

    <div class="declaration">
        <p>
            I hereby certify that the details provided above are true, complete, and accurate to the best of my knowledge. I understand that any false or misleading statement on this form may result in the rejection of my application or cancellation of my registration with the Sabaragamuwa University of Sri Lanka.
        </p>
        <div class="sig-block">
            <div>
                <div style="height:35px;"></div>
                <div class="sig-line">Date</div>
            </div>
            <div>
                <div style="height:35px;"></div>
                <div class="sig-line">Applicant's Signature</div>
            </div>
        </div>
    </div>

    <div class="office-use">
        <h4>For CODL Office Use Only</h4>
        <div class="grid-2">
            <div class="field">
                <span class="label">Personal Documents Verified (NIC, Birth Cert)</span>
                <div class="value" style="font-size: 11px; font-weight: bold; color: #475569;">
                    [ &nbsp; ] YES &nbsp; &nbsp; &nbsp; [ &nbsp; ] NO
                </div>
            </div>
            <div class="field">
                <span class="label">Educational Certificates Verified (O/L, A/L)</span>
                <div class="value" style="font-size: 11px; font-weight: bold; color: #475569;">
                    [ &nbsp; ] YES &nbsp; &nbsp; &nbsp; [ &nbsp; ] NO
                </div>
            </div>
        </div>
        <div style="margin-top: 25px;" class="grid-3">
            <div class="field">
                <span class="label">Verified By (Course Secretary)</span>
                <div style="height:25px;" class="value"></div>
            </div>
            <div class="field">
                <span class="label">Recommended By (Course Coordinator)</span>
                <div style="height:25px;" class="value"></div>
            </div>
            <div class="field">
                <span class="label">Approved By (Director, CODL)</span>
                <div style="height:25px;" class="value"></div>
            </div>
        </div>
    </div>
        `);

        document.body.appendChild(page1);
        document.body.appendChild(page2);


        await new Promise(resolve => setTimeout(resolve, 500));

        try {
            const canvasOpts = { scale: 2, useCORS: true, logging: false, backgroundColor: '#ffffff' };

            const canvas1 = await html2canvas(page1, canvasOpts);
            const canvas2 = await html2canvas(page2, canvasOpts);

            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();


            const img1 = canvas1.toDataURL('image/png');
            const img1Height = (canvas1.height * pdfWidth) / canvas1.width;
            pdf.addImage(img1, 'PNG', 0, 0, pdfWidth, Math.min(img1Height, pdfHeight));


            pdf.addPage();
            const img2 = canvas2.toDataURL('image/png');
            const img2Height = (canvas2.height * pdfWidth) / canvas2.width;
            pdf.addImage(img2, 'PNG', 0, 0, pdfWidth, Math.min(img2Height, pdfHeight));

            pdf.save(`CODL_Application_${appId}.pdf`);
        } catch (error) {
            console.error('PDF generation failed:', error);
            toast.error('Failed to generate PDF. Please try again.');
        } finally {
            document.body.removeChild(page1);
            document.body.removeChild(page2);
        }
    };

    const fetchByNic = async (nic: string) => {
        const trimmed = nic.trim();
        if (!trimmed) {
            setLookupError('Please enter your NIC number.');
            return;
        }
        setIsSearching(true);
        setLookupError('');
        try {
            const data = await courseApplicationService.trackByNic(trimmed);
            if (data?.application) {
                sessionStorage.setItem('trackedNic', trimmed);
                const list = Array.isArray(data.applications) && data.applications.length > 0
                    ? data.applications
                    : [data.application];
                setApplications(list);
                setExpandedAppId(list[0]?.id ?? null);
            } else {
                setApplications([]);
                setExpandedAppId(null);
                setLookupError('No application found for the provided NIC number.');
            }
        } catch (error: any) {
            setApplications([]);
            setExpandedAppId(null);
            setLookupError(error.response?.data?.message || 'No application found for the provided NIC number.');
        } finally {
            setIsSearching(false);
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (locationState?.application) {
            setIsLoading(false);
            return;
        }

        const initialNic = locationState?.nic || sessionStorage.getItem('trackedNic');
        if (!isAuthenticated) {
            if (initialNic) {
                fetchByNic(initialNic);
            } else {
                setIsLoading(false);
            }
            return;
        }

        const fetchApplication = async () => {
            try {
                const apps = await courseApplicationService.getMyApplications();
                if (apps && apps.length > 0) {
                    setApplications(apps);
                    setExpandedAppId(apps[0]?.id ?? null);
                }
            } catch (error) {
                console.error("Failed to fetch application", error);
            } finally {
                setIsLoading(false);
            }
        };
        fetchApplication();
    }, []);

    if (isLoading) {
        return <ContentLoader />;
    }

    const renderNicLookupBar = () => (
        <div className="nic-lookup-bar">
            <form
                className="nic-lookup-form"
                onSubmit={(e) => {
                    e.preventDefault();
                    fetchByNic(nicInput);
                }}
            >
                <div className="nic-lookup-heading">
                    <h3>Check Application Status</h3>
                    <p>Enter your NIC number to view your status</p>
                </div>
                <div className="nic-lookup-controls">
                    <div className="nic-input-wrapper">
                        <Search size={18} className="nic-input-icon" />
                        <input
                            type="text"
                            value={nicInput}
                            onChange={(e) => setNicInput(e.target.value)}
                            placeholder="Enter NIC (e.g. 200012345678 or 991234567V)"
                            required
                        />
                    </div>
                    <button type="submit" className="btn-primary nic-lookup-btn" disabled={isSearching}>
                        <Search size={17} />
                        {isSearching ? 'Checking...' : 'Check Status'}
                    </button>
                </div>
            </form>
        </div>
    );

    if (applications.length === 0) {
        return (
            <div className="applicant-view-container">
                <button className="back-btn" onClick={() => navigate(isAuthenticated ? '/applicant-dashboard' : '/login')}>
                    <ArrowLeft size={18} /> Back
                </button>

                {isAuthenticated ? (
                    <div className="welcome-banner-applicant" style={{ marginTop: '20px' }}>
                        <h1>No Active Application Found</h1>
                        <p>You haven't submitted any course applications yet.</p>
                    </div>
                ) : (
                    <>
                        {renderNicLookupBar()}
                        {lookupError && (
                            <div className="nic-not-found-state">
                                <div className="nic-not-found-icon">
                                    <FileSearch size={28} />
                                </div>
                                <h3>No Application Found</h3>
                                <p className="nic-not-found-msg">{lookupError}</p>
                            </div>
                        )}
                    </>
                )}
            </div>
        );
    }

    const getAppStatusMeta = (app: any) => {
        const level = app?.approval_level || 0;
        const rejected = app?.status === 'rejected';
        if (rejected) {
            return {
                text: 'Rejected',
                style: { backgroundColor: '#FEE2E2', color: '#DC2626', borderColor: '#FECDD3' }
            };
        }
        if (level === 3 || app?.status === 'approved') {
            return {
                text: 'Approved',
                style: { backgroundColor: '#DCFCE7', color: '#16A34A', borderColor: '#BBF7D0' }
            };
        }
        return {
            text: 'In Review',
            style: { backgroundColor: '#FEF9C3', color: '#CA8A04', borderColor: '#FEF08A' }
        };
    };

    const buildSteps = (app: any) => {
        const approvalLevel = app.approval_level || 0;
        const isRejected = app.status === 'rejected';
        return [
            {
                id: 1,
                title: 'Application Submitted',
                description: 'Your application has been received successfully.',
                date: new Date(app.created_at).toLocaleDateString(),
                status: 'completed',
                icon: <FileText size={20} />
            },
            {
                id: 2,
                title: 'Document Verification (Secretary)',
                description: 'Please bring original and verified copies of your NIC, Birth Certificate, and O/L & A/L certificates to the CODL branch.',
                date: approvalLevel >= 1 ? new Date(app.secretary_approved_at || Date.now()).toLocaleDateString() : 'Pending',
                status: isRejected && approvalLevel === 0 ? 'rejected' : (approvalLevel >= 1 ? 'completed' : 'pending'),
                icon: <Clock size={20} />,
                rejectReason: isRejected && approvalLevel === 0 ? app.secretary_comment : null
            },
            {
                id: 3,
                title: 'Coordinator Approval',
                description: 'Your qualifications are being reviewed by the Course Coordinator.',
                date: approvalLevel >= 2 ? new Date(app.coordinator_approved_at || Date.now()).toLocaleDateString() : 'Pending',
                status: isRejected && approvalLevel === 1 ? 'rejected' : (approvalLevel >= 2 ? 'completed' : 'pending'),
                icon: <Clock size={20} />,
                rejectReason: isRejected && approvalLevel === 1 ? app.coordinator_comment : null
            },
            {
                id: 4,
                title: 'Final Director Approval & Account Generation',
                description: 'Final review by the Director. Once approved, your student account will be generated.',
                date: approvalLevel >= 3 ? new Date(app.director_approved_at || Date.now()).toLocaleDateString() : 'Pending',
                status: isRejected && approvalLevel === 2 ? 'rejected' : (approvalLevel >= 3 ? 'completed' : 'pending'),
                icon: <ShieldAlert size={20} />,
                credentials: approvalLevel >= 3 ? {
                    regNo: app.generated_student_number,
                    password: app.applicant_nic
                } : null,
                rejectReason: isRejected && approvalLevel === 2 ? app.director_comment : null
            }
        ];
    };

    const primaryNic = applications[0]?.applicant_nic || nicInput;

    return (
        <div className="applicant-view-container">
            <button className="back-btn" onClick={() => navigate(isAuthenticated ? '/applicant-dashboard' : '/login')}>
                <ArrowLeft size={18} /> Back
            </button>
            {!isAuthenticated && renderNicLookupBar()}
            {locationState?.justSubmitted && (
                <div style={{
                    marginTop: '16px',
                    marginBottom: '20px',
                    padding: '14px 18px',
                    backgroundColor: '#ECFDF5',
                    border: '1px solid #A7F3D0',
                    borderRadius: '10px',
                    color: '#065F46',
                    fontSize: '14px',
                    fontWeight: 500
                }}>
                    Your application has been submitted! You can return to the login portal anytime and check your status using your NIC number (<strong>{primaryNic}</strong>).
                </div>
            )}

            <div className="applications-accordion-section">
                <div className="applicant-list-header" style={{ marginBottom: '16px' }}>
                    <div>
                        <h3 className="section-title" style={{ fontSize: '20px' }}>
                            Submitted Applications ({applications.length})
                        </h3>
                        <p className="applicant-list-subtitle">
                            Click any application card to view its progress timeline and download details.
                        </p>
                    </div>
                </div>

                <div className="applications-accordion-list">
                    {applications.map((appItem: any) => {
                        const isExpanded = expandedAppId === appItem.id;
                        const statusMeta = getAppStatusMeta(appItem);
                        const itemAppId = `APP-${new Date(appItem.created_at).getFullYear()}-${String(appItem.id).padStart(4, '0')}`;
                        const steps = buildSteps(appItem);
                        const completedStages = appItem.status === 'rejected'
                            ? Math.min(4, (appItem.approval_level || 0) + 1)
                            : Math.min(4, (appItem.approval_level || 0) + 1);
                        const statusKey = appItem.status === 'rejected'
                            ? 'rejected'
                            : ((appItem.approval_level || 0) >= 3 || appItem.status === 'approved' ? 'approved' : 'review');

                        return (
                            <div
                                key={appItem.id}
                                className={`app-accordion-card status-${statusKey} ${isExpanded ? 'expanded' : ''}`}
                            >
                                <button
                                    type="button"
                                    className="app-accordion-header"
                                    onClick={() => setExpandedAppId(isExpanded ? null : appItem.id)}
                                    aria-expanded={isExpanded}
                                >
                                    <div className="app-accordion-left">
                                        <div className="app-accordion-course-icon">
                                            <GraduationCap size={20} />
                                        </div>
                                        <div className="app-accordion-summary">
                                            <div className="app-accordion-meta-row">
                                                <span className="app-accordion-id">{itemAppId}</span>
                                                <span className="app-accordion-meta-item">
                                                    <Calendar size={13} /> {new Date(appItem.created_at).toLocaleDateString()}
                                                </span>
                                                <span className="app-accordion-meta-item">
                                                    <Layers size={13} /> {appItem.batch?.name || 'N/A'}
                                                </span>
                                            </div>
                                            <h4 className="app-accordion-course">
                                                {appItem.course?.title || 'Unknown Course'}
                                            </h4>
                                        </div>
                                    </div>

                                    <div className="app-accordion-right">
                                        <div className="app-mini-progress" title={`Stage ${completedStages} of 4`}>
                                            <div className="app-mini-progress-bars">
                                                {[1, 2, 3, 4].map((stageNum) => {
                                                    const isRejectedStage = appItem.status === 'rejected' && stageNum === (appItem.approval_level || 0) + 2;
                                                    const isDoneStage = stageNum <= completedStages;
                                                    return (
                                                        <span
                                                            key={stageNum}
                                                            className={`mini-bar ${isRejectedStage ? 'rejected' : (isDoneStage ? 'done' : '')}`}
                                                        />
                                                    );
                                                })}
                                            </div>
                                            <span className="app-mini-progress-label">Stage {completedStages}/4</span>
                                        </div>
                                        <span className="status-badge-inline app-status-pill" style={statusMeta.style}>
                                            <span className="status-pill-dot" />
                                            {statusMeta.text}
                                        </span>
                                        <span className={`app-accordion-chevron ${isExpanded ? 'rotated' : ''}`}>
                                            <ChevronDown size={18} />
                                        </span>
                                    </div>
                                </button>

                                {isExpanded && (
                                    <div className="app-accordion-body">
                                        <div className="app-accordion-body-top">
                                            <span className="app-body-stage-hint">
                                                Approval Timeline ({completedStages} of 4 stages completed)
                                            </span>
                                            <button
                                                type="button"
                                                className="app-pdf-outline-btn"
                                                onClick={() => handleDownloadApplication(appItem)}
                                            >
                                                <FileText size={16} /> Download Filled Application (PDF)
                                            </button>
                                        </div>

                                        <div className="timeline-container">
                                            {steps.map((step, index) => (
                                                <div className={`timeline-step ${step.status}`} key={step.id}>
                                                    <div className="step-indicator">
                                                        <div className="step-icon">
                                                            {step.status === 'completed' ? <CheckCircle2 size={20} /> : (step.status === 'rejected' ? <XCircle size={20} /> : step.icon)}
                                                        </div>
                                                        {index < steps.length - 1 && <div className="step-line"></div>}
                                                    </div>
                                                    <div className="step-content">
                                                        <div className="step-title-row">
                                                            <h4 className="step-title">{step.title}</h4>
                                                            <span className="step-date">{step.date}</span>
                                                        </div>
                                                        <p className="step-desc">{step.description}</p>

                                                        {step.status === 'rejected' && (
                                                            <div style={{
                                                                marginTop: '10px',
                                                                padding: '10px 14px',
                                                                backgroundColor: '#FEF2F2',
                                                                border: '1px solid #FECDD3',
                                                                borderRadius: '8px',
                                                                color: '#9F1239',
                                                                fontSize: '13px',
                                                                fontWeight: 500,
                                                                lineHeight: 1.5,
                                                                textAlign: 'left'
                                                            }}>
                                                                <strong style={{ color: '#E11D48' }}>Rejection Reason:</strong> {step.rejectReason || 'No reason provided. Please contact the CODL registry for details.'}
                                                            </div>
                                                        )}

                                                        {step.credentials && (
                                                            <div className="credentials-box" style={{ backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', padding: '16px', borderRadius: '8px', marginTop: '12px', marginBottom: '12px' }}>
                                                                <h4 style={{ margin: '0 0 10px 0', color: '#16A34A', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                    <CheckCircle2 size={18} /> Student Account Created!
                                                                </h4>
                                                                <p style={{ margin: '0 0 6px 0', color: '#0F172A' }}><strong>Reg no (Index No):</strong> {step.credentials.regNo}</p>
                                                                <p style={{ margin: '0 0 10px 0', color: '#0F172A' }}><strong>Password:</strong> {step.credentials.password} <em>(Your NIC)</em></p>
                                                                <p style={{ margin: '0', fontSize: '13px', color: '#475569', lineHeight: '1.5' }}>
                                                                    You can change your password in account settings after logging in.
                                                                </p>

                                                                <button
                                                                    className="btn-primary"
                                                                    onClick={() => {
                                                                        sessionStorage.removeItem('token');
                                                                        sessionStorage.removeItem('user');
                                                                        sessionStorage.removeItem('adminRole');
                                                                        navigate('/login');
                                                                    }}
                                                                    style={{ marginTop: '14px', width: '100%', padding: '11px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}
                                                                >
                                                                    Log into Student Portal
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="card-box info-card applicant-shared-info-card">
                    <div className="shared-info-header">
                        <div className="shared-info-icon">
                            <ClipboardCheck size={20} />
                        </div>
                        <div>
                            <h3>Next Steps & Required Documents</h3>
                            <p style={{ margin: 0 }}>
                                Once approved by all levels, your official <strong>Registration Number</strong> and <strong>Password</strong> will be issued to log into the Student Portal.
                            </p>
                        </div>
                    </div>

                    <div className="required-docs-box">
                        <h4>Documents for Verification (Bring originals & copies to CODL registry)</h4>
                        <div className="required-docs-grid">
                            <div className="required-doc-item">
                                <CheckCircle2 size={15} />
                                <span>National Identity Card (NIC)</span>
                            </div>
                            <div className="required-doc-item">
                                <CheckCircle2 size={15} />
                                <span>Birth Certificate</span>
                            </div>
                            <div className="required-doc-item">
                                <CheckCircle2 size={15} />
                                <span>O/L & A/L Certificates</span>
                            </div>
                            <div className="required-doc-item">
                                <CheckCircle2 size={15} />
                                <span>Other Qualification Certificates</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
