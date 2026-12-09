// NOT ORIGINAL - THPS4's career in THUG2 (the ported-career framework: the decomp's notes career-framework, the content
// pipeline's menu_level/ported_careers.ts, the engine's game/skate/ported_career). Everything is read from the user's
// THPS4 files; nothing of either game is stored.
//
// Per level, a career .qb (`levels\<level>\<level>_career.qb`) that THUG2 loads only in the ported career, after the
// level's own .qb - so the level's own files, free skate and network games stay as they are:
//   <level>_career_goals    THPS4's own goals script of the level (its Levels.qb goals_script, e.g. sch_goals - the
//                           level's AddGoal_* calls) translated, under the career's name;
//   the goal scripts        THPS4's goal system (scripts\goal_*.qb: the AddGoal_* wrappers, each goal type's params
//                           and scripts, goal_utilities' goal_start / goal_success...) brought along under THPS4-prefixed
//                           names (thps4_AddGoal_HighScore, thps4_Goal_HighScore_GenericParams, thps4_goal_start...), so
//                           nothing of THUG2's of the same name is shadowed: THUG2's goal classes run them (make_goal
//                           picks the class from the params' flags as for THUG2's own goals - THPS4's params carry the
//                           same keys);
//   <level>_career_nodes    the THPS4 nodes those goals use that the free-skate level leaves out (pros and goal peds,
//                           pick-ups, goal waypoints, set pieces), appended to the level's node array by the engine
//                           (PortedCareer_AddNodes) - their Links as node names.
// What isn't ported (minigames, cash, betting, the tour, pro challenges) is left out by rule and listed in the career's
// left_out.

import * as fs from "node:fs";
import * as path from "node:path";
import * as nodes from "thug2-level-converter-core/level_port/nodes.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { valueText } from "thug2-level-converter-core/lib/text.ts";
import * as thps4Scripts from "./thps4_scripts.ts";

export const PREFIX = "thps4_";
// THPS4's goal system: its scripts folder's goal files (their scripts and globals get PREFIX).
export const GOAL_FILE = /^goal_.*\.qb$/i;
// THPS4 goal kinds this port leaves out: the wrappers' calls are dropped from the level's goals script (each in the
// career's left_out with its reason).
export const LEFT_OUT_GOALS: readonly { pattern: RegExp; reason: string }[] = [
    {
        pattern: /(^|_)AddMinigame_|^AddBettingGuy|^Add_?MapGuy/i,
        reason: "minigames, betting and cash: THUG2 has no cash / bet / minigame commands (GoalManager_AddCash, GetCash, SpendCash, StartBetAttempt, AddMinigameTime...)",
    },
    { pattern: /^AddGoal_Tour/i, reason: "the tour: THUG2 has no tour goal" },
];
// THPS4 commands script_port leaves out of level scripts that the career's goal scripts keep (THUG2 has them; in the
// career they are the goals' own: freezing the skater for a goal's intro, the goal panels).
export const KEPT_IN = [
    "MakeSkaterGoto",
    "create_speech_box",
    "PauseSkaters",
    "UnPauseSkaters",
    "DisablePlayerInput",
    "EnablePlayerInput",
    "PauseGame",
    "UnPauseGame",
    "LaunchPanelMessage",
    "Goal_GotLetter",
];

// A goal registration with THPS4's pro_specific_challenge flag: a pro challenge (left out - THUG2 has none of THPS4's
// ProSpecificChallenge commands).
export const PRO_CHALLENGE = checksum("pro_specific_challenge");

