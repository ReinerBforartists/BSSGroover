# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Reiner Prokein
cmake_minimum_required(VERSION 3.16)

# The version number lives in config.h.
file(STRINGS "${CMAKE_CURRENT_SOURCE_DIR}/config.h" BSSGROOVER_VERSION_LINE REGEX "^#define PLUG_VERSION_STR ")
string(REGEX MATCH "[0-9]+\\.[0-9]+\\.[0-9]+" BSSGROOVER_VERSION "${BSSGROOVER_VERSION_LINE}")
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/config.h")

project(BSSGroover VERSION ${BSSGROOVER_VERSION} LANGUAGES CXX)

set(IPLUG2_DIR "${CMAKE_CURRENT_SOURCE_DIR}/iPlug2")

# iPlug2 is not part of this repository (it is listed in .gitignore). The first configure fetches the exact revision
# BSSGroover is built against into ./iPlug2; raise BSSGROOVER_IPLUG2_COMMIT to move to a newer iPlug2.
set(BSSGROOVER_IPLUG2_URL "https://github.com/iPlug2/iPlug2.git")
set(BSSGROOVER_IPLUG2_COMMIT "b64192fe18afd9bc9a1fe324db5aceb48f4a0eee")

if(NOT EXISTS "${IPLUG2_DIR}/iPlug2.cmake")
  find_package(Git QUIET)
  if(NOT GIT_FOUND)
    message(FATAL_ERROR "iPlug2 not found at: ${IPLUG2_DIR}. "
      "Install git so CMake can fetch it, or clone ${BSSGROOVER_IPLUG2_URL} (revision ${BSSGROOVER_IPLUG2_COMMIT}) into that folder yourself.")
  endif()
  message(STATUS "Fetching iPlug2 ${BSSGROOVER_IPLUG2_COMMIT} (first configure only, this can take a minute)")
  file(MAKE_DIRECTORY "${IPLUG2_DIR}")
  foreach(step
      "init"
      "remote add origin ${BSSGROOVER_IPLUG2_URL}"
      "fetch --depth 1 origin ${BSSGROOVER_IPLUG2_COMMIT}"
      "checkout --force FETCH_HEAD"
      "submodule update --init --recursive")
    separate_arguments(step_args UNIX_COMMAND "${step}")
    execute_process(COMMAND "${GIT_EXECUTABLE}" ${step_args}
      WORKING_DIRECTORY "${IPLUG2_DIR}" RESULT_VARIABLE step_result)
    if(NOT step_result EQUAL 0)
      message(FATAL_ERROR "Fetching iPlug2 failed at 'git ${step}' (exit code ${step_result}). Check the network connection, "
        "delete the folder ${IPLUG2_DIR} and configure again.")
    endif()
  endforeach()
endif()

if(NOT EXISTS "${IPLUG2_DIR}/iPlug2.cmake")
  message(FATAL_ERROR "iPlug2.cmake not found in ${IPLUG2_DIR}")
endif()

# The VST3 SDK is not an iPlug2 submodule; iPlug2 normally loads it with Dependencies/IPlug/download-vst3-sdk.sh.
# Do the same steps here with plain git, so no bash is needed.
set(BSSGROOVER_VST3_SDK_DIR "${IPLUG2_DIR}/Dependencies/IPlug/VST3_SDK")
if(NOT EXISTS "${BSSGROOVER_VST3_SDK_DIR}/pluginterfaces")
  find_package(Git QUIET)
  if(NOT GIT_FOUND)
    message(FATAL_ERROR "VST3 SDK missing in ${BSSGROOVER_VST3_SDK_DIR} and git was not found to fetch it.")
  endif()
  message(STATUS "Fetching VST3 SDK (first configure only)")
  set(BSSGROOVER_VST3_TMP "${IPLUG2_DIR}/Dependencies/IPlug/VST3_SDK_tmp")
  file(REMOVE_RECURSE "${BSSGROOVER_VST3_TMP}")
  foreach(step
      "clone --branch master --single-branch --depth 1 https://github.com/steinbergmedia/vst3sdk.git ${BSSGROOVER_VST3_TMP}"
      "-C ${BSSGROOVER_VST3_TMP} submodule update --init --depth 1 --jobs 1 pluginterfaces"
      "-C ${BSSGROOVER_VST3_TMP} submodule update --init --depth 1 --jobs 1 base"
      "-C ${BSSGROOVER_VST3_TMP} submodule update --init --depth 1 --jobs 1 public.sdk"
      "-C ${BSSGROOVER_VST3_TMP} submodule update --init --depth 1 --jobs 1 cmake")
    separate_arguments(step_args UNIX_COMMAND "${step}")
    execute_process(COMMAND "${GIT_EXECUTABLE}" ${step_args} RESULT_VARIABLE step_result)
    if(NOT step_result EQUAL 0)
      file(REMOVE_RECURSE "${BSSGROOVER_VST3_TMP}")
      message(FATAL_ERROR "Fetching the VST3 SDK failed at 'git ${step}' (exit code ${step_result}).")
    endif()
  endforeach()
  file(REMOVE_RECURSE "${BSSGROOVER_VST3_TMP}/.git" "${BSSGROOVER_VST3_TMP}/public.sdk/samples")
  file(GLOB_RECURSE BSSGROOVER_VST3_GITFILES "${BSSGROOVER_VST3_TMP}/*/.git" "${BSSGROOVER_VST3_TMP}/*/.gitignore")
  file(REMOVE ${BSSGROOVER_VST3_GITFILES})
  file(REMOVE_RECURSE "${BSSGROOVER_VST3_SDK_DIR}")
  file(RENAME "${BSSGROOVER_VST3_TMP}" "${BSSGROOVER_VST3_SDK_DIR}")
