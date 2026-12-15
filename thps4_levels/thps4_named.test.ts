// (round CAREERSHOP3) thps4_scripts.ts namedByThps4: a node THPS4 creates or names - at the start, by a script, by a
// global, by another node - is ported; a node's own Name names nothing.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { namedByThps4 } from "./thps4_scripts.ts";

const key = (s: string) => new Name(checksum(s));
const node = (name: string, ...more: [Name | null, QbValue][]) =>
    new Struct([[key("Name"), key(name)], [key("Class"), key("GameObject")], ...more]);

// A .qb of one script naming `named` (0x16 tokens), its names' table after.
function qbNaming(script: string, named: string[]): Buffer {
    const out: Buffer[] = [];
    const nameTok = (n: string): Buffer => {
        const b = Buffer.alloc(5);
        b[0] = 0x16;
        b.writeUInt32LE(checksum(n), 1);
        return b;
    };
    out.push(Buffer.from([0x23]), nameTok(script), Buffer.from([0x01]));
    for (const n of named) out.push(nameTok(n), Buffer.from([0x01]));
    out.push(Buffer.from([0x24, 0x01]));
    for (const n of [script, ...named]) {
        const b = Buffer.alloc(5);
        b[0] = 0x2b;
        b.writeUInt32LE(checksum(n), 1);
        out.push(b, Buffer.from(`${n}\0`, "latin1"));
    }
    out.push(Buffer.from([0x00]));
    return Buffer.concat(out);
}

test("namedByThps4: created at the start, named by a script or another node; a node's own Name doesn't count", () => {
    const atStart = node("Obj_AtStart", [null, key("CreatedAtStart")]);
    const byScript = node("Obj_ByScript");
    const byNode = node("Obj_ByNode");
    const linker = node("Obj_Linker", [key("trigger_obj_id"), key("Obj_ByNode")]);
    const nowhere = node("Obj_Nowhere");
    const array = [atStart, byScript, byNode, linker, nowhere];
    const names = new Map(
        ["Obj_AtStart", "Obj_ByScript", "Obj_ByNode", "Obj_Linker", "Obj_Nowhere"].map((n) => [checksum(n), n]),
    );
    const sources = [new scriptPort.Source(qbNaming("MG_Play", ["Obj_ByScript"]), "minigame.qb")];
    const named = namedByThps4(sources, array, names);
    for (const [n, want] of [
        [atStart, true],
        [byScript, true],
        [byNode, true],
        [linker, false],
        [nowhere, false],
    ] as const)
        assert.equal(named(n), want, (n.get("Name") as Name).value.toString(16));
});
