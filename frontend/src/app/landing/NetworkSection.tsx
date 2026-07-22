'use client';

import { SectionReveal } from './SectionReveal';

const DOTS = [
    { left: '50%', top: '50%', dx: '-180px', dy: '-120px', delay: '0s' },
    { left: '50%', top: '50%', dx: '80px', dy: '-140px', delay: '0.35s' },
    { left: '50%', top: '50%', dx: '-220px', dy: '40px', delay: '0.7s' },
    { left: '50%', top: '50%', dx: '200px', dy: '-80px', delay: '1.05s' },
    { left: '50%', top: '50%', dx: '-60px', dy: '-150px', delay: '1.4s' },
    { left: '50%', top: '50%', dx: '150px', dy: '60px', delay: '1.75s' },
    { left: '50%', top: '50%', dx: '-130px', dy: '80px', delay: '2.1s' },
    { left: '50%', top: '50%', dx: '240px', dy: '30px', delay: '2.45s' },
];

export function NetworkSection() {
    return (
        <section className="relative py-40 px-6 bg-graphite overflow-hidden">
            {/* World map — simplified continent silhouettes */}
            <svg
                className="absolute inset-0 w-full h-full opacity-[0.07] pointer-events-none select-none"
                viewBox="0 0 800 400"
                preserveAspectRatio="xMidYMid slice"
                aria-hidden="true"
            >
                {/* North America */}
                <ellipse cx="180" cy="170" rx="110" ry="75" fill="white" />
                {/* South America */}
                <ellipse cx="220" cy="290" rx="55" ry="65" fill="white" />
                {/* Europe */}
                <ellipse cx="400" cy="145" rx="60" ry="50" fill="white" />
                {/* Africa */}
                <ellipse cx="420" cy="250" rx="55" ry="70" fill="white" />
                {/* Asia */}
                <ellipse cx="580" cy="155" rx="115" ry="65" fill="white" />
                {/* Australia */}
                <ellipse cx="660" cy="280" rx="50" ry="35" fill="white" />
            </svg>

            {/* Animated dots */}
            <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
                {DOTS.map((dot, i) => (
                    <span
                        key={i}
                        className="absolute w-2 h-2 rounded-full bg-accent"
                        style={
                            {
                                left: dot.left,
                                top: dot.top,
                                '--dx': dot.dx,
                                '--dy': dot.dy,
                                animation: `float-dot 3s ease-in-out ${dot.delay} infinite`,
                            } as React.CSSProperties
                        }
                    />
                ))}
            </div>

            <SectionReveal className="relative z-10 max-w-2xl mx-auto text-center">
                <div style={{ animation: 'reveal-up 0.7s ease-out both' }}>
                    <p className="text-xs font-mono text-accent tracking-widest uppercase mb-6">
                        Chapter 2 — Apple Network
                    </p>
                    <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white mb-8 leading-tight">
                        2 billion iPhones.
                        <br />
                        All working for you.
                    </h2>
                    <p className="text-white/55 text-lg leading-relaxed mb-4">
                        Every iPhone within range silently encrypts your location using ECDH +
                        AES-128-GCM and uploads it to Apple&apos;s servers — without knowing what
                        they scanned.
                    </p>
                    <p className="text-white/35 text-base">
                        No Apple hardware required. No Apple Developer account. Just the network.
                    </p>
                </div>
            </SectionReveal>
        </section>
    );
}
