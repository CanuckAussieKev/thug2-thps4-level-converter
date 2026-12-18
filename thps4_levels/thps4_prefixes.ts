// NOT ORIGINAL - THPS4's prefix= as THUG2 finds it (round C4LUGE).
//
// THPS4's Create / Kill / Visible / Invisible prefix= (and goal_start's `create prefix=<geo_prefix>` /
// `TRG_<geo_prefix>`) find every node whose name starts with the text. THUG2's find only a name's parts before each '_'
// and before its closing digits (the engine's node_prefixes.cpp add_node_array): College's race creates its checkpoints
// G_RACE3_CHECKPOINT_01... and cones G_RACE3_CHECK_CONE01... with "G_RACE3_CHECK", its bail checker
// TRG_G_RACE3_Checker with "TRG_G_RACE3_Check" - in THUG2 the gates were never made. The level's
// <node array>_string_prefixes lists the texts its scripts pass that THUG2's rule misses for some node; the engine
// finds those nodes by them too.

import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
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

// Every `<key>="text"` of a script whose key is a prefix: `prefix`, `trigger_prefix`, `geo_prefix`, `proset_prefix`, any
// goal parameter ending _prefix (round C4GOALS2). `names` gives the key's text (a script's names; the four known ones
// without). A text's keys: the audit's table.
export type TokenPairs = Iterable<readonly [number, Uint8Array]>;
export function prefixUses(
    scripts: Iterable<TokenPairs>,
    names?: ReadonlyMap<number, string>,
): Map<string, Set<string>> {
    const out = new Map<string, Set<string>>(); // text -> the keys passing it
    for (const code of scripts) {
        const toks = [...code];
        toks.forEach(([t, p], k) => {
            const eq = toks[k + 1];
            const v = toks[k + 2];
            if (t !== 0x16 || eq?.[0] !== 0x07 || v === undefined || (v[0] !== 0x1b && v[0] !== 0x1c)) return;
            const key = scriptPort.u32(p);
            const keyText = names?.get(key) ?? KNOWN.get(key) ?? "";
            if (!/(^|_)prefix$/i.test(keyText)) return;
            const text = Buffer.from(v[1]).toString("latin1").replace(/\0.*$/s, "");
            if (!text) return;
            const keys = out.get(text) ?? new Set<string>();
            keys.add(keyText.toLowerCase());
            out.set(text, keys);
        });
    }
    return out;
}
const KNOWN = new Map<number, string>([
    [PREFIX, "prefix"],
    [GEO_PREFIX, "geo_prefix"],
    [PROSET_PREFIX, "proset_prefix"],
    [TRIGGER_PREFIX, "trigger_prefix"],
]);

export function compiledTokens(code: Uint8Array): TokenPairs {
    return scriptPort.plainTokens(code);
}

// (round LONGROUND) The same keys in structures - the goals' parameter globals: THPS4's competitions take their
// geometry from thps4_Goal_Comp_GenericParams' geo_prefix="G_COMP_" (goal_start's `create prefix=<geo_prefix>`), a
// structure no script spells out, so "G_COMP_" was never listed and the Zoo competition's bowls, ground and pool walls
// (G_COMP_* / g_COMP_*) were never created while their G_COMPNOT_ stand-ins were killed - holes in the floor, no
// collision under them.
export function prefixValuesIn(
    values: Iterable<QbValue>,
    names?: ReadonlyMap<number, string>,
): Map<string, Set<string>> {
    const out = new Map<string, Set<string>>();
    const visit = (value: QbValue): void => {
        if (Array.isArray(value)) {
            for (const v of value) visit(v);
            return;
        }
        if (!(value instanceof Struct)) return;
        for (const [key, v] of value.entries) {
            if (key instanceof Name && typeof v === "string" && v !== "") {
                const keyText = names?.get(key.value) ?? KNOWN.get(key.value) ?? "";
                if (/(^|_)prefix$/i.test(keyText)) {
                    const keys = out.get(v) ?? new Set<string>();
                    keys.add(keyText.toLowerCase());
                    out.set(v, keys);
                }
            }
            visit(v);
        }
    };
    for (const v of values) visit(v);
    return out;
}

// A prefix use table's texts: each X, and a geo_prefix / proset_prefix X also as TRG_X and their NOT forms
// (goal_start's).
export function prefixTexts(uses: ReadonlyMap<string, ReadonlySet<string>>): Set<string> {
    const out = new Set<string>();
    for (const [text, keys] of uses) {
        out.add(text);
        if (keys.has("geo_prefix") || keys.has("proset_prefix")) addGeometryPrefixes(out, text);
    }
    return out;
}

