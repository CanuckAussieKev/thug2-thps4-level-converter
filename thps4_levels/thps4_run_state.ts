// NOT ORIGINAL - the skater's run state reset where THPS4's engine reset it (round COMBOTIME).
//
//   node thps4_levels/thps4_run_state.ts [levels...] [--thug2 C:\Games\THUG2-2] [--thps4 C:\Games\THPS4] [--staging <folder>] [--json out]
//
// The audit: over the converted THPS4 levels in <thug2>\thug2-decomp-thps4 (careers and free skate), every timed goal
// and how the skater's run state is when its clock starts (reset / stale / none - TimedGoalRow), the statements that
// reset the skater in THPS4 with and without RunStarted before them, and the goals set to end without waiting for the
// run (GoalManager_SetEndRunType none). Exits 1 if any timed goal starts stale or any reset lacks its RunStarted
// (the kill zones' apart - below).
//
// A timed goal's clock running out waits for the skater's run to end (the goal's end of run: the skater's
// Goal_EndOfRun, on landing or bailing) - unless the skater's end-of-run flags say the run is already over. THPS4's
// engine (Skate4.exe 0x004E67F0, the goal's "expired at the end of the run") and THUG2's (0x00554D10) decide that
// alike: with the goal's end-of-run-done flag set, the goal expires as soon as the clock reaches 0. That flag stays set
// after a goal's run has ended, so it must be cleared before the next goal's clock - and the two engines clear it in
// different places:
// - THPS4's skater keeps its end-of-run flags among 25 state flags (Skate4.exe's skater +0x33DC, 8 bytes each: the
//   goal's end-of-run done at +0x3444, set by the member Goal_EndOfRunDone 0x004D25BC). Every reset of the skater
//   clears all 25 (0x004CEA60 / 0x004CE610, or 0x004CE3E0): Skater::Reset 0x004B7AB0 and the script commands that run
//   it - RUN_RESETS. THPS4's goal_start resets the skater (ResetSkaters), so every goal started with them clear.
// - THUG2 keeps them in the skater's SkaterEndRun component, and its skater reset (0x00583470) clears only the forced
//   one (0x00510F80); its scripts clear the rest with the skater's member RunStarted (goal_utilities' goal_start,
//   goal_initialize_skater; goal_competition's heats).
// THPS4's scripts never call RunStarted (THPS4 has no such member), so a ported goal started with the flags the last
// goal's run left: once one goal's clock had run out, every later timed goal - a retried one too - ended the moment
// its clock reached 0, a combo in the air or a manual cut short (College's pink elephants).
//
// The rule: wherever a THPS4 script runs a command that resets the skater in THPS4's engine, the port runs RunStarted
// on the same skater just before it (THPS4 clears the flags first thing in the reset) - startRunsWhereReset, a source
// edit before the translation. A THPS4 script that resets the skater through such a command and that the port runs as
// THUG2's own (THUG2 has a script of that name: SK3_KillSkater) has RunStarted put before its calls, as THUG2's
// version doesn't reset the flags.
//
// The exception, counted apart ("kill zones'"): a THPS4 trigger script that only kills the skater is not ported as
// THPS4's statement but replaced by THUG2's kill command line (core's level_port/nodes.ts killScripts, or THUGPRO's
// kill zones, TP-76) - isKillZoneScript. No RunStarted goes there: the kill zones stay THUG2's / THUGPRO's in every
// mode, and the difference can't be seen - a kill while a goal waits for the run's end leaves the goal waiting until
// the skater is back on the ground, then it expires, as THPS4's reset-then-wait did.

