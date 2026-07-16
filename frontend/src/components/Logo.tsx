import * as React from 'react';
import { THEME } from '@/config/theme';

interface LogoProps {
    className?: string;
}

export function Logo({ className = '' }: LogoProps) {
    return (
        <div className={`flex items-center gap-2 ${className}`}>
            <span className="w-3 h-3 rounded-full bg-accent shadow-[0_0_8px_var(--color-accent)]" />
            <span className="font-mono font-bold text-2xl tracking-tighter text-ink uppercase mt-[2px]">
                FINDMY
            </span>
        </div>
    );
}
