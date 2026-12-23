// NOT ORIGINAL - THPS4's luge, slalom and shopping-cart rides in the ported career (round C4LUGE): College's "Race the
// Inline Skater" luge run, London's copper race, Kona's slalom, Alcatraz's cart race.
//
// THPS4 put the skater on a ride with `MakeSkaterGoto ShoppingCart_Start params={racemode=<luge | slalom |
// shoppingcart> ...}` - scripts\skater_shoppingcart.qb, a skater state of its own: the skater on its board
// (SwitchOnBoard), FLAG_SKATER_CARMODE set, the speed its CarMode_OnGround_Loop's (accelerate_to / acceleration while no
// Left / Right / Down is held), overridelimits max=10000 lifting the speed limits, its own exceptions (Cart_Airborne /
// Cart_Land / Cart_Bail...). Its SkaterInit (tricks.qb, the career's skater layer) ends a ride: it replaces the skater's
// script, ClearSkaterFlags, `SetTags racemode=none`, RestoreAutoKick, overridelimits time=0.
// (round LUGE) The career runs THPS4's own ride scripts: every MakeSkaterGoto to a script of that file (ShoppingCart_Start,
// LugeBrake) goes to THPS4's, and the whole file is translated for the skater under thps4_<name> - its scripts name each
// other (Goto, an exception's Scr=), and two of its names are THUG2's skater_vehicle.qb scripts of another shape
// (CarMode_OnGround_Loop, ShoppingCart_OnGround_Loop). Before, a ride was THUG2's vehicle (skater_vehicle.qb Vehicle_Start
// with luge_params...): its Vehicle_Start2 turned the skater's rolling / grind sound off (SkaterLoopingSound_TurnOff),
// nothing on the career's ways out turned it on again, and it had no overridelimits (London's accelerate_to=1200 was
// above THUG2's speed limits).
// The animations are THPS4's, retargeted to THUG2's skater by the content pipeline (thps4_skater/convert.ts, loaded by
// animload_thps4_skater_vehicles): the level's load_level_anims runs it (rideAnims) - as THPS4's levels load
// animload_skater_luge through their race checker's Extra_Anims.
// The races' gates are THPS4's goal geometry (`geo_prefix`: goal_utilities' goal_start runs `create prefix=<geo_prefix>`
// and `create prefix=TRG_<geo_prefix>`): College's checkpoint sectors G_RACE3_CHECKPOINT_01..15 (LevelGeometry with
// TriggerScripts - sch_race_checkpoint: the flag, GoalManager_NextRaceWaypoint, "Missed a Checkpoint" and the loss),
// its cones G_RACE3_CHECK_CONE*, its bail checker TRG_G_RACE3_Checker. geoPrefixes() gives the career those prefixes'
// nodes; geometryTriggers() the level's trigger scripts of its goal geometry, which the career translates again
// (their goal statements kept - the free-skate level leaves them out) and defines after the level's (a later
// definition replaces: the engine's script load).

import * as path from "node:path";
import * as nodes from "thug2-level-converter-core/level_port/nodes.ts";
import type * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import * as thps4ParticleTextures from "./thps4_particle_textures.ts";
import { THPS4_PLATFORM } from "./thps4_platform.ts";

