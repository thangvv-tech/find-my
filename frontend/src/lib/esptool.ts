import { ESPLoader, Transport } from 'esptool-js';

export interface FlashParams {
    flashSize: string;
    flashMode: string;
    flashFreq: string;
}

export async function flashESP32(
    port: any,
    firmwareFiles: { path: string; address: number }[],
    onLog: (msg: string) => void,
    onProgress: (percent: number) => void,
    flashParams: FlashParams = { flashSize: '2MB', flashMode: 'dio', flashFreq: '80m' }
) {
    const transport = new Transport(port, true);

    const terminal = {
        clean() {},
        writeLine(data: string) {
            onLog('[ESP] ' + data);
        },
        write(data: string) {
            // esptool-js uses write() for inline progress — filter empty
            if (data && data.trim()) onLog('[ESP] ' + data);
        }
    };

    try {
        const ESPLoaderClass = ESPLoader as any;
        const loader = new ESPLoaderClass({
            transport,
            baudrate: 115200,
            terminal
        });
        onLog('Connecting to chip...');
        await (loader as any).main();
        onLog(`Chip: ${(loader as any).chip?.CHIP_NAME ?? 'unknown'} | Stub: ${(loader as any).IS_STUB}`);

        const fileArray = [];

        for (const file of firmwareFiles) {
            onLog(`Downloading ${file.path}...`);
            const res = await fetch(file.path);
            if (!res.ok) throw new Error(`Failed to load ${file.path}: ${res.status}`);
            const arrayBuffer = await res.arrayBuffer();
            const bytes = new Uint8Array(arrayBuffer);
            const hexHeader = Array.from(bytes.slice(0, 16))
                .map(b => b.toString(16).padStart(2, '0'))
                .join(' ');
            onLog(`  ${file.path}: ${bytes.length} bytes @ 0x${file.address.toString(16)} | hdr: ${hexHeader}`);
            fileArray.push({ data: bytes, address: file.address });
        }

        onLog(`Files queued: ${fileArray.length}, eraseAll: true, compress: true`);
        onLog('Starting flash...');
        await (loader as any).writeFlash({
            fileArray: fileArray,
            flashSize: flashParams.flashSize,
            flashMode: flashParams.flashMode,
            flashFreq: flashParams.flashFreq,
            eraseAll: true,
            compress: true,
            reportProgress: (fileIndex: number, written: number, total: number) => {
                const percent = Math.round((written / total) * 100);
                onProgress(percent);
            }
        });

        onLog('Write done. Hard resetting chip...');
        await (loader as any).after('hard_reset');
        onLog('Flash complete! Device rebooting from new firmware.');
    } finally {
        try {
            if (transport) {
                await transport.disconnect();
            }
        } catch (e) {
            // Ignore disconnect errors to preserve the original error
            console.warn("Disconnect error:", e);
        }
    }
}
