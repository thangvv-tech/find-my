'use client';

import { SectionReveal } from './SectionReveal';

const CODE_LINES: { code: string; comment: string; color: string }[] = [
    {
        code: 'const shared    = ECDH(ephemeralPub, privateKey)',
        comment: '// secp224r1 P-224',
        color: 'text-violet-400',
    },
    {
        code: 'const [key, iv] = SHA256_KDF(shared)',
        comment: '// 16B key + 16B IV',
        color: 'text-amber-400',
    },
    {
        code: 'const plain     = AES_128_GCM.decrypt(cipher, tag)',
        comment: '// 10B payload',
        color: 'text-emerald-400',
    },
    {
        code: 'const { lat, lon, acc, battery } = parse(plain)',
        comment: '',
        color: 'text-white',
    },
];

export function DecryptSection() {
    return (
        <section className="py-32 px-6 bg-paper">
            <div className="max-w-2xl mx-auto">
                <SectionReveal>
                    <div style={{ animation: 'reveal-up 0.6s ease-out both' }}>
                        <p className="text-xs font-mono text-accent tracking-widest uppercase mb-4">
                            Chapter 3 — Decryption
                        </p>
                        <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-ink mb-10">
                            Only you hold the keys.
                        </h2>
                    </div>

                    {/* Code block */}
                    <div className="bg-graphite rounded-2xl p-8 border border-rule font-mono text-sm space-y-4 overflow-x-auto">
                        <p className="text-white/25 text-xs tracking-widest uppercase mb-6">
                            Decryption — runs on your server
                        </p>
                        {CODE_LINES.map((line, i) => (
                            <div
                                key={i}
                                className="flex flex-wrap gap-x-4 items-baseline"
                                style={{
                                    animation: `code-line-in 0.5s ease-out ${i * 160}ms both`,
                                }}
                            >
                                <span className={line.color}>{line.code}</span>
                                {line.comment && (
                                    <span className="text-white/25 text-xs">{line.comment}</span>
                                )}
                            </div>
                        ))}
                    </div>

                    <p
                        className="mt-8 text-ink-2 text-lg leading-relaxed"
                        style={{ animation: 'reveal-up 0.6s ease-out 0.75s both' }}
                    >
                        Not Apple. Not us. The decryption runs on{' '}
                        <span className="text-ink font-medium">your server</span> using the private
                        keys you generated. The plaintext never leaves your infrastructure.
                    </p>
                </SectionReveal>
            </div>
        </section>
    );
}
