// NOT ORIGINAL - the tricks THPS4's goals give or ask for, in the ported career (round SPECIALTRICK).
//
// A THPS4 goal names its trick by a trick structure's name: the special-trick goals' `trick_name` (goal_special.qb
// goal_special_activate: GoalManager_AddTempSpecialTrick, which reads <trick_name>'s params' Name - THUG2's engine
// Objective::award_special_trick), the trick lists of the others (`required_tricks`, GetKeyComboArrayFromTrickArray
// tricks=[...]). A trick structure is a global {Scr=<script> Params={Name=... Anim=...}} (airtricks.qb, liptricks.qb,
// manualtricks.qb) or {params={Name=...} Template=<suffixes> Prefix="<scripts' prefix>"} (grindlist.qb: the grind's
// scripts are Prefix + each suffix of the Template - _BS, _FS, _BS_180...).
//
// The rule: a trick a goal names must be a trick structure the game has.
//   - THUG2 has a structure of that name that is the same trick (the same script or template and the same animations
//     and other names in its params - THUG2's own tuning of score and speed aside): THUG2's is used, as before;
//   - otherwise (THUG2 has none - SF2's Darkslide, London's Ghetto Tag Grind, Kona's Misty Flip - or one that is
//     another trick) the career brings THPS4's structure under PREFIX + its name (trickRenames: so it can't take the
//     place of a THUG2 global), with what it needs:
//       - a grind's scripts (its Prefix + the Template's suffixes): THUG2's where THUG2 has every one of them (SF2's
//         Trick_Darkslide_BS / _FS / _BS_180 / _FS_180 - the same grind, the same animations), else THPS4's own,
//         translated for the skater under PREFIX + their names and the Prefix text changed to match (prefixScripts);
//       - the skater animations those name that THUG2's skater hasn't (skaterAnims: THPS4's skater set - allanims.qb
//         animload_human - less THUG2's): the content pipeline's thps4_skater retargets them onto THUG2's skeleton
//         from the career's skater_anims list, the level's load_level_anims loads them (thps4_rides.ts rideAnims);
//       - the streams they play (a trick's Stream: THPS4's and THUG2's Grind and air scripts play it on the skater).
// A brought structure holds a local string (THPS4's trick names are %"..."): core's globalsNs leaves every such global
// out without a word - which is how THPS4's trick structures were lost and SF2's special goal crashed THUG2's goal
// manager -, so the career writes them itself (localGlobalsNs: NeverScript's %"..." form).

import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Local, Name, type QbValue, Struct, toNs } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

export const PARAMS = checksum("params");
export const SCR = checksum("Scr");
export const TEMPLATE = checksum("Template");
export const PREFIX_KEY = checksum("Prefix");
export const STREAM = checksum("Stream");
// THPS4's skater animation set (allanims.qb): the skater's animations
export const SKATER_SET = checksum("animload_human");
export const ALLANIMS = "allanims.qb";
const DESC = checksum("descChecksum");

// Whether a global's value is a trick structure: a params structure, and a script or a template.
export function isTrickStructure(value: QbValue | undefined): value is Struct {
    if (!(value instanceof Struct)) return false;
    const keys = new Set(value.entries.map(([k]) => k?.value));
    return keys.has(PARAMS) && (keys.has(SCR) || keys.has(TEMPLATE));
}

// The trick structures of THPS4's files (every global that is one).
export function trickStructures(sources: readonly scriptPort.Source[]): Map<number, Struct> {
    const out = new Map<number, Struct>();
    for (const s of sources) for (const [k, v] of s.globals) if (isTrickStructure(v)) out.set(k, v);
    return out;
}

// The names a trick structure is made of: its script or template, and every value its params give a key (the
// animations, the extra tricks, the special item...) - not its flags (IsSpecial, BoardRotate: THUG2's tuning).
export function trickNames(value: Struct): number[] {
    const out: number[] = [];
    for (const key of [SCR, TEMPLATE]) {
        const v = value.get(key);
        if (v instanceof Name) out.push(v.value);
    }
    const params = value.get(PARAMS);
    if (params instanceof Struct)
        for (const [k, v] of params.entries) if (k !== null && v instanceof Name) out.push(v.value);
    return out;
}

