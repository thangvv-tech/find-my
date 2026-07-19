#!/usr/bin/env bash
# Usage:
#   ./build.sh [esp32c3|esp32|nrf52840] [build|flash|flash-key] [port] [keyfile]
#
# Examples:
#   MSYS_NO_PATHCONV=1 ./build.sh esp32c3  build
#   MSYS_NO_PATHCONV=1 ./build.sh esp32    build
#   MSYS_NO_PATHCONV=1 ./build.sh nrf52840 build
#   MSYS_NO_PATHCONV=1 ./build.sh esp32c3  flash /dev/ttyUSB0
#   MSYS_NO_PATHCONV=1 ./build.sh esp32c3  flash-key /dev/ttyUSB0 ./keys.bin

set -euo pipefail

TARGET="${1:-esp32c3}"
CMD="${2:-build}"
DIR="$(cd "$(dirname "$0")" && pwd)"

ESP_IMAGE="espressif/idf:v5.4"
NRF_IMAGE="nordicplayground/nrfconnect-sdk:v2.7-branch"

case "$TARGET" in
  esp32c3|esp32)
    case "$CMD" in
      build)
        docker run --rm \
          -v "$DIR:/firmware" \
          -w "/firmware/$TARGET" \
          "$ESP_IMAGE" \
          bash -c "idf.py set-target $TARGET && idf.py build"
        ;;
      flash)
        PORT="${3:-/dev/ttyUSB0}"
        docker run --rm \
          -v "$DIR:/firmware" \
          -w "/firmware/$TARGET" \
          --device "$PORT:$PORT" \
          "$ESP_IMAGE" \
          bash -c "idf.py set-target $TARGET && idf.py -p $PORT flash"
        ;;
      flash-key)
        PORT="${3:?Usage: build.sh <target> flash-key <port> <keyfile>}"
        KEYFILE="${4:?Usage: build.sh <target> flash-key <port> <keyfile>}"
        docker run --rm \
          -v "$DIR:/firmware" \
          -v "$(dirname "$KEYFILE"):/keys" \
          -w "/firmware/$TARGET" \
          --device "$PORT:$PORT" \
          "$ESP_IMAGE" \
          python -m esptool --chip "$TARGET" -p "$PORT" \
          write_flash 0x110000 "/keys/$(basename "$KEYFILE")"
        ;;
      *)
        echo "Unknown command for $TARGET: $CMD"
        exit 1
        ;;
    esac
    ;;

  nrf52840)
    # NCS v2.7 workspace is baked into /workdir inside the image — no extra mount needed.
    BOARD="${BOARD:-nice_nano_v2/nrf52840}"

    case "$CMD" in
      build)
        chmod +x "$DIR/nrf52840/docker-build.sh"
        MSYS_NO_PATHCONV=1 docker run --rm \
          -v "$DIR:/firmware" \
          -e "BOARD=$BOARD" \
          "$NRF_IMAGE" \
          -- /firmware/nrf52840/docker-build.sh

        # Keep the only nRF52840 artifact consumed by the web flasher in sync.
        FRONTEND_NRF="$DIR/../frontend/public/firmware/nrf52840"
        mkdir -p "$FRONTEND_NRF"
        cp "$DIR/nrf52840/build/zephyr/zephyr.uf2" "$FRONTEND_NRF/openhaystack.uf2"
        echo "Copied nRF52840 UF2 to $FRONTEND_NRF"
        ;;
      flash)
        echo "Use the frontend flasher or copy openhaystack.uf2 to the NICENANO drive."
        exit 2
        ;;
      flash-key)
        echo "nRF52840 key flashing is performed by the merged UF2 web flow."
        echo "Use the frontend flasher so the key is written safely at 0xA0000."
        exit 2
        ;;
      *)
        echo "Unknown command for $TARGET: $CMD"
        exit 1
        ;;
    esac
    ;;

  *)
    echo "Unknown target: $TARGET"
    echo "Usage: $0 [esp32c3|esp32|nrf52840] [build|flash|flash-key] ..."
    exit 1
    ;;
esac
