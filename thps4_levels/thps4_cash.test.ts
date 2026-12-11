// NOT ORIGINAL - tests of round C4CASH's career parts (no game data): THPS4's goal cash, the wrapper call given it, the
// cash commands as the engine's.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { callLocalCommands } from "./thps4_career.ts";
import {
    COMMAND_EDITS,
    cashRewards,
    goalCash,
    ICON_SCRIPT,
    iconAmount,
    iconEntries,
    iconFlag,
    PROVIDED,
    panelFontRewrite,
    rewardCashRewrite,
} from "./thps4_cash.ts";

const nm = (s: string) => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), 0);
const op = (t: number) => new Tok(t, Buffer.alloc(0), 0);
const key = (s: string) => new Name(checksum(s));

const REWARDS = new Struct([
    [
        key("sch_goal_highscore"),
        new Struct([
            [null, key("reward_stat")],
            [key("reward_cash"), 250],
        ]),
    ],
    [key("sch_goal_gaps"), new Struct([[key("reward_cash"), 500]])],
    [key("sch_goal_special"), new Struct([[null, key("reward_trickslot")]])],
]);

test("goal cash: goal_rewards' reward_cash by goal, none for a goal without it", () => {
    const cash = cashRewards(REWARDS);
    assert.equal(cash.get(checksum("SCH_goal_highscore")), 250);
    assert.equal(cash.get(checksum("sch_goal_gaps")), 500);
    assert.equal(cash.has(checksum("sch_goal_special")), false);
    assert.equal(cashRewards(undefined).size, 0);
    assert.deepEqual(goalCash(["sch_goal_gaps", "sch_goal_special", "sch_goal_highscore"], cash), {
        sch_goal_gaps: 500,
        sch_goal_highscore: 250,
    });
});

test("the wrapper call given reward_cash, after the career's own rewrite; left-out calls stay out", () => {
    const call = [nm("thps4_AddGoal_HighScore"), nm("pro"), op(0x07), nm("x"), op(0x01)];
    const given = rewardCashRewrite(250, undefined)(call)!;
    assert.deepEqual(
        given.map((t) => t.t),
        [0x16, 0x16, 0x07, 0x16, 0x16, 0x07, 0x17, 0x01],
    );
    assert.equal(given[4]!.name(), checksum("reward_cash"));
    assert.equal(given[6]!.p.readInt32LE(0), 250);
    assert.equal(rewardCashRewrite(250, () => call)(given)!.length, given.length); // (a call that has it keeps one)
    assert.equal(rewardCashRewrite(250, () => null)(call), null);
});

test("THPS4's cash commands as the engine's source edits, which the translator is told it provides", () => {
    assert.equal(COMMAND_EDITS.get(checksum("GoalManager_AddCash")), checksum("PortedCareer_AddCash"));
    assert.equal(COMMAND_EDITS.get(checksum("GoalManager_GetCash")), checksum("PortedCareer_GetCash"));
    assert.deepEqual([...PROVIDED].sort(), [checksum("PortedCareer_AddCash"), checksum("PortedCareer_GetCash")].sort());
    const body = [nm("GoalManager_AddCash"), nm("cash")];
    assert.equal(callLocalCommands(body), 1);
    assert.equal(body[0]!.name(), checksum("PortedCareer_AddCash"));
});

// (round C4PROPTS) the levels' cash icons

test("cash icons: init_cash_icon's amount, an icon's flag by level and number", () => {
    const int = (n: number) => new Tok(0x17, Buffer.from(Int32Array.of(n).buffer), 0);
    const body = [nm("amount"), op(0x07), int(100), op(0x01), nm("Obj_RotY")];
    assert.equal(iconAmount(body), 100);
    assert.equal(iconAmount([nm("Obj_RotY")]), null);
    assert.equal(iconAmount(undefined), null);
    assert.equal(iconFlag("sch", "TRG_CASH_ICON_07"), "ported_cash_sch_07");
    assert.equal(iconFlag("Sch", "trg_cash_icon_25"), "ported_cash_sch_25");
    assert.equal(iconFlag("sch", "TRG_Goal_COMBO_O"), null);
});

test("cash icons: the career node's model, the framework's pick-up script and its params", () => {
    const names = new Map<number, string>();
    const flags = ["ported_cash_sch_01", "ported_cash_sch_02"];
    const own = iconEntries(flags[0]!, flags, 100, "thps4\\gameobjects\\goal_money\\goal_money.mdl", names);
    assert.ok(own.drop.has(checksum("TriggerScript")) && own.drop.has(checksum("model")));
    const entry = (k: string) => own.add.find(([n]) => n !== null && n.value === checksum(k))?.[1];
    assert.equal(entry("model"), "thps4\\gameobjects\\goal_money\\goal_money.mdl");
    assert.equal((entry("TriggerScript") as Name).value, checksum(ICON_SCRIPT));
    assert.ok(own.add.some(([k, v]) => k === null && v instanceof Name && v.value === checksum("CreatedAtStart")));
    const params = entry("params") as Struct;
    assert.equal(params.get("amount"), 100);
    assert.equal((params.get("flag") as Name).value, checksum("ported_cash_sch_01"));
    assert.equal((params.get("flags") as Name[]).length, 2);
    assert.equal(names.get(checksum("ported_cash_sch_02")), "ported_cash_sch_02");
});

test("THPS4's panel messages in its small font (round C4POLISH): given unless the call names one", () => {
    const braced = [nm("create_panel_message"), op(0x03), nm("text"), op(0x07), nm("x"), op(0x04), op(0x01)];
    const given = panelFontRewrite(undefined)(braced)!;
    assert.equal(given[1]!.t, 0x03);
    assert.equal(given[2]!.name(), checksum("font_face"));
    assert.equal(given[4]!.name(), checksum("small"));
    const inline = [nm("create_panel_message"), nm("text"), op(0x07), nm("x"), op(0x01)];
    assert.equal(panelFontRewrite(undefined)(inline)![1]!.name(), checksum("font_face"));
    assert.equal(panelFontRewrite(undefined)(given)!.length, given.length); // (a call with a font_face keeps its own)
    assert.equal(panelFontRewrite(() => null)(inline), null);
});
