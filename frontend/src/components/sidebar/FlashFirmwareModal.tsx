import React, { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Usb,
    CheckCircle2,
    AlertCircle,
    Copy,
    Check,
    ChevronLeft,
    Cpu,
    FolderOpen,
} from 'lucide-react';
import { Device } from '@/types';
import { flashESP32 } from '@/lib/esptool';
import { flashNRF52840 } from '@/lib/nrfdfu';
import { BOARDS, BoardConfig } from '@/config/boards';

interface FlashFirmwareModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    device: Device | null;
}

type Step = 'select-board' | 'flash';

export function FlashFirmwareModal({ open, onOpenChange, device }: FlashFirmwareModalProps) {
    const [step, setStep] = useState<Step>('select-board');
    const [selectedBoard, setSelectedBoard] = useState<BoardConfig | null>(null);
    const [logs, setLogs] = useState<string[]>([]);
    const [progress, setProgress] = useState(0);
    const [isFlashing, setIsFlashing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const [copied, setCopied] = useState(false);

    if (!device) return null;

    const addLog = (msg: string) => setLogs((prev) => [...prev, msg]);

    const resetFlashState = () => {
        setLogs([]);
        setProgress(0);
        setError(null);
        setSuccess(false);
        setIsFlashing(false);
    };

    const handleSelectBoard = (board: BoardConfig) => {
        setSelectedBoard(board);
        resetFlashState();
        setStep('flash');
    };

    const handleBack = () => {
        resetFlashState();
        setStep('select-board');
    };

    const handleFlash = async () => {
        if (!selectedBoard) return;
        setError(null);
        setSuccess(false);
        setLogs([]);
        setProgress(0);
        setIsFlashing(true);

        const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

        try {
            if (selectedBoard.flashMethod === 'uf2') {
                /* ── nRF52840 UF2 path ─────────────────────────────────── */
                const firmwareUrl = selectedBoard.firmwareUrl!;
                const keyUrl = selectedBoard
                    .keyUrl!.replace('{API_URL}', API_URL)
                    .replace('{DEVICE_ID}', device.id);

                await flashNRF52840({
                    firmwareUrl,
                    keyUrl,
                    onLog: addLog,
                    onProgress: setProgress,
                });
            } else {
                /* ── ESP32 Web Serial path ─────────────────────────────── */
                if (!navigator.serial) {
                    throw new Error('Web Serial API not supported. Use Chrome or Edge.');
                }
                const port = await navigator.serial.requestPort();
                addLog('USB port selected, preparing...');

                const t = Date.now();
                const files = (selectedBoard.files ?? []).map((f) => ({
                    address: f.address,
                    path:
                        f.path.replace('{API_URL}', API_URL).replace('{DEVICE_ID}', device.id) +
                        `?t=${t}`,
                }));

                await flashESP32(port, files, addLog, setProgress, {
                    flashSize: selectedBoard.flashSize!,
                    flashMode: selectedBoard.flashMode!,
                    flashFreq: selectedBoard.flashFreq!,
                });
            }
            setSuccess(true);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Unknown error';
            setError(msg);
            addLog(`ERROR: ${msg}`);
        } finally {
            setIsFlashing(false);
        }
    };

    const isUF2 = selectedBoard?.flashMethod === 'uf2';

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                if (!isFlashing) {
                    onOpenChange(o);
                    if (!o) {
                        resetFlashState();
                        setStep('select-board');
                    }
                }
            }}
        >
            <DialogContent className="sm:max-w-2xl bg-paper border-rule text-ink p-6 rounded-xl max-h-[90dvh] overflow-y-auto">
                <DialogHeader className="mb-4">
                    <DialogTitle className="text-xl font-semibold flex items-center gap-2 text-ink">
                        {step === 'flash' && (
                            <button
                                onClick={handleBack}
                                disabled={isFlashing}
                                className="p-1 hover:bg-muted rounded-lg transition-colors disabled:opacity-40"
                            >
                                <ChevronLeft className="w-5 h-5" />
                            </button>
                        )}
                        Flash Firmware: {device.name}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground mt-1">
                        {step === 'select-board'
                            ? 'Select a board to flash the appropriate firmware.'
                            : `Board: ${selectedBoard?.label} — ${isUF2 ? 'Short RST to GND twice to enter bootloader, then select the NICENANO drive.' : 'Connect USB and start flashing.'}`}
                    </DialogDescription>
                </DialogHeader>

                {/* Board selection */}
                {step === 'select-board' && (
                    <div className="grid grid-cols-2 gap-3">
                        {BOARDS.map((board) => (
                            <button
                                key={board.id}
                                onClick={() => handleSelectBoard(board)}
                                className="bg-muted hover:bg-paper border border-rule hover:border-accent p-5 rounded-lg text-left transition-all group"
                            >
                                <div className="w-10 h-10 bg-accent/10 text-accent rounded-lg flex items-center justify-center mb-3 group-hover:bg-accent/20 transition-colors">
                                    {board.flashMethod === 'uf2' ? (
                                        <FolderOpen className="w-5 h-5" />
                                    ) : (
                                        <Cpu className="w-5 h-5" />
                                    )}
                                </div>
                                <p className="font-semibold text-sm text-ink">{board.label}</p>
                                <p className="text-xs text-muted-foreground mt-1">
                                    {board.description}
                                </p>
                                <p className="text-xs text-muted-foreground mt-2 font-mono">
                                    {board.flashMethod === 'uf2'
                                        ? 'UF2 · File System Access API'
                                        : `${board.flashSize} · ${board.flashMode} · ${board.flashFreq}`}
                                </p>
                            </button>
                        ))}
                    </div>
                )}

                {/* Flash step */}
                {step === 'flash' && (
                    <div className="space-y-4">
                        {!isFlashing && !success && !error && (
                            <div className="space-y-3">
                                {isUF2 && (
                                    <div className="bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 rounded-lg px-4 py-3 text-xs">
                                        <strong>Nice!Nano v2 only.</strong> Do NOT flash this
                                        firmware onto XIAO nRF52840, nRF52840 DK, or another
                                        nRF52840 board — its bootloader layout and pin mapping are
                                        different.
                                        <span className="block mt-1">
                                            NICENANO will disconnect as soon as all UF2 blocks are
                                            written. The web flasher treats that reboot disconnect
                                            as success.
                                        </span>
                                    </div>
                                )}
                                <div className="bg-muted p-6 rounded-lg border border-rule text-center space-y-4">
                                    <div className="w-16 h-16 bg-accent/10 text-accent rounded-full flex items-center justify-center mx-auto">
                                        {isUF2 ? (
                                            <FolderOpen className="w-8 h-8" />
                                        ) : (
                                            <Usb className="w-8 h-8" />
                                        )}
                                    </div>
                                    <div>
                                        <h3 className="font-medium text-lg text-ink">
                                            Ready to Flash
                                        </h3>
                                        {isUF2 ? (
                                            <ol className="text-sm text-muted-foreground mt-2 space-y-1 text-left max-w-sm mx-auto list-decimal list-inside">
                                                <li>
                                                    Short the{' '}
                                                    <span className="font-mono text-ink">RST</span>{' '}
                                                    pad to{' '}
                                                    <span className="font-mono text-ink">GND</span>{' '}
                                                    twice quickly (use a wire or tweezers)
                                                </li>
                                                <li>
                                                    A USB drive named{' '}
                                                    <span className="font-mono text-ink">
                                                        NICENANO
                                                    </span>{' '}
                                                    will appear
                                                </li>
                                                <li>
                                                    Click the button below and select that drive
                                                </li>
                                            </ol>
                                        ) : (
                                            <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
                                                Connect the device via USB, then press the button
                                                below.
                                            </p>
                                        )}
                                    </div>
                                    <button
                                        onClick={handleFlash}
                                        className="btn--technical mx-auto px-6 py-3 h-auto"
                                    >
                                        {isUF2 ? (
                                            <>
                                                <FolderOpen className="w-5 h-5 mr-2" />
                                                Select Drive & Flash
                                            </>
                                        ) : (
                                            <>
                                                <Usb className="w-5 h-5 mr-2" />
                                                Connect USB & Flash
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        )}

                        {(isFlashing || success || error || logs.length > 0) && (
                            <div className="space-y-4">
                                <div className="code-card p-4 text-xs text-accent h-64 overflow-y-auto flex flex-col relative group">
                                    <button
                                        onClick={() => {
                                            navigator.clipboard.writeText(logs.join('\n'));
                                            setCopied(true);
                                            setTimeout(() => setCopied(false), 2000);
                                        }}
                                        className="absolute top-2 right-2 p-2 bg-muted hover:bg-rule rounded-lg text-ink opacity-0 group-hover:opacity-100 transition-opacity"
                                        title="Copy Logs"
                                    >
                                        {copied ? (
                                            <Check size={16} className="text-accent" />
                                        ) : (
                                            <Copy size={16} />
                                        )}
                                    </button>
                                    {logs.map((l, i) => (
                                        <div key={i}>{l}</div>
                                    ))}
                                </div>

                                {isFlashing && (
                                    <div className="space-y-2">
                                        <div className="flex justify-between text-sm">
                                            <span>Flashing...</span>
                                            <span>{progress}%</span>
                                        </div>
                                        <div className="h-2 bg-rule rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-accent transition-all duration-300"
                                                style={{ width: `${progress}%` }}
                                            />
                                        </div>
                                    </div>
                                )}

                                {success && (
                                    <div className="bg-emerald-500/20 text-emerald-600 p-4 rounded-lg flex items-center gap-3">
                                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                                        <p className="text-sm font-medium">
                                            {isUF2
                                                ? 'UF2 written. The drive will disappear as the board flashes and reboots.'
                                                : 'Firmware flashed successfully! Disconnect USB and power the board.'}
                                        </p>
                                    </div>
                                )}

                                {error && (
                                    <div className="space-y-3">
                                        <div className="bg-red-500/20 text-red-600 p-4 rounded-lg flex items-center gap-3">
                                            <AlertCircle className="w-5 h-5 shrink-0" />
                                            <p className="text-sm font-medium">{error}</p>
                                        </div>
                                        <button
                                            onClick={handleFlash}
                                            className="w-full bg-muted hover:bg-rule border border-rule px-4 py-2 rounded-lg text-sm text-ink transition-colors"
                                        >
                                            Retry
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