import * as fs from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { EOL, nameTok, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { exitWith, helpFromHeader, isMain, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { jsonText } from "thug2-level-converter-core/lib/json.ts";
import { writeText } from "thug2-level-converter-core/lib/text.ts";
import { installPath } from "./install_path.ts";
import { fixGlyphs } from "./thps4_glyphs.ts";

// THPS4's script commands that reset the skater's run state (Skate4.exe; each reaches the 25 flags' clear):
// `global`: a script command acting on every local skater; else the skater's member.
export const RUN_RESETS: readonly { command: string; global: boolean; source: string }[] = [
    { command: "ResetSkaters", global: true, source: "0x00519370 -> 0x004FACB0 -> Skater::Reset 0x004B7AB0" },
    { command: "InitializeSkaters", global: true, source: "0x0051B040 -> 0x004CE3E0" },
    { command: "ReloadCurrentSkater", global: true, source: "0x00519450 -> 0x004F8320 -> 0x004F8760 -> 0x004B7AB0" },
    { command: "KillSkater", global: false, source: "member 0x1B572ABF: 0x004D103C (0x004CEA60, 0x004CE610)" },
    { command: "SkipToCustomRestart", global: false, source: "member 0x5A3C19E9: 0x004D1A02 -> 0x004B7AB0" },
    { command: "MoveToRandomRestart", global: false, source: "member 0xBF450BAB: 0x004D04F1 -> 0x004B7AB0" },
];
const RESETS: ReadonlyMap<number, boolean> = new Map(RUN_RESETS.map((r) => [checksum(r.command), r.global]));
export const RUN_STARTED = checksum("RunStarted");
const SKATER = checksum("Skater");

// The statement's object prefix (`Skater:` / `<id>:` - its tokens, the colon included) and command index, or null for
// a statement that isn't a command.
function commandAt(toks: readonly Tok[], k: number): [number, number] | null {
    const t = toks[k];
    if (t === undefined) return null;
    if (t.t === 0x16 && toks[k + 1]?.t === 0x42 && toks[k + 2]?.t === 0x16) return [k, k + 2];
    if (t.t === 0x2d && toks[k + 1]?.t === 0x16 && toks[k + 2]?.t === 0x42 && toks[k + 3]?.t === 0x16)
        return [k, k + 3];
    if (t.t === 0x16) return [k, k];
    return null;
}

// The top-level statements of a script body: [first token, its line end] - a structure or an array argument may span
// lines.
export function statements(body: readonly Tok[]): [number, number][] {
    const out: [number, number][] = [];
    let depth = 0;
    let start = -1;
    for (let k = 0; k < body.length; k++) {
        const t = body[k]!.t;
        if (EOL.includes(t)) {
            if (depth === 0 && start >= 0) {
                out.push([start, k]);
                start = -1;
            }
            continue;
        }
        if (start < 0) start = k;
        if (t === 0x03 || t === 0x05) depth++;
        else if ((t === 0x04 || t === 0x06) && depth > 0) depth--;
    }
    if (start >= 0) out.push([start, body.length]);
    return out;
}

// The scripts of `bodies` that reset the skater's run state: a RUN_RESETS command, or a call of such a script.
export function resettingScripts(bodies: ReadonlyMap<number, readonly Tok[]>): Set<number> {
    const calls = new Map<number, Set<number>>();
    const out = new Set<number>();
    for (const [name, body] of bodies) {
        const called = new Set<number>();
        for (const [k] of statements(body)) {
            const at = commandAt(body, k);
            if (at === null) continue;
            const command = body[at[1]]!.name()!;
            if (RESETS.has(command)) out.add(name);
            called.add(command);
        }
        calls.set(name, called);
    }
    for (let grew = true; grew; ) {
        grew = false;
        for (const [name, called] of calls) {
            if (out.has(name)) continue;
            if ([...called].some((c) => out.has(c) && c !== name)) {
                out.add(name);
                grew = true;
            }
        }
    }
    return out;
}

// Whether statement `n` of `list` (statements(body)) comes right after a RunStarted.
function afterRunStarted(body: readonly Tok[], list: readonly [number, number][], n: number): boolean {
    const before = list[n - 1];
    if (before === undefined) return false;
    const at = commandAt(body, before[0]);
    return at !== null && body[at[1]]!.name() === RUN_STARTED;
}

// The statements that reset the skater in THPS4: `resets` the commands (RUN_RESETS, and the resetting scripts the
// port runs as THUG2's). Calls `visit(start, end, command index, global, after RunStarted)` for each.
function eachReset(
    body: readonly Tok[],
    resets: ReadonlyMap<number, boolean>,
    visit: (k: number, end: number, commandAt: number, global: boolean, after: boolean) => void,
): void {
    const list = statements(body);
    list.forEach(([k, end], n) => {
        const at = commandAt(body, k);
        if (at === null) return;
        const global = resets.get(body[at[1]]!.name()!);
        if (global !== undefined) visit(k, end, at[1], global, afterRunStarted(body, list, n));
    });
}

// The commands a statement of the port resets the skater with in THPS4: RUN_RESETS, and the scripts of `bodies` that
// reset it which the port runs as THUG2's (`thug2Scripts` has them - see the top).
export function resetCommands(
    bodies: ReadonlyMap<number, readonly Tok[]>,
    thug2Scripts: ReadonlySet<number>,
): Map<number, boolean> {
    const out = new Map(RESETS);
    for (const s of resettingScripts(bodies)) if (thug2Scripts.has(s) && !out.has(s)) out.set(s, false);
    return out;
}

// The source edit (see the top): RunStarted before each statement of `sources` that resets the skater in THPS4, on the
// same skater - the statement's own object for a member or a script call (`Skater:` / `<id>:`, none in the skater's
// own scripts), the skater for a command acting on every skater. In place; a statement already after a RunStarted is
// left (the edit can run twice over the same sources). Returns how many were added and how many were there already.
export function startRunsWhereReset(
    sources: readonly scriptPort.Source[],
    thug2Scripts: ReadonlySet<number>,
): { added: number; already: number } {
    const bodies = new Map<number, readonly Tok[]>();
    for (const s of sources) for (const [k, v] of s.scripts) bodies.set(k, v);
    const resets = resetCommands(bodies, thug2Scripts);
    const out = { added: 0, already: 0 };
    for (const s of sources) {
        for (const [name, body] of s.scripts) {
            const at: [number, number, number, boolean][] = [];
            eachReset(body, resets, (k, end, c, global, after) => {
                if (after) out.already++;
                else at.push([k, end, c, global]);
            });
            if (at.length === 0) continue;
            const made: Tok[] = [];
            let from = 0;
            for (const [k, end, c, global] of at) {
                made.push(...body.slice(from, k));
                const i = body[k]!.i;
                const eol = body[end] ?? body[k - 1];
                const prefix = global
                    ? [nameTok(SKATER, i), new Tok(0x42, Buffer.alloc(0), i)]
                    : body.slice(k, c).map((t) => new Tok(t.t, t.p, i));
                made.push(...prefix, nameTok(RUN_STARTED, i));
                made.push(eol === undefined ? new Tok(0x01, Buffer.alloc(0), i) : new Tok(eol.t, eol.p, i));
                from = k;
                out.added++;
            }
            made.push(...body.slice(from));
            s.scripts.set(name, made);
        }
    }
    return out;
}

// -- the audit --

// One timed goal of a converted career: its wrapper call's goal, the script its start runs (`activate`), and how the
// skater's run state is when its clock starts - "reset" (RunStarted before the first reset of the skater on its start),
// "stale" (a reset without it: the flags the last goal's run left stay), "none" (no reset on its start at all).
export type TimedGoalRow = { level: string; wrapper: string; activate: string; start: "reset" | "stale" | "none" };

// The timed goals of a converted level (its THUG2-format sources): each call of a goal wrapper in the level's goals
// script carrying show_goal_timer (the converter gives it to every THPS4 goal without unlimited_time -
// thps4_career.ts careerRewrites), followed from the wrapper's GoalManager_AddGoal params' generic params (its
// `activate` script) through the scripts its start calls, in order, to the first reset of the skater.
export function timedGoals(
    level: string,
    sources: readonly scriptPort.Source[],
    goalsScript: number,
    names: ReadonlyMap<number, string>,
    resets: ReadonlyMap<number, boolean>,
): TimedGoalRow[] {
    const bodies = new Map<number, readonly Tok[]>();
    const globals = new Map<number, unknown>();
    for (const s of sources) {
        for (const [k, v] of s.scripts) bodies.set(k, v);
        for (const [k, v] of s.globals) globals.set(k, v);
    }
    const SHOW = checksum("show_goal_timer");
    const ADD = checksum("GoalManager_AddGoal");
    const ACTIVATE = checksum("activate");
    const text = (n: number): string => names.get(n) ?? `#${n.toString(16)}`;
    const rows: TimedGoalRow[] = [];
    // the wrapper calls with show_goal_timer, in the goals script and the scripts it calls (a level's own
    // Alc_AddGoal_Trickspot calling thps4_AddGoal_Trickspot)
    const calls: [readonly Tok[], number][] = [];
    const seen = new Set<number>();
    const visit = (script: number): void => {
        if (seen.has(script)) return;
        seen.add(script);
        const body = bodies.get(script) ?? [];
        for (const [k, end] of statements(body)) {
            const at = commandAt(body, k);
            if (at === null) continue;
            if (body.slice(k, end).some((t) => t.t === 0x16 && t.name() === SHOW)) calls.push([body, at[1]]);
            else if (bodies.has(body[at[1]]!.name()!)) visit(body[at[1]]!.name()!);
        }
    };
    visit(goalsScript);
    for (const [goals, command] of calls) {
        const wrapper = goals[command]!.name()!;
        // the wrapper's GoalManager_AddGoal: the first global struct named in it with an `activate`
        let activate: number | null = null;
        let registers = false;
        const body = bodies.get(wrapper) ?? [];
        for (const [j, end] of statements(body)) {
            if (activate !== null) break;
            const add = commandAt(body, j);
            if (add === null || body[add[1]]!.name() !== ADD) continue;
            registers = true;
            for (let m = add[1] + 1; m < end; m++) {
                const g = body[m]!.t === 0x16 ? globals.get(body[m]!.name()!) : undefined;
                const v =
                    g !== undefined && typeof (g as { get?: unknown }).get === "function"
                        ? (g as { get(k: number): unknown }).get(ACTIVATE)
                        : undefined;
                const value = (v as { value?: unknown } | undefined)?.value;
                if (typeof value === "number") {
                    activate = value;
                    break;
                }
            }
        }
        // (a wrapper that registers no goal - THPS4's own Hof thps4_AddGoal_HighCombo only names its type - is no goal)
        if (!registers) continue;
        rows.push({
            level,
            wrapper: text(wrapper),
            activate: activate === null ? "?" : text(activate),
            start: activate === null ? "none" : startState(activate, bodies, resets),
        });
    }
    return rows;
}

// How the skater's run state is when a goal's start (`script` and the scripts it calls, in order) first resets the
// skater (see TimedGoalRow).
function startState(
    script: number,
    bodies: ReadonlyMap<number, readonly Tok[]>,
    resets: ReadonlyMap<number, boolean>,
): "reset" | "stale" | "none" {
    const seen = new Set<number>();
    const walk = (name: number): "reset" | "stale" | null => {
        if (seen.has(name)) return null;
        seen.add(name);
        const body = bodies.get(name);
        if (body === undefined) return null;
        const list = statements(body);
        for (let n = 0; n < list.length; n++) {
            const at = commandAt(body, list[n]![0]);
            if (at === null) continue;
            const command = body[at[1]]!.name()!;
            if (resets.has(command)) return afterRunStarted(body, list, n) ? "reset" : "stale";
            if (bodies.has(command)) {
                const found = walk(command);
                if (found !== null) return found;
            }
        }
        return null;
    };
    return walk(script) ?? "none";
}

// The statements of `bodies` that reset the skater in THPS4 (`resets`), and how many have RunStarted before them.
export function resetStatements(
    bodies: Iterable<readonly Tok[]>,
    resets: ReadonlyMap<number, boolean>,
): { total: number; withRunStarted: number } {
    const out = { total: 0, withRunStarted: 0 };
    for (const body of bodies)
        eachReset(body, resets, (_k, _end, _c, _global, after) => {
            out.total++;
            if (after) out.withRunStarted++;
        });
    return out;
}

// The goals set to end without waiting for the skater's run (`GoalManager_SetEndRunType ... none`) in `bodies`.
export function noWaitEndings(bodies: Iterable<readonly Tok[]>): number {
    const SET = checksum("GoalManager_SetEndRunType");
    const NONE = checksum("none");
    let n = 0;
    for (const body of bodies)
        for (const [k, end] of statements(body)) {
            const at = commandAt(body, k);
            if (at === null || body[at[1]]!.name() !== SET) continue;
            if (body.slice(at[1] + 1, end).some((t) => t.t === 0x16 && t.name() === NONE)) n++;
        }
    return n;
}

// THUG2's kill commands (core level_port/nodes.ts THUG2_KILLS: the command line a kill zone's trigger script becomes).
const KILL_COMMANDS: ReadonlySet<number> = new Set(
    ["SK3_KillSkater", "SK3_KillSkater_Water", "SK3_KillSkater_Pungee", "KillSkater"].map(checksum),
);
// Whether a converted script is a kill zone's - nothing but kill commands (and the ifs choosing between them): the
// command line core's nodes.killScripts makes of a THPS4 trigger script that kills the skater, or THUGPRO's kill zones
// (TP-76, thug2-thugpro-compat thugpro_kills.ts) - not a THPS4 statement the source edit sees (see the top).
export function isKillZoneScript(body: readonly Tok[]): boolean {
    const list = statements(body);
    let kills = 0;
    for (const [k] of list) {
        const at = commandAt(body, k);
        if (at === null) continue; // (if / else / endif and their conditions)
        if (!KILL_COMMANDS.has(body[at[1]]!.name()!)) return false;
        kills++;
    }
    return kills > 0;
}

const USAGE =
    "usage: thps4_run_state.ts [-h] [--thug2 THUG2] [--thps4 THPS4] [--staging STAGING] [--json JSON] [levels ...]";
const OPTIONS = {
    thug2: { type: "string" },
    thps4: { type: "string" },
    json: { type: "string" },
    staging: { type: "string" }, // a converter output folder (default <thug2>\thug2-decomp-thps4)
} as const;

export function main(argv: readonly string[] = process.argv.slice(2)): number {
    let parsed: ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>;
    try {
        parsed = parseArgs({ args: [...argv], options: OPTIONS, allowPositionals: true, strict: true });
    } catch (e) {
        process.stderr.write(`${USAGE}\nthps4_run_state.ts: error: ${(e as Error).message}\n`);
        exitWith(2);
    }
    const v = parsed.values;
    const thug2 = v.thug2 ?? "C:\\Games\\THUG2-2";
    const wanted = new Set(parsed.positionals.map((x) => x.toLowerCase()));
    // THPS4's own scripts (the scripts folder and the levels' files): which of them reset the skater
    const thps4Data = installPath(resolveInstall(v.thps4 ?? "C:\\Games\\THPS4", "thps4"), "data");
    const thps4Bodies = new Map<number, readonly Tok[]>();
    const walk = (dir: string): void => {
        for (const f of fs.readdirSync(dir).sort()) {
            const p = path.join(dir, f);
            if (fs.statSync(p).isDirectory()) walk(p);
            else if (/\.qb$/i.test(f))
                for (const [k, b] of new scriptPort.Source(fixGlyphs(fs.readFileSync(p)), f.toLowerCase()).scripts)
                    thps4Bodies.set(k, b);
        }
    };
    walk(installPath(thps4Data, "scripts"));
    walk(installPath(thps4Data, "levels"));
    // (THUG2's scripts: a game unpacked to loose files - tools/qbjs/unpack_game.ts - keeps its archives in
    // thug2-decomp-backup)
    const packed = path.join(thug2, "thug2-decomp-backup");
    const thug2Data = fs.existsSync(installPath(thug2, "Data", "pre", "qb_scripts.prx")) ? thug2 : packed;
    const resets = resetCommands(thps4Bodies, new scriptPort.Thug2(thug2Data).scripts);
    const staging = path.join(v.staging ?? path.join(thug2, "thug2-decomp-thps4"), "levels");
    const rows: TimedGoalRow[] = [];
    const unreset: string[] = [];
    const levels: { level: string; resets: number; withRunStarted: number; killZones: number; noWait: number }[] = [];
    for (const level of fs.readdirSync(staging).sort()) {
        if (wanted.size && !wanted.has(level.toLowerCase())) continue;
        const files = [`${level}_career.qb`, `${level}.qb`]
            .map((f) => [path.join(staging, level, f), path.join(packed, "thug2-decomp-thps4", "levels", level, f)])
            .map((at) => at.find((f) => fs.existsSync(f)))
            .filter((f) => f !== undefined);
        if (files.length === 0) continue;
        const sources = files.map((f) => new scriptPort.Source(fs.readFileSync(f), path.basename(f), true));
        const names = new Map<number, string>();
        for (const s of sources) for (const [k, n] of s.names) names.set(k, n);
        const bodies = sources.flatMap((s) => [...s.scripts.values()]);
        const stats = resetStatements(bodies, resets);
        let killResets = 0;
        for (const src of sources)
            for (const [name, body] of src.scripts) {
                const one = resetStatements([body], resets);
                if (one.withRunStarted === one.total) continue;
                if (isKillZoneScript(body)) killResets += one.total - one.withRunStarted;
                else
                    unreset.push(`${level} ${names.get(name) ?? name.toString(16)}: ${one.total - one.withRunStarted}`);
            }
        levels.push({
            level,
            resets: stats.total,
            withRunStarted: stats.withRunStarted,
            killZones: killResets,
            noWait: noWaitEndings(bodies),
        });
        rows.push(...timedGoals(level, sources, checksum(`${level}_career_goals`), names, resets));
    }
    let bad = 0;
    for (const l of levels) {
        const goals = rows.filter((r) => r.level === l.level);
        const count = (s: TimedGoalRow["start"]): number => goals.filter((r) => r.start === s).length;
        print(
            `${l.level}: ${goals.length} timed goals - ${count("reset")} start reset, ${count("stale")} stale, ` +
                `${count("none")} without a reset; skater resets ${l.resets}, ${l.withRunStarted} after RunStarted, ` +
                `${l.killZones} kill zones' (a kill command line); ` +
                `goals ending without waiting for the run ${l.noWait}`,
        );
        bad += count("stale") + count("none") + (l.resets - l.withRunStarted - l.killZones);
    }
    const total = (s: TimedGoalRow["start"]): number => rows.filter((r) => r.start === s).length;
    const resetsTotal = levels.reduce((a, l) => a + l.resets, 0);
    const withTotal = levels.reduce((a, l) => a + l.withRunStarted, 0);
    const killTotal = levels.reduce((a, l) => a + l.killZones, 0);
    print(
        `all: ${rows.length} timed goals - ${total("reset")} start reset, ${total("stale")} stale, ${total("none")} ` +
            `without a reset; skater resets ${resetsTotal}, ${withTotal} after RunStarted, ${killTotal} kill zones'`,
    );
    for (const r of rows) if (r.start !== "reset") print(`  ${r.level} ${r.wrapper} (${r.activate}): ${r.start}`);
    for (const u of unreset) print(`  reset without RunStarted: ${u}`);
    if (v.json) writeText(v.json, jsonText({ levels, goals: rows }, 1));
    return bad ? 1 : 0;
}

if (isMain(import.meta.url)) helpFromHeader(import.meta.url);
if (isMain(import.meta.url)) await runMain(() => main());
