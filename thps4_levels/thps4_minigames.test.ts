import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { engineScripts, isMinigameWrapper, memberCalls } from "./thps4_minigames.ts";

const nm = (s: string): Tok => {
    const p = Buffer.alloc(4);
    p.writeUInt32LE(checksum(s));
    return new Tok(0x16, p, 0);
};
const op = (t: number): Tok => new Tok(t, Buffer.alloc(0), 0);
const NL = op(0x01);
const EQ = op(0x07);

test("RunObjectMemberFunction id=x fn params={...} becomes x:fn {...}", () => {
    const body = [
        NL,
        nm("RunObjectMemberFunction"),
        nm("id"),
        EQ,
        nm("Obj1"),
        nm("Obj_Visible"),
        nm("params"),
        EQ,
        op(0x03),
        nm("a"),
        op(0x04),
        NL,
    ];
    assert.equal(memberCalls(body), 1);
    assert.deepEqual(
        body.map((t) => t.t),
        [0x01, 0x16, 0x42, 0x16, 0x03, 0x16, 0x04, 0x01],
    );
    assert.equal(body[1]!.name(), checksum("Obj1"));
    assert.equal(body[3]!.name(), checksum("Obj_Visible"));
});

test("a wrapper naming a structure with the bare flag minigame registers a minigame", () => {
    const params = new Struct([[null, new Name(checksum("minigame"))]]);
    const other = new Struct([[null, new Name(checksum("career_only"))]]);
    const globals = new Map([
        [checksum("Mg_GenericParams"), params],
        [checksum("Goal_GenericParams"), other],
    ]);
    assert.equal(isMinigameWrapper([NL, nm("GoalManager_AddGoal"), nm("Mg_GenericParams"), NL], globals), true);
    assert.equal(isMinigameWrapper([NL, nm("GoalManager_AddGoal"), nm("Goal_GenericParams"), NL], globals), false);
});

test("engineScripts: what THPS4's engine starts by name, as the career names it (round GOALSWEEP)", () => {
    const bodies = new Map([
        [checksum("thps4_minigame_got_cash"), []],
        [checksum("minigame_cash_depleted"), []],
    ]);
    assert.deepEqual(engineScripts("thps4_", bodies), [checksum("thps4_minigame_got_cash")]);
});
