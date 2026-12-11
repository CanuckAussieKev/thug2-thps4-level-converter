// The nodes THPS4's race goals run through (round C4RACE): a goal's `race_waypoints=[{id=<node> scr=<script> flag=<got_n>
// time=<seconds>} ...]` - goal_race_next_waypoint hands the next one's `id` an exception (Obj_SetException ... the skater
// within a radius), which the node must be an object to take. THPS4's nodes are Waypoints (CreatedAtStart); THUG2 keeps a
// Waypoint as a point of a path, not an object (RunScriptOnObject finds none: the race never saw a waypoint reached). They
// are made Ghost GameObjects, as THUG2 makes the goals' other script objects.

import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import type * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

const RACE_WAYPOINTS = checksum("race_waypoints");
const ID = checksum("id");

// The ids a script's tokens name in race_waypoints arrays.
export function waypointIdsInTokens(toks: readonly scriptPort.Tok[], out: Set<number>): void {
    for (let k = 0; k + 2 < toks.length; k++) {
        if (toks[k]!.t !== 0x16 || toks[k]!.name() !== RACE_WAYPOINTS || toks[k + 1]!.t !== 0x07) continue;
        let depth = 0;
        for (let j = k + 2; j < toks.length; j++) {
            const t = toks[j]!.t;
            if (t === 0x03 || t === 0x05) depth += 1;
            else if (t === 0x04 || t === 0x06) {
                depth -= 1;
                if (depth <= 0) break;
            } else if (t === 0x16 && toks[j]!.name() === ID && toks[j + 1]?.t === 0x07 && toks[j + 2]?.t === 0x16) {
                out.add(toks[j + 2]!.name()!);
            }
        }
    }
}

// The ids in a global's race_waypoints (a goal's generic parameters).
export function waypointIdsInValue(value: QbValue, out: Set<number>): void {
    if (Array.isArray(value)) {
        for (const v of value) waypointIdsInValue(v, out);
    } else if (value instanceof Struct) {
        for (const [k, v] of value.entries) {
            if (k !== null && k.value === RACE_WAYPOINTS && Array.isArray(v)) {
                for (const w of v) {
                    const id = w instanceof Struct ? w.get("id") : undefined;
                    if (id instanceof Name) out.add(id.value);
                }
            } else waypointIdsInValue(v, out);
        }
    }
}

// Every race waypoint node the sources' goals name.
export function raceWaypointIds(sources: readonly scriptPort.Source[]): Set<number> {
    const out = new Set<number>();
    for (const s of sources) {
        for (const body of s.scripts.values()) waypointIdsInTokens(body, out);
        for (const value of s.globals.values()) waypointIdsInValue(value, out);
    }
    return out;
}
