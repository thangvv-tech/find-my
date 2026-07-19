#!/bin/sh
# Runs inside nordicplayground/nrfconnect-sdk:v2.7-branch.
set -eu

BOARD="${BOARD:-nice_nano_v2/nrf52840}"
APP=/firmware/nrf52840

echo "==> Building OpenHaystack for $BOARD"
cd /workdir
west build \
    -b "$BOARD" \
    --build-dir "$APP/build" \
    --pristine=always \
    "$APP"

test -s "$APP/build/zephyr/zephyr.uf2"

echo "==> Built $APP/build/zephyr/zephyr.uf2"