type Rewrite = (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null;

// The career's statement rewrites: MakeSkaterGoto kept for the skater scripts THUG2 has (SkaterInit - goal_start's reset
// of the skater -, DropIn...), any other target left out; a goal wrapper's call with pro_specific_challenge left out.
export function careerRewrites(thug2Scripts: ReadonlySet<number>, wrappers: Iterable<number>): Map<number, Rewrite> {
    const goto: Rewrite = (toks) => {
        const target = toks[1];
        return target !== undefined && target.t === 0x16 && thug2Scripts.has(target.name()!) ? toks : null;
    };
    const challenge: Rewrite = (toks) => (toks.some((t) => t.name() === PRO_CHALLENGE) ? null : toks);
    const out = new Map<number, Rewrite>([[checksum("MakeSkaterGoto"), goto]]);
    for (const w of wrappers) out.set(w, challenge);
    return out;
}

// THPS4's CreateLocal / KillLocal (skutils.qb: `create <...>` / `kill <...>` - the goals' S-K-A-T-E / C-O-M-B-O letters,
// pick-ups and props: goal_skate_letters.qb Create_skate, goal_combo_scripts.qb) called as the Create / Kill they pass
// their parameters to, so the translator checks their nodes as any Create / Kill's. A source edit (each statement that
// starts with one), not a translator rewrite: a rewrite's new command isn't the one the translator then checks.
export const LOCAL_COMMANDS: ReadonlyMap<number, number> = new Map([
    [checksum("CreateLocal"), checksum("Create")],
    [checksum("KillLocal"), checksum("Kill")],
]);
export function callLocalCommands(body: scriptPort.Tok[]): number {
    let changed = 0;
    for (let k = 0; k < body.length; k++) {
        const tok = body[k]!;
        if (tok.t !== 0x16 || (k > 0 && !scriptPort.EOL.includes(body[k - 1]!.t))) continue;
        const to = LOCAL_COMMANDS.get(tok.name()!);
        if (to === undefined) continue;
        body[k] = new scriptPort.Tok(0x16, Buffer.from(Uint32Array.of(to).buffer), tok.i);
        changed += 1;
    }
    return changed;
}

// The goal type a wrapper registers (its `GoalManager_CreateGoalName goal_type = "<type>"`), or null.
export function wrapperGoalType(body: readonly scriptPort.Tok[]): string | null {
    const key = checksum("goal_type");
    for (let k = 0; k + 2 < body.length; k++) {
        const v = body[k + 2]!;
        if (body[k]!.name() === key && body[k + 1]!.t === 0x07 && (v.t === 0x1b || v.t === 0x1c)) {
            const end = v.p.indexOf(0);
            return v.p.subarray(0, end < 0 ? v.p.length : end).toString("latin1");
        }
    }
    return null;
}

// The context of a screen element's own scripts: a panel message's style= script and RunScriptOnScreenElement's script
// run on the element (THUG2's CScreenElement: its members DoMorph / SetProps / GetProps / Die - thug2_members.ts "object
// class 00649FF4" - and CObject's). THPS4's goal panels (goal_utilities.qb: panel_message_new_record morphs, then fires
// panel_message_new_record_done, which goal_play_cam_anim waits for) need them: translated as no object's, their morphs
// were left out, the event fired before the waiter waited, and a won goal never handed the skater back (CAREER4c,
// College's High Score won in the workspace).
export const SCREEN_ELEMENT = scriptPort.addContext(
    "screenelement",
    new Set(["object", "object class 00649FF4"]),
    new Set(),
);

// Who runs the scripts the statements of `bodies` hand to something else: a screen element - `style=<script>`,
// `RunScriptOnScreenElement id=.. <script>` - or an object - `RunScriptOnObject id=.. <script>` (the goals' pros and
// pick-ups: goal_utilities.qb GenericProSuccess, goal_skate_letters.qb bounce_skate_letter; their Obj_* members) - by
// the script's first unnamed name. A script handed to both kinds counts as the screen element's.
export function runnerContexts(bodies: Iterable<readonly scriptPort.Tok[]>): Map<number, scriptPort.Context> {
    const style = checksum("style");
    const commands = new Map<number, scriptPort.Context>([
        [checksum("RunScriptOnScreenElement"), SCREEN_ELEMENT],
        [checksum("RunScriptOnObject"), scriptPort.OBJECT],
    ]);
    const out = new Map<number, scriptPort.Context>();
    const put = (name: number, context: scriptPort.Context): void => {
        if (out.get(name) !== SCREEN_ELEMENT) out.set(name, context);
    };
    for (const body of bodies) {
        for (let k = 0; k < body.length; k++) {
            const tok = body[k]!;
            if (tok.t !== 0x16) continue;
            if (tok.name() === style && body[k + 1]?.t === 0x07 && body[k + 2]?.t === 0x16)
                put(body[k + 2]!.name()!, SCREEN_ELEMENT);
            const context = commands.get(tok.name()!);
            if (context === undefined) continue;
            for (let j = k + 1; j < body.length && body[j]!.t !== 0x01 && body[j]!.t !== 0x02; j++) {
                const t = body[j]!;
                if (t.t === 0x2d) {
                    j += 1; // (a local: <name>)
                    continue;
                }
                if (t.t !== 0x16) continue;
                if (body[j + 1]?.t === 0x07) {
                    j += body[j + 2]?.t === 0x2d ? 3 : 2; // (a key and its value)
                    continue;
                }
                put(t.name()!, context);
                break;
            }
        }
    }
    return out;
}

// The context a handed-out script is translated in. Not the screen element's yet: with the goal panels' DoMorph /
// SetProps / Die kept, College's won High Score crashed the game ~10 s later (CAREER4c, THUG2-3, two runs: THUG2's
// lens flare sprite's quad overwritten - ImageWidget::tick_frame -> BillboardQuad::change_concealed through a garbage
// vtable); the same run with them left out ran 500 s. Left out until that is found (round-career4c.md).
export function rootContext(runner: scriptPort.Context | undefined): scriptPort.Context {
    return runner === undefined || runner === SCREEN_ELEMENT ? scriptPort.NONE : runner;
}

// One THPS4 script file read again for the career (its bytes, so its names can be changed).
interface FileSource {
    data: Buffer;
    label: string;
}

export function goalScriptFiles(thps4Dir: string): FileSource[] {
    const folder = path.join(resolveInstall(thps4Dir, "thps4"), "data", "scripts");
    return fs
        .readdirSync(folder)
        .sort()
        .filter((f) => f.toLowerCase().endsWith(".qb"))
        .map((f) => ({ data: fs.readFileSync(path.join(folder, f)), label: f.toLowerCase() }));
}

// The renames: every script and global a goal file defines -> PREFIX + its name; the level's goals script -> the
// career's name.
export function renames(
    sources: readonly scriptPort.Source[],
    names: Map<number, string>,
    goalsScript: number,
    careerGoals: string,
): Map<number, number> {
    const out = new Map<number, number>();
    const add = (from: number, to: string): void => {
        const value = checksum(to);
        out.set(from, value);
        names.set(value, to);
    };
    for (const s of sources) {
        if (!GOAL_FILE.test(s.label)) continue;
        for (const name of [...s.scripts.keys(), ...s.globals.keys()]) {
            const text = names.get(name) ?? s.names.get(name);
            if (text === undefined) continue;
            if (!out.has(name)) add(name, PREFIX + text);
        }
    }
    add(goalsScript, careerGoals);
    return out;
}

function renamedValue(value: qb.QbValue, map: ReadonlyMap<number, number>): qb.QbValue {
    if (value instanceof Name) return map.has(value.value) ? new Name(map.get(value.value)!) : value;
    if (Array.isArray(value)) return value.map((v) => renamedValue(v, map));
    if (value instanceof Struct) return new Struct(value.entries.map(([k, v]) => [k, renamedValue(v, map)]));
    return value;
}

// A Source with the renames applied: its scripts and globals under their new names, every name token (but a
// parameter's key: `name =`) and every global's name values changed.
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

// The goal types of the goal wrappers (`wrapperTypes`: script -> type) that the script `root` calls, directly or through
// the other translated scripts it calls (`scripts`), depth first in the order the calls are written; a wrapper that
// wasn't translated (a goal kind left out) gives nothing. Each script is followed once.
export function goalWrapperCalls(
    root: number,
    scripts: ReadonlyMap<number, Uint8Array>,
    wrapperTypes: ReadonlyMap<number, string>,
): string[] {
    const types: string[] = [];
    const seen = new Set<number>();
    const walk = (name: number): void => {
        if (seen.has(name)) return;
        seen.add(name);
        const code = scripts.get(name);
        if (code === undefined) return;
        const type = wrapperTypes.get(name);
        if (type !== undefined) {
            types.push(type);
            return;
        }
        for (const n of namesIn(code)) walk(n);
    };
    walk(root);
    return types;
}

// The names a translated script or a global value names.
function namesIn(code: Uint8Array): number[] {
    const out: number[] = [];
    for (const [t, p] of scriptPort.plainTokens(code)) if (t === 0x16) out.push(scriptPort.u32(p));
    return out;
}
function valueNames(value: qb.QbValue, out: number[] = []): number[] {
    if (value instanceof Name) out.push(value.value);
    else if (Array.isArray(value)) for (const v of value) valueNames(v, out);
    else if (value instanceof Struct) for (const [, v] of value.entries) valueNames(v, out);
    return out;
}

export interface CareerInput {
    thps4: string;
    port: thps4Scripts.Port;
    files: readonly FileSource[]; // goalScriptFiles(): THPS4's scripts folder
    levelFiles: readonly string[]; // the level's own .qb files (its node array's, its _scripts.qb)
    array: readonly qb.QbValue[]; // THPS4's node array
    names: Map<number, string>;
    sectors: ReadonlySet<number>;
    converted: readonly Struct[]; // the free-skate level's nodes (and its peds and cars)
    levelScripts: ReadonlySet<number>; // the scripts the level's .qb defines (used as they are)
    struct: Struct | undefined; // THPS4's level structure (Levels.qb level_<x>)
    level: string; // the converted level's name (sch)
}

export interface CareerLevel {
    goalsScript: string; // <level>_career_goals
    nodesName: string; // <level>_career_nodes
    goals: string[]; // the goal ids the goals script registers (<level>_goal_<type>, as THPS4's GoalManager_CreateGoalName)
    text: string; // NeverScript: the globals and the career nodes
    scripts: Map<number, Buffer>;
    names: Map<number, string>;
    nodeCount: number;
    leftOutGoals: { what: string; reason: string; source: string }[];
    report: string[];
}

const NODE_CLASSES_KEPT = new Set(["gameobject", "pedestrian", "waypoint", "vehicle", "levelobject"]);

export function careerLevel(input: CareerInput): CareerLevel | null {
    const { port, array, struct, level } = input;
    const names = new Map(input.names); // (a copy: the level's own name table stays as the free-skate port made it)
    const goalsValue = struct?.get("goals_script");
    if (!(goalsValue instanceof Name)) return null;
    const goalsScript = `${level}_career_goals`;
    const nodesName = `${level}_career_nodes`;
    const report: string[] = [];
    // the sources (THPS4's scripts folder, then the level's own files - later ones win), renamed
    const sources = [
        ...input.files.map((f) => new scriptPort.Source(f.data, f.label)),
        ...input.levelFiles.map((p) => new scriptPort.Source(fs.readFileSync(p), "level")),
    ];
    for (const s of sources) for (const [k, v] of s.names) if (!names.has(k)) names.set(k, v);
    const map = renames(sources, names, goalsValue.value, goalsScript);
    for (const s of sources) renamedSource(s, map);
    // the goal kinds left out: their wrappers' calls in the level's goals script
    // (script -> [the rule's reason, the THPS4 file defining it])
    const leftOutWrappers = new Map<number, [string, string]>();
    const fileLabels = [
        ...input.files.map((f) => `scripts/${f.label}`),
        ...input.levelFiles.map((p) => `levels/${path.basename(path.dirname(p))}/${path.basename(p)}`.toLowerCase()),
    ];
    sources.forEach((s, i) => {
        for (const name of s.scripts.keys()) {
            const text = names.get(name) ?? "";
            const bare = text.startsWith(PREFIX) ? text.slice(PREFIX.length) : text;
            const rule = LEFT_OUT_GOALS.find((r) => r.pattern.test(bare));
            if (rule) leftOutWrappers.set(name, [rule.reason, fileLabels[i]!]);
        }
    });

    // The candidate career nodes: THPS4's nodes the free-skate level hasn't (by name), made as the free-skate port makes
    // its objects (thps4_scripts.Nodes) - every GameObject as a pick-up (its model where THUG2 has it).
    const levelNames = new Set<number>();
    for (const n of input.converted) {
        const v = n.get("Name");
        if (v instanceof Name) levelNames.add(v.value);
    }
    const allNames = new Set<number>();
    const byName = new Map<number, number>();
    array.forEach((n, i) => {
        if (n instanceof Struct && n.get("Name") instanceof Name) {
            allNames.add((n.get("Name") as Name).value);
            byName.set((n.get("Name") as Name).value, i);
        }
    });
    const made = new thps4Scripts.Nodes(array, names, input.sectors, new Set(), new Set(), port.assets);
    const gameObjects = new Set<number>();
    for (const n of array) {
        if (n instanceof Struct && nodes.classOf(n, names) === "gameobject" && n.get("Name") instanceof Name)
            gameObjects.add((n.get("Name") as Name).value);
    }
    made.goalObjects = gameObjects;
    const candidates = new Map<number, Struct>(); // name -> made node
    const sourceIndex = new Map<number, number>(); // name -> index in THPS4's array
    for (const [name, i] of byName) {
        if (levelNames.has(name)) continue;
        const node = array[i] as Struct;
        if (!NODE_CLASSES_KEPT.has(nodes.classOf(node, names))) continue;
        const c = made.convert(node);
        if (c === null || !made.ids.has(c)) continue;
        candidates.set(name, c);
        sourceIndex.set(name, i);
    }

    // The scripts: the goals script and what it reaches, the globals its statements name (the goals' params) and the
    // scripts those name (a goal's init / activate / success...), to a fixed point.
    const objects = new Map<number, scriptPort.ObjectContext>();
    for (const n of input.converted) {
        const v = n.get("Name");
        if (!(v instanceof Name)) continue;
        const cls = nodes.classOf(n, names);
        const context =
            cls === "vehicle" ? scriptPort.VEHICLE : cls === "pedestrian" ? scriptPort.NONE : scriptPort.OBJECT;
        if (["levelobject", "gameobject", "vehicle", "pedestrian"].includes(cls))
            objects.set(v.value, [context, n.hasFlag("CreatedAtStart")]);
    }
    for (const [k, v] of made.objects) if (candidates.has(k)) objects.set(k, v);
    objects.set(checksum("Skater"), [scriptPort.SKATER, true]);
    const translatable = (label: string): boolean =>
        label === "level" || GOAL_FILE.test(label) || thps4Scripts.SOURCES.includes(label);
    const nodeNames = new Set([...levelNames, ...candidates.keys()]);
    // the goal wrappers (a goal file's thps4_AddGoal_* calling GoalManager_CreateGoalName) and their goal types
    const wrapperTypes = new Map<number, string>();
    for (const s of sources) {
        if (!GOAL_FILE.test(s.label)) continue;
        for (const [name, body] of s.scripts) {
            const type = wrapperGoalType(body);
            if (type !== null && /^thps4_AddGoal_/i.test(names.get(name) ?? "")) wrapperTypes.set(name, type);
        }
    }
    const rewrites = careerRewrites(port.thug2.scripts, wrapperTypes.keys());
    const runners = runnerContexts(sources.flatMap((s) => [...s.scripts.values()]));
    for (const s of sources) for (const body of s.scripts.values()) callLocalCommands(body);
    const thug2 = port.thug2;
    let translator: scriptPort.Translator | null = null;
    let out = new Map<number, Buffer>();
    const roots: [number, scriptPort.Context][] = [[checksum(goalsScript), scriptPort.NONE]];
    const rootSet = new Set<number>([checksum(goalsScript)]);
    const globals = new Set<number>();
    for (let round = 0; round < 20; round++) {
        translator = new scriptPort.Translator(sources, thug2, translatable, nodeNames, allNames, names, {
            provided: input.levelScripts,
            leftOut: [...leftOutWrappers.keys()].map((k) => names.get(k) ?? ""),
            objects,
            full: true,
            rewrites,
            keptIn: KEPT_IN,
        });
        out = translator.run(roots);
        let grew = false;
        const visit = (name: number): void => {
            if (globals.has(name)) return;
            const value = translator!.globals.get(name);
            if (value === undefined || thug2.globals.has(name) || translator!.where.has(name)) {
                if (translator!.canBring(name) && !rootSet.has(name)) {
                    rootSet.add(name);
                    roots.push([name, rootContext(runners.get(name))]);
                    grew = true;
                }
                return;
            }
            globals.add(name);
            for (const n of valueNames(value)) visit(n);
        };
        for (const code of out.values()) for (const n of namesIn(code)) visit(n);
        if (!grew) break;
    }
    const tr = translator!;
    // the career nodes: the candidates the scripts and globals name (or create by prefix), with the waypoints their
    // links reach
    const named = new Set<number>();
    for (const code of out.values()) for (const n of namesIn(code)) named.add(n);
    for (const g of globals) for (const n of valueNames(tr.globals.get(g)!)) named.add(n);
    const kept = new Set<number>();
    const todo: number[] = [];
    for (const name of candidates.keys()) {
        const text = (names.get(name) ?? "").toLowerCase();
        if (named.has(name) || [...tr.createdPrefixes].some((p) => text.startsWith(p))) todo.push(name);
    }
    while (todo.length) {
        const name = todo.pop()!;
        if (kept.has(name) || !candidates.has(name)) continue;
        kept.add(name);
        const links = (array[sourceIndex.get(name)!] as Struct).get("Links");
        if (Array.isArray(links)) {
            for (const i of links) {
                const target = typeof i === "number" ? array[i] : undefined;
                const v = target instanceof Struct ? target.get("Name") : undefined;
                if (v instanceof Name) todo.push(v.value);
            }
        }
    }
    // their trigger scripts: brought too (a pick-up's, a ped's)
    const extraRoots = made.triggers
        .filter(([node]) => kept.has(node))
        .map(([, s, c]) => [s, c] as [number, scriptPort.Context]);
    if (extraRoots.length) {
        for (const r of extraRoots) if (!rootSet.has(r[0])) roots.push(r);
        out = tr.run(roots);
    }
    // the nodes written: Links as names
    const careerNodes: Struct[] = [];
    const linksKey = checksum("Links");
    for (const name of [...kept].sort((a, b) => sourceIndex.get(a)! - sourceIndex.get(b)!)) {
        const node = candidates.get(name)!;
        const entries = node.entries.map(([k, v]): qb.Entry => {
            if (k === null || k.value !== linksKey || !Array.isArray(v)) return [k, v];
            const linked = v.flatMap((i) => {
                const target = typeof i === "number" ? array[i] : undefined;
                const n = target instanceof Struct ? target.get("Name") : undefined;
                return n instanceof Name && (levelNames.has(n.value) || kept.has(n.value)) ? [n] : [];
            });
            return [k, linked];
        });
        const script = node.get("TriggerScript");
        const filtered = entries.filter(
            ([k, v]) =>
                !(k !== null && k.value === linksKey && Array.isArray(v) && v.length === 0) &&
                !(
                    k !== null &&
                    k.value === checksum("TriggerScript") &&
                    v instanceof Name &&
                    !out.has(v.value) &&
                    !thug2.scripts.has(v.value) &&
                    !input.levelScripts.has(v.value)
                ),
        );
        void script;
        careerNodes.push(new Struct(filtered));
    }
    // the goal ids: the level's <level>_goal_<type> from the wrappers it calls (GoalManager_CreateGoalName forms
    // "%l_goal_%t" with the level's prefix - THPS4 goal_utilities). The goals script may call them through the level's
    // own wrappers (Alcatraz: alc_goals -> Alc_AddGoal_HighScore -> AddGoal_HighScore, Alc_scripts.qb): the scripts it
    // calls are followed, depth first in statement order (goalWrapperCalls).
    const goals = goalWrapperCalls(checksum(goalsScript), out, wrapperTypes).map(
        (type) => `${level}_goal_${type.toLowerCase()}`,
    );
    const leftOutGoals: CareerLevel["leftOutGoals"] = [];
    for (const [k, v] of tr.leftOut) {
        if (!k.startsWith("left out: ")) continue;
        const wrapper = [...leftOutWrappers].find(([w]) => names.get(w) === k.slice(10));
        if (wrapper) {
            const [reason, file] = wrapper[1];
            leftOutGoals.push({ what: `${level}: ${k.slice(10).replace(PREFIX, "")} x${v}`, reason, source: file });
        }
    }
    tr.usedGlobals = globals;
    let text = tr.globalsNs();
    text += `${nodesName} = [\n${careerNodes.map((n) => `    ${qb.toNs(n, names, 1)}`).join("\n")}\n]\n`;
    let bytes = 0;
    for (const code of out.values()) bytes += code.length;
    const worst = [...tr.leftOut].sort((a, b) => b[1] - a[1]);
    report.push(
        `career: ${goals.length} goals, ${out.size} scripts (${bytes} bytes), ${globals.size} globals, ${careerNodes.length} nodes of ${candidates.size} candidates; left out ${worst.length} kinds: ${worst
            .slice(0, 25)
            .map(([k, v]) => `${k} x${v}`)
            .join(", ")}`,
    );
    report.push(`career nodes by kind: ${valueText(countBy(careerNodes, names))}`);
    return {
        goalsScript,
        nodesName,
        goals: [...new Set(goals)],
        text,
        scripts: out,
        names,
        nodeCount: careerNodes.length,
        leftOutGoals,
        report,
    };
}

function countBy(list: readonly Struct[], names: ReadonlyMap<number, string>): Map<string, number> {
    const out = new Map<string, number>();
    for (const n of list) {
        const c = nodes.classOf(n, names);
        out.set(c, (out.get(c) ?? 0) + 1);
    }
    return out;
}

// --- the career's JSON (careers/thps4.json: the framework's format 1) ------------------------------------------------

export interface ConvertedCareerLevel {
    base: string; // THPS4's folder name (sch)
    name: string; // the converted level's name
    load: string; // its load script in Levels.qb (Load_<name>)
    display: string; // THPS4's own name for it
    result: CareerLevel;
}

const GAMEMENU = "gamemenu.qb";
const LEVEL_INFO = "level_select_menu_level_info";

// THPS4's level list (gamemenu.qb level_select_menu_level_info, :4165-4178): its order, the goal points each level
// costs (points_to_unlock: 0 open from the start, -1 bought with cash in the secrets shop), the levels that must be open
// first (PreReq_flags, LEVEL_UNLOCKED_<x>).
export interface Thps4LevelInfo {
    text: string;
    load: string; // its load script (lower case)
    points: number;
    after: string[]; // the levels' load scripts (lower case) whose flags PreReq_flags names
    flag: string;
}

export function levelInfo(files: readonly FileSource[]): Thps4LevelInfo[] {
    const file = files.find((f) => f.label === GAMEMENU);
    if (!file) return [];
    const source = new scriptPort.Source(file.data, file.label);
    const list = source.globals.get(checksum(LEVEL_INFO));
    if (!Array.isArray(list)) return [];
    const text = (v: qb.QbValue | undefined): string =>
        v instanceof Name ? (source.names.get(v.value) ?? "") : typeof v === "string" ? v : "";
    const out: Thps4LevelInfo[] = [];
    for (const entry of list) {
        if (!(entry instanceof Struct)) continue;
        const points = entry.get("points_to_unlock");
        const prereq = entry.get("PreReq_flags");
        out.push({
            text: text(entry.get("text")),
            load: text(entry.get("level")).toLowerCase(),
            points: typeof points === "number" ? points : 0,
            after: Array.isArray(prereq) ? prereq.map((p) => text(p)) : [],
            flag: text(entry.get("flag")),
        });
    }
    // (PreReq_flags name flags; each level's own flag says which level it is)
    const byFlag = new Map(out.map((l) => [l.flag.toLowerCase(), l.load]));
    for (const l of out) l.after = l.after.map((f) => byFlag.get(f.toLowerCase()) ?? f);
    return out;
}

export function careerJson(
    info: readonly Thps4LevelInfo[],
    levels: readonly ConvertedCareerLevel[],
): Record<string, unknown> {
    const byLoad = new Map(levels.map((l) => [`load_${l.base.toLowerCase()}`, l]));
    const leftOut: { what: string; reason: string; source: string }[] = [];
    const careerLevels: Record<string, unknown>[] = [];
    const levelOf = new Map<string, string>(); // THPS4 load script -> converted level name
    for (const l of levels) levelOf.set(`load_${l.base.toLowerCase()}`, l.name);
    info.forEach((entry, k) => {
        const source = `scripts/gamemenu.qb level_select_menu_level_info[${k}] (:${4168 + k})`;
        const level = byLoad.get(entry.load);
        if (!level) {
            leftOut.push({
                what: `level ${entry.text}`,
                reason: "not converted (no THPS4 level folder for it, or Created Park)",
                source,
            });
            return;
        }
        if (entry.points < 0) {
            leftOut.push({
                what: `level ${entry.text}`,
                reason: "bought with cash in THPS4's secrets shop (points_to_unlock -1): THUG2 has no cash",
                source,
            });
            return;
        }
        const after = entry.after
            .filter((a) => a !== entry.load)
            .flatMap((a) => (levelOf.has(a) ? [levelOf.get(a)!] : []));
        // (THPS4's PreReq_flags: the levels that must be open before this one can be bought - the framework's
        // levels_open part, with the goal-point price, in an all rule)
        const price = { kind: "points", points: entry.points };
        const unlock =
            entry.points === 0
                ? { kind: "start" }
                : after.length
                  ? { kind: "all", of: [{ kind: "levels_open", levels: after }, price] }
                  : price;
        careerLevels.push({
            level: level.name,
            load_script: level.load,
            title: entry.text,
            goals_script: level.result.goalsScript,
            goals: level.result.goals,
            unlock,
            source,
            career_qb: `levels\\${level.name}\\${level.name}_career.qb`,
            career_nodes: level.result.nodesName,
        });
        for (const g of level.result.leftOutGoals) leftOut.push(g);
    });
    leftOut.push({
        what: "pro challenges",
        reason: "THPS4's pro-specific challenges (GoalManager_ProSpecificChallenges*, MarkProSpecificChallengeBeaten...) - THUG2 has none of those commands",
        source: "scripts/goal_utilities.qb",
    });
    return {
        format: 1,
        id: "thps4",
        title: "THPS4 CAREER",
        game: "THPS4",
        // (THPS4's CGoal::Win 0x004E6470 rewards a goal won the first time with one goal point - 0x004E9A10)
        points: { kind: "goal_points", per_goal: 1 },
        flow: "career",
        levels: careerLevels,
        left_out: leftOut,
    };
}
