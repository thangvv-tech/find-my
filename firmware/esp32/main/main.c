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
#include "esp_adc/adc_oneshot.h"
#include "esp_adc/adc_cali.h"
#include "esp_adc/adc_cali_scheme.h"
#include "driver/gpio.h"

/* Blue LED on GPIO2 (38-pin DevKit, active HIGH). Drive LOW and hold through
 * deep sleep so the pin never floats high and lights the LED unintentionally. */
#define LED_GPIO 2
#define LED_OFF_LEVEL 0

/* ADC pin for LiPo voltage (GPIO34 = ADC1_CH6 on ESP32 classic).
 * GPIO34 is input-only — ideal for ADC, cannot be driven as output.
 * Wire a 100k/100k voltage divider between VBAT and GND, tap to this pin.
 * When no divider is present the pin floats — spread check detects this. */
#define BAT_ADC_CHANNEL ADC_CHANNEL_6   /* GPIO34 */
#define BAT_ADC_UNIT    ADC_UNIT_1

/* LiPo 4.2V/3.0V mapped through /2 divider → mV seen by ADC */
#define BAT_MV_FULL     2050  /* ~4.1V */
#define BAT_MV_MEDIUM   1800  /* ~3.6V */
#define BAT_MV_LOW      1575  /* ~3.15V */
/* below BAT_MV_LOW → Critical (3) */

/* Advertise for this long each cycle */
#define ADV_DURATION_MS 300
/* Deep sleep between cycles (seconds) */
#define DELAY_IN_S      120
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

/*
 * Battery status for the OF status byte (2 highest bits):
 *   0 = Full/OK   1 = Medium   2 = Low   3 = Critical
 *
 * Spread check: 16 ADC samples, spread = max - min.
 * Floating GPIO34 picks up board noise → high spread → report Full (USB).
 * Real voltage divider is stable DC → low spread → map voltage to level.
 *
 * ESP32 classic uses LINE_FITTING calibration (no curve-fit eFuse).
 */
static uint8_t read_battery_status(void)
{
    adc_oneshot_unit_handle_t adc_handle;
    adc_oneshot_unit_init_cfg_t unit_cfg = { .unit_id = BAT_ADC_UNIT };
    if (adc_oneshot_new_unit(&unit_cfg, &adc_handle) != ESP_OK)
        goto no_adc;

    adc_oneshot_chan_cfg_t chan_cfg = {
        .atten    = ADC_ATTEN_DB_12,   /* 0–3.3 V input range */
        .bitwidth = ADC_BITWIDTH_DEFAULT,
    };
    if (adc_oneshot_config_channel(adc_handle, BAT_ADC_CHANNEL, &chan_cfg) != ESP_OK) {
        adc_oneshot_del_unit(adc_handle);
        goto no_adc;
    }

    adc_cali_handle_t cali = NULL;
#if ADC_CALI_SCHEME_CURVE_FITTING_SUPPORTED
    adc_cali_curve_fitting_config_t cf = {
        .unit_id  = BAT_ADC_UNIT,
        .chan     = BAT_ADC_CHANNEL,
        .atten    = ADC_ATTEN_DB_12,
        .bitwidth = ADC_BITWIDTH_DEFAULT,
    };
    adc_cali_create_scheme_curve_fitting(&cf, &cali);
#elif ADC_CALI_SCHEME_LINE_FITTING_SUPPORTED
    adc_cali_line_fitting_config_t lf = {
        .unit_id  = BAT_ADC_UNIT,
        .atten    = ADC_ATTEN_DB_12,
        .bitwidth = ADC_BITWIDTH_DEFAULT,
    };
    adc_cali_create_scheme_line_fitting(&lf, &cali);
#endif

    /* Collect 16 samples, track min and max alongside sum.
     * Floating GPIO34 picks up board coupling noise → wide spread (200–800 mV).
     * A real voltage divider driven by LiPo is stable     → tight spread (<80 mV).
     * Using spread as the "circuit present" discriminator is robust across
     * all supply voltages and does not depend on any voltage threshold. */
    int sum = 0, mn = 9999, mx = 0;
    for (int i = 0; i < 8; i++) {
        int raw = 0;
        adc_oneshot_read(adc_handle, BAT_ADC_CHANNEL, &raw);
        int mv = 0;
        if (cali) adc_cali_raw_to_voltage(cali, raw, &mv);
        else mv = raw * 3300 / 4095;
        sum += mv;
        if (mv < mn) mn = mv;
        if (mv > mx) mx = mv;
    }
    int mv_avg = sum / 8;
    int spread = mx - mn;

    if (cali) {
#if ADC_CALI_SCHEME_CURVE_FITTING_SUPPORTED
        adc_cali_delete_scheme_curve_fitting(cali);
#elif ADC_CALI_SCHEME_LINE_FITTING_SUPPORTED
        adc_cali_delete_scheme_line_fitting(cali);
#endif
    }
    adc_oneshot_del_unit(adc_handle);

    /* High spread → floating pin → no LiPo circuit → USB power → Full */
    if (spread > 150)
        return 0;

    if (mv_avg >= BAT_MV_FULL)   return 0;
    if (mv_avg >= BAT_MV_MEDIUM) return 1;
    if (mv_avg >= BAT_MV_LOW)    return 2;
    return 3;

no_adc:
    return 0;  /* ADC init/config failed → USB power assumed → Full */
}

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
    gpio_reset_pin(LED_GPIO);
    gpio_set_direction(LED_GPIO, GPIO_MODE_OUTPUT);
    gpio_set_level(LED_GPIO, LED_OFF_LEVEL);
    gpio_hold_en(LED_GPIO);
    gpio_deep_sleep_hold_en();  /* retain LOW through deep sleep */

    nvs_flash_init();

    esp_bt_controller_config_t bt_cfg = BT_CONTROLLER_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_bt_controller_init(&bt_cfg));
    ESP_ERROR_CHECK(esp_bt_controller_enable(ESP_BT_MODE_BLE));

    esp_bluedroid_config_t bd_cfg = BT_BLUEDROID_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_bluedroid_init_with_cfg(&bd_cfg));
    ESP_ERROR_CHECK(esp_bluedroid_enable());

    ESP_ERROR_CHECK(esp_ble_gap_register_callback(gap_cb));
    esp_ble_tx_power_set(ESP_BLE_PWR_TYPE_ADV, ESP_PWR_LVL_N0);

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
    adv_data[6]  = read_battery_status() << 6;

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