// Whether THUG2's global of the same name (`thug2Body`: the names its value uses - Thug2.globalBodies) is the same
// trick as THPS4's structure: a trick structure (params, a script or template) naming every name THPS4's is made of.
export function sameTrick(value: Struct, thug2Body: ReadonlySet<number> | undefined): boolean {
    if (thug2Body === undefined || !thug2Body.has(PARAMS)) return false;
    if (!thug2Body.has(SCR) && !thug2Body.has(TEMPLATE)) return false;
    return trickNames(value).every((n) => thug2Body.has(n));
}

// The renames of THPS4's trick structures THUG2 hasn't as the same trick: name -> PREFIX + its name (+ `takenSuffix`
// where that is taken). The career's other renames (thps4_career renames) are applied with these.
export function trickRenames(
    tricks: ReadonlyMap<number, Struct>,
    thug2: scriptPort.Thug2,
    names: Map<number, string>,
    prefix: string,
    taken: ReadonlySet<number> = new Set(),
    takenSuffix = "_career",
): Map<number, number> {
    const out = new Map<number, number>();
    for (const [name, value] of tricks) {
        if (sameTrick(value, thug2.globalBodies.get(name))) continue;
        const text = names.get(name);
        if (text === undefined) continue;
        let to = prefix + text;
        if (taken.has(checksum(to))) to += takenSuffix;
        out.set(name, checksum(to));
        names.set(checksum(to), to);
    }
    return out;
}

// A grind structure's script names: its Prefix + each suffix of its Template (a global list of strings).
export function templateScripts(value: Struct, globals: ReadonlyMap<number, QbValue>): string[] | null {
    const prefix = value.get(PREFIX_KEY);
    const template = value.get(TEMPLATE);
    if (typeof prefix !== "string" || !(template instanceof Name)) return null;
    const suffixes = globals.get(template.value);
    if (!Array.isArray(suffixes)) return null;
    return [...new Set(suffixes.filter((s): s is string => typeof s === "string").map((s) => prefix + s))];
}

export interface PrefixScripts {
    // THPS4's scripts to translate for the skater: THPS4's name -> the career's (PREFIX + it)
    scripts: Map<number, number>;
    // the brought structures whose Prefix text changes: structure -> the new Prefix
    prefixes: Map<number, string>;
    // the grinds that keep THUG2's scripts (structure name)
    thug2s: number[];
}

// The scripts of the brought grind structures (`brought`: the career's names of them, their values): THUG2's when it
// has every one of them, else THPS4's own (in `bodies`), under PREFIX + their names - the Prefix text changed to match.
export function prefixScripts(
    brought: ReadonlyMap<number, Struct>,
    globals: ReadonlyMap<number, QbValue>,
    bodies: ReadonlyMap<number, unknown>,
    thug2Scripts: ReadonlySet<number>,
    prefix: string,
    names: Map<number, string>,
): PrefixScripts {
    const out: PrefixScripts = { scripts: new Map(), prefixes: new Map(), thug2s: [] };
    for (const [name, value] of brought) {
        const scripts = templateScripts(value, globals);
        if (scripts === null) continue;
        if (scripts.every((s) => thug2Scripts.has(checksum(s)))) {
            out.thug2s.push(name);
            continue;
        }
        if (!scripts.every((s) => bodies.has(checksum(s)))) continue; // (THPS4 hasn't them either: left as they are)
        for (const s of scripts) {
            out.scripts.set(checksum(s), checksum(prefix + s));
            names.set(checksum(prefix + s), prefix + s);
        }
        out.prefixes.set(name, prefix + (value.get(PREFIX_KEY) as string));
    }
    return out;
}

// The structure with its Prefix text changed.
export function withPrefix(value: Struct, text: string): Struct {
    return new Struct(value.entries.map(([k, v]) => [k, k?.value === PREFIX_KEY ? text : v]));
}

// THPS4's skater animations (allanims.qb animload_human's LoadAnim descChecksum=<name>).
export function skaterAnimSet(sources: readonly scriptPort.Source[]): Set<number> {
    const out = new Set<number>();
    for (const s of sources) {
        if (s.label !== ALLANIMS) continue;
        const body = s.scripts.get(SKATER_SET) ?? [];
        body.forEach((t, k) => {
            if (t.name() === DESC && body[k + 1]?.t === 0x07 && body[k + 2]?.t === 0x16) out.add(body[k + 2]!.name()!);
        });
    }
    return out;
}