// The prefix texts scripts pass: each `<key>_prefix="X"` / `prefix="X"` (prefixTexts).
export function passedPrefixesIn(scripts: Iterable<TokenPairs>, names?: ReadonlyMap<number, string>): Set<string> {
    return prefixTexts(prefixUses(scripts, names));
}

// (round GOALSWEEP) The prefixes whose nodes a goal makes when it starts: the goal parameters ending _prefix
// (goal_start's `create prefix=<trigger_prefix>`, <geo_prefix>, ...), with their TRG_ forms; a command's own prefix= is
// not one (it may be a Kill's). What the translator is to take as created: San Francisco's Muska beats goal counts on
// TRG_Test_Music, which only its trigger_prefix="TRG_Test_Music" makes - its `TRG_Test_Music:Obj_VarInc` had been turned
// on the skater as nothing's, and the count never rose.
export function goalPrefixesIn(scripts: Iterable<TokenPairs>, names?: ReadonlyMap<number, string>): Set<string> {
    const out = new Set<string>();
    for (const [text, keys] of prefixUses(scripts, names)) {
        if (![...keys].some((k) => k.endsWith("_prefix"))) continue;
        out.add(text);
        if (keys.has("geo_prefix") || keys.has("proset_prefix")) addGeometryPrefixes(out, text);
    }
    return out;
}

// (compiled scripts)
export function passedPrefixes(scripts: Iterable<Uint8Array>, names?: ReadonlyMap<number, string>): Set<string> {
    return passedPrefixesIn([...scripts].map(compiledTokens), names);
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
        if (all.some((n) => n.length >= p.length && n.toLowerCase().startsWith(lower) && !thug2Finds(n, p))) out.add(p);
    }
    return [...out].sort();
}

// The level's global of them (NeverScript), or "" when there are none.
export function stringPrefixesNs(nodeArray: string, prefixes: readonly string[]): string {
    if (!prefixes.length) return "";
    return `${nodeArray}_string_prefixes = [\n${prefixes.map((p) => `    ${JSON.stringify(p)}`).join("\n")}\n]\n`;
}

// --- the audit (round C4GOALS2) ---------------------------------------------------------------------------------------

// One prefix text the level's or the career's scripts pass: how many nodes THPS4's array has starting with it, how many
// of those the converted level or its career has, and how many THUG2 finds by it (its own rule, or the level's string
// prefixes). Broken: THPS4 has nodes by it and THUG2 finds none, or fewer than the converted level holds.
export interface PrefixAuditRow {
    text: string;
    keys: string[]; // the parameters passing it (prefix, trigger_prefix...; "derived": TRG_X / NOT forms of a geo / proset prefix)
    from: string; // career, level or both
    original: number;
    converted: number;
    found: number;
}

export function auditRowBroken(r: PrefixAuditRow): boolean {
    return r.original > 0 && (r.converted === 0 || r.found < r.converted);
}

export function auditPrefixes(
    career: ReadonlyMap<string, ReadonlySet<string>>,
    level: ReadonlyMap<string, ReadonlySet<string>>,
    derived: Iterable<string>,
    originalNames: readonly string[],
    convertedNames: readonly string[],
    listed: ReadonlySet<string>,
): PrefixAuditRow[] {
    const rows = new Map<string, PrefixAuditRow>();
    const add = (text: string, keys: Iterable<string>, from: string): void => {
        const row = rows.get(text) ?? { text, keys: [], from, original: 0, converted: 0, found: 0 };
        row.keys = [...new Set([...row.keys, ...keys])].sort();
        if (row.from !== from) row.from = "both";
        rows.set(text, row);
    };
    for (const [t, k] of career) add(t, k, "career");
    for (const [t, k] of level) add(t, k, "level");
    for (const t of derived) if (!rows.has(t)) add(t, ["derived"], "career");
    for (const row of rows.values()) {
        const lower = row.text.toLowerCase();
        row.original = originalNames.filter((n) => n.toLowerCase().startsWith(lower)).length;
        const have = convertedNames.filter((n) => n.toLowerCase().startsWith(lower));
        row.converted = have.length;
        row.found = have.filter((n) => listed.has(row.text) || thug2Finds(n, row.text)).length;
    }
    return [...rows.values()].sort((a, b) => a.text.localeCompare(b.text));
}

export function auditLines(level: string, rows: readonly PrefixAuditRow[]): string[] {
    return rows.map(
        (r) =>
            `${level}\t${r.text}\t${r.keys.join("+")}\t${r.from}\t${r.original}\t${r.converted}\t${r.found}\t${auditRowBroken(r) ? "BROKEN" : ""}`,
    );
}
