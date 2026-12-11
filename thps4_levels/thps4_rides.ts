// NOT ORIGINAL - THPS4's luge, slalom and shopping-cart rides in the ported career (round C4LUGE): College's "Race the
// Inline Skater" luge run, London's copper race, Kona's slalom, Alcatraz's cart race.
//
// THPS4 put the skater on a ride with `MakeSkaterGoto ShoppingCart_Start params={racemode=<luge | slalom |
// shoppingcart> ...}` - scripts\skater_shoppingcart.qb, a skater state of its own. THUG2 has the same rides as its
// vehicle machinery (scripts\game\skater\skater_vehicle.qb: Vehicle_Start with luge_params / slalom_params /
// shoppingcart_params - THPS4's defaults, the same animation names), so:
//   - `MakeSkaterGoto ShoppingCart_Start params={racemode=X <overrides>}` -> `Vehicle_Start params={X_params
//     <overrides>}` (THPS4's own overrides - College's startspeed=20 turn_friction=0 - win over the defaults: a
//     structure's last value of a name wins, script/param_struct get_hunt; racemode is X_params' own, THPS4's bare
//     CarMode no script reads). The animations are THPS4's, retargeted to THUG2's skater by the content pipeline
//     (thps4_skater/convert.ts, loaded by animload_thps4_skater_vehicles): the level's load_level_anims runs it
//     (rideAnims) - as THPS4's levels load animload_skater_luge through their race checker's Extra_Anims;
//   - THPS4's other ride states a goal sends the skater to (College's outro: LugeBrake, the luge's full stop) are
//     THPS4's own scripts of skater_shoppingcart.qb, translated for the skater under thps4_<name> (rideScripts);
//   - THPS4's SkaterInit ended a ride (the ride's state lived in the skater's script and flags); THUG2's ride is a
//     vehicle flag SkaterInit leaves on (its skater_vehicle kill_all_vehicles turns it off), and THUG2's goals refuse
//     to start on a vehicle - so in a career with a ride, `MakeSkaterGoto SkaterInit` goes through thps4_end_ride
//     (kill_all_vehicles, then SkaterInit): a goal's deactivate, a retry's goal_start.
// The races' gates are THPS4's goal geometry (`geo_prefix`: goal_utilities' goal_start runs `create prefix=<geo_prefix>`
// and `create prefix=TRG_<geo_prefix>`): College's checkpoint sectors G_RACE3_CHECKPOINT_01..15 (LevelGeometry with
// TriggerScripts - sch_race_checkpoint: the flag, GoalManager_NextRaceWaypoint, "Missed a Checkpoint" and the loss),
// its cones G_RACE3_CHECK_CONE*, its bail checker TRG_G_RACE3_Checker. geoPrefixes() gives the career those prefixes'
// nodes; geometryTriggers() the level's trigger scripts of its goal geometry, which the career translates again
// (their goal statements kept - the free-skate level leaves them out) and defines after the level's (a later
// definition replaces: the engine's script load).

import * as nodes from "thug2-level-converter-core/level_port/nodes.ts";
import type * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

