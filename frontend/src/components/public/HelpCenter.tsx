import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
    ArrowLeft, Search, HelpCircle, BookOpen, FileText, Calendar,
    RefreshCw, Mail, UserPlus, AlertTriangle, Info, ChevronDown, PlayCircle
} from 'lucide-react';
import './HelpCenter.css';

interface Guide {
    id: string;
    titleEn: string;
    titleSi: string;
    descEn: string;
    descSi: string;
    icon: any;
    color: string;
    videoId: string;
    introEn: string;
    introSi: string;
    notesEn?: string[];
    notesSi?: string[];
}

export const HelpCenter: React.FC = () => {
    const { guideId } = useParams<{ guideId?: string }>();
    const lang = 'en';

    const [searchTerm, setSearchTerm] = useState('');
    const [expandedGuideId, setExpandedGuideId] = useState<string | null>(guideId || 'create-account');

    useEffect(() => {
        if (guideId) {
            setExpandedGuideId(guideId);
        }
    }, [guideId]);

    const branding = {
        title: 'CODL Student Help Center',
        subtitle: 'Access step-by-step guides and documentation to navigate the educational portals easily.',
        searchPlaceholder: 'Search for guides, processes...',
        backLabel: 'Back to Login',
        categoriesTitle: 'Help Guides',
        notesLabel: 'Important Notes',
        noResults: 'No guides match your search criteria.',
        videoAlertSi: 'මෙම මාර්ගෝපදේශය සඳහා වන උපදෙස් වීඩියෝව දැනට සූදානම් වෙමින් පවතී.',
        videoAlertEn: 'The instructional video for this guide is currently being prepared.'
    };


    const guides: Guide[] = [
        {
            id: 'create-account',
            titleEn: 'Create an Account',
            titleSi: 'ගිණුමක් සාදා ගන්නා ආකාරය',
            descEn: 'Setup and activate your new applicant workspace',
            descSi: 'අයදුම්කරුගේ නව ගිණුම සකසා සක්‍රිය කරන ආකාරය',
            icon: UserPlus,
            color: 'var(--primary-color)',
            videoId: 'ezbJwaLmOeM',
            introEn: 'To access CODL student features and submit applications, you need to create a secure personal portal. Watch the guide video below.',
            introSi: 'CODL ශිෂ්‍ය පහසුකම් භාවිතා කිරීමට සහ අයදුම්පත් ඉදිරිපත් කිරීමට, ඔබ ආරක්ෂිත පුද්ගලික ද්වාරයක් සෑදිය යුතුය. මේ සඳහා පහත වීඩියෝ මාර්ගෝපදේශය නරඹන්න.',
            notesEn: [
                'Always use your active personal Google Mail (Gmail) account for registration.',
                'System alerts and confirmations will be sent directly to your registered email address.'
            ],
            notesSi: [
                'ලියාපදිංචි වීමේදී සැමවිටම ඔබගේ සක්‍රීය පුද්ගලික Gmail ගිණුම භාවිතා කරන්න.',
                'ආයතනික නිවේදන සියල්ල ඔබගේ මෙම විද්‍යුත් තැපෑලට එවනු ලැබේ.'
            ]
        },
        {
            id: 'course-registration',
            titleEn: 'Register for a Course',
            titleSi: 'පාඨමාලාවකට ලියාපදිංචි වන ආකාරය',
            descEn: 'Search and apply for available academic programs',
            descSi: 'පවතින අධ්‍යයන පාඨමාලා සඳහා අයදුම් කරන ආකාරය',
            icon: BookOpen,
            color: '#3B82F6',
            videoId: '',
            introEn: 'View and enroll in new academic degrees, diplomas, or certificate programs offered by the Centre for Distance Learning. Watch the guide video below.',
            introSi: 'බාහිර හා දුරස්ථ අධ්‍යාපන මධ්‍යස්ථානය මඟින් පිරිනමනු ලබන නව උපාධි, ඩිප්ලෝමා හෝ සහතික පත්‍ර පාඨමාලාවකට ලියාපදිංචි වීමට අදාළ උපදෙස් මාලාව පහත වීඩියෝවෙන් නරඹන්න.',
            notesEn: [
                'Review all entry qualification prerequisites before starting your application.',
                'Upload certified, scanned copies of your school certificates and relevant documents.'
            ],
            notesSi: [
                'අයදුම්පත පුරවා අවසානයේ සහතික කරන ලද සාමාන්‍ය පෙළ සහ උසස් පෙළ සහතික පත් උඩුගත කරන්න.'
            ]
        },
        {
            id: 'exam-application',
            titleEn: 'Apply for an Examination',
            titleSi: 'විභාගයක් සඳහා අයදුම් කරන ආකාරය',
            descEn: 'Register for end-of-semester subject evaluations',
            descSi: 'වාර අවසාන විභාග ඇගයීම් සඳහා අයදුම්පත් ඉදිරිපත් කරන ආකාරය',
            icon: FileText,
            color: '#10B981',
            videoId: '',
            introEn: 'Students must register and apply for their registered subject examinations before academic deadlines. Watch the guide video below.',
            introSi: 'ශිෂ්‍යයන් අධ්‍යයන කාලසීමාවන්ට පෙර තමන් ලියාපදිංචි විෂයයන් සඳහා වන විභාග අයදුම්පත් ඉදිරිපත් කිරීමේ ක්‍රියාවලිය පහත වීඩියෝවෙන් නරඹන්න.',
            notesEn: [
                'Make sure you satisfy the minimum attendance requirements of 80% to be eligible.',
                'Late submissions after the deadline will not be accepted under any circumstances.'
            ],
            notesSi: [
                'විභාගය සඳහා අවම වශයෙන් 80% ක පැමිණීමේ ප්‍රතිශතයක් සපුරා තිබිය යුතුය.'
            ]
        },
        {
            id: 'postponement-request',
            titleEn: 'Submit a Postponement Request',
            titleSi: 'විභාගය කල් දැමීම සඳහා ඉල්ලීමක් කරන ආකාරය',
            descEn: 'Request exam deferrals due to medical or personal emergencies',
            descSi: 'හදිසි අවස්ථාවන් හේතුවෙන් විභාග කල් දැමීම සඳහා ඉල්ලුම් කරන ආකාරය',
            icon: Calendar,
            color: '#F59E0B',
            videoId: '',
            introEn: 'If you cannot sit for an exam due to serious medical issues or personal emergencies, request an official postponement. Watch the guide video below.',
            introSi: 'වෛද්‍යමය හේතූන් හෝ හදිසි පුද්ගලික අවශ්‍යතාවක් නිසා විභාගයකට පෙනී සිටීමට නොහැකි නම්, නිල කල් දැමීමේ ඉල්ලීමක් ඉදිරිපත් කිරීමේ ක්‍රියාවලිය පහත වීඩියෝවෙන් නරඹන්න.',
            notesEn: [
                'Upload a scanned copy of a valid Medical Certificate signed by a registered government practitioner.',
                'Approved postponements do not count as a failed attempt.'
            ],
            notesSi: [
                'විභාගයට පෙනී නොසිටීමට හේතුව සනාථ කරන රජයේ ලියාපදිංචි වෛද්‍ය සහතිකය අයදුම්පත සමඟ ඉදිරිපත් කරන්න.'
            ]
        },
        {
            id: 'reattempt-request',
            titleEn: 'Submit a Reattempt Request',
            titleSi: 'නැවත විභාගයට පෙනී සිටීම සඳහා ඉල්ලීමක් කරන ආකාරය',
            descEn: 'Re-register for repeat exams or semester completions',
            descSi: 'අසමත් වූ විෂයයන් සඳහා නැවත විභාග අයදුම් කරන ආකාරය',
            icon: RefreshCw,
            color: '#EC4899',
            videoId: '',
            introEn: 'Re-apply for failed subject modules or repeat exams to improve your academic grading. Watch the guide video below.',
            introSi: 'අධ්‍යයන ශ්‍රේණි වැඩි දියුණු කිරීම සඳහා අසමත් වූ විෂයයන් හෝ නැවත වාර සඳහා නැවත අයදුම් කිරීමේ පියවර පහත වීඩියෝවෙන් නරඹන්න.',
            notesEn: [
                'Ensure repeat registration fees are paid to the bank and upload the deposit slip receipt.',
                'Verify all repeating subject codes match your academic transcript record.'
            ],
            notesSi: [
                'නැවත පෙනී සිටින සෑම විෂයයක් සඳහාම නියමිත ගාස්තුව බැංකුවට ගෙවා ලදුපත උඩුගත කරන්න.'
            ]
        },
        {
            id: 'letter-request',
            titleEn: 'Request Official Letters',
            titleSi: 'නිල ලිපි සඳහා ඉල්ලීමක් කරන ආකාරය',
            descEn: 'Apply for status, visa, or examination verification letters',
            descSi: 'ශිෂ්‍යභාවය තහවුරු කිරීමේ හෝ වීසා සහාය ලිපි ලබාගන්නා ආකාරය',
            icon: Mail,
            color: '#10B981',
            videoId: '',
            introEn: 'Request student status confirmation letters, visa support letters, or examination results verification letters. Watch the guide video below.',
            introSi: 'ශිෂ්‍යභාවය තහවුරු කිරීමේ ලිපි, වීසා ආධාරක ලිපි හෝ විභාග සත්‍යාපන ලිපි වැනි නිල පරිපාලන ලිපි ඉල්ලා සිටීමේ ක්‍රියාවලිය පහත වීඩියෝවෙන් නරඹන්න.',
            notesEn: [
                'Processing and signature verification takes approximately 2-3 working days.',
                'State the target embassy or organization clearly in the remarks field.'
            ],
            notesSi: [
                'ඉල්ලුම් කරන ලද ලිපිය සූදානම් කිරීමට සාමාන්‍යයෙන් වැඩ කරන දින 2-3ක් ගතවේ.'
            ]
        }
    ];

    const filteredGuides = guides.filter(g => {
        const title = lang === 'en' ? g.titleEn : g.titleSi;
        const desc = lang === 'en' ? g.descEn : g.descSi;
        const intro = lang === 'en' ? g.introEn : g.introSi;
        const q = searchTerm.trim().toLowerCase();
        return !q ||
            title.toLowerCase().includes(q) ||
            desc.toLowerCase().includes(q) ||
            intro.toLowerCase().includes(q);
    });

    const toggleGuide = (id: string) => {
        setExpandedGuideId(prev => (prev === id ? null : id));
    };

    return (
        <div className="help-center-page">
            <div className="hc-top-nav">
                <Link to="/login" className="hc-back-btn">
                    <ArrowLeft size={16} /> {branding.backLabel}
                </Link>
            </div>

            <div className="help-center-hero">
                <h1>{branding.title}</h1>
                <p>{branding.subtitle}</p>

                <div className="hc-search-bar">
                    <Search size={18} />
                    <input
                        type="text"
                        placeholder={branding.searchPlaceholder}
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            <div className="help-center-content">
                <div className="hc-section-heading-row">
                    <h3>{branding.categoriesTitle} ({filteredGuides.length})</h3>
                    <span className="hc-section-hint">Click any guide below to expand instructions and video</span>
                </div>

                <div className="hc-accordion-list">
                    {filteredGuides.map(guide => {
                        const IconComponent = guide.icon;
                        const isExpanded = expandedGuideId === guide.id;
                        const notes = lang === 'en' ? guide.notesEn : guide.notesSi;

                        return (
                            <div
                                key={guide.id}
                                className={`hc-accordion-card ${isExpanded ? 'expanded' : ''}`}
                                style={{ borderLeftColor: guide.color }}
                            >
                                <button
                                    type="button"
                                    className="hc-accordion-header"
                                    onClick={() => toggleGuide(guide.id)}
                                    aria-expanded={isExpanded}
                                >
                                    <div className="hc-accordion-left">
                                        <div
                                            className="hc-card-icon"
                                            style={{ background: `${guide.color}15`, color: guide.color }}
                                        >
                                            <IconComponent size={22} />
                                        </div>
                                        <div className="hc-accordion-text">
                                            <h4>{lang === 'en' ? guide.titleEn : guide.titleSi}</h4>
                                            <p>{lang === 'en' ? guide.descEn : guide.descSi}</p>
                                        </div>
                                    </div>

                                    <div className="hc-accordion-right">
                                        {guide.videoId && (
                                            <span className="hc-video-pill">
                                                <PlayCircle size={14} /> Video Guide
                                            </span>
                                        )}
                                        <span className={`hc-accordion-chevron ${isExpanded ? 'rotated' : ''}`}>
                                            <ChevronDown size={18} />
                                        </span>
                                    </div>
                                </button>

                                {isExpanded && (
                                    <div className="hc-accordion-body">
                                        <p className="hc-intro-text">
                                            {lang === 'en' ? guide.introEn : guide.introSi}
                                        </p>

                                        {guide.videoId ? (
                                            <div className="hc-video-container">
                                                <iframe
                                                    src={`https://www.youtube.com/embed/${guide.videoId}`}
                                                    title={guide.titleEn}
                                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                                    allowFullScreen
                                                ></iframe>
                                            </div>
                                        ) : (
                                            <div className="hc-no-video-alert">
                                                <AlertTriangle size={24} />
                                                <p>{lang === 'en' ? branding.videoAlertEn : branding.videoAlertSi}</p>
                                            </div>
                                        )}

                                        {notes && notes.length > 0 && (
                                            <div className="hc-info-box note">
                                                <div className="hc-info-box-header">
                                                    <Info size={16} />
                                                    <h6>{branding.notesLabel}</h6>
                                                </div>
                                                <ul>
                                                    {notes.map((note, idx) => (
                                                        <li key={idx}>{note}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>

                {filteredGuides.length === 0 && (
                    <div className="hc-empty-state">
                        <HelpCircle size={48} />
                        <p>{branding.noResults}</p>
                    </div>
                )}
            </div>
        </div>
    );
};
