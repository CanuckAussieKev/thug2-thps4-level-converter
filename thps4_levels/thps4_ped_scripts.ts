// NOT ORIGINAL - THPS4's generic ped, run on THPS4's people as THPS4 ran it (round T4PEDS, replacing rounds C4PEDS /
// C4RULES2 / C4PEDANIM's THUG2 ped AI stand-in).
//
// THPS4's generic ped is scripts, not engine code (scripts\sk4_PedScripts.qb and the files its scripts run): a ped's
// trigger script calls CPF_PedGeneric, sk3_pedscript or Ped_InitAI (the first two print "rename to Ped_InitAI" and pass
// their parameters on), which runs SK4_PedScript: Ped_SetDefaults and the call's flags set the ped's tags (collision
// mode, talking mode, its animation and voice assets - Sk4_PedAnim.qb's default_male_anim_assets..., sk4_PedVO.qb's),
// ped_initialize_collision_exceptions arms its avoid radius (sk4_PedCollision.qb: jump aside, fall down, knock the
// skater down), ped_initialize_movement walks it along its node's Links at 5 feet a second (Obj_FollowPathLinked, its
// walk cycling) unless NoMove, and Ped_IdleState / Ped_ReactionState (sk4_PedTalking.qb) wave at a skater who comes
// within its talking radius. Every command those scripts run is THUG2's too (tags, paths, the animation blender, the
// object proximity's avoid radius and its ObjectInAvoidRadius event, the avoid component's Ped_SelectAvoidPoint /
// Ped_MoveTowardsAvoidPoint..., streams) - THUG2 grew its ped AI out of them.
//
// THUG2 has scripts of the same names (Ped_InitAI starts THUG2's ped logic; its SK4_PedScript, ped_initialize_movement,
// ped_play_idle_anim... play THUG2's animations), and a THUG2 script of a name wins over the source game's (script_port
// isThps3Script). So the THPS4 files the generic ped is made of (pedFiles: those defining a script its entries reach)
// are brought under THPS4's prefix - thps4_Ped_InitAI, thps4_SK4_PedScript, thps4_default_male_anim_assets... - with
// every THPS4 script that names them renamed to match (pedRenames + thps4_career.renamedSource), in free skate and the
// career alike. Before, THUG2's ped AI stood in for THPS4's: standing THUG2 peds (thps4_ped_stand) and THUG2 walkers on
// THPS4's paths (thps4_walkers.ts), given THPS4's animations by role.

import type * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

// The prefix THPS4's scripts brought under their own names take (thps4_career.ts PREFIX) and the suffix of one whose
// prefixed name is a name THPS4's people take (thps4_career.ts TAKEN_SUFFIX; thps4_levels allPeopleNames).
export const PREFIX = "thps4_";
export const TAKEN_SUFFIX = "_career";

// THPS4's generic ped's entry scripts (sk4_PedScripts.qb CPF_PedGeneric / Ped_InitAI / SK4_PedScript,
// sk3_PedScripts.qb sk3_pedscript), lower case.
export const GENERIC_AI: ReadonlySet<string> = new Set([
    "cpf_pedgeneric",
    "ped_initai",
    "sk3_pedscript",
    "sk4_pedscript",
]);

// Tokens after which a statement's command comes: line ends, the control words (if / else / endif / while / repeat /
// break / switch / case / default, both forms), `not`, a random's branches and their jumps.
const STATEMENT_START: ReadonlySet<number> = new Set([
    ...scriptPort.EOL,
    0x20,
    0x21,
    0x22,
    0x25,
    0x26,
    0x27,
    0x28,
    0x39,
    0x3c,
    0x3d,
    0x3e,
    0x3f,
    0x47,
    0x48,
    0x49,
    0x2e,
    ...scriptPort.RANDOMS,
]);
const SAME_KEYS = new Set([...scriptPort.SCRIPT_KEYS].filter(([, who]) => who === "same").map(([k]) => checksum(k)));
const SAME_COMMANDS = new Set(
    [...scriptPort.SCRIPT_COMMANDS].filter(([, who]) => who === "same").map(([k]) => checksum(k)),
);

// The scripts `body` runs on its own object: its statements' commands, the script a command of SCRIPT_COMMANDS hands
// the same object (Goto, Obj_SpawnScript...: its first unnamed name) and the values of SCRIPT_KEYS run by it (an
// exception's scr=). Not the scripts it hands another runner (MakeSkaterGoto's state: the skater's).
export function runsOnItself(body: readonly scriptPort.Tok[]): number[] {
    const out: number[] = [];
    let start = true;
    let command: number | null = null;
    body.forEach((tok, k) => {
        if (STATEMENT_START.has(tok.t)) {
            start = true;
            command = null;
            return;
        }
        const name = tok.t === 0x16 ? tok.name() : null;
        if (start) {
            start = false;
            if (name !== null) {
                command = name;
                out.push(name);
            }
            return;
        }
        if (name === null) return;
        const next = body[k + 1];
        const keyed = next?.t === 0x07;
        const value = body[k - 1]?.t === 0x07;
        if (value && SAME_KEYS.has(body[k - 2]?.name() ?? 0)) out.push(name);
        if (!keyed && !value && command !== null && SAME_COMMANDS.has(command)) {
            out.push(name);
            command = null; // (its first unnamed name only)
        }
    });
    return out;
}

