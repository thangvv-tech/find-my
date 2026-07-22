'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Logo } from '@/components/Logo';

const GITHUB_URL = 'https://github.com/thangvv-tech/find-my';

interface NavBarProps {
    hasSession: boolean;
}

export function NavBar({ hasSession }: NavBarProps) {
    const [scrolled, setScrolled] = useState(false);

    useEffect(() => {
        const handler = () => setScrolled(window.scrollY > 40);
        window.addEventListener('scroll', handler, { passive: true });
        return () => window.removeEventListener('scroll', handler);
    }, []);

    return (
        <nav className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-full max-w-2xl px-4">
            <div
                className={`flex items-center justify-between gap-4 px-5 py-2.5 rounded-full border transition-all duration-300 ${
                    scrolled
                        ? 'bg-paper/80 backdrop-blur-md shadow-sm border-rule'
                        : 'bg-transparent border-transparent'
                }`}
            >
                <Link href="/" className="flex-shrink-0">
                    <Logo />
                </Link>
                <div className="flex items-center gap-3">
                    <a
                        href={GITHUB_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-white/60 hover:text-white transition-colors hidden sm:block"
                    >
                        GitHub
                    </a>
                    <Link
                        href={hasSession ? '/dashboard' : '/login'}
                        className="text-sm font-medium px-4 py-1.5 rounded-full bg-accent text-white hover:opacity-90 transition-opacity"
                    >
                        {hasSession ? 'Go to app →' : 'Get Started'}
                    </Link>
                </div>
            </div>
        </nav>
    );
}
