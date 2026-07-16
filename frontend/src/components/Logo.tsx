import * as React from 'react';
import { THEME } from '@/config/theme';

interface LogoProps extends React.SVGProps<SVGSVGElement> {
    size?: number;
    color?: string;
    animated?: boolean;
}

export function Logo({
    size = 32,
    color = THEME.colors.deviceDefault,
    animated = true,
    className = '',
    ...props
}: LogoProps) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={`overflow-visible ${className}`}
            {...props}
        >
            <defs>
                <linearGradient id="logo-glow" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#06b6d4" /> {/* Cyan */}
                    <stop offset="100%" stopColor={color} />
                </linearGradient>
                <filter id="glow-blur" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="1.5" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
            </defs>

            {/* The Tracking Path */}
            <path
                d="M3 26 C 13 26, 16 8, 26 8"
                stroke="url(#logo-glow)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#glow-blur)"
            />

            {/* Current/Latest Position Dot */}
            <circle cx="26" cy="8" r="4.5" fill="#ffffff" filter="url(#glow-blur)" />

            {/* Ping effect on the latest position */}
            {animated && (
                <circle cx="26" cy="8" r="4.5" stroke="#ffffff" strokeWidth="1.5">
                    <animate
                        attributeName="r"
                        values="4.5; 9"
                        dur="1.5s"
                        repeatCount="indefinite"
                    />
                    <animate
                        attributeName="opacity"
                        values="0.6; 0"
                        dur="1.5s"
                        repeatCount="indefinite"
                    />
                    <animate
                        attributeName="stroke-width"
                        values="1.5; 0"
                        dur="1.5s"
                        repeatCount="indefinite"
                    />
                </circle>
            )}
        </svg>
    );
}
