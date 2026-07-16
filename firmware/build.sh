#!/usr/bin/env bash
# Usage:
#   ./build.sh [esp32c3|esp32] [build|flash|flash-key] [port] [keyfile]
#
# Examples:
#   ./build.sh esp32c3 build
#   ./build.sh esp32 build
#   ./build.sh esp32c3 flash /dev/ttyUSB0
#   ./build.sh esp32c3 flash-key /dev/ttyUSB0 ./keys/my.bin

set -euo pipefail

TARGET="${1:-esp32c3}"
CMD="${2:-build}"
IMAGE="espressif/idf:v5.4"
DIR="$(cd "$(dirname "$0")" && pwd)"

case "$TARGET" in
  esp32c3|esp32) ;;
  *) echo "Unknown target: $TARGET (use esp32c3 or esp32)"; exit 1 ;;
esac

CHIP="$TARGET"
# esptool chip name matches IDF target name for these two
case "$TARGET" in
  esp32c3) CHIP="esp32c3" ;;
  esp32)   CHIP="esp32"   ;;
esac

case "$CMD" in
  build)
    docker run --rm \
      -v "$DIR:/firmware" \
      -w "/firmware/$TARGET" \
      "$IMAGE" \
      idf.py -DIDF_TARGET="$TARGET" build
    ;;

  flash)
    PORT="${3:-/dev/ttyUSB0}"
    docker run --rm \
      -v "$DIR:/firmware" \
      -w "/firmware/$TARGET" \
      --device "$PORT:$PORT" \
      "$IMAGE" \
      idf.py -DIDF_TARGET="$TARGET" -p "$PORT" flash
    ;;

  flash-key)
    PORT="${3:?Usage: build.sh <target> flash-key <port> <keyfile>}"
    KEYFILE="${4:?Usage: build.sh <target> flash-key <port> <keyfile>}"
    docker run --rm \
      -v "$DIR:/firmware" \
      -v "$(dirname "$KEYFILE"):/keys" \
      -w "/firmware/$TARGET" \
      --device "$PORT:$PORT" \
      "$IMAGE" \
      python -m esptool --chip "$CHIP" -p "$PORT" \
        write_flash 0x110000 "/keys/$(basename "$KEYFILE")"
    ;;

  *)
    echo "Usage: $0 [esp32c3|esp32] [build | flash <port> | flash-key <port> <keyfile>]"
    exit 1
    ;;
esac
