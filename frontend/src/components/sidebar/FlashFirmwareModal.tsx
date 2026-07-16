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

            // @ts-ignore
            if (!navigator.serial) {
                throw new Error('Web Serial API is not supported in this browser. Use Chrome or Edge.');
            }

            // @ts-ignore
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
        } catch (err: any) {
            setError(err.message || 'Unknown error occurred');
            setLogs(prev => [...prev, `ERROR: ${err.message}`]);
        } finally {
            setIsFlashing(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(o) => { if (!isFlashing) { onOpenChange(o); if (!o) { resetFlashState(); setStep('select-board'); } } }}>
            <DialogContent className="sm:max-w-2xl bg-[#1c1c1e] border border-white/10 text-white p-6 rounded-2xl">
                <DialogHeader className="mb-4">
                    <DialogTitle className="text-xl font-semibold flex items-center gap-2">
                        {step === 'flash' && (
                            <button onClick={handleBack} disabled={isFlashing} className="p-1 hover:bg-white/10 rounded-lg transition-colors disabled:opacity-40">
                                <ChevronLeft className="w-5 h-5" />
                            </button>
                        )}
                        Flash Firmware: {device.name}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-white/50 mt-1">
                        {step === 'select-board'
                            ? 'Chọn loại mạch để nạp firmware phù hợp.'
                            : `Board: ${selectedBoard?.label} — Cắm cáp USB và bắt đầu nạp.`}
                    </DialogDescription>
                </DialogHeader>

                {step === 'select-board' && (
                    <div className="grid grid-cols-2 gap-3">
                        {BOARDS.map(board => (
                            <button
                                key={board.id}
                                onClick={() => handleSelectBoard(board)}
                                className="bg-white/5 hover:bg-white/10 border border-white/10 hover:border-blue-500/50 p-5 rounded-xl text-left transition-all group"
                            >
                                <div className="w-10 h-10 bg-blue-500/20 text-blue-400 rounded-lg flex items-center justify-center mb-3 group-hover:bg-blue-500/30 transition-colors">
                                    <Cpu className="w-5 h-5" />
                                </div>
                                <p className="font-semibold text-sm">{board.label}</p>
                                <p className="text-xs text-white/40 mt-1">{board.description}</p>
                                <p className="text-xs text-white/25 mt-2 font-mono">
                                    {board.flashSize} · {board.flashMode} · {board.flashFreq}
                                </p>
                            </button>
                        ))}
                    </div>
                )}

                {step === 'flash' && (
                    <div className="space-y-4">
                        {!isFlashing && !success && !error && (
                            <div className="bg-white/5 p-6 rounded-xl border border-white/10 text-center space-y-4">
                                <div className="w-16 h-16 bg-blue-500/20 text-blue-400 rounded-full flex items-center justify-center mx-auto">
                                    <Usb className="w-8 h-8" />
                                </div>
                                <div>
                                    <h3 className="font-medium text-lg">Sẵn sàng Flash</h3>
                                    <p className="text-sm text-white/50 mt-2 max-w-md mx-auto">
                                        Đảm bảo thiết bị đã kết nối USB, sau đó nhấn nút bên dưới.
                                    </p>
                                </div>
                                <button
                                    onClick={handleFlash}
                                    className="bg-blue-600 px-6 py-3 rounded-xl font-medium shadow-lg hover:bg-blue-500 transition-colors flex items-center gap-2 mx-auto"
                                >
                                    <Usb className="w-5 h-5" />
                                    Kết nối USB & Flash
                                </button>
                            </div>
                        )}

                        {(isFlashing || success || error || logs.length > 0) && (
                            <div className="space-y-4">
                                <div className="bg-black/50 rounded-xl p-4 border border-white/5 font-mono text-xs text-green-400 h-64 overflow-y-auto flex flex-col relative group">
                                    <button
                                        onClick={() => {
                                            navigator.clipboard.writeText(logs.join('\n'));
                                            setCopied(true);
                                            setTimeout(() => setCopied(false), 2000);
                                        }}
                                        className="absolute top-2 right-2 p-2 bg-white/10 hover:bg-white/20 rounded-lg text-white opacity-0 group-hover:opacity-100 transition-opacity"
                                        title="Copy Logs"
                                    >
                                        {copied ? <Check size={16} className="text-emerald-500" /> : <Copy size={16} />}
                                    </button>
                                    {logs.map((l, i) => <div key={i}>{l}</div>)}
                                </div>

                                {isFlashing && (
                                    <div className="space-y-2">
                                        <div className="flex justify-between text-sm">
                                            <span>Đang nạp...</span>
                                            <span>{progress}%</span>
                                        </div>
                                        <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-blue-500 transition-all duration-300"
                                                style={{ width: `${progress}%` }}
                                            />
                                        </div>
                                    </div>
                                )}

                                {success && (
                                    <div className="bg-green-500/20 text-green-400 p-4 rounded-xl flex items-center gap-3">
                                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                                        <p className="text-sm font-medium">Nạp Firmware thành công! Rút cáp và cấp nguồn pin cho mạch.</p>
                                    </div>
                                )}

                                {error && (
                                    <div className="space-y-3">
                                        <div className="bg-red-500/20 text-red-400 p-4 rounded-xl flex items-center gap-3">
                                            <AlertCircle className="w-5 h-5 shrink-0" />
                                            <p className="text-sm font-medium">{error}</p>
                                        </div>
                                        <button
                                            onClick={handleFlash}
                                            className="w-full bg-white/5 hover:bg-white/10 border border-white/10 px-4 py-2 rounded-xl text-sm transition-colors"
                                        >
                                            Thử lại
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
