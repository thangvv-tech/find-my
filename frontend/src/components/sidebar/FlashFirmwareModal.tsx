import React, { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Usb, CheckCircle2, AlertCircle, Copy, Check, ChevronLeft, Cpu } from 'lucide-react';
import { Device } from '@/types';
import { flashESP32 } from '@/lib/esptool';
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
        try {
            setError(null);
            setSuccess(false);
            setLogs([]);
            setProgress(0);

            if (!navigator.serial) {
                throw new Error('Web Serial API is not supported in this browser. Use Chrome or Edge.');
            }

            const port = await navigator.serial.requestPort();
            setIsFlashing(true);
            setLogs(prev => [...prev, 'USB Port selected, preparing...']);

            const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
            const t = Date.now();

            const files = selectedBoard.files.map(f => ({
                address: f.address,
                path: f.path
                    .replace('{API_URL}', API_URL)
                    .replace('{DEVICE_ID}', device.id)
                    + `?t=${t}`,
            }));

            await flashESP32(
                port,
                files,
                (msg) => setLogs(prev => [...prev, msg]),
                (pct) => setProgress(pct),
                {
                    flashSize: selectedBoard.flashSize,
                    flashMode: selectedBoard.flashMode,
                    flashFreq: selectedBoard.flashFreq,
                }
            );

            setSuccess(true);
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Unknown error occurred';
            setError(errorMessage);
            setLogs(prev => [...prev, `ERROR: ${errorMessage}`]);
        } finally {
            setIsFlashing(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(o) => { if (!isFlashing) { onOpenChange(o); if (!o) { resetFlashState(); setStep('select-board'); } } }}>
            <DialogContent className="sm:max-w-2xl bg-paper border-rule text-ink p-6 rounded-xl">
                <DialogHeader className="mb-4">
                    <DialogTitle className="text-xl font-semibold flex items-center gap-2 text-ink">
                        {step === 'flash' && (
                            <button onClick={handleBack} disabled={isFlashing} className="p-1 hover:bg-muted rounded-lg transition-colors disabled:opacity-40">
                                <ChevronLeft className="w-5 h-5" />
                            </button>
                        )}
                        Flash Firmware: {device.name}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground mt-1">
                        {step === 'select-board'
                            ? 'Select a board to flash the appropriate firmware.'
                            : `Board: ${selectedBoard?.label} — Connect USB cable and start flashing.`}
                    </DialogDescription>
                </DialogHeader>

                {step === 'select-board' && (
                    <div className="grid grid-cols-2 gap-3">
                        {BOARDS.map(board => (
                            <button
                                key={board.id}
                                onClick={() => handleSelectBoard(board)}
                                className="bg-muted hover:bg-paper border border-rule hover:border-accent p-5 rounded-lg text-left transition-all group"
                            >
                                <div className="w-10 h-10 bg-accent/10 text-accent rounded-lg flex items-center justify-center mb-3 group-hover:bg-accent/20 transition-colors">
                                    <Cpu className="w-5 h-5" />
                                </div>
                                <p className="font-semibold text-sm text-ink">{board.label}</p>
                                <p className="text-xs text-muted-foreground mt-1">{board.description}</p>
                                <p className="text-xs text-muted-foreground mt-2 font-mono">
                                    {board.flashSize} · {board.flashMode} · {board.flashFreq}
                                </p>
                            </button>
                        ))}
                    </div>
                )}

                {step === 'flash' && (
                    <div className="space-y-4">
                        {!isFlashing && !success && !error && (
                            <div className="bg-muted p-6 rounded-lg border border-rule text-center space-y-4">
                                <div className="w-16 h-16 bg-accent/10 text-accent rounded-full flex items-center justify-center mx-auto">
                                    <Usb className="w-8 h-8" />
                                </div>
                                <div>
                                    <h3 className="font-medium text-lg text-ink">Ready to Flash</h3>
                                    <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
                                        Make sure the device is connected via USB, then press the button below.
                                    </p>
                                </div>
                                <button
                                    onClick={handleFlash}
                                    className="btn--technical mx-auto px-6 py-3 h-auto"
                                >
                                    <Usb className="w-5 h-5 mr-2" />
                                    Connect USB & Flash
                                </button>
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
                                        {copied ? <Check size={16} className="text-accent" /> : <Copy size={16} />}
                                    </button>
                                    {logs.map((l, i) => <div key={i}>{l}</div>)}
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
                                        <p className="text-sm font-medium">Firmware flashed successfully! Disconnect USB and power the board.</p>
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
