import { ESPLoader, Transport } from 'esptool-js';
import client from './api/client';

// Type definitions for untyped esptool-js module
type IESPLoader = {
    main(): Promise<void>;
    chip?: { CHIP_NAME?: string };
    IS_STUB?: boolean;
    writeFlash(options: Record<string, unknown>): Promise<void>;
    after(action: string): Promise<void>;
};
export interface FlashParams {
    flashSize: string;
    flashMode: string;
    flashFreq: string;
}

export async function flashESP32(
    port: SerialPort,
    firmwareFiles: { path: string; address: number }[],
    onLog: (msg: string) => void,
    onProgress: (percent: number) => void,
    flashParams: FlashParams = { flashSize: '2MB', flashMode: 'dio', flashFreq: '80m' },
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
        },
    };

    try {
        const ESPLoaderClass = ESPLoader as unknown as new (
            opts: Record<string, unknown>,
        ) => IESPLoader;
        const loader = new ESPLoaderClass({
            transport,
            baudrate: 115200,
            terminal,
        });
        onLog('Connecting to chip...');
        await loader.main();
        onLog(`Chip: ${loader.chip?.CHIP_NAME ?? 'unknown'} | Stub: ${loader.IS_STUB}`);

        const fileArray = [];

        for (const file of firmwareFiles) {
            onLog(`Downloading ${file.path}...`);
            let arrayBuffer: ArrayBuffer;
            if (file.path.startsWith('api:')) {
                const apiPath = file.path.slice(4); // strip 'api:' prefix
                const res = await client.get<ArrayBuffer>(apiPath, { responseType: 'arraybuffer' });
                arrayBuffer = res.data;
            } else {
                const res = await fetch(file.path);
                if (!res.ok) throw new Error(`Failed to load ${file.path}: ${res.status}`);
                arrayBuffer = await res.arrayBuffer();
            }
            const bytes = new Uint8Array(arrayBuffer);
            const hexHeader = Array.from(bytes.slice(0, 16))
                .map((b) => b.toString(16).padStart(2, '0'))
                .join(' ');
            onLog(
                `  ${file.path}: ${bytes.length} bytes @ 0x${file.address.toString(16)} | hdr: ${hexHeader}`,
            );
            fileArray.push({ data: bytes, address: file.address });
        }

        onLog(`Files queued: ${fileArray.length}, eraseAll: true, compress: true`);
        onLog('Starting flash...');
        await loader.writeFlash({
            fileArray: fileArray,
            flashSize: flashParams.flashSize,
            flashMode: flashParams.flashMode,
            flashFreq: flashParams.flashFreq,
            eraseAll: true,
            compress: true,
            reportProgress: (fileIndex: number, written: number, total: number) => {
                const percent = Math.round((written / total) * 100);
                onProgress(percent);
            },
        });

        onLog('Write done. Hard resetting chip...');
        await loader.after('hard_reset');
        onLog('Flash complete! Device rebooting from new firmware.');
    } finally {
        try {
            if (transport) {
                await transport.disconnect();
            }
        } catch (e) {
            // Ignore disconnect errors to preserve the original error
            console.warn('Disconnect error:', e);
        }
    }
}
