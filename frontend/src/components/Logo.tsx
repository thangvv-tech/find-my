import * as React from 'react';

interface LogoProps {
    className?: string;
}

export function Logo({ className = '' }: LogoProps) {
    return (
        <div className={`flex items-center gap-2 ${className}`}>
            <span className="w-3 h-3 rounded-full bg-accent shadow-[0_0_8px_var(--color-accent)]" />
            <span className="font-mono font-bold text-2xl tracking-tighter uppercase mt-[2px] text-current">
                FINDMY
            </span>
        </div>
    );
}
