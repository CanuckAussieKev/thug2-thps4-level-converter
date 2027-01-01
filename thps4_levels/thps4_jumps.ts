// NOT ORIGINAL - an object's jump (Obj_Jump) comes down where THPS4's did (round VERTLAND).
//
// Obj_Jump throws an object up; the two engines end the fall differently:
// - THPS4 (Skate4.exe: the command 0x004A4CE6, its step 0x004A15C0) keeps the place the jump began at. While the object
//   is straight above it, the jump ends at exactly that height. An object that has moved sideways since ends it at the
//   height its move is at: put on the ground under it only by its own Obj_StickToGround distances (0x004A8600), which
//   few jumping objects have set (round THPS4DRIFT: School's tennis ball lands on the node it is thrown to).
// - THUG2 (0x00424870) ends it where a short line down from the object meets something, and leaves the height as it is.
// On a vertical wall there is nothing below to meet: the skate shop's pros fell 10 to 50 units past the lip before the
// line touched the ramp's curve, and the path they ride in on - which starts at the lip - then took them up again.
//
// The rule: every Obj_Jump of a THPS4 script says so (`lands_where_started`), and the engine ends that jump THPS4's way
// (motion_ground.cpp KinematicsModule::update_source_jump).

import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, type Tok } from "thug2-level-converter-core/level_port/script_port.ts";

export const OBJ_JUMP = checksum("Obj_Jump");
export const LANDS_WHERE_STARTED = "lands_where_started";

export const JUMP_REWRITES: ReadonlyMap<number, (toks: Tok[]) => Tok[]> = new Map([
    [OBJ_JUMP, (toks: Tok[]): Tok[] => [...toks, nameTok(checksum(LANDS_WHERE_STARTED), toks.at(-1)!.i)]],
]);
