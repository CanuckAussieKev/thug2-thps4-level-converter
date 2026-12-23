// NOT ORIGINAL - THPS4 PC's answers to its scripts' platform tests (round PLATFORMTESTS, port decision D-157): a fact
// table of THPS4.exe, given to every THPS4 translation (core TranslatorOptions.platform, level_port/platform_tests.ts).
//
// THPS4.exe's CFunction table (the name / function pairs around 0x005AD368):
// - its platform setting 0x00B085F0 is 6 on PC (written once, 0x005358D2 `mov [0x00B085F0], 6`);
// - IsPS2 0x00510E30: the setting is 1, 2 or 3 - false;
// - IsNGC 0x00510E50: the setting is 5 - false;
// - IsXBOX 0x00543FD0: `mov al,1` - true (THPS4 PC is the Xbox build's port; it loads only bits\skidtrail - startup.qb's
//   `if isXbox` branch);
// - IsWIN32 0x00510E60: the setting is 6 - true;
// - GetPlatform 0x00510E70: platform=<the setting's name>, its table 0x00510EB0 giving 6 the Xbox's - xbox;
// - IsPal 0x00510ED0: the NTSC flag 0x005B6C9C is clear - false: the flag is 1 in the exe's data, cleared only by a
//   command line "Pal" (0x00535B4B) or SetConfig's Pal (0x00507AE0; no THPS4 script calls SetConfig). THUG2's IsPal
//   asks the language setting instead, so it is THPS4's constant here.
// THPS4 has no IsPC.

import type { PlatformAnswers } from "thug2-level-converter-core/level_port/platform_tests.ts";

export const THPS4_PLATFORM: PlatformAnswers = {
    IsPS2: false,
    IsNGC: false,
    IsXBOX: true,
    IsWIN32: true,
    GetPlatform: { platform: "xbox" },
    IsPal: false,
};
