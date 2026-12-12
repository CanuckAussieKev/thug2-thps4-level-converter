// NOT ORIGINAL - THPS4's screen pictures in the ported career (round GOALTRICKS part 2).
//
// THPS4's menus and goal screens name their sprites' pictures by name (`texture=goal_right`, the pro challenge's
// `pro_<last name>`), and before a screen is drawn its script calls `AddTextureToVram "<name>"` for each picture it
// needs (goal_utilities.qb add_pro_challenge_textures_to_vram: the pro's icon, stats_notch, level_top_piece,
// level_repeat_mid, level_bottom_piece, goal_right) and `RemoveTextureFromVram` after. On PC both commands are stubs
// (Skate4.exe's strings "STUB: PlatAddToVram" / "STUB: PlatRemoveFromVram"): THPS4's PC pictures are its
// data\images\PanelSprites files, found by name. THUG2 has neither command, so the translator left the calls out and
// the screens named pictures nothing had loaded - the pro challenge intro crashed on the first (pro_thomas).
//
// In the ported career the two commands are the engine's PortedCareer_LoadTexture / PortedCareer_UnloadTexture
// (src/game/skate/ported_career.cpp): the career's picture of that name - THPS4's own, which make_menu_level converts
// from the user's THPS4 PanelSprites (every picture; the career's entry `pictures` names their folder) - loaded unless a
// texture of the name is loaded already, and unloaded only when that command loaded it. Every call of either command
// in the career's scripts, literal or a name built at run time (the pro icons), goes through them.

import { checksum } from "thug2-level-converter-core/level_port/qb.ts";

export const LOAD_TEXTURE = "PortedCareer_LoadTexture";
export const UNLOAD_TEXTURE = "PortedCareer_UnloadTexture";

// THPS4's commands as the engine's, as source edits before the translation (thps4_career.ts callLocalCommands).
export const COMMAND_EDITS: ReadonlyMap<number, number> = new Map([
    [checksum("AddTextureToVram"), checksum(LOAD_TEXTURE)],
    [checksum("RemoveTextureFromVram"), checksum(UNLOAD_TEXTURE)],
]);

// The engine's commands the career's scripts call (the translator takes them as the career's own).
export const PROVIDED: readonly number[] = [checksum(LOAD_TEXTURE), checksum(UNLOAD_TEXTURE)];
