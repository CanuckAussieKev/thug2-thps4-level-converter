// NOT ORIGINAL - THPS4's prefix= as THUG2 finds it (round C4LUGE).
//
// THPS4's Create / Kill / Visible / Invisible prefix= (and goal_start's `create prefix=<geo_prefix>` /
// `TRG_<geo_prefix>`) find every node whose name starts with the text. THUG2's find only a name's parts before each '_'
// and before its closing digits (the engine's node_prefixes.cpp add_node_array): College's race creates its checkpoints
// G_RACE3_CHECKPOINT_01... and cones G_RACE3_CHECK_CONE01... with "G_RACE3_CHECK", its bail checker
// TRG_G_RACE3_Checker with "TRG_G_RACE3_Check" - in THUG2 the gates were never made. The level's
// <node array>_string_prefixes lists the texts its scripts pass that THUG2's rule misses for some node; the engine
// finds those nodes by them too.

import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

const PREFIX = checksum("prefix");
const GEO_PREFIX = checksum("geo_prefix");
const PROSET_PREFIX = checksum("proset_prefix");
const TRIGGER_PREFIX = checksum("trigger_prefix");

// goal_start / thps4_goal_create_proset_geom: a goal's geometry text X makes `create X`, `create TRG_X`, then
// GoalManager_GetProsetNotPrefix's `kill <X without its last character>NOT_` and `kill TRG_<that>` (round C4GOALEND:
// College's "ProSet7_" found no ProSet7_Pipe03 - THUG2's rule has only "ProSet7" - so the spine ramp was never created,
// and the originals the pro set replaces, ProSet2NOT_Sidewalks01..., never killed).
export function prosetNotPrefix(text: string): string {
    return `${text.slice(0, -1)}NOT_`;
}
function addGeometryPrefixes(out: Set<string>, text: string): void {
    const not = prosetNotPrefix(text);
    for (const t of [text, not]) {
        out.add(t);
        out.add(`TRG_${t}`);
    }
}

// The prefix texts compiled scripts pass: each `prefix="X"` and `trigger_prefix="X"`, and each `geo_prefix="X"` /
// `proset_prefix="X"` as X, TRG_X and their NOT forms (goal_start's).
export function passedPrefixes(scripts: Iterable<Uint8Array>): Set<string> {
    const out = new Set<string>();
    for (const code of scripts) {
        const toks = [...scriptPort.plainTokens(code)];
        toks.forEach(([t, p], k) => {
            const eq = toks[k + 1];
            const v = toks[k + 2];
            if (t !== 0x16 || eq?.[0] !== 0x07 || v === undefined || (v[0] !== 0x1b && v[0] !== 0x1c)) return;
            const key = scriptPort.u32(p);
            if (key !== PREFIX && key !== GEO_PREFIX && key !== PROSET_PREFIX && key !== TRIGGER_PREFIX) return;
            const text = Buffer.from(v[1]).toString("latin1").replace(/\0.*$/s, "");
            if (!text) return;
            out.add(text);
            if (key === GEO_PREFIX || key === PROSET_PREFIX) addGeometryPrefixes(out, text);
        });
    }
    return out;
}

// Whether THUG2's rule finds `name` by `prefix` (any case): the part before a '_' (not "TRG"), or before the closing
// digits.
export function thug2Finds(name: string, prefix: string): boolean {
    if (name.length <= prefix.length || name.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase())
        return false;
    if (name[prefix.length] === "_" && prefix.toLowerCase() !== "trg") return true;
    return /^\d+$/.test(name.slice(prefix.length)) && !/\d$/.test(prefix);
}

// The prefixes THPS4 finds a node by and THUG2 doesn't: `prefixes` against the node names, sorted.
export function stringPrefixes(prefixes: Iterable<string>, names: Iterable<string>): string[] {
    const all = [...names];
    const out = new Set<string>();
    for (const p of prefixes) {
        const lower = p.toLowerCase();
        if (all.some((n) => n.length > p.length && n.toLowerCase().startsWith(lower) && !thug2Finds(n, p))) out.add(p);
    }
    return [...out].sort();
}

// The level's global of them (NeverScript), or "" when there are none.
export function stringPrefixesNs(nodeArray: string, prefixes: readonly string[]): string {
    if (!prefixes.length) return "";
    return `${nodeArray}_string_prefixes = [\n${prefixes.map((p) => `    ${JSON.stringify(p)}`).join("\n")}\n]\n`;
}
