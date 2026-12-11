// NOT ORIGINAL - tests of thps4_walkers.ts (round C4PEDS; no game data): which of THPS4's peds its generic ped AI walks,
// and the walker nodes made for them.

import assert from "node:assert/strict";
import { test } from "node:test";
import type * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { addGenericWalkers, walksByGenericAi } from "./thps4_walkers.ts";

const names = new Map<number, string>();
const k = (s: string): Name => {
    names.set(checksum(s), s);
    return new Name(checksum(s));
};
const word = (s: string): [number, Buffer] => [0x16, Buffer.from(Uint32Array.of(k(s).value).buffer)];
// A stand-in for THPS4's level .qb: each script one call with bare flags.
const scripts = (bodies: Record<string, string[]>): qb.QbFile => {
    const map = new Map(Object.entries(bodies).map(([s, line]) => [k(s).value, line]));
    return {
        scripts: map,
        calls: (script: number) => {
            const line = map.get(script);
            return line ? [[checksum(line[0]!), line.map(word)]] : [];
        },
    } as unknown as qb.QbFile;
};
const node = (name: string, cls: string, entries: qb.Entry[] = []): Struct =>
    new Struct([[k("Name"), k(name)], [k("Class"), k(cls)], ...entries]);
const ped = (name: string, trigger: string, links: number[]): Struct =>
    node(name, "Pedestrian", [
        [null, k("CreatedAtStart")],
        [k("profile"), k("random_male_profile")],
        [k("TriggerScript"), k(trigger)],
        [k("Links"), links],
    ]);

const file = scripts({
    WalkScript: ["CPF_PedGeneric", "friendly", "avoid"],
    StandScript: ["CPF_PedGeneric", "avoid", "friendly", "NoMove"],
    OldScript: ["sk3_pedscript", "friendly"],
    OwnScript: ["Sch_BB_Offense_Shooter"],
});

test("walksByGenericAi: THPS4's generic ped AI walks a ped with Links unless NoMove", () => {
    assert.ok(walksByGenericAi(ped("A", "WalkScript", [1]), names, [file]));
    assert.ok(walksByGenericAi(ped("B", "OldScript", [1]), names, [file]));
    assert.ok(!walksByGenericAi(ped("C", "StandScript", [1]), names, [file]));
    assert.ok(!walksByGenericAi(ped("D", "OwnScript", [1]), names, [file]));
    assert.ok(!walksByGenericAi(ped("E", "WalkScript", []), names, [file]));
});

test("addGenericWalkers: THUG2 ped AI walkers on THPS4's path, waypoints peds_cars made shared", () => {
    const array: qb.QbValue[] = [
        ped("Walker", "WalkScript", [1]),
        node("W1", "Waypoint", [[k("Links"), [2]]]),
        node("W2", "Waypoint", [[k("Links"), [1]]]),
        ped("Stander", "StandScript", [1]),
    ];
    // (peds_cars made W1 already, at its index 0)
    const moving = [node("W1", "Waypoint")];
    const scriptsOut = new Map<string, string>();
    const [out, added] = addGenericWalkers(moving, scriptsOut, array, names, [file], () => true);
    assert.equal(added, 1);
    assert.equal(out.length, 3); // W1 (shared), W2, the walker
    assert.equal(out[0], moving[0]);
    const walker = out[2]!;
    assert.deepEqual(walker.get("Name"), k("Walker"));
    assert.deepEqual(walker.get("Links"), [0]);
    assert.deepEqual(out[1]!.get("Links"), [0]);
    assert.equal(scriptsOut.get("WalkerScript"), "Ped_InitAI");
});
