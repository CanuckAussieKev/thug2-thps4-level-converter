// NOT ORIGINAL - THPS4's RunScriptOnObject as THUG2 runs it (round C4PEDANIM).
//
// THPS4's RunScriptOnObject id=<object> <script> params={...} spawns the script on the object - a script of its own
// beside the object's, its id handed back as UniqueID (Skate4.exe 0x00510350: the spawn 0x004137E0, the object set at
// the new script's +0x3DC). THUG2's runs the script as an interrupt of the object's own script (0x00449A10,
// Entity::run_sub_script), so an exception the object's own script takes - a goal pro's ObjectInRadius, set by
// goal_set_trigger_exceptions when the skater comes within 16 feet - ends it there, and THPS4's goal scripts keep their
// pros' looping animation scripts that way: College's Your Buddy (trigger_wait_script Sch_TrashedWaiting: Ped_Bin_InBin
// / InBin2 in turn) froze on his last frame as the skater came to talk; goal_pro_stop_anim_scripts'
// TerminateObjectsScripts, which ends scripts spawned on the object, never reached them. THUG2's own goal_utilities
// spawns them (`<trigger_obj_id>:Obj_SpawnScript <trigger_wait_script> params=...`) - so does the port.
//
// Except a script that sets an exception or event handler (Obj_SetException...): THUG2 keeps those on the script that
// sets them (SetException / SetEventHandler: the calling script's), where THPS4 kept them on the object - run as an
// interrupt of the object's own script they are the object's, as THPS4 meant (goal_set_trigger_exceptions, the letters'
// InitLetter). A script named by a parameter (`<trigger_wait_script>`) is spawned when every script passed under that
// name is known and sets none; otherwise it stays as THUG2 runs it.

import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import type * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { EOL, Tok } from "thug2-level-converter-core/level_port/script_port.ts";

export const RUN_ON_OBJECT = checksum("RunScriptOnObject");
const OBJ_SPAWN_SCRIPT = checksum("Obj_SpawnScript");
const ID = checksum("id");
// The commands that put an exception or event handler on the script running them (THUG2's events.qb Obj_SetException
// -> SetException, the event handler table of the calling script).
const HANDLERS: ReadonlySet<number> = new Set(
    [
        "Obj_SetException",
        "Obj_ClearException",
        "Obj_ClearExceptions",
        "SetException",
        "SetExceptionHandler",
        "ClearException",
        "ClearExceptions",
        "SetEventHandler",
        "ClearEventHandler",
        "ClearEventHandlerGroup",
        "Obj_SetEventHandler",
    ].map(checksum),
);

const nameTok = (value: number, i: number): Tok => new Tok(0x16, Buffer.from(Uint32Array.of(value).buffer), i);

// The scripts of `bodies` that set a handler (HANDLERS), themselves or through any script of `bodies` they name.
export function handlerScripts(bodies: ReadonlyMap<number, readonly Tok[]>): Set<number> {
    const named = new Map<number, Set<number>>();
    const out = new Set<number>();
    for (const [script, body] of bodies) {
        const names = new Set<number>();
        for (const t of body) if (t.t === 0x16) names.add(t.name()!);
        named.set(script, names);
        if ([...names].some((n) => HANDLERS.has(n))) out.add(script);
    }
    for (let grew = true; grew; ) {
        grew = false;
        for (const [script, names] of named) {
            if (out.has(script)) continue;
            if ([...names].some((n) => out.has(n))) {
                out.add(script);
                grew = true;
            }
        }
    }
    return out;
}

// Every `<name> = <value>` pair of `bodies` (a call's argument, a structure's entry, a local's assignment): name -> values.
export function passedNames(bodies: Iterable<readonly Tok[]>): Map<number, Set<number>> {
    const out = new Map<number, Set<number>>();
    for (const body of bodies) {
        body.forEach((t, k) => {
            const v = body[k + 2];
            if (t.t !== 0x16 || body[k + 1]?.t !== 0x07 || v?.t !== 0x16) return;
            if (!out.has(t.name()!)) out.set(t.name()!, new Set());
            out.get(t.name()!)!.add(v.name()!);
        });
    }
    return out;
}

