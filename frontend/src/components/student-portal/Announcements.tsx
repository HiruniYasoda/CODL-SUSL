import React, { useState, useEffect, useRef } from 'react';
import { Bell, Calendar, ChevronLeft, ChevronRight, Info, Megaphone, MessageSquare, FileText, Download } from 'lucide-react';
import { announcementService } from '../../services/apiService';
import './Announcements.css';

interface GlobalAnn {
    id?: string | number;
    title: string;
    date: string;
    desc: string;
    type?: 'Important' | 'Update' | 'General' | 'Notice';
    attachment_url?: string | null;
    attachment_name?: string | null;
    attachment_size?: string | null;
}

export const Announcements: React.FC = () => {
    const [announcements, setAnnouncements] = useState<GlobalAnn[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [touchStartX, setTouchStartX] = useState<number | null>(null);
    const [stageHeight, setStageHeight] = useState<number>(154);
    const activeCardRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        const fetchGlobalAnnouncements = async () => {
            try {
                const cacheKey = 'global_announcements_cache';
                const cachedData = sessionStorage.getItem(cacheKey);
                if (cachedData) {
                    const { data, timestamp } = JSON.parse(cachedData);
                    if (Date.now() - timestamp < 60000) {
                        const globalOnly = data.filter((ann: any) => !ann.course_id).map((ann: any) => ({
                            id: ann.id,
                            title: ann.title,
                            desc: ann.desc,
                            type: ann.type as any,
                            date: new Date(ann.created_at || ann.createdDate || new Date()).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric'
                            }),
                            attachment_url: ann.attachment_url,
                            attachment_name: ann.attachment_name,
                            attachment_size: ann.attachment_size
                        }));
                        setAnnouncements(globalOnly);
                        return;
                    }
                }

                const data = await announcementService.getAll();
                sessionStorage.setItem(cacheKey, JSON.stringify({ data, timestamp: Date.now() }));
                const globalOnly = data.filter((ann: any) => !ann.course_id).map((ann: any) => ({
                    id: ann.id,
                    title: ann.title,
                    desc: ann.desc,
                    type: ann.type as any,
                    date: new Date(ann.created_at || ann.createdDate || new Date()).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric'
                    }),
                    attachment_url: ann.attachment_url,
                    attachment_name: ann.attachment_name,
                    attachment_size: ann.attachment_size
                }));
                setAnnouncements(globalOnly);
            } catch (err) {
                console.error("Failed to fetch global announcements:", err);
            }
        };
        fetchGlobalAnnouncements();
    }, []);

    const total = announcements.length;

    useEffect(() => {
        const cardEl = activeCardRef.current;
        if (!cardEl) return;

        const updateHeight = () => {
            const measured = cardEl.offsetHeight;
            if (measured > 0) {
                setStageHeight(measured + 26);
            }
        };

        updateHeight();
        const observer = new ResizeObserver(updateHeight);
        observer.observe(cardEl);
        return () => observer.disconnect();
    }, [currentIndex, announcements]);

    const nextAnn = () => {
        if (total <= 1) return;
        setCurrentIndex((prev) => (prev + 1) % total);
    };

    const prevAnn = () => {
        if (total <= 1) return;
        setCurrentIndex((prev) => (prev - 1 + total) % total);
    };

    const getCircularOffset = (idx: number) => {
        if (total <= 1) return 0;
        let diff = idx - currentIndex;
        if (total > 2) {
            if (diff > total / 2) diff -= total;
            if (diff < -total / 2) diff += total;
            if (total % 2 === 0 && diff === -(total / 2)) diff = total / 2;
        }
        return diff;
    };

    const getPositionClass = (offset: number) => {
        if (offset === 0) return 'pos-center';
        if (offset === -1) return 'pos-left-1';
        if (offset === 1) return 'pos-right-1';
        if (offset === -2) return 'pos-left-2';
        if (offset === 2) return 'pos-right-2';
        return offset < 0 ? 'pos-hidden-left' : 'pos-hidden-right';
    };

    const getTypeClass = (annType?: string) => {
        const key = (annType || 'General').toLowerCase();
        if (key === 'important' || key === 'notice' || key === 'update') return key;
        return 'general';
    };

    const getTypeIcon = (annType?: string) => {
        const key = (annType || 'General').toLowerCase();
        if (key === 'important') return <Bell size={15} />;
        if (key === 'update') return <MessageSquare size={15} />;
        if (key === 'notice') return <Info size={15} />;
        return <Megaphone size={15} />;
    };

    const handleTouchStart = (e: React.TouchEvent) => {
        setTouchStartX(e.touches[0].clientX);
    };

    const handleTouchEnd = (e: React.TouchEvent) => {
        if (touchStartX === null) return;
        const deltaX = e.changedTouches[0].clientX - touchStartX;
        if (deltaX > 45) prevAnn();
        else if (deltaX < -45) nextAnn();
        setTouchStartX(null);
    };

    return (
        <section className="ann-wrapper" aria-label="Latest Announcements">
            <div className="ann-section-header">
                <div className="ann-title-group">
                    <Megaphone size={22} className="ann-title-icon" />
                    <h2 className="ann-section-title">Latest Announcements</h2>
                </div>

                {total > 1 && (
                    <div className="ann-controls">
                        <span className="ann-counter">
                            {currentIndex + 1} / {total}
                        </span>
                        <div className="ann-nav-btns">
                            <button
                                type="button"
                                className="ann-nav-btn"
                                onClick={prevAnn}
                                aria-label="Previous announcement"
                            >
                                <ChevronLeft size={16} />
                            </button>
                            <button
                                type="button"
                                className="ann-nav-btn"
                                onClick={nextAnn}
                                aria-label="Next announcement"
                            >
                                <ChevronRight size={16} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {total > 0 ? (
                <>
                    <div
                        className="ann-slider-stage"
                        style={{ height: `${stageHeight}px` }}
                        onTouchStart={handleTouchStart}
                        onTouchEnd={handleTouchEnd}
                    >
                        {announcements.map((ann, idx) => {
                            const offset = getCircularOffset(idx);
                            const posClass = getPositionClass(offset);
                            const typeLabel = ann.type || 'General';
                            const typeClass = getTypeClass(ann.type);
                            const isActive = offset === 0;

                            return (
                                <article
                                    key={ann.id ?? idx}
                                    ref={isActive ? activeCardRef : null}
                                    className={`ann-slide-card ${posClass} type-${typeClass}`}
                                    onClick={() => !isActive && setCurrentIndex(idx)}
                                    aria-hidden={!isActive && Math.abs(offset) > 2}
                                >
                                    <div className="ann-card-top">
                                        <div className="ann-card-top-left">
                                            <div className={`ann-card-icon icon-${typeClass}`}>
                                                {getTypeIcon(ann.type)}
                                            </div>
                                            <span className={`ann-badge badge-${typeClass}`}>
                                                {typeLabel}
                                            </span>
                                        </div>
                                        <div className="ann-card-date">
                                            <Calendar size={12} />
                                            <span>{ann.date}</span>
                                        </div>
                                    </div>
    <div className="ann-card-content">
        <h3 className="ann-card-title">{ann.title}</h3>
        <p className="ann-card-desc">{ann.desc}</p>
        {ann.attachment_url && (
            <div className="ann-student-attachment-row">
                <a
                    href={ann.attachment_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ann-student-attachment-chip"
                    onClick={(e) => e.stopPropagation()}
                >
                    <FileText size={13} className="chip-file-icon" />
                    <span className="chip-name">{ann.attachment_name || 'Download Attached Document'}</span>
                    {ann.attachment_size && <span className="chip-size">({ann.attachment_size})</span>}
                    <Download size={12} className="chip-download-icon" />
                </a>
            </div>
        )}
    </div>
                                </article >
                            );
                        })}
                    </div >

    { total > 1 && (
        <div className="ann-dots" role="tablist" aria-label="Select announcement">
            {announcements.map((item, idx) => (
                <button
                    key={item.id ?? idx}
                    type="button"
                    className={`ann-dot ${idx === currentIndex ? 'active' : ''}`}
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`View announcement ${idx + 1}`}
                    aria-selected={idx === currentIndex}
                />
            ))}
        </div>
    )}
                </>
            ) : (
    <div className="ann-empty-card">
        <Info size={22} />
        <span>No active announcements published yet.</span>
    </div>
)}
        </section >
    );
};
