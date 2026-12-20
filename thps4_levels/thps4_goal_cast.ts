// (round GOALFLOW) Each goal's cast: the level's objects a goal's own scripts create, command or name - SF's sea lions
// and the shark, the Zoo's gorilla, Hawaii's mob guy, London's Stompy -, given to the goal as `goal_cast=[...]`.
//
// The engine lets only the people in the running goal's cast start a stream while a goal runs (src/game/skate/
// ported_career.cpp ambient_stream_allowed): THPS4's level scripts play their people's and animals' lines without
// regard to the goals, and in a goal the level's chatter talked over it; but the goal's own characters speak as part of
// it. The cast is what the goal's registration names: each goal wrapper call in the level's goals script (a goal file's
// thps4_AddGoal_*), its parameters' names - the goal's scripts (goal_intro_script, goal_deactivate_script...), its
// objects (Counter_Objects, trigger_obj_id) and globals - and, to a fixed point, the names of the scripts and globals
// those name, with the nodes a `...prefix` string names (Create / Kill prefix=, Geo_Prefix: THPS4 makes a goal's
// geometry and people by name prefix). Kept: the names of the level's object nodes (the classes that play streams - a
// level object, game object, vehicle or ped). The goal wrappers and the goals script itself aren't followed (they
// name every goal).
// (round LIONS2) A node in the cast brings its own TriggerScript into the walk: the objects that script creates or
// names are the goal's too. Zoo's Skitch the Elephant names its three turd droppers (TRG_Elephant_Turd_Dummy*), whose
// trigger scripts make the turds (Zoo_Elephant_Turd_Creator_Wait turd=Elephant_Turd01) - the turds' ElephantPoo
// streams were refused while the goal ran.
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

export const GOAL_CAST = "goal_cast";
export const OBJECT_CLASSES: ReadonlySet<string> = new Set(["levelobject", "gameobject", "vehicle", "pedestrian"]);
const PREFIX_KEY = /prefix$/i;

export interface CastInput {
    root: number; // the level's goals script
    bodies: ReadonlyMap<number, scriptPort.Tok[]>; // the scripts the career may bring (they are edited)
    globals: ReadonlyMap<number, QbValue>;
    wrappers: ReadonlySet<number>; // the goal wrappers
    objectNodes: ReadonlyMap<number, string>; // the level's object nodes: name -> its text
    nodeScripts?: ReadonlyMap<number, number>; // a node's TriggerScript (round LIONS2): node -> script
}

// The names a script body, a call's arguments or a global value name, and the `...prefix` strings in them.
interface Named {
    names: number[];
    prefixes: string[];
}
function prefixKeyed(toks: readonly scriptPort.Tok[], names: (n: number) => string): Named {
    // (the strings whose key is a ...prefix: only those name nodes)
    const out: Named = { names: [], prefixes: [] };
    toks.forEach((t, k) => {
        if (t.t === 0x16) out.names.push(t.name()!);
        const key = toks[k - 2];
        if (t.t === 0x1b && toks[k - 1]?.t === 0x07 && key?.t === 0x16 && PREFIX_KEY.test(names(key.name()!)))
            out.prefixes.push(stringOf(t));
    });
    return out;
}
function valueNamed(value: QbValue, names: (n: number) => string, out: Named, key = ""): void {
    if (value instanceof Name) out.names.push(value.value);
    else if (typeof value === "string" && PREFIX_KEY.test(key)) out.prefixes.push(value);
    else if (Array.isArray(value)) for (const v of value) valueNamed(v, names, out, key);
    else if (value instanceof Struct)
        for (const [k, v] of value.entries) {
            const keyText = k instanceof Name ? names(k.value) : "";
            if (k instanceof Name) out.names.push(k.value);
            valueNamed(v, names, out, keyText);
        }
}
function stringOf(t: scriptPort.Tok): string {
    const text = t.p.toString("latin1");
    return text.endsWith("\0") ? text.slice(0, -1) : text;
}

