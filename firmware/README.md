# Find My Firmware

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

An open-source, Apple Offline Finding (OpenHaystack-compatible) BLE advertiser firmware. This project supports multiple microcontroller platforms and uses a Dockerized toolchain to ensure reproducible builds without complex local environment setup.

## Supported Hardware

| Platform | Recommended Board | Framework | Flash Method |
|---|---|---|---|
| **ESP32-C3** | ESP32-C3 SuperMini | ESP-IDF 5.4 | Serial / esptool |
| **ESP32** | ESP32 classic 38-pin DevKit | ESP-IDF 5.4 | Serial / esptool |
| **nRF52840** | Nice!Nano v2 (or ProMicro clones) | NCS 2.7 (Zephyr 3.6) | UF2 Mass Storage |

> [!CAUTION]
> **Hardware Compatibility Warning**
> Flashing firmware onto an unsupported board or a board with a different pin mapping/bootloader may soft-brick your device.
> - **nRF52840**: The provided image is strictly for the **Nice!Nano v2** (or 100% compatible ProMicro clones) using the Adafruit nRF52 UF2 bootloader (`nRF52840-nicenano`). **Do NOT flash this image on the XIAO nRF52840, nRF52840 DK, or other variants**, as their pin mappings and bootloader offsets differ.

## Prerequisites

- **Docker** (or Docker Desktop) installed and running.
- **Git Bash** (if on Windows) to run the provided shell scripts.

## Build Instructions

All builds run in isolated Docker containers (`espressif/idf` for ESP32 targets and `nordicplayground/nrfconnect-sdk` for nRF52840).

Run the unified `build.sh` script from the `firmware/` directory:

```bash
# For ESP32-C3
./build.sh esp32c3 build

# For ESP32 classic
./build.sh esp32 build

# For nRF52840
./build.sh nrf52840 build
```
*(Note for Windows users: if using Git Bash, prefix commands with `MSYS_NO_PATHCONV=1` to prevent path translation issues, e.g., `MSYS_NO_PATHCONV=1 ./build.sh esp32c3 build`)*

### Build Artifacts

Upon a successful build, the compiled firmware binaries will be generated in their respective target directories:
- **ESP32-C3**: `esp32c3/build/openhaystack.bin` (along with `bootloader/bootloader.bin` and `partition_table/partition-table.bin`)
- **ESP32**: `esp32/build/openhaystack.bin` (along with `bootloader/bootloader.bin` and `partition_table/partition-table.bin`)
- **nRF52840**: `nrf52840/build/zephyr/zephyr.uf2`

## Flashing Instructions

### ESP32 / ESP32-C3

You can flash the firmware directly via the build script using esptool. Connect your board via USB and specify the serial port:

```bash
# Replace /dev/ttyUSB0 with your actual port (e.g., COM3 on Windows)
./build.sh esp32c3 flash /dev/ttyUSB0
./build.sh esp32 flash /dev/ttyUSB0
```

**Flashing the Key Partition:**
The ESP32 firmware expects your OpenHaystack public keys to be located at `0x110000` (defined in `with_key.csv`). You must flash a generated binary key file separately:

```bash
./build.sh esp32c3 flash-key /dev/ttyUSB0 /path/to/keys.bin
```

### nRF52840

The nRF52840 firmware uses the Adafruit nRF52 UF2 bootloader.

1. Connect the board via USB.
2. Double-tap the `RST` pin to `GND` to enter the bootloader.
3. A mass storage drive named `NICENANO` will appear on your computer.
4. Drag and drop the generated `zephyr.uf2` file into the `NICENANO` drive.
5. *(Note: To function correctly, you must also write your public keys to the key partition at `0xA0000`. This is typically handled via a custom flasher tool that merges the application UF2 and the key UF2 blocks).*

## Technical Details

### Advertising Protocol & Payload

The firmware broadcasts a 31-byte Apple Offline Finding BLE payload:

```text
[0]    0x1E (AD length: 30)
[1]    0xFF (Manufacturer Specific Data)
[2-3]  0x4C 0x00 (Apple Company ID)
[4-5]  0x12 0x19 (Offline Finding type + length)
[6]    Status byte (Battery level in bits 7:6)
[7-28] Public Key [bytes 6..27] (22 bytes)
[29]   Hint Byte (Public Key [byte 0] >> 6)
[30]   0x00 (Padding)
```

**MAC Address Spoofing:** The BLE MAC address is a Static Random Address derived directly from the first 6 bytes of the current public key, with the top 2 bits of the first byte forced to `11` (`0xC0`).

### Runtime Cycle & Key Rotation

- **Advertising Interval:** 20 ms (tightest standard interval for fast detection).
- **Active Duration:** The device broadcasts for **300 ms** per cycle.
- **Sleep Duration:** Between broadcasts, the device sleeps for **120 seconds** to save power (using Deep Sleep on ESP32, and `k_sleep` on Zephyr/nRF52840).
- **Key Rotation:** A single key is reused for **30 cycles** (60 minutes). After 30 cycles, the key index increments. The current key index survives power cycles by being stored in RTC memory (ESP32) or NVS flash (nRF52).

### Smart Battery Detection (ESP32 / ESP32-C3)

The ESP32 variants use an ADC spread-detection algorithm to determine if a battery is actually connected:
- The firmware takes multiple ADC samples and calculates the voltage spread (`max - min`).
- If a 100k/100k voltage divider is wired to a LiPo battery, the DC voltage is stable (tight spread). The firmware then maps the voltage to 4 levels: Full (≥4.1V), Medium (≥3.6V), Low (≥3.15V), and Critical (<3.15V).
- If the device is powered purely by USB (no battery/divider connected), the ADC pin floats and picks up board noise (wide spread > 150mV). The firmware detects this and automatically reports the battery as **Full** without needing physical pull-up resistors.

## License

This project is open-source under the MIT License.
