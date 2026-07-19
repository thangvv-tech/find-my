cmake_minimum_required(VERSION 3.20)

# Add local boards directory so nice_nano_v2 board definition is found
list(APPEND BOARD_ROOT ${CMAKE_CURRENT_SOURCE_DIR})

find_package(Zephyr REQUIRED HINTS $ENV{ZEPHYR_BASE})
project(openhaystack)

target_sources(app PRIVATE src/main.c)