// The statement's tokens as `<object>:Obj_SpawnScript <script> ...` (see the top) - or null to keep it: a script that
// sets a handler, or one not known. `toks`: a `RunScriptOnObject ...` statement, no line end.
function spawned(toks: readonly Tok[], spawns: (script: number, param: boolean) => boolean): Tok[] | null {
    // the id's tokens (`id = Name` or `id = <param>`) and the script (the first name - or <param> - not part of an
    // `x = y`), at the statement's top level
    let idAt = -1;
    let idLength = 0;
    let script: [number, boolean] | null = null;
    let depth = 0;
    for (let k = 1; k < toks.length; k++) {
        const t = toks[k]!;
        if (t.t === 0x03 || t.t === 0x05) depth++;
        else if (t.t === 0x04 || t.t === 0x06) depth--;
        if (depth !== 0) continue;
        if (t.t === 0x16 && t.name() === ID && toks[k + 1]?.t === 0x07 && idAt < 0) {
            const v = toks[k + 2];
            if (v?.t === 0x16) [idAt, idLength] = [k, 3];
            else if (v?.t === 0x2d && toks[k + 3]?.t === 0x16) [idAt, idLength] = [k, 4];
            else return null;
            k += idLength - 1;
            continue;
        }
        if (script !== null) continue;
        if (t.t === 0x2d && toks[k + 1]?.t === 0x16) {
            if (toks[k + 2]?.t !== 0x07 && toks[k - 1]?.t !== 0x07) script = [toks[k + 1]!.name()!, true];
            k++;
        } else if (t.t === 0x16 && toks[k + 1]?.t !== 0x07 && toks[k - 1]?.t !== 0x07) {
            script = [t.name()!, false];
        }
    }
    if (idAt < 0 || script === null || !spawns(...script)) return null;
    const i = toks[0]!.i;
    const object = toks.slice(idAt + 2, idAt + idLength).map((t) => new Tok(t.t, t.p, i));
    const rest = [...toks.slice(1, idAt), ...toks.slice(idAt + idLength)];
    return [...object, new Tok(0x42, Buffer.alloc(0), i), nameTok(OBJ_SPAWN_SCRIPT, i), ...rest];
}

// Every `RunScriptOnObject` statement of `sources`' scripts made `<object>:Obj_SpawnScript` (see the top), in place -
// before anything reads them (who runs a script - thps4_career.ts scriptRunners - follows the Obj_SpawnScript).
// Returns how many statements were and weren't.
export function spawnOnObjects(sources: readonly scriptPort.Source[]): { spawned: number; kept: number } {
    const bodies = new Map<number, readonly Tok[]>();
    for (const s of sources) for (const [k, v] of s.scripts) bodies.set(k, v);
    const setters = handlerScripts(bodies);
    const passed = passedNames(bodies.values());
    const spawns = (script: number, param: boolean): boolean => {
        if (!param) return bodies.has(script) && !setters.has(script);
        const values = passed.get(script);
        return values !== undefined && values.size > 0 && [...values].every((v) => bodies.has(v) && !setters.has(v));
    };
    const out = { spawned: 0, kept: 0 };
    for (const s of sources) {
        for (const [name, body] of s.scripts) {
            let changed = false;
            const made: Tok[] = [];
            for (let k = 0; k < body.length; ) {
                const lineStart = k === 0 || EOL.includes(body[k - 1]!.t);
                if (!lineStart || body[k]!.t !== 0x16 || body[k]!.name() !== RUN_ON_OBJECT) {
                    made.push(body[k]!);
                    k++;
                    continue;
                }
                let end = k;
                while (end < body.length && !EOL.includes(body[end]!.t)) end++;
                const statement = body.slice(k, end);
                const rewritten = spawned(statement, spawns);
                if (rewritten === null) out.kept++;
                else {
                    out.spawned++;
                    changed = true;
                }
                made.push(...(rewritten ?? statement));
                k = end;
            }
            if (changed) s.scripts.set(name, made);
        }
    }
    return out;
}
