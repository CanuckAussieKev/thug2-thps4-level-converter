// NOT ORIGINAL - finds what the career's scripts lost on the way from THPS4, from the finished files alone (round
// GOALSWEEP): every name a script of a level's goals uses - a command, an object, a flag, a parameter - against what the
// script the career runs in its place uses.
//
//   node thps4_levels/goal_audit.ts --source <THPS4's data folder> --out <converter's output folder>
//                                   [--expected <file.json>] [--write <file.json>] [<level>...]
//
// The career runs, of a THPS4 script X: its own copy (X, thps4_X), else the level's free-skate one
// (thug2decomp_vanilla_X where THUGPRO's edit has one of its own for network games, else X, thps4_X). A name used fewer
// times there than in THPS4's is a loss: a statement left out, or `<object>:<command>` run on something else - both have
// left goals that could not be finished. Names the port writes another way (RENAMED) count as the same; a name that is only
// a number (TRIGGER_JUMP_OFF, which the port may write as the number) isn't looked at, nor a script nothing in THPS4
// runs (liveScripts: a goal the level never adds).
// --expected: a JSON object of the name -> { count, why }, what is known and right (commands of THPS4's own saving and
// replays, the career framework's replacements...); --write makes one of what there is now, keeping the reasons.
// Exit code 1 when a name is lost that isn't in it, or more often than it says.

import * as fs from "node:fs";
import * as path from "node:path";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { helpFromHeader, isMain, print, runMain } from "thug2-level-converter-core/lib/cli.ts";

import { installPath } from "./install_path.ts";

const STRING = 0x1b;
const LOCAL_STRING = 0x1c;
const EXPECTED = "thps4_levels/goal_expected.json";
const CAREER_PREFIX = /^thps4_/i;
const SPLIT_PREFIX = "thug2decomp_vanilla_";
// The level structure's own scripts (Setup, Goals...) the converter writes itself: their work is the converter's.
const REPLACED_SCRIPTS = /_Goals$|_Setup$|_Startup$|^LoadTerrain$|^load_level_anims$/i;
// THUGPRO's hand edits that take a script's place (TPN-THPS4-1: the teleports), and the prefix forms of a name.
const THUGPRO_CALL = /^THUGPRO_/i;
export const SAME_NAME = /^(?:(?:thps4|alc|cnv|hof|jnk|kon|lon|sf2|sch|zoo)_(?=thps4_))?(?:thps4_)?(?:global_)?/;

// THPS4's command or parameter -> what the port writes for it.
export const RENAMED: Readonly<Record<string, string>> = {
    obj_setobjectexception: "obj_setexception",
    obj_clearobjectexception: "obj_clearexception",
    obj_clearobjectexceptions: "obj_clearexceptions",
    clearexceptions: "obj_clearexceptions",
    clearexception: "obj_clearexception",
    runscriptonobject: "obj_spawnscript",
    killlocal: "kill",
    createlocal: "create",
    portedcareer_loadtexture: "addtexturetovram",
    portedcareer_unloadtexture: "removetexturefromvram",
    portedcareer_getflag: "getglobalflag",
    portedcareer_setflag: "setglobalflag",
    portedcareer_addcash: "goalmanager_addcash",
    portedcareer_getcash: "goalmanager_getcash",
    objectinradius: "skaterinradius",
    objectoutofradius: "skateroutofradius",
    objectinavoidradius: "skaterinavoidradius",
    rigidbody_setvelocities: "bouncyobj_go",
    rigidbody_disableplayercollision: "bouncyobj_playercollisionoff",
};

export interface Loss {
    count: number;
    scripts: string[]; // <level>:<script>
}

export type Body = readonly scriptPort.Tok[];

function counts(body: Body, text: (name: number) => string): Map<string, number> {
    const out = new Map<string, number>();
    for (const t of body) {
        const n = t.name();
        if (n === null) continue;
        const own = text(n).toLowerCase().replace(SAME_NAME, "");
        // (the career framework's own goal commands: PortedCareer_AwardMinigameCash for GoalManager_AwardMinigameCash)
        const key = RENAMED[own] ?? own.replace(/^portedcareer_/, "goalmanager_");
        out.set(key, (out.get(key) ?? 0) + 1);
    }
    return out;
}

// The names `ported` uses fewer times than `source`: name -> how many.
export function lostNames(source: Body, ported: Body, text: (name: number) => string): Map<string, number> {
    const now = counts(ported, text);
    const out = new Map<string, number>();
    for (const [name, n] of counts(source, text)) {
        const d = n - (now.get(name) ?? 0);
        if (d > 0) out.set(name, d);
    }
    return out;
}