endif()
include("${IPLUG2_DIR}/iPlug2.cmake")

find_package(iPlug2 REQUIRED)

# Web interface source files, served as one folder by the WebView.
file(GLOB BSSGROOVER_WEB_RESOURCES CONFIGURE_DEPENDS
  "${CMAKE_CURRENT_SOURCE_DIR}/resources/web/*"
)

# Development: the folder of the web files is compiled in for LoadFile(); with the environment variable
# BSSGROOVER_WEB_ROOT a running build loads another web folder.
add_compile_definitions(
  BSSGROOVER_WEB_DIR="${CMAKE_CURRENT_SOURCE_DIR}/resources/web"
)

# macOS: native file panels (Objective-C++, not part of the Windows build).
set(BSSGROOVER_PLATFORM_SOURCES "")
if(APPLE)
  list(APPEND BSSGROOVER_PLATFORM_SOURCES source/BSSGroover_mac.mm)
endif()

# Windows: the web UI is compiled into the plugin DLL (served from memory by the WebView), so the
# DLL needs no files next to it. Regenerated at configure time whenever a file in resources/web changes.
if(WIN32)
  include("${CMAKE_CURRENT_SOURCE_DIR}/cmake/BSSGrooverEmbedWeb.cmake")
  set(BSSGROOVER_WEB_BUNDLE_CPP "${CMAKE_BINARY_DIR}/bssgroover_web_bundle.cpp")
  bssgroover_embed_web_resources("${BSSGROOVER_WEB_BUNDLE_CPP}" "${CMAKE_CURRENT_SOURCE_DIR}/resources/web")
  list(APPEND BSSGROOVER_PLATFORM_SOURCES "${BSSGROOVER_WEB_BUNDLE_CPP}")
endif()

# Windows: own WebView2 backend instead of iPlug2's, so the iPlug2 checkout stays unmodified. It serves the embedded
# web files. WebView.cmake is included here first to define iPlug2::WebView before its source is swapped.
if(WIN32)
  include("${IPLUG2_DIR}/Scripts/cmake/WebView.cmake")
  get_target_property(_bssgroover_webview_srcs iPlug2::WebView INTERFACE_SOURCES)
  list(FILTER _bssgroover_webview_srcs EXCLUDE REGEX "IPlugWebView_win\\.cpp$")
  list(APPEND _bssgroover_webview_srcs "${CMAKE_CURRENT_SOURCE_DIR}/source/platform/WebView_win.cpp")
  set_property(TARGET iPlug2::WebView PROPERTY INTERFACE_SOURCES "${_bssgroover_webview_srcs}")
endif()

iplug_add_plugin(${PROJECT_NAME}
  SOURCES
    source/BSSGroover.cpp
    ${BSSGROOVER_PLATFORM_SOURCES}
    source/dsp/Scheduler.cpp
  WEB_RESOURCES
    ${BSSGROOVER_WEB_RESOURCES}
  FORMATS VST3
  UI WEBVIEW
)
