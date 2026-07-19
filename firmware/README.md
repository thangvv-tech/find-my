# Find My firmware

Firmware phát BLE advertisement tương thích Apple Offline Finding cho ba dòng vi điều khiển. Toàn bộ target được build bằng Docker để không phụ thuộc toolchain cài trên máy host.

## Target được hỗ trợ

| Target | Phần cứng | Framework | Cách flash |
|---|---|---|---|
| `esp32c3` | ESP32-C3 SuperMini | ESP-IDF 5.4 | Web Serial / esptool |
| `esp32` | ESP32 classic 38-pin | ESP-IDF 5.4 | Web Serial / esptool |
| `nrf52840` | Nice!Nano v2 hoặc nRF52840 ProMicro tương thích | NCS 2.7 / Zephyr 3.6 | Web UF2 qua ổ `NICENANO` |

## Cảnh báo tương thích nRF52840

Image nRF52840 chỉ dùng cho board có đầy đủ các đặc điểm sau:

- nRF52840 với pinout Nice!Nano/ProMicro tương thích;
- Adafruit nRF52 UF2 bootloader nhận diện là `nRF52840-nicenano`;
- SoftDevice S140 6.1.1 nằm trong vùng boot;
- application bắt đầu tại `0x26000`;
- LED trạng thái lập trình được tại P0.15, active-high. Board chính hãng dùng LED xanh; màu LED trên clone có thể khác.

Không flash image này cho XIAO nRF52840, nRF52840 DK hoặc board có bootloader/pin mapping khác.

Thông tin bootloader đã dùng để xác nhận layout:

```text
UF2 Bootloader 0.6.0
Model: nice!nano
Board-ID: nRF52840-nicenano
SoftDevice: S140 version 6.1.1
```

Bootloader 0.6.0 chỉ nhận application UF2 block dưới `0xAD000`. Vì vậy key và NVS bắt buộc phải nằm dưới giới hạn này; đặt key tại `0xE0000` sẽ khiến bootloader bỏ qua block key và không đánh dấu application hợp lệ.

## Cấu trúc thư mục

```text
firmware/
├── build.sh
├── with_key.csv
├── esp32/
├── esp32c3/
└── nrf52840/
    ├── CMakeLists.txt
    ├── app.overlay
    ├── docker-build.sh
    ├── pm_static.yml
    ├── prj.conf
    ├── src/main.c
    └── boards/nice_nano_v2/
        ├── board.yml
        ├── Kconfig.nice_nano_v2
        ├── nice_nano_v2.dts
        └── nice_nano_v2_defconfig
```

Các file nRF52840 có trách nhiệm riêng biệt:

| File | Chức năng |
|---|---|
| `src/main.c` | Đọc key, quản lý identity, quảng bá BLE và lưu key index vào NVS |
| `prj.conf` | Bluetooth broadcaster, flash/NVS, USB CDC và logging |
| `app.overlay` | Tạo USB CDC ACM console |
| `pm_static.yml` | Khóa layout Partition Manager |
| `nice_nano_v2.dts` | Phần cứng, LED và fixed partitions |
| `nice_nano_v2_defconfig` | Offset UF2, RC clock và cấu hình board tối thiểu |
| `docker-build.sh` | Pristine build bên trong NCS container |

## Thiết kế nRF52840

- S140/MBR vẫn được giữ nguyên trong vùng `0x00000–0x25FFF` nhưng không chạy BLE cho application.
- Application dùng Zephyr Software Link Layer (`BT_LL_SW_SPLIT`), không dùng MPSL runtime.
- Clock 32.768 kHz dùng RC nội có calibration và độ chính xác cấu hình 500 ppm. Cấu hình này chạy được cả trên clone không có low-frequency crystal ngoài.
- USB CDC được bật lúc runtime để xem log trực tiếp bằng Web Serial.
- LED trạng thái P0.15 được drive LOW ngay khi application bắt đầu; firmware không có logic nhấp nháy LED. Không nhận diện chức năng LED chỉ bằng màu vì một số board clone lắp màu ngược với Nice!Nano chính hãng.
- Battery status hiện báo cố định `Full/OK` vì mạch đo pin khác nhau giữa board thật và clone.

## Flash layout nRF52840

Layout được định nghĩa đồng thời trong `boards/nice_nano_v2/nice_nano_v2.dts` và `pm_static.yml`.

