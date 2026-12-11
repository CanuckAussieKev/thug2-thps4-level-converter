// NOT ORIGINAL - tests of round C4RACE's race waypoints (no game data).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { waypointIdsInTokens, waypointIdsInValue } from "./thps4_races.ts";

const nm = (s: string) => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), 0);
const op = (t: number) => new Tok(t, Buffer.alloc(0), 0);

test("race_waypoints ids in a script's tokens, and not other ids", () => {
    const toks = [
        nm("id"),
        op(0x07),
        nm("Other"),
        nm("race_waypoints"),
        op(0x07),
        op(0x05),
        op(0x03),
        nm("id"),
        op(0x07),
        nm("Nav01"),
        nm("scr"),
        op(0x07),
        nm("msg1"),
        op(0x04),
        op(0x03),
        nm("id"),
        op(0x07),
        nm("Nav02"),
        op(0x04),
        op(0x06),
        nm("id"),
        op(0x07),
        nm("After"),
    ];
    const out = new Set<number>();
    waypointIdsInTokens(toks, out);
    assert.deepEqual([...out].sort(), [checksum("Nav01"), checksum("Nav02")].sort());
});

test("race_waypoints ids in a goal's generic parameters", () => {
    const wp = (id: string) => new Struct([[new Name(checksum("id")), new Name(checksum(id))]]);
    const value = new Struct([[new Name(checksum("race_waypoints")), [wp("A"), wp("B")]]]);
    const out = new Set<number>();
    waypointIdsInValue(value, out);
    assert.deepEqual([...out].sort(), [checksum("A"), checksum("B")].sort());
});
