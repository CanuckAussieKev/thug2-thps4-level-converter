// NOT ORIGINAL - THPS4's camera animations (a level's LoadCameras: the goals' start / success cameras, College's
// CAM_INTRO) as THUG2's, for the ported career (round THPS4INTRO).
//
// Both games' camera .ska are float-key animations (flags 0x10000000: a bone's keys as floats, 16 bytes each with
// 0x8000000). The per-bone key counts after the 28-byte header are u8 pairs, or i16 pairs with 0x400000. THPS4 writes
// the u8 pairs and its keys straight after them; THUG2's loader aligns the counts' end to 4 before the keys (the
// decomp's src/formats/anim_format.cpp lay_out_animation), so a THPS4 file with an odd count size reads its keys 2
// bytes late. Every one of THPS4's 282 level cameras with u8 counts (flags 0x1E000000) lays out only unaligned; its
// 33 with i16 counts (0x1E400000) lay out either way. So the u8 counts are written as i16 pairs (0x400000 set): the
// keys then start aligned, and nothing else changes.

import * as fs from "node:fs";
import * as path from "node:path";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { decodeLatin1 } from "thug2-level-converter-core/lib/text.ts";
import { findModelFile } from "./vehicle_models.ts";

export const FLOAT_KEYS = 0x10000000;
export const WIDE_COUNTS = 0x400000;
const HEADER = 28; // version, flags, duration, bones, rotation keys, translation keys, custom keys

// THPS4's camera .ska as THUG2 reads it: byte counts made i16 pairs; a file with i16 counts, or not of float keys,
// as it is.
export function thug2Camera(data: Buffer, what = "camera"): Buffer {
    if (data.length < HEADER) throw new FormatError(`${what}: cut short`);
    const flags = data.readUInt32LE(4);
    if (!(flags & FLOAT_KEYS) || flags & WIDE_COUNTS) return data;
    const bones = data.readUInt32LE(12);
    const end = HEADER + bones * 2;
    if (end > data.length) throw new FormatError(`${what}: ${bones} bones' counts past the end`);
    const counts = Buffer.alloc(bones * 4);
    for (let b = 0; b < bones; b++) {
        counts.writeUInt16LE(data[HEADER + b * 2]!, b * 4);
        counts.writeUInt16LE(data[HEADER + b * 2 + 1]!, b * 4 + 2);
    }
    const header = Buffer.from(data.subarray(0, HEADER));
    header.writeUInt32LE((flags | WIDE_COUNTS) >>> 0, 4);
    return Buffer.concat([header, counts, data.subarray(end)]);
}

// (round WINCAM) The scripts a camera's script keys start. After the keys come the custom keys (the header's count):
// each an i32 frame, a u32 kind, the key's u32 size in bytes (its header's 12 included), then its data. Kind 4 holds a
// script's name: when the camera reaches the key's frame, THPS4's engine starts that script on the camera object
// (THPS4.exe 0x0045D9A0 runs each key its frame passed, the movie's camera - 0x0049E170's +0x14 - its object), as
// THUG2's does (the decomp's custom_anim_key.cpp ScriptKey). Nothing else names these scripts: London's
// G_COLLECT_CameraSuccess runs G_COLLECT_CameraSuccessFrame0 (Lon.qb: `Lon_CopperHat_Success`), G_GAP2_CameraSuccess
// G_GAP2_CameraSuccessFrame0 (`Lon_Stompy_Win`) - what the goal's success camera looks at is made by them. Keys
// THPS4's engine reads that way are float-key cameras' (every one of its level cameras); a file not of float keys has
// none read here.
export const SCRIPT_KEY = 4;
const KEY_BYTES = 16; // a float key: time, then x, y, z

export function scriptKeys(data: Buffer, what = "camera"): number[] {
    if (data.length < HEADER) throw new FormatError(`${what}: cut short`);
    const flags = data.readUInt32LE(4);
    if (!(flags & FLOAT_KEYS)) return [];
    const bones = data.readUInt32LE(12);
    const keys = data.readUInt32LE(16) + data.readUInt32LE(20);
    let at = HEADER + bones * (flags & WIDE_COUNTS ? 4 : 2) + keys * KEY_BYTES;
    const out: number[] = [];
    for (let i = data.readUInt32LE(24); i > 0; i--) {
        if (at + 12 > data.length) throw new FormatError(`${what}: custom keys past the end`);
        const size = data.readUInt32LE(at + 8);
        if (size < 12 || at + size > data.length) throw new FormatError(`${what}: a custom key of ${size} bytes`);
        if (data.readUInt32LE(at + 4) === SCRIPT_KEY && size >= 16) out.push(data.readUInt32LE(at + 12));
        at += size;
    }
    return out;
}