| Partition | Offset | End | Size | Chức năng |
|---|---:|---:|---:|---|
| SoftDevice/MBR | `0x00000` | `0x25FFF` | 152 KB | Vùng boot được bảo vệ |
| Application | `0x26000` | `0x9FFFF` | 488 KB | Zephyr firmware |
| Key | `0xA0000` | `0xA7FFF` | 32 KB | Public keys |
| NVS | `0xA8000` | `0xACFFF` | 20 KB | Key index hiện tại |
| Adafruit reserved | `0xAD000` | `0xF3FFF` | 284 KB | Không được ghi bởi application UF2 |
| Adafruit bootloader | `0xF4000` | `0xFFFFF` | 48 KB | UF2 bootloader và settings |

## Định dạng key file

Key file dùng chung định dạng:

```text
byte 0      : số lượng key (1–200)
byte 1..N   : mỗi public key dài 28 byte
total size  : 1 + key_count * 28
```

Ví dụ 50 key có kích thước `1 + 50 * 28 = 1401` byte và được web flasher chuyển thành 6 UF2 block tại `0xA0000`.

## Build bằng Docker

Chạy từ thư mục `firmware`:

```bash
# Windows Git Bash cần tắt path conversion khi mount volume Docker
MSYS_NO_PATHCONV=1 ./build.sh esp32c3 build
MSYS_NO_PATHCONV=1 ./build.sh esp32 build
MSYS_NO_PATHCONV=1 ./build.sh nrf52840 build
```

Có thể chỉ định board nRF rõ ràng:

```bash
BOARD=nice_nano_v2/nrf52840 \
MSYS_NO_PATHCONV=1 ./build.sh nrf52840 build
```

Build nRF52840 luôn dùng `--pristine=always`. Khi build thành công, script chỉ copy artifact mà frontend thực sự sử dụng:

```text
frontend/public/firmware/nrf52840/openhaystack.uf2
```

HEX, BIN và merged HEX vẫn có thể xuất hiện trong thư mục build của Zephyr nhưng không được copy vào frontend vì web flasher không sử dụng chúng.

ESP32 artifact có thể copy sau khi build:

```bash
cp esp32c3/build/bootloader/bootloader.bin \
   ../frontend/public/firmware/esp32c3/
cp esp32c3/build/partition_table/partition-table.bin \
   ../frontend/public/firmware/esp32c3/
cp esp32c3/build/openhaystack.bin \
   ../frontend/public/firmware/esp32c3/

cp esp32/build/bootloader/bootloader.bin \
   ../frontend/public/firmware/esp32/
cp esp32/build/partition_table/partition-table.bin \
   ../frontend/public/firmware/esp32/
cp esp32/build/openhaystack.bin \
   ../frontend/public/firmware/esp32/
```

## Flash nRF52840 trên web

Luồng nRF52840 không tải merged UF2 về máy người dùng:

1. Chạm nhanh `RST` với `GND` hai lần để mở bootloader.
2. Chờ ổ `NICENANO` xuất hiện.
3. Trong frontend, chọn board nRF52840 và bắt đầu flash.
4. Chọn thư mục gốc của ổ `NICENANO` khi trình duyệt yêu cầu.
5. Frontend fetch firmware và key vào bộ nhớ, kiểm tra định dạng rồi tạo merged UF2.
6. Frontend ghi trực tiếp các UF2 block vào ổ dưới tên `OPENHAY.TXT`.
7. Bootloader nhận block theo nội dung, không phụ thuộc phần mở rộng file.
8. Khi nhận đủ block, `NICENANO` tự ngắt và board reboot.

Bootloader 0.6.0 có thể ngắt ổ ngay trước khi Chrome hoàn tất `close()`. Web flasher chỉ coi lỗi Safe Browsing/device disconnected là thành công khi thao tác ghi đã bắt đầu; các lỗi xảy ra trước khi ghi vẫn được báo là lỗi thật.

Log web dự kiến với 50 key:

```text
Downloading firmware...
Downloading key file...
  keys: 1401 bytes → 50 key(s)
  key target: 0xA0000 (bootloader limit 0xAD000)
Building merged UF2 (firmware + key partition)...
  total blocks: 400 (200.0 KB)
Waiting for drive selection...
Writing UF2 to drive...
UF2 payload sent; NICENANO disconnected while rebooting.
Flash completed successfully.
```

## Serial Monitor

Application expose USB CDC console. Chọn cổng `OpenHaystack NiceNano` trong Serial Monitor; giá trị 115200 baud được dùng ở giao diện nhưng USB CDC không phụ thuộc baud vật lý.

