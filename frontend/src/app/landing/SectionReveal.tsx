'use client';

import { useEffect, useRef } from 'react';

interface SectionRevealProps {
    children: React.ReactNode;
    className?: string;
    threshold?: number;
}

export function SectionReveal({ children, className = '', threshold = 0.2 }: SectionRevealProps) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    el.dataset.visible = 'true';
                    observer.disconnect();
                }
            },
            { threshold },
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [threshold]);

    return (
        <div ref={ref} data-visible="false" className={className}>
            {children}
        </div>
    );
}
