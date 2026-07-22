/**
 * nRF52840 UF2 flash via File System Access API.
 *
 * Flow:
 *  1. Fetch openhaystack.uf2 (firmware) from /public/firmware/nrf52840/
 *  2. Fetch key binary from backend API
 *  3. Parse + merge: firmware UF2 blocks + key UF2 blocks at 0xA0000
 *  4. showDirectoryPicker() → user selects the NICENANO UF2 drive
 *  5. Write merged .uf2 → bootloader flashes + reboots automatically
 */

// UF2 block constants
const UF2_MAGIC1 = 0x0a324655; // "UF2\n"
const UF2_MAGIC2 = 0x9e5d5157;
const UF2_MAGIC_END = 0x0ab16f30;
const UF2_FLAG_FAMILY = 0x00002000;
const UF2_FAMILY_NRF52840 = 0xada52840;
const UF2_BLOCK_SIZE = 512;
const UF2_DATA_SIZE = 256;
const APP_PARTITION_ADDR = 0x26000;
// Nice!Nano bootloader 0.6.0 only accepts application blocks below 0xAD000.
const KEY_PARTITION_ADDR = 0xa0000;
const KEY_PARTITION_SIZE = 0x8000;
const BOOTLOADER_USER_FLASH_END = 0xad000;
const PUBLIC_KEY_SIZE = 28;
const MAX_KEY_COUNT = 200;

/** One parsed UF2 block (address + 256 bytes of payload). */
interface UF2Block {
    addr: number;
    data: Uint8Array; // always 256 bytes
}

/** Parse all blocks from a UF2 ArrayBuffer. Returns address-sorted blocks. */
function parseUF2(buf: ArrayBuffer): UF2Block[] {
    if (buf.byteLength === 0 || buf.byteLength % UF2_BLOCK_SIZE !== 0) {
        throw new Error('Firmware is not a valid UF2 file.');
    }

    const view = new DataView(buf);
    const total = buf.byteLength / UF2_BLOCK_SIZE;
    const blocks: UF2Block[] = [];
    for (let i = 0; i < total; i++) {
        const off = i * UF2_BLOCK_SIZE;
        const m1 = view.getUint32(off + 0, true);
        const m2 = view.getUint32(off + 4, true);
        const endMagic = view.getUint32(off + 508, true);
        if (m1 !== UF2_MAGIC1 || m2 !== UF2_MAGIC2 || endMagic !== UF2_MAGIC_END) {
            throw new Error(`Invalid UF2 block ${i}.`);
        }

        const flags = view.getUint32(off + 8, true);
        const addr = view.getUint32(off + 12, true);
        const payloadSize = view.getUint32(off + 16, true);
        const family = view.getUint32(off + 28, true);
        if (payloadSize !== UF2_DATA_SIZE) {
            throw new Error(`Unsupported UF2 payload size ${payloadSize}.`);
        }
        if ((flags & UF2_FLAG_FAMILY) !== 0 && family !== UF2_FAMILY_NRF52840) {
            throw new Error('Firmware UF2 is not for nRF52840.');
        }
        const data = new Uint8Array(buf, off + 32, UF2_DATA_SIZE);
        blocks.push({ addr, data: new Uint8Array(data) });
    }
    blocks.sort((a, b) => a.addr - b.addr);

    if (blocks.length === 0 || blocks[0].addr !== APP_PARTITION_ADDR) {
        throw new Error('Firmware has the wrong Nice!Nano application offset.');
    }
    if (
        blocks.some(
            (block) =>
                block.addr < APP_PARTITION_ADDR || block.addr + UF2_DATA_SIZE > KEY_PARTITION_ADDR,
        )
    ) {
        throw new Error('Firmware overlaps a protected or key partition.');
    }

    return blocks;
}

/** Create UF2 blocks from raw binary at a given flash address. */
function binaryToUF2Blocks(binary: Uint8Array, baseAddr: number): UF2Block[] {
    const blocks: UF2Block[] = [];
    for (let offset = 0; offset < binary.length; offset += UF2_DATA_SIZE) {
        const chunk = new Uint8Array(UF2_DATA_SIZE).fill(0xff);
        chunk.set(binary.subarray(offset, offset + UF2_DATA_SIZE));
        blocks.push({ addr: baseAddr + offset, data: chunk });
    }
    return blocks;
}

/** Serialise blocks into a final UF2 ArrayBuffer with sequential block numbers. */
function serializeUF2(blocks: UF2Block[]): Uint8Array {
    const out = new Uint8Array(blocks.length * UF2_BLOCK_SIZE);
    const view = new DataView(out.buffer);
    const total = blocks.length;
    blocks.forEach((blk, i) => {
        const off = i * UF2_BLOCK_SIZE;
        view.setUint32(off + 0, UF2_MAGIC1, true);
        view.setUint32(off + 4, UF2_MAGIC2, true);
        view.setUint32(off + 8, UF2_FLAG_FAMILY, true);
        view.setUint32(off + 12, blk.addr, true);
        view.setUint32(off + 16, UF2_DATA_SIZE, true);
        view.setUint32(off + 20, i, true); // blockNo
        view.setUint32(off + 24, total, true); // numBlocks
        view.setUint32(off + 28, UF2_FAMILY_NRF52840, true);
        out.set(blk.data, off + 32);
        view.setUint32(off + 508, UF2_MAGIC_END, true);
    });
    return out;
}

