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

export function SerialMonitorModal({ open, onOpenChange }: { open: boolean, onOpenChange: (o: boolean) => void }) {
    const [logText, setLogText] = useState("");
    const [isConnected, setIsConnected] = useState(false);
    const [copied, setCopied] = useState(false);
    const portRef = useRef<any>(null);
    const readerRef = useRef<any>(null);
    const bottomRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'auto' });
    }, [logText]);

    const connect = async () => {
        try {
            // @ts-ignore
            const port = await navigator.serial.requestPort();
            await port.open({ baudRate: 115200 });
            portRef.current = port;
            setIsConnected(true);
            setLogText('Connected to serial port at 115200 baud...\n');

            const decoder = new TextDecoderStream();
            port.readable.pipeTo(decoder.writable).catch(() => {});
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
                        setLogText(prev => (prev + cleanText + '\n').slice(-20000));
                    }
                }
            }
        } catch (e: any) {
            setLogText(prev => prev + `\nError: ${e.message}\n`);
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
        setLogText(prev => prev + '\nDisconnected.\n');
    };

    return (
        <Dialog open={open} onOpenChange={(v) => {
            if (!v && isConnected) disconnect();
            onOpenChange(v);
        }}>
            <DialogContent className="sm:max-w-3xl bg-[#1c1c1e] border border-white/10 text-white p-6 rounded-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Terminal size={20} /> Serial Monitor
                    </DialogTitle>
                    <DialogDescription className="text-white/50">
                        View real-time ESP32 debug logs via Web Serial (115200 baud).
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div className="flex gap-2">
                        {!isConnected ? (
                            <Button onClick={connect} className="bg-blue-600 hover:bg-blue-500 flex-1 text-white">
                                <Usb className="mr-2" size={18} /> Connect USB & Read Logs
                            </Button>
                        ) : (
                            <Button onClick={disconnect} variant="destructive" className="flex-1 text-white">
                                <XCircle className="mr-2" size={18} /> Disconnect
                            </Button>
                        )}
                        <Button 
                            onClick={() => {
                                navigator.clipboard.writeText(logText);
                                setCopied(true);
                                setTimeout(() => setCopied(false), 2000);
                            }} 
                            variant="secondary" 
                            className="bg-zinc-800 hover:bg-zinc-700 text-white" 
                            title="Copy Logs"
                        >
                            {copied ? <Check size={18} className="text-emerald-500" /> : <Copy size={18} />}
                        </Button>
                        <Button onClick={() => setLogText('')} variant="secondary" className="bg-zinc-800 hover:bg-zinc-700 text-white" title="Clear Logs">
                            <Trash2 size={18} />
                        </Button>
                    </div>

                    <div className="bg-black/50 rounded-xl p-4 border border-white/5 font-mono text-xs text-green-400 h-96 overflow-y-auto whitespace-pre-wrap break-all">
                        {logText || 'No logs yet...'}
                        <div ref={bottomRef} />
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
