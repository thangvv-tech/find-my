'use client';

import { useState } from 'react';
import { SectionReveal } from './SectionReveal';

const GITHUB_URL = 'https://github.com/thangvv-tech/find-my';
const DOCKER_CMD = 'docker compose up -d';

export function CtaSection() {
    const [copied, setCopied] = useState(false);

    const handleCopy = () => {
        void navigator.clipboard.writeText(DOCKER_CMD).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    return (
        <section className="py-32 px-6 bg-graphite">
            <div className="max-w-2xl mx-auto text-center">
                <SectionReveal>
                    <div style={{ animation: 'reveal-up 0.6s ease-out both' }}>
                        <p className="text-xs font-mono text-accent tracking-widest uppercase mb-6">
                            Chapter 5 — Self-host
                        </p>
                        <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white mb-4">
                            Self-host in 5 minutes.
                        </h2>
                        <p className="text-white/45 mb-10 leading-relaxed">
                            MIT licensed. No telemetry. No cloud dependency.
                            <br />
                            Your data stays on your server.
                        </p>

                        {/* Docker command */}
                        <div className="relative inline-flex items-center gap-4 bg-white/[0.05] border border-white/10 rounded-xl px-6 py-4 font-mono text-white text-sm mb-10 w-full max-w-md">
                            <span className="text-white/30 select-none">$</span>
                            <span className="flex-1 text-left">{DOCKER_CMD}</span>
                            <button
                                type="button"
                                onClick={handleCopy}
                                className="text-white/35 hover:text-white transition-colors text-xs flex-shrink-0"
                                aria-label="Copy command"
                            >
                                {copied ? 'Copied!' : 'Copy'}
                            </button>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-4 justify-center">
                            <a
                                href={GITHUB_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-8 py-3 rounded-full bg-accent text-white font-medium hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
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
                            <a
                                href={`${GITHUB_URL}#readme`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-8 py-3 rounded-full border border-white/15 text-white/60 font-medium hover:bg-white/10 transition-colors"
                            >
                                Read the docs
                            </a>
                        </div>
                    </div>
                </SectionReveal>
            </div>

            {/* Footer */}
            <div className="mt-24 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-white/25 max-w-5xl mx-auto">
                <span className="font-bold text-white/45 tracking-tight font-mono">FINDMY</span>
                <span>MIT License · Built by ThangVV · Open Source</span>
            </div>
        </section>
    );
}
