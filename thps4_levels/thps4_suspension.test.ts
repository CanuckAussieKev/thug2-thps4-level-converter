// (round TWINTH19) THPS4's own suspension kept on a converted moving object (sourceSuspension).
import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { SOURCE_SUSPENSION, sourceSuspension } from "./thps4_scripts.ts";

const names = new Map<number, string>();
const name = (text: string): Name => {
    names.set(checksum(text), text);
    return new Name(checksum(text));
};

test("sourceSuspension: a ped's Class, SuspendDistance, lod_dist1 and NeverSuspend as THPS4 had them", () => {
    const node = new Struct([
        [name("Class"), name("Pedestrian")],
        [name("SuspendDistance"), 250],
        [name("lod_dist1"), 80],
        [null, name("NeverSuspend")],
    ]);
    const [entry] = sourceSuspension(node, names);
    assert.ok(entry !== undefined);
    assert.equal(entry[0]?.value, checksum(SOURCE_SUSPENSION));
    const kept = entry[1] as Struct;
    assert.equal((kept.get("Class") as Name).value, checksum("Pedestrian"));
    assert.equal(kept.get("SuspendDistance"), 250);
    assert.equal(kept.get("lod_dist1"), 80);
    assert.ok(kept.hasFlag("NeverSuspend"));
});

test("sourceSuspension: an object without THPS4's keys keeps only its class", () => {
    const node = new Struct([[name("Class"), name("GameObject")]]);
    const kept = sourceSuspension(node, names)[0]![1] as Struct;
    assert.equal(kept.entries.length, 1);
});

test("sourceSuspension: none for a node that isn't a moving object", () => {
    assert.deepEqual(sourceSuspension(new Struct([[name("Class"), name("RailNode")]]), names), []);
});
