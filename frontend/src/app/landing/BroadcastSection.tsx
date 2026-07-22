'use client';

import { SectionReveal } from './SectionReveal';

const HEX_ROWS: { bytes: string; label: string; color: string }[] = [
    { bytes: 'FF 4C 00', label: 'Apple MFR ID', color: 'text-amber-400' },
    { bytes: '12 19 10', label: 'Offline Finding type', color: 'text-emerald-400' },
    {
        bytes: 'A3 F2 9B 1E 7C 04 D8 2A 5F 91 3B C6\n0E 47 DA 8F 12 65 B3 E9 2C 78 41 96\n0D 53 BE F7',
        label: 'Advertisement key — secp224r1 (28B)',
        color: 'text-blue-400',
    },
    { bytes: 'C4 A1 F2 9B 1E 7C', label: 'BLE Random MAC (derived)', color: 'text-violet-400' },
];

export function BroadcastSection() {
    return (
        <section className="py-32 px-6 bg-paper">
            <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
                {/* Hex dump */}
                <SectionReveal threshold={0.25}>
                    <div className="font-mono text-sm bg-graphite rounded-2xl p-8 space-y-4 border border-rule overflow-hidden">
                        <p className="text-white/30 text-xs tracking-widest uppercase mb-6">
                            BLE Advertisement Payload
                        </p>
                        {HEX_ROWS.map((row, i) => (
                            <div
                                key={i}
                                style={{
                                    animation: `code-line-in 0.5s ease-out ${i * 180}ms both`,
                                }}
                            >
                                <span className={`${row.color} whitespace-pre-wrap break-all`}>
                                    {row.bytes}
                                </span>
                                <span className="text-white/25 ml-2 text-xs block mt-0.5">
                                    ← {row.label}
                                </span>
                            </div>
                        ))}
                    </div>
                </SectionReveal>

                {/* Copy */}
                <SectionReveal threshold={0.25}>
                    <div style={{ animation: 'reveal-up 0.6s ease-out 0.1s both' }}>
                        <p className="text-xs font-mono text-accent tracking-widest uppercase mb-4">
                            Chapter 1 — Device
                        </p>
                        <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-ink mb-6">
                            Your device broadcasts in silence.
                        </h2>
                        <p className="text-ink-2 text-lg leading-relaxed mb-4">
                            Every 2 minutes, your ESP32 or nRF52840 sends a non-connectable BLE
                            beacon — a rotating secp224r1 public key packed into 28 bytes.
                        </p>
                        <p className="text-ink-2 leading-relaxed">
                            No SIM card. No GPS module. No outbound internet from the device. Just a
                            300ms radio pulse, then 120 seconds of deep sleep.
                        </p>
                        <div className="mt-8 flex flex-wrap gap-2">
                            {['ESP32-C3', 'ESP32', 'nRF52840', 'Nice!Nano v2'].map((chip) => (
                                <span
                                    key={chip}
                                    className="px-3 py-1 text-xs font-mono rounded-full border border-rule text-ink-2"
                                >
                                    {chip}
                                </span>
                            ))}
                        </div>
                    </div>
                </SectionReveal>
            </div>
        </section>
    );
}
