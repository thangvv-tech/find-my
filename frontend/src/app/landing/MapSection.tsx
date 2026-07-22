'use client';

import { SectionReveal } from './SectionReveal';

const FEATURES = [
    'Multi-device',
    'Battery status',
    'Location history',
    'Browser flash',
    'Multi-user OAuth',
    'Dark mode',
    'PWA',
    'Catmull-Rom paths',
    'Inverse-variance fusing',
    'Key rotation',
];

export function MapSection() {
    return (
        <section className="py-32 px-6 bg-muted">
            <div className="max-w-4xl mx-auto">
                <SectionReveal>
                    <div
                        className="text-center mb-12"
                        style={{ animation: 'reveal-up 0.6s ease-out both' }}
                    >
                        <p className="text-xs font-mono text-accent tracking-widest uppercase mb-4">
                            Chapter 4 — Your Map
                        </p>
                        <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-ink">
                            All your devices. One dashboard.
                        </h2>
                    </div>

                    {/* Browser mockup */}
                    <div
                        className="rounded-xl border border-rule shadow-2xl overflow-hidden"
                        style={{ animation: 'scale-in 0.6s ease-out 0.2s both' }}
                    >
                        {/* Browser chrome */}
                        <div className="bg-paper border-b border-rule px-4 py-3 flex items-center gap-3">
                            <div className="flex gap-1.5" aria-hidden="true">
                                <span className="w-3 h-3 rounded-full bg-rule-2" />
                                <span className="w-3 h-3 rounded-full bg-rule-2" />
                                <span className="w-3 h-3 rounded-full bg-rule-2" />
                            </div>
                            <div className="bg-muted rounded-md px-3 py-1 text-xs text-ink-2 font-mono">
                                findmy.yourdomain.com
                            </div>
                        </div>

                        {/* Mock app */}
                        <div className="bg-[#0f1117] relative" style={{ height: 360 }}>
                            {/* Sidebar */}
                            <div className="hidden sm:block absolute left-0 top-0 bottom-0 w-56 bg-white/[0.03] border-r border-white/[0.07] p-4 space-y-2 z-10">
                                <div className="h-2.5 w-20 bg-white/10 rounded mb-4" />
                                {[
                                    { color: '#3b82f6', w: 18 },
                                    { color: '#22c55e', w: 24 },
                                    { color: '#a855f7', w: 14 },
                                ].map((item, i) => (
                                    <div
                                        key={i}
                                        className="flex items-center gap-3 px-2 py-2.5 rounded-lg"
                                        style={{
                                            background: i === 0 ? 'rgba(255,255,255,0.06)' : '',
                                        }}
                                    >
                                        <span
                                            className="w-5 h-5 rounded-full flex-shrink-0"
                                            style={{ background: item.color }}
                                        />
                                        <div className="space-y-1.5">
                                            <div
                                                className="h-2 rounded bg-white/20"
                                                style={{ width: item.w * 4 }}
                                            />
                                            <div className="h-1.5 w-14 rounded bg-white/10" />
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Map area */}
                            <div className="absolute left-0 sm:left-56 right-0 top-0 bottom-0 bg-[#1a1f2e] overflow-hidden">
                                <svg 
                                    className="absolute inset-0 w-full h-full" 
                                    viewBox="0 0 600 360" 
                                    preserveAspectRatio="xMidYMid slice"
                                    aria-hidden="true"
                                >
                                    {/* Tile grid */}
                                    <defs>
                                        <pattern
                                            id="map-grid"
                                            width="48"
                                            height="48"
                                            patternUnits="userSpaceOnUse"
                                        >
                                            <path
                                                d="M 48 0 L 0 0 0 48"
                                                fill="none"
                                                stroke="white"
                                                strokeWidth="0.5"
                                            />
                                        </pattern>
                                    </defs>
                                    <rect width="100%" height="100%" fill="url(#map-grid)" opacity="0.12" />

                                    {/* Road-like lines */}
                                    <g opacity="0.2">
                                        <line x1="0" y1="216" x2="600" y2="198" stroke="white" strokeWidth="1" />
                                        <line x1="180" y1="0" x2="210" y2="360" stroke="white" strokeWidth="0.5" />
                                        <line x1="390" y1="0" x2="360" y2="360" stroke="white" strokeWidth="0.5" />
                                    </g>

                                    {/* Location trail - Smooth Catmull-Rom like path */}
                                    <path
                                        d="M 60 220 Q 90 180 120 180 T 190 195 T 260 155 T 330 170 T 390 145"
                                        fill="none"
                                        stroke="#3b82f6"
                                        strokeWidth="6"
                                        strokeOpacity="0.15"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                    <path
                                        d="M 60 220 Q 90 180 120 180 T 190 195 T 260 155 T 330 170 T 390 145"
                                        fill="none"
                                        stroke="#3b82f6"
                                        strokeWidth="2"
                                        strokeOpacity="0.8"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />

                                    {/* Historic dots */}
                                    {[
                                        [60, 220],
                                        [120, 180],
                                        [190, 195],
                                        [260, 155],
                                        [330, 170],
                                    ].map(([x, y], i) => (
                                        <circle
                                            key={i}
                                            cx={x}
                                            cy={y}
                                            r="3"
                                            fill="#3b82f6"
                                            fillOpacity="0.4"
                                        />
                                    ))}

                                    {/* Pulsing latest marker */}
                                    <circle 
                                        cx="390" 
                                        cy="145" 
                                        r="16" 
                                        fill="#3b82f6" 
                                        fillOpacity="0.15" 
                                        className="animate-ping origin-center"
                                        style={{ transformOrigin: '390px 145px' }}
                                    />
                                    <circle cx="390" cy="145" r="8" fill="#3b82f6" fillOpacity="0.2" />
                                    <circle cx="390" cy="145" r="5" fill="#3b82f6" stroke="white" strokeWidth="2.5" />
                                </svg>
                            </div>
                        </div>
                    </div>

                    {/* Feature chips */}
                    <div
                        className="mt-8 flex flex-wrap gap-2 justify-center"
                        style={{ animation: 'reveal-up 0.6s ease-out 0.5s both' }}
                    >
                        {FEATURES.map((f) => (
                            <span
                                key={f}
                                className="px-3 py-1.5 rounded-full border border-rule bg-paper text-ink-2 text-xs font-mono"
                            >
                                {f}
                            </span>
                        ))}
                    </div>
                </SectionReveal>
            </div>
        </section>
    );
}