export interface LevelCamera {
    asset: string; // the asset's name (the scripts' PlaySkaterCamAnim name=)
    stem: string; // its name in LoadCameras' path ("levels\\sch\\CAM_INTRO.ska": CAM_INTRO), the file's we write
    file: string; // its file in THPS4's level folder (CAM_INTROska.dat, or <name>.ska - cameraFile; some cut short)
    data: Buffer; // THUG2's
    scripts: number[]; // (round WINCAM) the scripts its script keys start - scriptKeys
}

// (round WINCAM) The scripts the cameras' script keys start, each once: the engine starts them by name, so the level's
// translation brings them as roots (thps4_scripts.ts convert, options.engineRoots).
export function cameraScripts(cameras: readonly LevelCamera[]): number[] {
    return [...new Set(cameras.flatMap((c) => c.scripts))];
}

// A camera's file in THPS4's level folder. THPS4's install names its level files <name><ext>.dat (CAM_INTROska.dat),
// but a few long-named cameras keep <name>.ska, cut to 30 characters - College's, Hoffman's and the Zoo's
// G_COUNTERCOMBO_CameraSuccess.s, London's Lon_Cam_Stompy_BehindTruck.ska, the Zoo's G_HighCombo2_CameraSuccess.ska:
// they are the files its LoadCameras names, so both forms are looked for (round C4SPINE: without them those goals'
// success_cam_anim found no camera, and the success showed the skater's camera with the skater hidden).
export function cameraFile(levelFolder: string, stem: string): string | null {
    return findModelFile(levelFolder, `${stem}ska.dat`) ?? findModelFile(levelFolder, `${stem}.ska`);
}

// The cameras THPS4's LoadCameras of the level (`LoadAsset "levels\\<lvl>\\<x>.ska" <asset>`, in `file` - the level's
// .qb) loads, read from `levelFolder` and made THUG2's - those whose file is there.
export function levelCameras(file: qb.QbFile, levelFolder: string): LevelCamera[] {
    const lines = file.scripts.get(checksum("LoadCameras"));
    if (lines === undefined) return [];
    const loadAsset = checksum("LoadAsset");
    const out: LevelCamera[] = [];
    for (const line of lines) {
        const at = line.findIndex(([t, p]) => t === 0x16 && p.readUInt32LE(0) === loadAsset);
        const pathTok = at < 0 ? undefined : line.slice(at + 1).find(([t]) => t === 0x1b || t === 0x1c);
        const nameTok = at < 0 ? undefined : line.slice(at + 1).find(([t]) => t === 0x16);
        if (pathTok === undefined || nameTok === undefined) continue;
        const source = decodeLatin1(qb.rstripNul(pathTok[1]));
        const stem = source
            .split(/[\\/]/)
            .at(-1)!
            .replace(/\.ska$/i, "");
        const found = cameraFile(levelFolder, stem);
        if (found === null) continue;
        const asset = file.names.get(nameTok[1].readUInt32LE(0)) ?? stem;
        const bytes = fs.readFileSync(found);
        out.push({
            asset,
            stem,
            file: path.basename(found),
            data: thug2Camera(bytes, found),
            scripts: scriptKeys(bytes, found),
        });
    }
    return out;
}

// The cameras written into the converted level's folder (<name>\<stem>.ska.xbx) and the career's LoadCameras
// script loading them (NeverScript; "" for none) - each named with desc=, as THUG2's own levels' LoadCameras: a bare
// name is not the asset's name (it would be known only by its path). THUG2's load_level runs LoadCameras after the level's .qb files
// (not in network games); defined in the level's .qb (round LEFTOUT34B - the career's .qb before), as THPS4's.
export function writeCameras(cameras: readonly LevelCamera[], levelDir: string, level: string): string {
    if (!cameras.length) return "";
    const lines: string[] = [];
    for (const c of cameras) {
        fs.writeFileSync(path.join(levelDir, `${c.stem}.ska.xbx`), c.data);
        lines.push(`    LoadAsset "levels\\\\${level}\\\\${c.stem}.ska" desc=${c.asset}`);
    }
    return `script LoadCameras {\n${lines.join("\n")}\n}\n`;
}
