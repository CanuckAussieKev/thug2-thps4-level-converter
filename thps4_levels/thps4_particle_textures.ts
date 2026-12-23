// NOT ORIGINAL - THPS4's particle textures for its levels' particle systems (rounds REACH-T4NODES, REACH-T4NODES2).
//
// THPS4's particle systems (CreateParticleSystem texture=<name>: London's fountains' water_spray, Hollywood's hydrant
// spews' and Junkyard's explosion's particle_test01, the skater's blood's particle_test02 - skater_particlesys.qb) find
// their texture by name in the particle texture dictionary (THPS4.exe 0x00440540 -> 0x0046FC30, the dictionary at
// 0x00AB4B04), which only LoadParticleTexture fills (0x0046ED90). THPS4 fills it once, at start-up: startup.qb's
// load_permanent_assets loads every particle texture its levels and skater use - "bits\wheel_01", "bits\particle_test01",
// "bits\particle_test02", "bits\blood_01", "bits\skidtrail" (`if isXbox`: THPS4's PC answers true, 0x00543FD0;
// "bits\skidtrail_ps2" otherwise), "bits\water_spray". A level's own LoadAllParticleTextures is never run by THPS4
// (neither its engine nor Levels.qb names it).
//
// THUG2's start-up loads THUG2's own list, which has neither water_spray nor particle_test01. So a THPS4 level loads
// THPS4's list itself (D-150), from THPS4's own pictures (data\images\<path>img.dat, as THUG2 pictures), written
// beside the level as THPS3's levels' particle textures are; its load_level_particle_textures (THUG2's load_level runs
// it after the level's .qb is loaded, before its nodes are made) loads each. THUG2's dictionary keys a texture by its
// file's name (texture_dict.cpp filename_key) and loads nothing over a name it has - THUG2's start-up loads
// particle_test02, blood_01 and skidtrail of its own - so each is THPS4's own texture by core's rule
// (level_port/particle_textures.ts, D-151): written and loaded as thps4_<name>, and every THPS4 script's reference to it
// renamed so (ownTextureRenames: the translators' renames, in every THPS4 translation - the levels', the career's, its
// skater layer's in the content pipeline).

import * as fs from "node:fs";
import * as path from "node:path";
import {
    ownParticleTexture,
    ownParticleTextureRenames,
} from "thug2-level-converter-core/level_port/particle_textures.ts";
import { platformConstants } from "thug2-level-converter-core/level_port/platform_tests.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import type * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { THPS4_PLATFORM } from "./thps4_platform.ts";

// The source game's id core's rule names its textures by.
export const GAME = "thps4";
// THUG2's load_level runs a level script of this name, if there is one (Levels.qb: after LoadAllParticleTextures, which
// is a THPS4 level's own script of another content - not redefined here).
export const LOAD_SCRIPT = "load_level_particle_textures";

const STARTUP = "startup.qb";
const PERMANENT_ASSETS = "load_permanent_assets";
// THPS4's PC answers to the platform tests its start-up asks (round PLATFORMTESTS: THPS4's fact table, thps4_platform.ts)
const PLATFORM: ReadonlyMap<number, boolean> = platformConstants(THPS4_PLATFORM);

const NAME = 0x16;
const STRING = 0x1b;
const IF = 0x25;
const ELSE = 0x26;
const ENDIF = 0x28;
const EOL = new Set([0x01, 0x02]);

const u32 = (p: Uint8Array): number => (p[0]! | (p[1]! << 8) | (p[2]! << 16) | (p[3]! << 24)) >>> 0;
const text = (p: Uint8Array): string => Buffer.from(p).toString("latin1").replace(/\0.*$/s, "");

// The particle textures THPS4's start-up loads (their names, the folder taken off), in its order; `unknown` gets the
// platform tests it couldn't answer (both branches left out then).
export function startupTextures(sources: readonly scriptPort.Source[], unknown: string[] = []): string[] {
    return [...new Set(startupLoads(sources, unknown).map((file) => file.split(/[\\/]/).at(-1)!))];
}

