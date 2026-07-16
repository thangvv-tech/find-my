#include <stdint.h>
#include <string.h>

#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/semphr.h"

#include "nvs_flash.h"
#include "esp_partition.h"
#include "esp_bt.h"
#include "esp_gap_ble_api.h"
#include "esp_bt_main.h"
#include "esp_sleep.h"
#include "esp_random.h"

/* Advertise for this long each cycle */
#define ADV_DURATION_MS 2000
/* Deep sleep between cycles (seconds) */
#define DELAY_IN_S      60
/* Reuse same key for this many cycles before rotating */
#define REUSE_CYCLES    30

/*
 * Apple Offline Finding payload (31 bytes):
 *   [0]    0x1e  AD length (30)
 *   [1]    0xff  Manufacturer Specific Data
 *   [2-3]  0x4c 0x00  Apple company ID
 *   [4-5]  0x12 0x19  Offline Finding type + length (25)
 *   [6]    0x00  status
 *   [7-28] public_key[6..27]
 *   [29]   public_key[0] >> 6  (hint byte)
 *   [30]   0x00  padding
 */
static uint8_t adv_data[31] = {
    0x1e, 0xff, 0x4c, 0x00, 0x12, 0x19, 0x00,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0x00, 0x00,
};

static esp_ble_adv_params_t adv_params = {
    .adv_int_min       = 0x0020,  /* 20 ms — tightest interval for fast detection */
    .adv_int_max       = 0x0020,
    .adv_type          = ADV_TYPE_NONCONN_IND,
    .own_addr_type     = BLE_ADDR_TYPE_RANDOM,
    .channel_map       = ADV_CHNL_ALL,
    .adv_filter_policy = ADV_FILTER_ALLOW_SCAN_ANY_CON_ANY,
};

static SemaphoreHandle_t s_adv_started;

static void gap_cb(esp_gap_ble_cb_event_t event, esp_ble_gap_cb_param_t *param)
{
    switch (event) {
    case ESP_GAP_BLE_ADV_DATA_RAW_SET_COMPLETE_EVT:
        esp_ble_gap_start_advertising(&adv_params);
        break;
    case ESP_GAP_BLE_ADV_START_COMPLETE_EVT:
        xSemaphoreGiveFromISR(s_adv_started, NULL);
        break;
    default:
        break;
    }
}

static esp_err_t load_key_bytes(uint8_t *dst, size_t size, size_t offset)
{
    const esp_partition_t *part = esp_partition_find_first(
        ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_NVS_KEYS, "key");
    if (!part) return ESP_ERR_NOT_FOUND;
    return esp_partition_read(part, offset, dst, size);
}

RTC_DATA_ATTR static uint8_t key_count;
RTC_DATA_ATTR static uint8_t key_index;
RTC_DATA_ATTR static uint8_t cycle;

void app_main(void)
{
    nvs_flash_init();

    esp_bt_controller_config_t bt_cfg = BT_CONTROLLER_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_bt_controller_init(&bt_cfg));
    ESP_ERROR_CHECK(esp_bt_controller_enable(ESP_BT_MODE_BLE));

    esp_bluedroid_config_t bd_cfg = BT_BLUEDROID_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_bluedroid_init_with_cfg(&bd_cfg));
    ESP_ERROR_CHECK(esp_bluedroid_enable());

    ESP_ERROR_CHECK(esp_ble_gap_register_callback(gap_cb));
    esp_ble_tx_power_set(ESP_BLE_PWR_TYPE_ADV, ESP_PWR_LVL_P9);

    s_adv_started = xSemaphoreCreateBinary();

    if (esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_UNDEFINED) {
        uint8_t count = 0;
        if (load_key_bytes(&count, 1, 0) != ESP_OK || count == 0) {
            esp_sleep_enable_timer_wakeup((uint64_t)DELAY_IN_S * 1000000ULL);
            esp_deep_sleep_start();
        }
        key_count = count;
        key_index = (uint8_t)(esp_random() % key_count);
        cycle     = 0;
    }

    uint8_t public_key[28];
    if (load_key_bytes(public_key, sizeof(public_key),
                       1 + (size_t)key_index * 28) != ESP_OK) {
        esp_sleep_enable_timer_wakeup((uint64_t)DELAY_IN_S * 1000000ULL);
        esp_deep_sleep_start();
    }

    /* Static random address: first 6 bytes of key, top 2 bits = 11 */
    esp_bd_addr_t rnd_addr;
    rnd_addr[0] = public_key[0] | 0xC0;
    memcpy(&rnd_addr[1], &public_key[1], 5);

    /* Fill payload */
    memcpy(&adv_data[7], &public_key[6], 22);
    adv_data[29] = public_key[0] >> 6;

    ESP_ERROR_CHECK(esp_ble_gap_set_rand_addr(rnd_addr));
    ESP_ERROR_CHECK(esp_ble_gap_config_adv_data_raw(adv_data, sizeof(adv_data)));

    /* Wait for advertising to actually start, then hold for ADV_DURATION_MS */
    xSemaphoreTake(s_adv_started, portMAX_DELAY);
    vTaskDelay(pdMS_TO_TICKS(ADV_DURATION_MS));

    if (cycle >= REUSE_CYCLES) {
        key_index = (key_index + 1) % key_count;
        cycle     = 0;
    } else {
        cycle++;
    }

    esp_ble_gap_stop_advertising();
    vTaskDelay(pdMS_TO_TICKS(10));

    ESP_ERROR_CHECK(esp_bluedroid_disable());
    ESP_ERROR_CHECK(esp_bluedroid_deinit());
    ESP_ERROR_CHECK(esp_bt_controller_disable());
    ESP_ERROR_CHECK(esp_bt_controller_deinit());

    esp_sleep_enable_timer_wakeup((uint64_t)DELAY_IN_S * 1000000ULL);
    esp_deep_sleep_start();
}