export type Rewrite = (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null;

export const SHOPPING_CART_FILE = "skater_shoppingcart.qb"; // (THPS4's scripts folder)
export const RIDE_START = checksum("ShoppingCart_Start");
export const VEHICLE_START = "Vehicle_Start";
// THPS4's racemode -> THUG2's vehicle parameters (skater_vehicle.qb)
export const RIDE_PARAMS: Readonly<Record<string, string>> = {
    luge: "luge_params",
    slalom: "slalom_params",
    shoppingcart: "shoppingcart_params",
};
export const END_RIDE = "thps4_end_ride";
export const SKATER_INIT = checksum("SkaterInit");
export const RIDE_PREFIX = "thps4_";
// the pipeline's load script of the retargeted animations (thug2-content-pipeline thps4_skater/convert.ts LOAD_SCRIPT)
export const LOAD_SCRIPT = "animload_thps4_skater_vehicles";
export const RIDE_ANIMS = "thps4_ride_anims";
// the skater commands THPS4's ride states keep (left out of the level's scripts: there a level script's PlayAnim names
// THPS4's skater animations THUG2 hasn't; the ride's are the retargeted ones)
export const RIDE_KEPT_IN = ["PlayAnim", "SetRollingFriction"];

const MAKE_SKATER_GOTO = checksum("MakeSkaterGoto");
const PARAMS = checksum("params");
const RACEMODE = checksum("racemode");
const CAR_MODE = checksum("CarMode");
const GEO_PREFIX = checksum("geo_prefix");
const TRIGGER_PREFIX = checksum("trigger_prefix");
const CREATE = checksum("Create");
const PREFIX_KEY = checksum("prefix");
const NAME_KEY = checksum("name");

const nameTok = (value: number, i: number): scriptPort.Tok => scriptPort.nameTok(value, i);
const tok = (t: number, i: number): scriptPort.Tok => new scriptPort.Tok(t, Buffer.alloc(0), i);

// The `params={...}` structure's tokens of a statement (inside the braces), or null.
function paramsStruct(toks: readonly scriptPort.Tok[]): [number, number] | null {
    for (let k = 0; k + 2 < toks.length; k++) {
        if (toks[k]!.name() !== PARAMS || toks[k + 1]!.t !== 0x07 || toks[k + 2]!.t !== 0x03) continue;
        let depth = 0;
        for (let j = k + 2; j < toks.length; j++) {
            const t = toks[j]!.t;
            if (t === 0x03 || t === 0x05) depth++;
            else if (t === 0x04 || t === 0x06) depth--;
            if (depth === 0) return [k + 3, j];
        }
        return null;
    }
    return null;
}

// `MakeSkaterGoto ShoppingCart_Start params={racemode=X ...}` as THUG2's `Vehicle_Start params={X_params ...}`; null
// when the statement isn't a ride start of a known racemode. `text` names a checksum (for the racemode's value).
export function rideStart(toks: readonly scriptPort.Tok[], text: (n: number) => string): scriptPort.Tok[] | null {
    if (toks[0]?.name() !== MAKE_SKATER_GOTO || toks[1]?.name() !== RIDE_START) return null;
    const span = paramsStruct(toks);
    if (span === null) return null;
    const [from, to] = span;
    const inner = toks.slice(from, to);
    let mode: string | null = null;
    const kept: scriptPort.Tok[] = [];
    for (let k = 0; k < inner.length; k++) {
        const t = inner[k]!;
        if (t.name() === RACEMODE && inner[k + 1]?.t === 0x07 && inner[k + 2]?.t === 0x16) {
            mode = text(inner[k + 2]!.name()!).toLowerCase();
            k += 2;
            continue;
        }
        if (t.name() === CAR_MODE && inner[k + 1]?.t !== 0x07) continue;
        kept.push(t);
    }
    const params = mode === null ? undefined : RIDE_PARAMS[mode];
    if (params === undefined) return null;
    const i = toks[0]!.i;
    let end = toks.length;
    while (end > 0 && scriptPort.EOL.includes(toks[end - 1]!.t)) end--;
    return [
        nameTok(checksum(VEHICLE_START), i),
        nameTok(PARAMS, i),
        tok(0x07, i),
        tok(0x03, i),
        nameTok(checksum(params), i),
        ...kept,
        tok(0x04, i),
        ...toks.slice(to + 1, end).filter((t) => t.t === 0x09),
        ...toks.slice(end),
    ];
}

// What the career's sources ask of the rides: whether a translatable script starts one, and THPS4's other ride states
// they send the skater to (LugeBrake).
export class Rides {
    any = false;
    readonly states = new Set<number>(); // THPS4's skater_shoppingcart.qb scripts named by MakeSkaterGoto
    private readonly cart: scriptPort.Source | undefined;

    constructor(sources: readonly scriptPort.Source[], translatable: (label: string) => boolean) {
        this.cart = sources.find((s) => s.label === SHOPPING_CART_FILE);
        for (const s of sources) {
            if (!translatable(s.label)) continue;
            for (const body of s.scripts.values()) {
                for (const st of scriptPort.statements(body)) {
                    const at = st.findIndex((t) => !scriptPort.EOL.includes(t.t));
                    if (at < 0 || st[at]!.name() !== MAKE_SKATER_GOTO) continue;
                    const target = st[at + 1]?.name();
                    if (target === RIDE_START) this.any = true;
                    else if (target !== undefined && target !== null && this.cart?.scripts.has(target))
                        this.states.add(target);
                }
            }
        }
    }

    // THPS4's ride state `name` under the career's name.
    stateName(name: number, text: (n: number) => string): string {
        return RIDE_PREFIX + text(name);
    }

    // The career's MakeSkaterGoto rewrite around `base` (thps4_career's: THUG2's own skater scripts kept).
    gotoRewrite(base: Rewrite, text: (n: number) => string): Rewrite {
        return (toks) => {
            const start = rideStart(toks, text);
            if (start !== null) return start;
            const target = toks[1]?.name();
            if (target !== undefined && target !== null && this.states.has(target))
                return [toks[0]!, nameTok(checksum(this.stateName(target, text)), toks[1]!.i), ...toks.slice(2)];
            const plain = toks.slice(2).every((t) => scriptPort.EOL.includes(t.t));
            if (this.any && target === SKATER_INIT && plain)
                return [toks[0]!, nameTok(checksum(END_RIDE), toks[1]!.i), ...toks.slice(2)];
            return base(toks);
        };
    }

    // The career's ride scripts: thps4_end_ride (NeverScript), and THPS4's ride states translated for the skater
    // (bytes, under their career names). `names` gets the new names.
    scripts(
        thug2: scriptPort.Thug2,
        names: Map<number, string>,
        keptIn: readonly string[],
    ): { ns: string; scripts: Map<number, Buffer>; leftOut: Map<string, number> } {
        let ns = "";
        if (this.any) {
            for (const n of [END_RIDE, VEHICLE_START, ...Object.values(RIDE_PARAMS)]) names.set(checksum(n), n);
            ns += `script ${END_RIDE} {\n    kill_all_vehicles \n    goto SkaterInit \n}\n`;
        }
        const scripts = new Map<number, Buffer>();
        let leftOut = new Map<string, number>();
        if (this.cart !== undefined && this.states.size) {
            const text = (n: number): string => names.get(n) ?? this.cart!.names.get(n) ?? `#${n.toString(16)}`;
            const map = new Map<number, number>();
            for (const s of this.states) {
                const to = this.stateName(s, text);
                map.set(s, checksum(to));
                names.set(checksum(to), to);
            }
            for (const [k, v] of this.cart.names) if (!names.has(k)) names.set(k, v);
            const source = renamed(this.cart, map);
            const translator = new scriptPort.Translator([source], thug2, () => true, [], [], names, {
                objects: new Map([[checksum("Skater"), [scriptPort.SKATER, true]]]),
                full: true,
                keptIn,
            });
            for (const [k, v] of translator.run([...map.values()].map((n) => [n, scriptPort.SKATER] as const)))
                scripts.set(k, v);
            leftOut = translator.leftOut;
        }
        return { ns, scripts, leftOut };
    }
}

// The level's own scripts the career translates again for its rides: those starting a ride or sending the skater to a
// ride state (the free-skate level leaves those statements out - Kona's MakeSkater_StartSlalom, London's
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
            if (t.name() === MAKE_SKATER_GOTO && (target === RIDE_START || (target != null && states.has(target))))
                out.add(name);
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
function renamed(source: scriptPort.Source, map: ReadonlyMap<number, number>): scriptPort.Source {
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
): { goal: string[]; created: string[]; createdNames: Set<number> } {
    const out = new Set<string>();
    const created = new Set<string>();
    const createdNames = new Set<number>();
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
                // (and `Create name=X` of a ride script: Kona's race's bail checker TRG_G_Race_BailCheck)
                const named = st[k + 2];
                if (
                    rideScripts.has(name) &&
                    first?.name() === CREATE &&
                    t.name() === NAME_KEY &&
                    st[k + 1]?.t === 0x07 &&
                    named?.t === 0x16
                )
                    createdNames.add(named.name()!);
                if (t.t === 0x16 && bodies.has(t.name()!)) todo.push(t.name()!);
            });
        }
    }
    return { goal: [...out].sort(), created: [...created].sort(), createdNames };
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

// The GameObjects the ride goals create (by a prefix, or by name: `createdNames`) whose trigger scripts THPS4 ran on
// them: node -> script.
export function geometryObjects(
    array: readonly qb.QbValue[],
    names: ReadonlyMap<number, string>,
    prefixes: readonly string[],
    bodies: ReadonlyMap<number, readonly scriptPort.Tok[]>,
    createdNames: ReadonlySet<number> = new Set(),
): Map<number, number> {
    const out = new Map<number, number>();
    for (const n of array) {
        if (!(n instanceof Struct) || nodes.classOf(n, names) !== "gameobject") continue;
        const name = n.get("Name");
        const trigger = n.get("TriggerScript");
        if (!(name instanceof Name) || !(trigger instanceof Name) || !bodies.has(trigger.value)) continue;
        const text = (names.get(name.value) ?? "").toLowerCase();
        if (createdNames.has(name.value) || prefixes.some((p) => text.startsWith(p)))
            out.set(name.value, trigger.value);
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