// The files THPS4's start-up loads them from (its LoadParticleTexture strings: the path under data\images, without the
// img.dat THPS4 adds), once each.
export function startupLoads(sources: readonly scriptPort.Source[], unknown: string[] = []): string[] {
    const source = sources.find((s) => s.label === STARTUP);
    const body = source?.scripts.get(checksum(PERMANENT_ASSETS));
    if (source === undefined || body === undefined) return [];
    const out: string[] = [];
    // (each open `if`: whether its branch now runs; the condition's answer, null when unknown)
    const branches: { answer: boolean | null; taking: boolean }[] = [];
    const running = (): boolean => branches.every((b) => b.taking);
    for (let k = 0; k < body.length; k++) {
        const { t, p } = body[k]!;
        if (t === IF) {
            const next = body[k + 1];
            const cond = next?.t === NAME ? u32(next.p) : undefined;
            const answer = cond === undefined ? null : (PLATFORM.get(cond) ?? null);
            if (answer === null) unknown.push(cond === undefined ? "?" : (source.names.get(cond) ?? `#${cond}`));
            branches.push({ answer, taking: answer === true });
        } else if (t === ELSE) {
            const b = branches.at(-1);
            if (b !== undefined) b.taking = b.answer === false;
        } else if (t === ENDIF) {
            branches.pop();
        } else if (t === NAME && u32(p) === checksum("LoadParticleTexture") && running()) {
            // (the statement's string, before its end of line)
            for (let j = k + 1; j < body.length && !EOL.has(body[j]!.t); j++) {
                if (body[j]!.t === STRING) {
                    out.push(text(body[j]!.p));
                    break;
                }
            }
        }
    }
    return [...new Set(out)];
}

// The translators' renames for THPS4's own particle textures: each start-up texture's name -> thps4_<name> (core
// ownParticleTextureRenames).
export function ownTextureRenames(sources: readonly scriptPort.Source[]): Record<string, string> {
    return ownParticleTextureRenames(GAME, startupTextures(sources));
}

// A THPS4 picture (<name>img.dat: its sizes as powers of two at +8 / +12, the palette and texels as THUG2 stores them)
// as THUG2's .img.xbx (version 8 at +4, the sizes themselves, +20 cleared) - the content pipeline's nativeCashPanel, the
// same layout.
export function nativePicture(dat: Buffer): Buffer {
    const out = Buffer.from(dat);
    out.writeUInt32LE(8, 4);
    out.writeUInt32LE(1 << dat.readUInt32LE(8), 8);
    out.writeUInt32LE(1 << dat.readUInt32LE(12), 12);
    out.writeUInt32LE(0, 20);
    return out;
}

// Writes THPS4's start-up particle textures beside the level (levelDir\thps4_<name>.img.xbx, from THPS4's
// data\images\<path>img.dat); the names written and those THPS4 hasn't the file of.
export function writeTextures(
    sources: readonly scriptPort.Source[],
    thps4Data: string,
    levelDir: string,
): { written: string[]; missing: string[] } {
    const written: string[] = [];
    const missing: string[] = [];
    const seen = new Set<string>();
    for (const load of startupLoads(sources)) {
        const parts = load.split(/[\\/]/).filter((p) => p !== "");
        const name = parts.at(-1)!;
        if (seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        const file = findCaseless(thps4Data, "images", ...parts.slice(0, -1), `${name}img.dat`);
        if (file === null) {
            missing.push(load);
            continue;
        }
        fs.writeFileSync(
            path.join(levelDir, `${ownParticleTexture(GAME, name)}.img.xbx`),
            nativePicture(fs.readFileSync(file)),
        );
        written.push(name);
    }
    return { written, missing };
}

// The level's load script (NeverScript; "" for none): each texture from the level's folder (the path under data\images,
// as THPS3's levels' are) under its own name.
export function loadScript(level: string, textures: readonly string[]): string {
    if (!textures.length) return "";
    const lines = textures.map((t) => `    LoadParticleTexture "../levels/${level}/${ownParticleTexture(GAME, t)}"`);
    return `script ${LOAD_SCRIPT} {\n${lines.join("\n")}\n}\n`;
}
