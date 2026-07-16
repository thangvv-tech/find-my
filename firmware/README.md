# Firmware

Apple Offline Finding tracker firmware built with ESP-IDF v5.4.

## Supported targets

| Target | Board | Battery ADC pin |
|--------|-------|-----------------|
| `esp32c3` | ESP32-C3 SuperMini | GPIO3 (ADC1_CH3) |
| `esp32` | ESP32 classic | GPIO34 (ADC1_CH6) |

## Directory structure

```
firmware/
  build.sh          # shared build/flash script
  Dockerfile        # espressif/idf:v5.4
  with_key.csv      # shared partition table
  esp32c3/          # C3 target source
  esp32/            # ESP32 classic target source
```

## Build (Docker)

```bash
# Windows Git Bash requires MSYS_NO_PATHCONV=1
MSYS_NO_PATHCONV=1 ./build.sh esp32c3 build
MSYS_NO_PATHCONV=1 ./build.sh esp32   build
```

Output binaries are in `esp32c3/build/` and `esp32/build/`.  
After building, copy to frontend:

```bash
cp esp32c3/build/bootloader/bootloader.bin       ../frontend/public/firmware/esp32c3/
cp esp32c3/build/partition_table/partition-table.bin ../frontend/public/firmware/esp32c3/
cp esp32c3/build/openhaystack.bin                ../frontend/public/firmware/esp32c3/

cp esp32/build/bootloader/bootloader.bin         ../frontend/public/firmware/esp32/
cp esp32/build/partition_table/partition-table.bin   ../frontend/public/firmware/esp32/
cp esp32/build/openhaystack.bin                  ../frontend/public/firmware/esp32/
```

## Flash

```bash
MSYS_NO_PATHCONV=1 ./build.sh esp32c3 flash /dev/ttyUSB0
MSYS_NO_PATHCONV=1 ./build.sh esp32   flash /dev/ttyUSB0
```

## Flash key partition

```bash
MSYS_NO_PATHCONV=1 ./build.sh esp32c3 flash-key /dev/ttyUSB0 ./path/to/keys.bin
```

## Battery circuit (optional)

Without a battery, the device runs on USB and reports **Full**.  
To add a LiPo (3.7V nominal):

```
VBAT ──┬── 100kΩ ──┬── BAT_ADC_PIN
       │           │
      (LiPo)     100kΩ
                   │
                  GND
```

The firmware detects floating vs real circuit via a 16-sample ADC spread check — no reflash needed when the battery is added later.

## sdkconfig

`sdkconfig` and `sdkconfig.old` are git-ignored (generated from `sdkconfig.defaults`).  
Edit `<target>/sdkconfig.defaults` to change build-time config.