Log boot thành công:

```text
*** Booting nRF Connect SDK v2.7.0 ***
*** Using Zephyr OS v3.6.99 ***
<inf> openhaystack: OpenHaystack starting on Nice!Nano v2
<inf> fs_nvs: 5 Sectors of 4096 bytes
<inf> openhaystack: Bluetooth ready; 50 key(s), starting at 27
<inf> openhaystack: Advertising key 28/50
```

Nếu đã có dòng `Bluetooth ready`, USB, NVS, key partition và BLE controller đều đã khởi tạo thành công.

## Hoạt động runtime nRF52840

- Chọn ngẫu nhiên một key hợp lệ ở lần chạy đầu.
- Quảng bá key trong 2 giây.
- Nghỉ 60 giây giữa các lần quảng bá.
- Dùng lại key 30 chu kỳ rồi chuyển sang key tiếp theo, xấp xỉ 30 phút.
- Chỉ ghi key index vào NVS khi khởi tạo hoặc đổi key để giảm flash wear.
- BLE identity được cập nhật cùng public key khi đổi key.

## ESP32 flash và key partition

Flash trực tiếp bằng script:

```bash
MSYS_NO_PATHCONV=1 ./build.sh esp32c3 flash /dev/ttyUSB0
MSYS_NO_PATHCONV=1 ./build.sh esp32 flash /dev/ttyUSB0

MSYS_NO_PATHCONV=1 ./build.sh esp32c3 flash-key \
  /dev/ttyUSB0 ./path/to/keys.bin
```

ESP32 và ESP32-C3 dùng `with_key.csv`:

| Partition | Offset | Size |
|---|---:|---:|
| NVS | `0x9000` | 24 KB |
| PHY init | `0xF000` | 4 KB |
| Factory application | `0x10000` | 1 MB |
| Key | `0x110000` | 32 KB |

## Battery

| Target | ADC pin | Ghi chú |
|---|---|---|
| ESP32-C3 | GPIO3 | Cần divider 100 kΩ / 100 kΩ |
| ESP32 | GPIO34 | Cần divider 100 kΩ / 100 kΩ |
| nRF52840 | Tắt | Báo cố định `Full/OK` |

Nice!Nano v2 chính hãng có hai LED khác nhau: LED trạng thái `D3 BLUE` nối P0.15 và LED sạc `D2 ORANGE` nối trực tiếp chân `CHG` của IC BQ24075. Firmware chỉ tắt được LED P0.15. Trên board ProMicro clone, màu của hai LED có thể bị đổi; cần xác định theo hành vi chứ không theo màu.

LED nối `CHG` chỉ được cấp khi có nguồn USB và firmware không thể điều khiển. Nếu LED này nháy đều khoảng 2 Hz, BQ24075 đang báo lỗi charge/safety timer; kiểm tra pin LiPo, cực pin, điện áp pin và nhiệt độ IC sạc. Khi rút USB, LED `CHG` phải tắt và không tiêu thụ pin.

Mạch divider cho ESP32:

```text
VBAT ── 100 kΩ ──┬── BAT_ADC_PIN
                 │
               100 kΩ
                 │
                GND
```

## Xử lý sự cố nRF52840

### LED trạng thái nhấp nháy và không có Serial

Board vẫn đang ở bootloader hoặc bootloader chưa đánh dấu application hợp lệ. Kiểm tra log web phải có:

```text
key target: 0xA0000 (bootloader limit 0xAD000)
```

Không dùng firmware/key layout cũ tại `0xE0000` với bootloader 0.6.0.

Nếu Serial vẫn chạy, có dòng `Bluetooth ready` và thiết bị vẫn có report thì application không bị kẹt trong bootloader. Khi P0.15 đã tắt nhưng LED còn lại chỉ nháy lúc cắm USB, đó là LED `CHG` phần cứng; không thể tắt bằng firmware.

### Ổ NICENANO biến mất khi đang ghi

Đây là hành vi thành công bình thường: bootloader đã nhận đủ UF2 block và reboot board.

### Có Serial nhưng không quảng bá

Chờ ít nhất vài giây sau dòng `Bluetooth ready`. Dòng tiếp theo phải là:

```text
<inf> openhaystack: Advertising key .../...
```

Nếu không có, giữ nguyên kết nối Serial và thu thập toàn bộ log sau `Bluetooth ready`.
