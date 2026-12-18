// NOT ORIGINAL - tests of the career's statement audit (goal_audit.ts), with made-up scripts (no game data).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { liveScripts, lostNames } from "./goal_audit.ts";

const WORDS = ["Bus", "Obj_SetFlag", "Got_1", "thps4_Count", "Count", "Obj_SetException", "Obj_SetObjectException"];
const NAMES = new Map(WORDS.map((w) => [checksum(w), w]));
const text = (n: number): string => NAMES.get(n) ?? "?";
const body = (...words: string[]): Tok[] => words.map((w) => nameTok(checksum(w), 0));

test("lostNames: a name used fewer times; a renamed command and a career's own copy of a script aren't lost", () => {
    const lost = lostNames(body("Bus", "Obj_SetFlag", "Got_1"), body("Obj_SetFlag", "Got_1"), text);
    assert.deepEqual([...lost], [["bus", 1]]);
    assert.equal(
        lostNames(body("Count", "Obj_SetException"), body("thps4_Count", "Obj_SetObjectException"), text).size,
        0,
    );
});

test("liveScripts: what the goals and the objects there at the start run, and what those make", () => {
    const start = new Tok(0x1b, Buffer.from("TRG_Made\0", "latin1"), 0);
    const scripts = new Map<number, Tok[]>([
        [checksum("Lvl_Goals"), body("Goal_Start")],
        [checksum("Goal_Start"), [start]],
        [checksum("MadeScript"), body("Deep")],
        [checksum("Deep"), []],
        [checksum("NeverAdded"), []],
        [checksum("WorldScript"), []],
    ]);
    const node = (name: string, script: string, atStart: boolean): Parameters<typeof liveScripts>[2][number] => ({
        name,
        script: checksum(script),
        atStart,
    });
    const nodes = [
        node("trg_made01", "MadeScript", false),
        node("world", "WorldScript", true),
        node("cut", "NeverAdded", false),
    ];
    const live = liveScripts("Lvl", scripts, nodes);
    assert.deepEqual(
        [...scripts.keys()].filter((k) => !live.has(k)),
        [checksum("NeverAdded")],
    );
});

test("port_diff's reviewed list: every key a reason, `re:` keys valid expressions", async () => {
    const fs = await import("node:fs");
    const expected = JSON.parse(
        fs.readFileSync(new URL("./port_diff_expected.json", import.meta.url), "utf8"),
    ) as Record<string, string>;
    const { reason } = await import("./port_diff.ts");
    for (const [key, why] of Object.entries(expected)) {
        assert.ok(why.length > 0, key);
        if (key.startsWith("re:")) assert.doesNotThrow(() => new RegExp(key.slice(3)), key);
    }
    assert.equal(reason(expected, "~ triggertype: trigger_bonk => <numbers>")?.startsWith("THPS4's TRIGGER_"), true);
    assert.equal(reason(expected, "- somethingnew"), undefined);
});