export type Rewrite = (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null;

export const SHOPPING_CART_FILE = "skater_shoppingcart.qb"; // (THPS4's scripts folder)
export const RIDE_START = checksum("ShoppingCart_Start");
export const RIDE_PREFIX = "thps4_";
// the pipeline's load script of the retargeted animations (thug2-content-pipeline thps4_skater/convert.ts LOAD_SCRIPT)
export const LOAD_SCRIPT = "animload_thps4_skater_vehicles";
export const RIDE_ANIMS = "thps4_ride_anims";
// the skater commands THPS4's ride states keep (left out of the level's scripts: there a level script's PlayAnim names
// THPS4's skater animations THUG2 hasn't; the ride's are the retargeted ones)
export const RIDE_KEPT_IN = ["PlayAnim", "SetRollingFriction"];

const MAKE_SKATER_GOTO = checksum("MakeSkaterGoto");
const GEO_PREFIX = checksum("geo_prefix");
const TRIGGER_PREFIX = checksum("trigger_prefix");
const CREATE = checksum("Create");
const PREFIX_KEY = checksum("prefix");

const nameTok = (value: number, i: number): scriptPort.Tok => scriptPort.nameTok(value, i);

// What the career's sources ask of the rides: whether a translatable script starts one, and THPS4's ride states they
// send the skater to (ShoppingCart_Start, LugeBrake).
export class Rides {
    any = false; // (a ride started: the level loads the ride animations)
    readonly states = new Set<number>(); // THPS4's skater_shoppingcart.qb scripts named by MakeSkaterGoto
    private readonly cart: scriptPort.Source | undefined;
    // (round SRCDEFS) THPS4's skater files' scripts: the content pipeline's career skater layer installs every one by its
    // own name while the career runs (career_tricks.ts skaterLayerScripts) - a ride script's call to one is kept
    private readonly skaterScripts: number[];

    // (round REACH-T4NODES2, D-151: THPS4's own particle textures by their own names - thps4_particle_textures.ts)
    readonly textureRenames: Record<string, string>;
    constructor(sources: readonly scriptPort.Source[], translatable: (label: string) => boolean) {
        this.textureRenames = thps4ParticleTextures.ownTextureRenames(sources);
        this.cart = sources.find((s) => s.label === SHOPPING_CART_FILE);
        this.skaterScripts = sources
            .filter((s) => scriptPort.SKATER_FILES.test(path.basename(s.label)))
            .flatMap((s) => [...s.scripts.keys()]);
        for (const s of sources) {
            if (!translatable(s.label)) continue;
            for (const body of s.scripts.values()) {
                for (const st of scriptPort.statements(body)) {
                    const at = st.findIndex((t) => !scriptPort.EOL.includes(t.t));
                    if (at < 0 || st[at]!.name() !== MAKE_SKATER_GOTO) continue;
                    const target = st[at + 1]?.name();
                    if (target === undefined || target === null || !this.cart?.scripts.has(target)) continue;
                    this.states.add(target);
                    if (target === RIDE_START) this.any = true;
                }
            }
        }
    }

    // THPS4's ride script `name` under the career's name.
    stateName(name: number, text: (n: number) => string): string {
        return RIDE_PREFIX + text(name);
    }

    // The career's MakeSkaterGoto rewrite around `base` (thps4_career's: THUG2's own skater scripts kept): a ride state
    // goes to THPS4's, under its career name, with the statement's own params.
    gotoRewrite(base: Rewrite, text: (n: number) => string): Rewrite {
        return (toks) => {
            const target = toks[1]?.name();
            if (target !== undefined && target !== null && this.states.has(target))
                return [toks[0]!, nameTok(checksum(this.stateName(target, text)), toks[1]!.i), ...toks.slice(2)];
            return base(toks);
        };
    }

    // The career's ride scripts: THPS4's ride file translated for the skater (bytes, under their career names), from the
    // states the career sends the skater to. `names` gets the new names.
    scripts(
        thug2: scriptPort.Thug2,
        names: Map<number, string>,
        keptIn: readonly string[],
    ): {
        scripts: Map<number, Buffer>;
        leftOut: Map<string, number>;
        globals: ReadonlyMap<number, qb.QbValue>; // (the translator's: the globals the ride scripts may name - round BATCH6)
        translator: scriptPort.Translator | null; // (its usedGlobals: THPS4's own copies of THUG2's names - round CAREERGLOBALS)
    } {
        const scripts = new Map<number, Buffer>();
        let leftOut = new Map<string, number>();
        let globals: ReadonlyMap<number, qb.QbValue> = new Map();
        let used: scriptPort.Translator | null = null;
        if (this.cart !== undefined && this.states.size) {
            const text = (n: number): string => names.get(n) ?? this.cart!.names.get(n) ?? `#${n.toString(16)}`;
            // (every script of the file under its career name: they name each other)
            const map = new Map<number, number>();
            for (const s of this.cart.scripts.keys()) {
                const to = this.stateName(s, text);
                map.set(s, checksum(to));
                names.set(checksum(to), to);
            }
            for (const [k, v] of this.cart.names) if (!names.has(k)) names.set(k, v);
            const source = renamed(this.cart, map);
            const translate = (kept: readonly string[]): [scriptPort.Translator, Map<number, Buffer>] => {
                const tr = new scriptPort.Translator([source], thug2, () => true, [], [], names, {
                    scopeGlobals: "thps4", // (round CAREERGLOBALS)
                    platform: THPS4_PLATFORM, // (round PLATFORMTESTS: THPS4 PC's platform answers, D-157)
                    proximInside: true, // (round PROXIMFIRE: THPS4's `if Inside` is the engine's Inside command - its ProximNodes are THUG2's)
                    renames: this.textureRenames, // (round REACH-T4NODES2, D-151)
                    objects: new Map([[checksum("Skater"), [scriptPort.SKATER, true]]]),
                    full: true,
                    // (round LUGE: THPS4's skater states the ride scripts go to - Cart_Bail's ManualBail - are the
                    // career's skater layer's, by name)
                    skaterLayer: true,
                    railTriggers: true, // (round T4GOALS: THPS4 rail nodes' TRIGGER_LAND_ON / _SKATE_ONTO / _SKATE_OFF - core RAIL_TRIGGER_ARRAYS)
                    objectExceptions: true, // (round T4GOALS3: core OBJECT_EXCEPTION_RENAMES)
                    keptIn: kept,
                    // (round SRCDEFS: Cart_Bail's `Rolling` - THPS4's bail state bails.qb Rolling, run as a call - kept)
                    provided: this.skaterScripts,
                    auditPart: "rides",
                });
                const roots = [...this.states].map((s): [number, scriptPort.Context] => [
                    map.get(s)!,
                    scriptPort.SKATER,
                ]);
                return [tr, tr.run(roots)];
            };
            // (round LUGE: the ride file is the skater's own state, as the skater layer's files are: every skater
            // command it runs that THUG2 has is kept - Jump, SetTrickName, Display, BashOff... -, as the content
            // pipeline's career_tricks.ts keeps its trick set's: a first pass finds those the level's rule left out)
            const [first] = translate(keptIn);
            const more = [...first.leftOut.keys()]
                .filter((r) => r.startsWith("left out: "))
                .map((r) => r.slice("left out: ".length))
                .filter(
                    (c) =>
                        thug2.cfuncs.has(checksum(c)) ||
                        thug2.members.has(checksum(c)) ||
                        thug2.scripts.has(checksum(c)),
                );
            const [translator, translated] = translate([...keptIn, ...more]);
            for (const [k, v] of translated) scripts.set(k, v);
            leftOut = translator.leftOut;
            globals = translator.globals;
            used = translator;
        }
        return { scripts, leftOut, globals, translator: used };
    }
}

// The level's own scripts the career translates again for its rides: those sending the skater to a ride state (the
// free-skate level leaves those statements out - Kona's MakeSkater_StartSlalom, London's
// Lon_CopperBikeRace_Startskater), and the level scripts calling them (statement starts), up to the nodes' trigger
// scripts (London's: its restart's TRG_G_TS3_RestartNodeScript).
export function rideLevelScripts(
    levelScripts: ReadonlySet<number>,
    bodies: ReadonlyMap<number, readonly scriptPort.Tok[]>,
    states: ReadonlySet<number>,
): Set<number> {
    const calls = new Map<number, Set<number>>(); // callee -> its level callers
    const out = new Set<number>();
    for (const name of levelScripts) {
        const body = bodies.get(name);
        if (body === undefined) continue;
        body.forEach((t, k) => {
            const lineStart = k === 0 || scriptPort.EOL.includes(body[k - 1]!.t);
            if (!lineStart || t.t !== 0x16) return;
            const target = body[k + 1]?.name();
            if (t.name() === MAKE_SKATER_GOTO && target != null && states.has(target)) out.add(name);
            const callee = t.name()!;
            if (levelScripts.has(callee)) {
                if (!calls.has(callee)) calls.set(callee, new Set());
                calls.get(callee)!.add(name);
            }
        });
    }
    const todo = [...out];
    while (todo.length) {
        for (const caller of calls.get(todo.pop()!) ?? []) {
            if (out.has(caller)) continue;
            out.add(caller);
            todo.push(caller);
        }
    }
    return out;
}

// The scripts of `scripts` THPS4's nodes run as their trigger scripts on the skater (a restart's, a sector's, a rail's):
// the career's roots for them.
export function skaterTriggers(
    array: readonly qb.QbValue[],
    names: ReadonlyMap<number, string>,
    scripts: ReadonlySet<number>,
): Set<number> {
    const out = new Set<number>();
    for (const n of array) {
        if (!(n instanceof Struct) || !["restart", "levelgeometry", "railnode"].includes(nodes.classOf(n, names)))
            continue;
        const trigger = n.get("TriggerScript");
        if (trigger instanceof Name && scripts.has(trigger.value)) out.add(trigger.value);
    }
    return out;
}

// A copy of `source` with its scripts' names (and the names naming them) changed by `map`.
export function renamed(source: scriptPort.Source, map: ReadonlyMap<number, number>): scriptPort.Source {
    const copy = Object.create(scriptPort.Source.prototype) as scriptPort.Source;
    const scripts = new Map<number, scriptPort.Tok[]>();
    for (const [name, body] of source.scripts) {
        scripts.set(
            map.get(name) ?? name,
            body.map((t, k) => {
                const v = t.name();
                return v !== null && map.has(v) && body[k + 1]?.t !== 0x07 ? nameTok(map.get(v)!, t.i) : t;
            }),
        );
    }
    Object.assign(copy, {
        label: source.label,
        names: new Map(source.names),
        scripts,
        globals: new Map(source.globals),
    });
    return copy;
}

// --- the goals' geometry ---------------------------------------------------------------------------------------------

// The prefixes (lower case) of the nodes the career's ride goals create: each `geo_prefix="X"` of a statement naming a
// ride script (`rideScripts`: College's AddGoal_Race3 call, Goal_Start_Script=Sch_Goal_Race3_Start - THPS4's goal_start
// creates X and TRG_X) and each `Create prefix="X"` of a ride script (Kona's race start's G_RACE_GEO1), in the scripts
// the goals script reaches - followed through every name they use (a goal's Goal_Start_Script=).
// Both as {goal: geo_prefix's, created: Create's} - the translator knows the latter as created prefixes already.
export function geoPrefixes(
    root: number,
    bodies: ReadonlyMap<number, readonly scriptPort.Tok[]>,
    rideScripts: ReadonlySet<number>,
): { goal: string[]; created: string[] } {
    const out = new Set<string>();
    const created = new Set<string>();
    const seen = new Set<number>();
    const todo = [root];
    const text = (v: scriptPort.Tok): string => {
        const end = v.p.indexOf(0);
        return v.p
            .subarray(0, end < 0 ? v.p.length : end)
            .toString("latin1")
            .toLowerCase();
    };
    while (todo.length) {
        const name = todo.pop()!;
        if (seen.has(name)) continue;
        seen.add(name);
        const body = bodies.get(name);
        if (body === undefined) continue;
        for (const st of scriptPort.statements(body)) {
            const first = st.find((t) => !scriptPort.EOL.includes(t.t));
            const ride = st.some((t) => t.t === 0x16 && rideScripts.has(t.name()!));
            st.forEach((t, k) => {
                const v = st[k + 2];
                const isString = v !== undefined && (v.t === 0x1b || v.t === 0x1c) && st[k + 1]?.t === 0x07;
                if (isString && ride && t.name() === GEO_PREFIX && text(v)) {
                    out.add(text(v));
                    out.add(`trg_${text(v)}`);
                }
                // (round C4GOALS2: every goal's own - a trigger_prefix's nodes (College's spine transfer checker, a Ghost
                // running Sch_TS_SpineChecker) and the other goals' geo_prefix geometry - made by goal_start as well;
                // their trigger scripts are the career's too. The pro sets (proset_prefix) are the level's own geometry)
                if (isString && !ride && (t.name() === GEO_PREFIX || t.name() === TRIGGER_PREFIX) && text(v)) {
                    out.add(text(v));
                    if (t.name() !== TRIGGER_PREFIX) out.add(`trg_${text(v)}`);
                }
                if (isString && rideScripts.has(name) && first?.name() === CREATE && t.name() === PREFIX_KEY && text(v))
                    created.add(text(v));
                if (t.t === 0x16 && bodies.has(t.name()!)) todo.push(t.name()!);
            });
        }
    }
    return { goal: [...out].sort(), created: [...created].sort() };
}

// The level's scripts the goals' geometry runs: the TriggerScript of each LevelGeometry node of THPS4's array whose name
// starts with a goal prefix, and the level scripts they call (statement starts, `levelScripts` only) - to a fixed point.
export function geometryTriggers(
    array: readonly qb.QbValue[],
    names: ReadonlyMap<number, string>,
    prefixes: readonly string[],
    levelScripts: ReadonlySet<number>,
    bodies: ReadonlyMap<number, readonly scriptPort.Tok[]>,
): Set<number> {
    const out = new Set<number>();
    const todo: number[] = [];
    for (const n of array) {
        if (!(n instanceof Struct) || nodes.classOf(n, names) !== "levelgeometry") continue;
        const name = n.get("Name");
        const trigger = n.get("TriggerScript");
        if (!(name instanceof Name) || !(trigger instanceof Name)) continue;
        const text = (names.get(name.value) ?? "").toLowerCase();
        if (prefixes.some((p) => text.startsWith(p)) && levelScripts.has(trigger.value)) todo.push(trigger.value);
    }
    while (todo.length) {
        const s = todo.pop()!;
        if (out.has(s)) continue;
        out.add(s);
        const body = bodies.get(s) ?? [];
        body.forEach((t, k) => {
            const lineStart = k === 0 || scriptPort.EOL.includes(body[k - 1]!.t);
            if (lineStart && t.t === 0x16 && levelScripts.has(t.name()!) && bodies.has(t.name()!)) todo.push(t.name()!);
        });
    }
    return out;
}

// --- the level's animations ------------------------------------------------------------------------------------------

// The level's .qb text with the ride animations loaded by its load_level_anims (made when there is none): a script of
// the level's that runs the pipeline's load script when it is there.
export function rideAnims(text: string): string {
    const helper = `script ${RIDE_ANIMS} {\n    if ScriptExists ${LOAD_SCRIPT} {\n        ${LOAD_SCRIPT} \n    } \n}\n`;
    const header = /^script load_level_anims \{\n/m;
    if (header.test(text)) return text.replace(header, (h) => `${h}    ${RIDE_ANIMS} \n`) + helper;
    return `${text}script load_level_anims {\n    ${RIDE_ANIMS} \n}\n${helper}`;
}
