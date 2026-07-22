export interface FirmwareFile {
    /** URL path. Placeholders: {DEVICE_ID}. Prefix with 'api:' for authenticated backend requests (e.g. 'api:/devices/{DEVICE_ID}/keyfile'). */
    path: string;
    address: number;
}

export interface BoardConfig {
    id: string;
    label: string;
    /** Short description shown in selection card */
    description: string;
    /** 'serial' = esptool Web Serial (ESP32). 'uf2' = UF2 drag-drop (nRF52840). */
    flashMethod: 'serial' | 'uf2';
    // Serial-only fields
    flashSize?: string;
    flashMode?: string;
    flashFreq?: string;
    files?: FirmwareFile[];
    // UF2-only fields
    firmwareUrl?: string; // path to .uf2 (public asset)
    keyUrl?: string; // placeholders: {DEVICE_ID}, fetched via authenticated client
}

export const BOARDS: BoardConfig[] = [
    {
        id: 'esp32c3',
        label: 'ESP32-C3',
        description: 'SuperMini / RISC-V — bootloader at 0x0',
        flashMethod: 'serial',
        flashSize: '2MB',
        flashMode: 'dio',
        flashFreq: '80m',
        files: [
            { path: '/firmware/esp32c3/bootloader.bin', address: 0x00000 },
            { path: '/firmware/esp32c3/partition-table.bin', address: 0x08000 },
            { path: '/firmware/esp32c3/openhaystack.bin', address: 0x10000 },
            { path: 'api:/devices/{DEVICE_ID}/keyfile', address: 0x110000 },
        ],
    },
    {
        id: 'esp32',
        label: 'ESP32 Classic',
        description: 'Xtensa — bootloader at 0x1000',
        flashMethod: 'serial',
        flashSize: '4MB',
        flashMode: 'dio',
        flashFreq: '40m',
        files: [
            { path: '/firmware/esp32/bootloader.bin', address: 0x01000 },
            { path: '/firmware/esp32/partition-table.bin', address: 0x08000 },
            { path: '/firmware/esp32/openhaystack.bin', address: 0x10000 },
            { path: 'api:/devices/{DEVICE_ID}/keyfile', address: 0x110000 },
        ],
    },
    {
        id: 'nrf52840',
        label: 'nRF52840 — Nice!Nano v2',
        description:
            'Nice!Nano v2 only · NOT compatible with XIAO nRF52840 or other nRF52840 boards',
        flashMethod: 'uf2',
        firmwareUrl: '/firmware/nrf52840/openhaystack.uf2',
        keyUrl: '/devices/{DEVICE_ID}/keyfile',
    },
];
