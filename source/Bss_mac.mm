// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// macOS NSSavePanel implementation of PlatformFileDialog.h — see that header for the full
// contract. Only compiled on Mac (see CMakeLists.txt's `if(APPLE)` source guard); OS_MAC is
// also checked here so this file is inert (compiles to nothing) if it ever gets included in a
// non-Mac build by mistake.
#ifdef OS_MAC

#include "PlatformFileDialog.h"
#import <Cocoa/Cocoa.h>

std::string MacSaveFileDialog(void* nsView, const char* extension, const char* typeDescription, const std::string& suggestedFilename)
{
  (void)nsView; // modal panel, no owner window needed
  @autoreleasepool
  {
    NSSavePanel* panel = [NSSavePanel savePanel];
    panel.allowedFileTypes = @[ [NSString stringWithUTF8String:extension] ];
    panel.allowsOtherFileTypes = NO;
    panel.canCreateDirectories = YES;
    if (!suggestedFilename.empty())
      panel.nameFieldStringValue = [NSString stringWithUTF8String:suggestedFilename.c_str()];
    if (typeDescription) panel.message = [NSString stringWithUTF8String:typeDescription];

    if ([panel runModal] == NSModalResponseOK)
      return std::string([[[panel URL] path] UTF8String]);

    return ""; // cancelled
  }
}

std::string MacOpenFileDialog(void* nsView, const char* extension, const char* typeDescription)
{
  (void)nsView; // modal panel, no owner window needed
  @autoreleasepool
  {
    NSOpenPanel* panel = [NSOpenPanel openPanel];
    panel.allowedFileTypes = @[ [NSString stringWithUTF8String:extension] ];
    panel.allowsOtherFileTypes = NO;
    panel.allowsMultipleSelection = NO;
    panel.canChooseDirectories = NO;
    panel.canChooseFiles = YES;
    if (typeDescription) panel.message = [NSString stringWithUTF8String:typeDescription];

    if ([panel runModal] == NSModalResponseOK)
    {
      NSURL* url = [[panel URLs] firstObject];
      if (url) return std::string([[url path] UTF8String]);
    }
    return ""; // cancelled
  }
}

#endif // OS_MAC
