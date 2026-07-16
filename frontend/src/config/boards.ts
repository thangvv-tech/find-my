export interface FirmwareFile {
  /** URL path. Placeholders: {API_URL}, {DEVICE_ID} */
  path: string;
  address: number;
}

export interface BoardConfig {
  id: string;
  label: string;
  /** Short description shown in selection card */
  description: string;
  flashSize: string;
  flashMode: string;
  flashFreq: string;
  files: FirmwareFile[];
}

export const BOARDS: BoardConfig[] = [
  {
    id: 'esp32c3',
    label: 'ESP32-C3',
    description: 'SuperMini / RISC-V — bootloader at 0x0',
    flashSize: '2MB',
    flashMode: 'dio',
    flashFreq: '80m',
    files: [
      { path: '/firmware/esp32c3/bootloader.bin',      address: 0x00000  },
      { path: '/firmware/esp32c3/partition-table.bin', address: 0x08000  },
      { path: '/firmware/esp32c3/openhaystack.bin',    address: 0x10000  },
      { path: '{API_URL}/devices/{DEVICE_ID}/keyfile', address: 0x110000 },
    ],
  },
  {
    id: 'esp32',
    label: 'ESP32 Classic',
    description: 'Xtensa — bootloader at 0x1000',
    flashSize: '4MB',
    flashMode: 'dio',
    flashFreq: '40m',
    files: [
      { path: '/firmware/esp32/bootloader.bin',        address: 0x01000  },
      { path: '/firmware/esp32/partition-table.bin',   address: 0x08000  },
      { path: '/firmware/esp32/openhaystack.bin',      address: 0x10000  },
      { path: '{API_URL}/devices/{DEVICE_ID}/keyfile', address: 0x110000 },
    ],
  },
];
