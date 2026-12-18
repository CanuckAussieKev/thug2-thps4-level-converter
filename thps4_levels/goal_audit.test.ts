// NOT ORIGINAL - tests of the career's statement audit (goal_audit.ts), with made-up scripts (no game data).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, Source, type Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { lostNames, pairLevel } from "./goal_audit.ts";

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

test("pairLevel: a career's copy of a level-structure script (<level>_Goals) isn't the career's stand-in for it", () => {
    const source = (label: string, scripts: Record<string, string[]>): Source => {
        const s = new Source(Buffer.alloc(0), label);
        for (const [name, words] of Object.entries(scripts)) {
            s.scripts.set(checksum(name), body(...words));
            s.names.set(checksum(name), name);
        }
        return s;
    };
    const own = source("zoo.qb", { Zoo_Goals: ["AddGoal_Race", "Bus"], Zoo_Race_Intro: ["Bus"] });
    const career = source("zoo_career.qb", {
        Zoo_Goals: ["InMultiplayerGame"],
        Zoo_Race_Intro: ["Bus"],
        zoo_career_goals: ["thps4_AddGoal_Race"],
    });
    const { pairs } = pairLevel("zoo", [], [own], career, source("zoo.qb", {}));
    assert.deepEqual([...pairs.keys()], [checksum("Zoo_Race_Intro")]);
});

test("port_diff's reviewed list: every key a reason, `re:` keys valid expressions", async () => {
    const fs = await import("node:fs");
    const expected = JSON.parse(
        fs.readFileSync(new URL("./port_diff_expected.json", import.meta.url), "utf8"),
    ) as Record<string, string>;
    const { reason } = await import("thug2-level-converter-core/level_port/port_diff.ts");
    for (const [key, why] of Object.entries(expected)) {
        assert.ok(why.length > 0, key);
        if (key.startsWith("re:")) assert.doesNotThrow(() => new RegExp(key.slice(3)), key);
    }
    assert.equal(reason(expected, "~ triggertype: trigger_bonk => <numbers>")?.startsWith("THPS4's TRIGGER_"), true);
    assert.equal(reason(expected, "- somethingnew"), undefined);
});