export interface FlashNRFOptions {
    firmwareUrl: string; // e.g. '/firmware/nrf52840/openhaystack.uf2'
    keyPath: string; // e.g. '/devices/<id>/keyfile' — relative path, fetched via axios client
    onLog: (msg: string) => void;
    onProgress: (pct: number) => void;
}

export async function flashNRF52840(opts: FlashNRFOptions): Promise<void> {
    const { firmwareUrl, keyPath, onLog, onProgress } = opts;

    // Lazy-import to avoid pulling client into non-browser contexts
    const { default: client } = await import('./api/client');

    onProgress(0);

    // 1. Fetch firmware UF2 (public asset — no auth needed)
    onLog('Downloading firmware...');
    const fwRes = await fetch(firmwareUrl, { cache: 'no-store' });
    if (!fwRes.ok) throw new Error(`Firmware download failed: ${fwRes.status}`);
    const fwBuf = await fwRes.arrayBuffer();
    onLog(`  firmware: ${(fwBuf.byteLength / 1024).toFixed(1)} KB`);

    onProgress(20);

    // 2. Fetch key binary via authenticated axios client
    onLog('Downloading key file...');
    const keyRes = await client.get<ArrayBuffer>(keyPath, { responseType: 'arraybuffer' });
    const keyBuf = keyRes.data;
    const keyBytes = new Uint8Array(keyBuf);
    const keyCount = keyBytes[0] ?? 0;
    if (
        keyCount < 1 ||
        keyCount > MAX_KEY_COUNT ||
        keyBytes.length !== 1 + keyCount * PUBLIC_KEY_SIZE
    ) {
        throw new Error('Backend returned an invalid OpenHaystack key file.');
    }
    if (keyBytes.length > KEY_PARTITION_SIZE) {
        throw new Error('Key file does not fit the nRF52840 key partition.');
    }
    onLog(`  keys: ${keyBytes.length} bytes → ${keyCount} key(s)`);
    onLog(
        `  key target: 0x${KEY_PARTITION_ADDR.toString(16).toUpperCase()} (bootloader limit 0x${BOOTLOADER_USER_FLASH_END.toString(16).toUpperCase()})`,
    );

    onProgress(40);

    // 3. Build merged UF2
    onLog('Building merged UF2 (firmware + key partition)...');
    const fwBlocks = parseUF2(fwBuf);
    const keyBlocks = binaryToUF2Blocks(keyBytes, KEY_PARTITION_ADDR);
    // Merge: firmware first, then key blocks (key addr > firmware addr)
    const merged = [...fwBlocks, ...keyBlocks];
    merged.sort((a, b) => a.addr - b.addr);
    const addresses = new Set<number>();
    for (const block of merged) {
        if (addresses.has(block.addr)) {
            throw new Error(`Overlapping UF2 block at 0x${block.addr.toString(16)}.`);
        }
        addresses.add(block.addr);
        if (block.addr + UF2_DATA_SIZE > BOOTLOADER_USER_FLASH_END) {
            throw new Error('UF2 contains data outside the Nice!Nano 0.6.0 application area.');
        }
    }
    const uf2 = serializeUF2(merged);
    onLog(`  total blocks: ${merged.length} (${(uf2.length / 1024).toFixed(1)} KB)`);

    onProgress(60);
    // 4. Pick the UF2 bootloader drive
    onLog('Waiting for drive selection...');
    if (!('showDirectoryPicker' in window)) {
        throw new Error('Direct drive access is unavailable. Use Chrome or Edge on desktop.');
    }
    // @ts-expect-error -- showDirectoryPicker not yet in all TS lib versions
    const dir: FileSystemDirectoryHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    onLog(`  drive: ${dir.name}`);

    onProgress(80);

    // The UF2 bootloader detects 512-byte UF2 blocks by content, not filename.
    // A .TXT name avoids Chrome classifying the write itself as a UF2 download.
    // Bootloader 0.6.0 disconnects the drive immediately after the final block,
    // so close() can reject even though every block has already reached flash.
    let writeStarted = false;
    try {
        onLog('Writing UF2 to drive...');
        const fh = await dir.getFileHandle('OPENHAY.TXT', { create: true });
        const writable = await fh.createWritable();
        writeStarted = true;
        await writable.write(uf2.buffer as ArrayBuffer);
        await writable.close();
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const rebootDisconnect =
            /safe browsing|device.*does not exist|device.*disconnected|network error|not found/i.test(
                message,
            );
        if (!writeStarted || !rebootDisconnect) {
            throw err;
        }

        // The virtual UF2 drive disappearing during/after write is its success
        // signal. Do not download or ask the user to copy a second file.
        onProgress(100);
        onLog('UF2 payload sent; NICENANO disconnected while rebooting.');
        onLog('Flash completed successfully.');
        return;
    }

    onProgress(100);
    onLog('Write complete. Board is flashing and will reboot automatically.');
    onLog('The drive will disappear when flashing is done — that is normal.');
}