// The THPS4 script files (scripts folder: not "level") that define a script the generic ped's entries run on the ped -
// the entries' own files and those of every script they run on it (runsOnItself), followed through.
export function pedFiles(sources: readonly scriptPort.Source[]): Set<string> {
    const defined = new Map<number, scriptPort.Source>();
    for (const s of sources) {
        if (s.label === "level") continue;
        for (const name of s.scripts.keys()) if (!defined.has(name)) defined.set(name, s);
    }
    const out = new Set<string>();
    const seen = new Set<number>();
    const todo = [...GENERIC_AI].map(checksum).filter((n) => defined.has(n));
    while (todo.length) {
        const name = todo.pop()!;
        if (seen.has(name)) continue;
        seen.add(name);
        const source = defined.get(name)!;
        out.add(source.label);
        for (const n of runsOnItself(source.scripts.get(name) ?? [])) if (defined.has(n) && !seen.has(n)) todo.push(n);
    }
    return out;
}

// Every script and global the ped files (`files`) define -> PREFIX + its name (+ TAKEN_SUFFIX where that is one of
// `taken`: the checksum ignores case). Adds the new names to `names`.
export function pedRenames(
    sources: readonly scriptPort.Source[],
    files: ReadonlySet<string>,
    names: Map<number, string>,
    taken: ReadonlySet<number> = new Set(),
): Map<number, number> {
    const out = new Map<number, number>();
    for (const s of sources) {
        if (!files.has(s.label)) continue;
        for (const name of [...s.scripts.keys(), ...s.globals.keys()]) {
            const text = names.get(name) ?? s.names.get(name);
            if (text === undefined || out.has(name)) continue;
            const prefixed = PREFIX + text;
            const to = taken.has(checksum(prefixed)) ? prefixed + TAKEN_SUFFIX : prefixed;
            out.set(name, checksum(to));
            names.set(checksum(to), to);
        }
    }
    return out;
}

// The scripts of `sources` that hand their object to the generic ped: a statement of theirs calls one of its entries
// (by `renames`' name when the sources are renamed). The career copies the level's peds running their own scripts
// except these (thps4_career.ts ownScriptPeds): they run the level's translation of THPS4's generic ped in every mode.
export function genericAiScripts(
    sources: readonly scriptPort.Source[],
    renames: ReadonlyMap<number, number> = new Map(),
): Set<number> {
    const generic = new Set([...GENERIC_AI].map((n) => renames.get(checksum(n)) ?? checksum(n)));
    const out = new Set<number>();
    for (const s of sources)
        for (const [name, body] of s.scripts)
            if (
                body.some(
                    (t, k) =>
                        t.t === 0x16 && generic.has(t.name()!) && (k === 0 || scriptPort.EOL.includes(body[k - 1]!.t)),
                )
            )
                out.add(name);
    return out;
}

function renamedValue(value: qb.QbValue, map: ReadonlyMap<number, number>): qb.QbValue {
    if (value instanceof Name) return map.has(value.value) ? new Name(map.get(value.value)!) : value;
    if (Array.isArray(value)) return value.map((v) => renamedValue(v, map));
    if (value instanceof Struct) return new Struct(value.entries.map(([k, v]) => [k, renamedValue(v, map)]));
    return value;
}

// A Source with the renames applied (moved from thps4_career.ts, which renames its goal files so): its scripts and
// globals under their new names, every name token (but a parameter's key: `name =`) and every global's name values
// changed.
export function renamedSource(source: scriptPort.Source, map: ReadonlyMap<number, number>): scriptPort.Source {
    const scripts = new Map<number, scriptPort.Tok[]>();
    for (const [name, body] of source.scripts) {
        const toks = body.map((tok, k) => {
            const value = tok.name();
            if (value === null || !map.has(value) || body[k + 1]?.t === 0x07) return tok;
            return scriptPort.nameTok(map.get(value)!, tok.i);
        });
        scripts.set(map.get(name) ?? name, toks);
    }
    const globals = new Map<number, qb.QbValue>();
    for (const [name, value] of source.globals) globals.set(map.get(name) ?? name, renamedValue(value, map));
    source.scripts.clear();
    for (const [k, v] of scripts) source.scripts.set(k, v);
    source.globals.clear();
    for (const [k, v] of globals) source.globals.set(k, v);
    return source;
}