const NAME = checksum("Name");
const TRIGGER_SCRIPT = checksum("TriggerScript");
const CREATED_AT_START = checksum("CreatedAtStart");
const CLASS = checksum("Class");
const ALWAYS_THERE: ReadonlySet<number> = new Set(
    ["EnvironmentObject", "LevelGeometry", "RailNode", "LevelObject"].map(checksum),
);
const SHORTEST_PREFIX = 4;

export interface LevelNode {
    name: string;
    script: number | null;
    atStart: boolean;
}

function levelNodes(own: readonly scriptPort.Source[], text: (name: number) => string): LevelNode[] {
    const out: LevelNode[] = [];
    for (const s of own)
        for (const [, v] of s.globals) {
            if (!Array.isArray(v)) continue;
            for (const n of v as readonly unknown[]) {
                if (!(n instanceof Struct)) continue;
                const name = n.get(NAME);
                if (!(name instanceof Name)) continue;
                const script = n.get(TRIGGER_SCRIPT);
                const kind = n.get(CLASS);
                out.push({
                    name: text(name.value).toLowerCase(),
                    script: script instanceof Name ? script.value : null,
                    atStart:
                        n.entries.some(([k, v]) => k === null && v instanceof Name && v.value === CREATED_AT_START) ||
                        (kind instanceof Name && ALWAYS_THERE.has(kind.value)),
                });
            }
        }
    return out;
}

// The scripts something in THPS4's level runs: what <Level>_Goals names, and the trigger scripts of the world's pieces
// and of the objects there at the start; then whatever those name, and the trigger scripts of the objects they name or
// make by the start of a name.
export function liveScripts(
    level: string,
    scripts: ReadonlyMap<number, Body>,
    nodes: readonly LevelNode[],
): ReadonlySet<number> {
    const live = new Set<number>();
    const todo: number[] = [];
    const run = (k: number | null): void => {
        if (k === null || live.has(k) || !scripts.has(k)) return;
        live.add(k);
        todo.push(k);
    };
    const byName = new Map(nodes.map((n) => [checksum(n.name), n]));
    run(checksum(`${level}_Goals`));
    for (const n of nodes) if (n.atStart) run(n.script);
    for (let k = todo.pop(); k !== undefined; k = todo.pop())
        for (const t of scripts.get(k)!) {
            const name = t.name();
            if (name !== null) {
                run(name);
                run(byName.get(name)?.script ?? null);
            } else if (t.t === STRING || t.t === LOCAL_STRING) {
                const start = Buffer.from(t.p).toString("latin1").replace(/\0.*$/s, "").toLowerCase();
                if (start.length < SHORTEST_PREFIX) continue;
                for (const n of nodes) if (n.name.startsWith(start) || n.name.startsWith(`trg_${start}`)) run(n.script);
            }
        }
    return live;
}

export const qbFiles = (folder: string): string[] =>
    (fs.readdirSync(folder, { recursive: true }) as string[])
        .filter((f) => f.toLowerCase().endsWith(".qb"))
        .sort()
        .map((f) => path.join(folder, f));

export interface LevelPairs {
    text: (name: number) => string;
    source: ReadonlyMap<number, Body>; // THPS4's scripts of the level and the shared files
    live: ReadonlySet<number>;
    pairs: ReadonlyMap<number, Body>; // THPS4's script -> the body the career runs
    numbers: ReadonlySet<string>; // the globals that are numbers, by name
}

