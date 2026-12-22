// NOT ORIGINAL - THPS4's particle textures for its levels' particle systems (round REACH-T4NODES).
//
// THPS4's particle systems (CreateParticleSystem texture=<name>: London's fountains' water_spray, Hollywood's hydrant
// spews' particle_test01) find their texture by name in the particle texture dictionary (THPS4.exe 0x00440540 ->
// 0x0046FC30, the dictionary at 0x00AB4B04), which only LoadParticleTexture fills (0x0046ED90). THPS4 fills it once, at
// start-up: startup.qb's load_permanent_assets loads every particle texture its levels and skater use - "bits\wheel_01",
// "bits\particle_test01", "bits\particle_test02", "bits\blood_01", "bits\skidtrail" (`if isXbox`: THPS4's PC answers
// true, 0x00543FD0; "bits\skidtrail_ps2" otherwise), "bits\water_spray". A level's own LoadAllParticleTextures is never
// run by THPS4 (neither its engine nor Levels.qb names it).
//
// THUG2's start-up loads THUG2's own list, which has neither water_spray nor particle_test01. So a THPS4 level loads
// THPS4's list itself, from THPS4's own pictures: the content pipeline writes every picture of THPS4's data\images (its
// subfolders too) as images\thps4\<name>.img.xbx (ported_career_hud.ts writeCareerPictures - THPS4's careers' pictures),
// and the level's load_level_particle_textures (THUG2's load_level runs it after the level's .qb is loaded, before its
// nodes are made) loads "thps4\<name>" for each - the dictionary keys a texture by its file's name, as THPS4's did
// (texture_dict.cpp filename_key). A name THUG2's start-up loaded already (particle_test02, blood_01) is found as
// THUG2's: LoadParticleTexture loads nothing over a texture of that name.

import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import type * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

// The overlay's folder of THPS4's pictures, under images\ (the content pipeline's picturesFolder("THPS4")).
export const PICTURES_FOLDER = "thps4";
// THUG2's load_level runs a level script of this name, if there is one (Levels.qb: after LoadAllParticleTextures, which
// is a THPS4 level's own script of another content - not redefined here).
export const LOAD_SCRIPT = "load_level_particle_textures";

const STARTUP = "startup.qb";
const PERMANENT_ASSETS = "load_permanent_assets";
// THPS4's PC answers to the platform tests its start-up asks (THPS4.exe: IsXBOX 0x00543FD0 returns 1; IsPS2 / IsNGC
// compare the platform with others, false on PC).
const PLATFORM: ReadonlyMap<number, boolean> = new Map([
    [checksum("isXbox"), true],
    [checksum("IsPS2"), false],
    [checksum("IsNGC"), false],
]);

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
                    out.push(text(body[j]!.p).split(/[\\/]/).at(-1)!);
                    break;
                }
            }
        }
    }
    return [...new Set(out)];
}

// The level's load script (NeverScript; "" for none).
export function loadScript(textures: readonly string[]): string {
    if (!textures.length) return "";
    const lines = textures.map((t) => `    LoadParticleTexture "${PICTURES_FOLDER}\\\\${t}"`);
    return `script ${LOAD_SCRIPT} {\n${lines.join("\n")}\n}\n`;
}