// The names a value or script code uses.
export function valueNames(value: QbValue, out: number[] = []): number[] {
    if (value instanceof Name) out.push(value.value);
    else if (Array.isArray(value)) for (const v of value) valueNames(v, out);
    else if (value instanceof Struct) for (const [, v] of value.entries) valueNames(v, out);
    return out;
}
export function codeNames(code: Uint8Array): number[] {
    const out: number[] = [];
    for (const [t, p] of scriptPort.plainTokens(code)) if (t === 0x16) out.push(scriptPort.u32(p));
    return out;
}

// The streams a value passes as Stream=<name> (a trick's sound: its scripts play it on the skater).
export function streamNames(value: QbValue, out: number[] = []): number[] {
    if (Array.isArray(value)) for (const v of value) streamNames(v, out);
    else if (value instanceof Struct)
        for (const [k, v] of value.entries) {
            if (k?.value === STREAM && v instanceof Name) out.push(v.value);
            else streamNames(v, out);
        }
    return out;
}
// ... and a script's code (`Stream=<name>` anywhere in it).
export function codeStreams(code: Uint8Array): number[] {
    const toks = [...scriptPort.plainTokens(code)];
    const out: number[] = [];
    toks.forEach(([t, p], k) => {
        if (t === 0x16 && scriptPort.u32(p) === STREAM && toks[k + 1]?.[0] === 0x07 && toks[k + 2]?.[0] === 0x16)
            out.push(scriptPort.u32(toks[k + 2]![1]));
    });
    return out;
}

// Whether a value holds a local string (core's globalsNs leaves such a global out).
export function hasLocal(value: QbValue): boolean {
    if (value instanceof Local) return true;
    if (Array.isArray(value)) return value.some(hasLocal);
    if (value instanceof Struct) return value.entries.some(([, v]) => hasLocal(v));
    return false;
}

// A value as NeverScript, local strings as %"..." (NeverScript's form - core's toNs writes '...', which it doesn't read).
export function localNs(value: QbValue, names: ReadonlyMap<number, string>, indent = 0): string {
    const pad = "    ".repeat(indent);
    if (value instanceof Local) return `%"${value.text.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
    if (Array.isArray(value)) {
        if (!value.some(hasLocal)) return toNs(value, names, indent);
        const inner = value.map((v) => `${pad}    ${localNs(v, names, indent + 1)}`).join("\n");
        return `[\n${inner}\n${pad}]`;
    }
    if (value instanceof Struct) {
        if (!hasLocal(value)) return toNs(value, names, indent);
        const lines = value.entries.map(([key, v]) => {
            const text = localNs(v, names, indent + 1);
            return `${pad}    ${key === null ? text : `${qb.nameText(key.value, names)}=${text}`}`;
        });
        return `{\n${lines.join("\n")}\n${pad}}`;
    }
    return toNs(value, names, indent);
}

// The globals of `used` that hold a local string, as NeverScript (core's globalsNs writes the others).
export function localGlobalsNs(
    used: Iterable<number>,
    globals: ReadonlyMap<number, QbValue>,
    names: ReadonlyMap<number, string>,
): string {
    const lines: string[] = [];
    for (const name of [...used].sort((a, b) => a - b)) {
        const value = globals.get(name);
        if (value === undefined || !hasLocal(value)) continue;
        lines.push(`${qb.nameText(name, names)} = ${localNs(value, names)}`);
    }
    return lines.length ? `${lines.join("\n")}\n` : "";
}

export interface TrickAudit {
    thug2: number[]; // THPS4's tricks named that THUG2 has as the same trick (THPS4's names)
    brought: number[]; // brought under the career's names (those names)
    missing: number[]; // named, but neither (the career's names): a goal giving one reads nothing
}

// Every THPS4 trick structure the career's code and globals name (`named`: their names, after the renames `map`):
// THUG2's own, the career's brought ones (`brought`), or missing.
export function auditTricks(
    tricks: Iterable<number>,
    map: ReadonlyMap<number, number>,
    named: Iterable<number>,
    brought: ReadonlyMap<number, unknown>,
    thug2Globals: ReadonlySet<number>,
): TrickAudit {
    const used = new Set(named);
    const out: TrickAudit = { thug2: [], brought: [], missing: [] };
    for (const trick of tricks) {
        const name = map.get(trick) ?? trick;
        if (!used.has(name)) continue;
        if (brought.has(name)) out.brought.push(name);
        else if (name === trick && thug2Globals.has(trick)) out.thug2.push(trick);
        else out.missing.push(name);
    }
    return out;
}