// A level's THPS4 scripts paired with what the career runs in their place (the header's rule).
export function pairLevel(
    level: string,
    shared: readonly scriptPort.Source[],
    own: readonly scriptPort.Source[],
    career: scriptPort.Source,
    free: scriptPort.Source,
): LevelPairs {
    const names = new Map<number, string>(Object.keys(RENAMED).map((n) => [checksum(n), n]));
    for (const s of [...shared, ...own, free, career]) for (const [k, v] of s.names) names.set(k, v);
    for (const v of [...names.values()])
        if (/^GoalManager_/i.test(v)) {
            const ours = v.replace(/^GoalManager_/i, "PortedCareer_");
            names.set(checksum(ours), ours);
        }
    const text = (n: number): string => names.get(n) ?? `#${n.toString(16)}`;
    const source = new Map<number, Body>();
    for (const s of [...shared, ...own]) for (const [k, v] of s.scripts) source.set(k, v);
    const live = liveScripts(level, source, levelNodes(own, text));
    const numbers = new Set<string>();
    for (const s of [...shared, ...own])
        for (const [k, v] of s.globals) if (typeof v === "number") numbers.add(text(k).toLowerCase());
    const pairs = new Map<number, Body>(); // THPS4's script -> the body the career runs
    for (const [k, body] of career.scripts) {
        const plain = checksum(text(k).replace(CAREER_PREFIX, ""));
        const at = source.has(k) ? k : plain;
        if (source.has(at)) pairs.set(at, body);
    }
    for (const s of own)
        for (const k of s.scripts.keys()) {
            if (pairs.has(k) || REPLACED_SCRIPTS.test(text(k))) continue;
            const split = checksum(SPLIT_PREFIX + text(k));
            const body =
                career.scripts.get(split) ??
                free.scripts.get(split) ??
                free.scripts.get(k) ??
                free.scripts.get(checksum(`thps4_${text(k)}`));
            if (body !== undefined && !body.some((t) => t.name() !== null && THUGPRO_CALL.test(text(t.name()!))))
                pairs.set(k, body);
        }
    return { text, source, live, pairs, numbers };
}

export function auditLevel(
    level: string,
    shared: readonly scriptPort.Source[],
    own: readonly scriptPort.Source[],
    career: scriptPort.Source,
    free: scriptPort.Source,
    losses: Map<string, Loss>,
): void {
    const { text, source, live, pairs, numbers } = pairLevel(level, shared, own, career, free);
    for (const [k, body] of pairs) {
        if (!live.has(k)) continue;
        for (const [name, n] of lostNames(source.get(k)!, body, text)) {
            if (numbers.has(name)) continue;
            const loss = losses.get(name) ?? { count: 0, scripts: [] };
            loss.count += n;
            loss.scripts.push(`${level}:${text(k)}`);
            losses.set(name, loss);
        }
    }
}

type Expected = Record<string, { count: number; why: string }>;

function main(argv: readonly string[]): number {
    helpFromHeader(import.meta.url, argv);
    const value = (flag: string): string | undefined => {
        const i = argv.indexOf(flag);
        return i < 0 ? undefined : argv[i + 1];
    };
    const source = value("--source");
    const out = value("--out");
    if (source === undefined || out === undefined) {
        print("--source <THPS4's data folder> and --out <converter's output folder> are needed (--help)");
        return 2;
    }
    const only = argv
        .filter((a, i) => !a.startsWith("--") && !argv[i - 1]?.startsWith("--"))
        .map((l) => l.toLowerCase());
    const load = (f: string, ours: boolean): scriptPort.Source =>
        new scriptPort.Source(fs.readFileSync(f), path.basename(f), ours);
    const shared = qbFiles(installPath(source, "scripts")).map((f) => load(f, false));
    const losses = new Map<string, Loss>();
    let levels = 0;
    for (const folder of fs.readdirSync(installPath(source, "levels")).sort()) {
        const level = folder.toLowerCase();
        const career = path.join(out, "levels", level, `${level}_career.qb`);
        if (!fs.existsSync(career) || (only.length > 0 && !only.includes(level))) continue;
        levels += 1;
        const own = qbFiles(installPath(source, "levels", folder)).map((f) => load(f, false));
        auditLevel(level, shared, own, load(career, true), load(career.replace("_career.qb", ".qb"), true), losses);
    }
    const file = value("--expected") ?? EXPECTED;
    const expected = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Expected) : {};
    const rows = [...losses].sort((a, b) => b[1].count - a[1].count || (a[0] < b[0] ? -1 : 1));
    const write = value("--write");
    if (write !== undefined) {
        const made: Expected = {};
        for (const [name, loss] of [...rows].sort((a, b) => (a[0] < b[0] ? -1 : 1)))
            made[name] = { count: loss.count, why: expected[name]?.why ?? "" };
        fs.writeFileSync(write, `${JSON.stringify(made, null, 4)}\n`);
    }
    const found = rows.filter(([name, loss]) => loss.count > (expected[name]?.count ?? 0));
    for (const [name, loss] of found)
        print(
            `${name}: ${loss.count} lost (${expected[name]?.count ?? 0} expected) - ${loss.scripts.slice(0, 6).join(", ")}${loss.scripts.length > 6 ? ", ..." : ""}`,
        );
    print(
        `${levels} levels' career scripts looked at; ${found.length} names lost, ${rows.length - found.length} expected`,
    );
    return found.length > 0 || levels === 0 ? 1 : 0; // (nothing looked at is no pass)
}

if (isMain(import.meta.url)) runMain(() => main(process.argv.slice(2)));
