import Link from 'next/link';

const GITHUB_URL = 'https://github.com/thangvv-tech/find-my';

interface HeroSectionProps {
    hasSession: boolean;
}

export function HeroSection({ hasSession }: HeroSectionProps) {
    return (
        <section className="relative min-h-[100dvh] flex flex-col items-center justify-center overflow-hidden bg-graphite text-white px-6">
            {/* BLE pulse rings */}
            <div
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
                aria-hidden="true"
            >
                {[0, 1, 2].map((i) => (
                    <span
                        key={i}
                        className="absolute rounded-full border border-accent/30"
                        style={{
                            width: 120 + i * 140,
                            height: 120 + i * 140,
                            animation: `ble-pulse 3s ease-out ${i * 0.9}s infinite`,
                        }}
                    />
                ))}
            </div>

            {/* Content */}
            <div className="relative z-10 flex flex-col items-center text-center gap-8 max-w-2xl">
                <div style={{ animation: 'reveal-up 0.7s ease-out both' }}>
                    <p className="text-xs font-mono text-accent tracking-widest uppercase mb-6">
                        Open-source · Self-hosted · Apple Find My
                    </p>
                    <h1 className="text-6xl sm:text-8xl font-bold tracking-tighter leading-none">
                        FINDMY
                    </h1>
                    <p className="mt-5 text-2xl sm:text-3xl font-medium text-white/75 tracking-tight">
                        Your things. Tracked. Privately.
                    </p>
                    <p className="mt-3 text-base text-white/40 max-w-md mx-auto leading-relaxed">
                        Self-hosted Apple Find My — powered by the 2-billion-device network. No
                        Apple account needed.
                    </p>
                </div>

                <div
                    className="flex flex-col sm:flex-row gap-3"
                    style={{ animation: 'reveal-up 0.7s ease-out 0.25s both' }}
                >
                    <Link
                        href={hasSession ? '/dashboard' : '/login'}
                        className="px-7 py-3 rounded-full bg-accent text-white font-medium hover:opacity-90 transition-opacity"
                    >
                        {hasSession ? 'Go to app →' : 'Get Started →'}
                    </Link>
                    <a
                        href={GITHUB_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-7 py-3 rounded-full border border-white/15 text-white/70 font-medium hover:bg-white/10 transition-colors flex items-center justify-center gap-2"
                    >
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="currentColor"
                            aria-hidden="true"
                        >
                            <path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0 1 12 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12Z" />
                        </svg>
                        Star on GitHub
                    </a>
                </div>

                {/* Tech badges */}
                <div
                    className="flex flex-wrap justify-center gap-2"
                    style={{ animation: 'reveal-up 0.7s ease-out 0.5s both' }}
                >
                    {['secp224r1', 'AES-128-GCM', 'End-to-end encrypted', 'MIT License'].map(
                        (badge) => (
                            <span
                                key={badge}
                                className="px-3 py-1 rounded-full border border-white/10 text-xs text-white/35 font-mono"
                            >
                                {badge}
                            </span>
                        ),
                    )}
                </div>
            </div>

            {/* Scroll hint */}
            <div
                className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-white/25 text-xs"
                style={{ animation: 'reveal-up 1s ease-out 1.2s both' }}
                aria-hidden="true"
            >
                <span>scroll</span>
                <span className="w-px h-8 bg-white/15 block" />
            </div>
        </section>
    );
}
