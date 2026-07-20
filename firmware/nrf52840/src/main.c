#include <errno.h>
#include <stdint.h>
#include <string.h>

#include <zephyr/kernel.h>
#include <zephyr/drivers/flash.h>
#include <zephyr/drivers/gpio.h>
#include <zephyr/fs/nvs.h>
#include <zephyr/random/random.h>
#include <zephyr/storage/flash_map.h>
#include <zephyr/bluetooth/bluetooth.h>

#define KEY_PARTITION_LABEL  key_partition
#define NVS_PARTITION_LABEL  storage_partition
#define NVS_ID_KEY_INDEX     1

#define PUBLIC_KEY_SIZE  28U
#define MAX_KEY_COUNT    200U
#define ADV_DURATION_MS  300
#define SLEEP_DURATION_S 120
#define REUSE_CYCLES     30U

static const struct gpio_dt_spec status_led = GPIO_DT_SPEC_GET(DT_ALIAS(led0), gpios);
static struct nvs_fs nvs;
static int tracker_identity = -1;

static uint8_t adv_payload[31] = {
    0x1e, 0xff, 0x4c, 0x00, 0x12, 0x19, 0x00,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0x00, 0x00,
};

static int nvs_storage_init(void)
{
    const struct flash_area *area;
    struct flash_pages_info page;
    int err = flash_area_open(FIXED_PARTITION_ID(NVS_PARTITION_LABEL), &area);

    if (err) {
        return err;
    }

    nvs.flash_device = flash_area_get_device(area);
    nvs.offset = area->fa_off;

    err = flash_get_page_info_by_offs(nvs.flash_device, area->fa_off, &page);
    if (err) {
        flash_area_close(area);
        return err;
    }

    nvs.sector_size = page.size;
    nvs.sector_count = (uint16_t)(area->fa_size / page.size);
    flash_area_close(area);

    return nvs_mount(&nvs);
}

static int key_read(size_t offset, void *destination, size_t length)
{
    const struct flash_area *area;
    int err = flash_area_open(FIXED_PARTITION_ID(KEY_PARTITION_LABEL), &area);

    if (err) {
        return err;
    }
    if (offset > area->fa_size || length > area->fa_size - offset) {
        flash_area_close(area);
        return -EINVAL;
    }

    err = flash_area_read(area, offset, destination, length);
    flash_area_close(area);
    return err;
}

static int load_key_count(uint8_t *key_count)
{
    int err = key_read(0, key_count, sizeof(*key_count));

    if (err) {
        return err;
    }
    if (*key_count == 0 || *key_count > MAX_KEY_COUNT) {
        return -EINVAL;
    }

    return 0;
}

static void make_identity_address(const uint8_t public_key[PUBLIC_KEY_SIZE],
                                  bt_addr_le_t *address)
{
    *address = (bt_addr_le_t){
        .type  = BT_ADDR_LE_RANDOM,
        .a.val = {
            public_key[5], public_key[4], public_key[3],
            public_key[2], public_key[1],
            (uint8_t)(public_key[0] | 0xc0),
        },
    };
}

static int set_tracker_identity(const uint8_t public_key[PUBLIC_KEY_SIZE])
{
    bt_addr_le_t address;
    int result;

    make_identity_address(public_key, &address);

    if (tracker_identity < 0) {
        result = bt_id_create(&address, NULL);
    } else {
        result = bt_id_reset((uint8_t)tracker_identity, &address, NULL);
    }

    if (result < 0) {
        return result;
    }

    tracker_identity = result;
    return 0;
}

static int advertise(const uint8_t public_key[PUBLIC_KEY_SIZE])
{
    memcpy(&adv_payload[7], &public_key[6], 22);
    adv_payload[29] = public_key[0] >> 6;
    adv_payload[6]  = 0;

    const struct bt_data data[] = {
        BT_DATA(BT_DATA_MANUFACTURER_DATA, &adv_payload[2], 29),
    };
    struct bt_le_adv_param params = BT_LE_ADV_PARAM_INIT(
        BT_LE_ADV_OPT_USE_IDENTITY,
        BT_GAP_ADV_FAST_INT_MIN_1,
        BT_GAP_ADV_FAST_INT_MIN_1,
        NULL);

    params.id = (uint8_t)tracker_identity;
    return bt_le_adv_start(&params, data, ARRAY_SIZE(data), NULL, 0);
}

int main(void)
{
    uint8_t key_count;
    uint8_t key_index = 0xff;
    uint8_t reuse_count = 0;
    uint8_t public_key[PUBLIC_KEY_SIZE];
    bool    identity_needs_update = true;
    int     err;

    if (gpio_is_ready_dt(&status_led)) {
        gpio_pin_configure_dt(&status_led, GPIO_OUTPUT_INACTIVE);
        gpio_pin_set_dt(&status_led, 0);
    }

    err = nvs_storage_init();
    if (err) {
        return err;
    }

    err = load_key_count(&key_count);
    if (err) {
        return err;
    }

    ssize_t stored = nvs_read(&nvs, NVS_ID_KEY_INDEX, &key_index, sizeof(key_index));
    if (stored != sizeof(key_index) || key_index >= key_count) {
        key_index = (uint8_t)(sys_rand32_get() % key_count);
        nvs_write(&nvs, NVS_ID_KEY_INDEX, &key_index, sizeof(key_index));
    }

    err = bt_enable(NULL);
    if (err) {
        return err;
    }

    while (true) {
        err = key_read(1U + (size_t)key_index * PUBLIC_KEY_SIZE,
                       public_key, sizeof(public_key));
        if (err) {
            k_sleep(K_SECONDS(SLEEP_DURATION_S));
            continue;
        }

        if (identity_needs_update) {
            err = set_tracker_identity(public_key);
            if (err) {
                k_sleep(K_SECONDS(SLEEP_DURATION_S));
                continue;
            }
            identity_needs_update = false;
        }

        if (advertise(public_key) == 0) {
            k_sleep(K_MSEC(ADV_DURATION_MS));
            bt_le_adv_stop();
        }

        if (++reuse_count >= REUSE_CYCLES) {
            reuse_count = 0;
            key_index   = (uint8_t)((key_index + 1U) % key_count);
            identity_needs_update = true;
            nvs_write(&nvs, NVS_ID_KEY_INDEX, &key_index, sizeof(key_index));
        }

        k_sleep(K_SECONDS(SLEEP_DURATION_S));
    }
}