// The call's argument tokens: from `from` to its line's end (a structure's lines are inside it); the index of that end.
export function callEnd(toks: readonly scriptPort.Tok[], from: number): number {
    let depth = 0;
    for (let k = from; k < toks.length; k++) {
        const t = toks[k]!.t;
        if (scriptPort.EOL.includes(t) && depth === 0) return k;
        if (t === 0x03 || t === 0x05) depth += 1;
        else if (t === 0x04 || t === 0x06) depth -= 1;
    }
    return toks.length;
}

// Each wrapper call's cast (the call's statement start -> the cast's node names, sorted by text), in the scripts the
// goals script reaches (not through the wrappers).
export function goalCasts(input: CastInput, names: (n: number) => string): Map<scriptPort.Tok, number[]> {
    const casts = new Map<scriptPort.Tok, number[]>();
    const byPrefix = (prefix: string): number[] => {
        const lower = prefix.toLowerCase();
        if (lower.length === 0) return [];
        return [...input.objectNodes].filter(([, text]) => text.toLowerCase().startsWith(lower)).map(([n]) => n);
    };
    const castOf = (start: Named): number[] => {
        const cast = new Set<number>();
        const seen = new Set<number>([input.root, ...input.wrappers]);
        const todo: Named[] = [start];
        while (todo.length) {
            const named = todo.pop()!;
            const join = (n: number): void => {
                if (cast.has(n)) return;
                cast.add(n);
                const script = input.nodeScripts?.get(n);
                if (script !== undefined) todo.push({ names: [script], prefixes: [] });
            };
            for (const prefix of named.prefixes) for (const n of byPrefix(prefix)) join(n);
            for (const n of named.names) {
                if (input.objectNodes.has(n)) join(n);
                if (seen.has(n)) continue;
                seen.add(n);
                const body = input.bodies.get(n);
                if (body !== undefined) todo.push(prefixKeyed(body, names));
                const value = input.globals.get(n);
                if (value !== undefined) {
                    const out: Named = { names: [], prefixes: [] };
                    valueNamed(value, names, out);
                    todo.push(out);
                }
            }
        }
        return [...cast].sort((a, b) => input.objectNodes.get(a)!.localeCompare(input.objectNodes.get(b)!));
    };
    const walked = new Set<number>();
    const walk = (script: number): void => {
        if (walked.has(script)) return;
        walked.add(script);
        const body = input.bodies.get(script);
        if (body === undefined) return;
        for (let k = 0; k < body.length; k++) {
            const n = body[k]!.name();
            if (n === null) continue;
            if (!input.wrappers.has(n)) {
                walk(n);
                continue;
            }
            const end = callEnd(body, k + 1);
            casts.set(body[k]!, castOf(prefixKeyed(body.slice(k + 1, end), names)));
        }
    };
    walk(input.root);
    return casts;
}

// Each wrapper call given its cast: `{ goal_cast=[...] }` added at its line's end (inside a structure: the call's bare
// flags - goalWrapperCallFlags - stay its own). A call with an empty cast is left as it was. Returns the calls changed
// and the names given.
export function addGoalCasts(input: CastInput, names: Map<number, string>): { goals: number; names: number } {
    const text = (n: number): string => names.get(n) ?? "";
    const casts = goalCasts(input, text);
    let goals = 0;
    let given = 0;
    for (const body of input.bodies.values()) {
        for (let k = 0; k < body.length; k++) {
            const cast = casts.get(body[k]!);
            if (cast === undefined || cast.length === 0) continue;
            const i = body[k]!.i;
            const end = callEnd(body, k + 1);
            const tok = (t: number): scriptPort.Tok => new scriptPort.Tok(t, Buffer.alloc(0), i);
            body.splice(
                end,
                0,
                tok(0x03),
                scriptPort.nameTok(checksum(GOAL_CAST), i),
                tok(0x07),
                tok(0x05),
                ...cast.map((n) => scriptPort.nameTok(n, i)),
                tok(0x06),
                tok(0x04),
            );
            casts.delete(body[k]!);
            goals += 1;
            given += cast.length;
        }
    }
    if (goals) names.set(checksum(GOAL_CAST), GOAL_CAST);
    return { goals, names: given };
}
