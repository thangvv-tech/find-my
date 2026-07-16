#!/usr/bin/env bash
set -euo pipefail

IMAGE="espressif/idf:v5.4"
DIR="$(cd "$(dirname "$0")" && pwd)"

case "${1:-build}" in
  build)
    docker run --rm \
      -v "$DIR:/project" \
      -w /project \
      "$IMAGE" \
      idf.py -DIDF_TARGET=esp32c3 build
    ;;

  flash)
    PORT="${2:-/dev/ttyUSB0}"
    docker run --rm \
      -v "$DIR:/project" \
      -w /project \
      --device "$PORT:$PORT" \
      "$IMAGE" \
      idf.py -DIDF_TARGET=esp32c3 -p "$PORT" flash
    ;;

  flash-key)
    PORT="${2:?Usage: build.sh flash-key <port> <keyfile>}"
    KEYFILE="${3:?Usage: build.sh flash-key <port> <keyfile>}"
    docker run --rm \
      -v "$DIR:/project" \
      -v "$(dirname "$KEYFILE"):/keys" \
      -w /project \
      --device "$PORT:$PORT" \
      "$IMAGE" \
      python -m esptool --chip esp32c3 -p "$PORT" \
        write_flash 0x110000 "/keys/$(basename "$KEYFILE")"
    ;;

  *)
    echo "Usage: $0 [build | flash <port> | flash-key <port> <keyfile>]"
    exit 1
    ;;
esac
