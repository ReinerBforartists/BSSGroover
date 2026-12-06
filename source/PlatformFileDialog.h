// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once
#include <string>

// Native Save/Open panels on macOS. extension without dot, typeDescription is the panel prompt; nsView is not used.
// Returns the chosen path (UTF-8) or an empty string when cancelled.
#ifdef OS_MAC
std::string MacSaveFileDialog(void* nsView, const char* extension, const char* typeDescription, const std::string& suggestedFilename);
std::string MacOpenFileDialog(void* nsView, const char* extension, const char* typeDescription);
#endif
