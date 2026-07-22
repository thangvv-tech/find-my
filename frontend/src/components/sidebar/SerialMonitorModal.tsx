import React, { useState, useEffect, useRef } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Terminal, Usb, XCircle, Trash2, Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function SerialMonitorModal({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
}) {
    const [logText, setLogText] = useState('');
    const [isConnected, setIsConnected] = useState(false);
    const [copied, setCopied] = useState(false);
    const portRef = useRef<SerialPort | null>(null);
    const readerRef = useRef<ReadableStreamDefaultReader<string> | null>(null);
    const bottomRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'auto' });
    }, [logText]);

    const connect = async () => {
        try {
            const port = await navigator.serial.requestPort();
            await port.open({ baudRate: 115200 });
            portRef.current = port;
            setIsConnected(true);
            setLogText('Connected to serial port at 115200 baud...\n');

            const decoder = new TextDecoderStream();
            if (!port.readable) throw new Error('Port not readable');
            port.readable
                .pipeTo(decoder.writable as unknown as WritableStream<Uint8Array>)
                .catch(() => {});
            const reader = decoder.readable.getReader();
            readerRef.current = reader;

            let buffer = '';
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                if (value) {
                    buffer += value;
                    const lines = buffer.split('\n');
                    buffer = lines.pop() || '';
                    if (lines.length > 0) {
                        const cleanText = lines.join('\n').replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');
                        setLogText((prev) => (prev + cleanText + '\n').slice(-20000));
                    }
                }
            }
        } catch (e) {
            const errorMessage = e instanceof Error ? e.message : 'Unknown error';
            setLogText((prev) => prev + `\nError: ${errorMessage}\n`);
            setIsConnected(false);
        }
    };

    const disconnect = async () => {
        try {
            if (readerRef.current) {
                await readerRef.current.cancel();
                readerRef.current = null;
            }
            if (portRef.current) {
                await portRef.current.close();
                portRef.current = null;
            }
        } catch (e) {
            console.error(e);
        }
        setIsConnected(false);
        setLogText((prev) => prev + '\nDisconnected.\n');
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(v) => {
                if (!v && isConnected) disconnect();
                onOpenChange(v);
            }}
        >
            <DialogContent className="sm:max-w-3xl bg-paper border-rule text-ink p-6 rounded-xl max-h-[90dvh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-ink">
                        <Terminal size={20} /> Serial Monitor
                    </DialogTitle>
                    <DialogDescription className="text-muted-foreground">
                        View real-time firmware debug logs via Web Serial (115200 baud).
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div className="bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 rounded-lg px-4 py-3 text-xs space-y-1">
                        <p>
                            <strong>ESP32 / ESP32-C3</strong> — logs over USB directly. Connect a
                            data cable and select the COM port.
                        </p>
                        <p>
                            <strong>nRF52840 (Nice!Nano v2)</strong> — the OpenHaystack firmware
                            exposes a USB CDC port directly over USB-C. After flashing, wait for the
                            board to reboot and select the new OpenHaystack serial port.
                        </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                        {!isConnected ? (
                            <Button onClick={connect} className="btn--technical flex-1">
                                <Usb className="mr-2" size={18} /> Connect & Read Logs
                            </Button>
                        ) : (
                            <Button onClick={disconnect} variant="destructive" className="flex-1">
                                <XCircle className="mr-2" size={18} /> Disconnect
                            </Button>
                        )}
                        <div className="flex gap-2 w-full sm:w-auto">
                            <Button
                                onClick={() => {
                                    navigator.clipboard.writeText(logText);
                                    setCopied(true);
                                    setTimeout(() => setCopied(false), 2000);
                                }}
                                variant="secondary"
                                className="bg-muted hover:bg-rule text-ink border border-rule flex-1 sm:flex-none"
                                title="Copy Logs"
                            >
                                {copied ? (
                                    <Check size={18} className="text-accent" />
                                ) : (
                                    <Copy size={18} />
                                )}
                            </Button>
                            <Button
                                onClick={() => setLogText('')}
                                variant="secondary"
                                className="bg-muted hover:bg-rule text-ink border border-rule flex-1 sm:flex-none"
                                title="Clear Logs"
                            >
                                <Trash2 size={18} />
                            </Button>
                        </div>
                    </div>

                    <div className="code-card p-4 text-xs text-accent h-96 overflow-y-auto whitespace-pre-wrap break-all">
                        {logText || 'No logs yet...'}
                        <div ref={bottomRef} />
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
