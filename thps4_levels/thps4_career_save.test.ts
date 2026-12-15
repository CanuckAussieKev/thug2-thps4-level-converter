// NOT ORIGINAL - the career leaves THPS4's "Do you want to save now?" out (round C4FLOW): the career saves itself on
// every goal won, so the prompt after the rewards (goal_want_to_save, then WaitForEvent goal_wait_for_save) goes, and
// no other WaitForEvent does.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { careerRewrites, PREFIX } from "./thps4_career.ts";

const name = (text: string, i: number): Tok => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(text)).buffer), i);

test("careerRewrites: the save prompt and its wait are left out, other waits kept", () => {
    const rewrites = careerRewrites(new Set(), []);
    const ask = rewrites.get(checksum(`${PREFIX}goal_want_to_save`));
    assert.ok(ask);
    assert.equal(ask([name(`${PREFIX}goal_want_to_save`, 0)]), null);
    const wait = rewrites.get(checksum("WaitForEvent"));
    assert.ok(wait);
    assert.equal(wait([name("WaitForEvent", 0), name("Type", 1), name("goal_wait_for_save", 2)]), null);
    const other = [name("WaitForEvent", 0), name("Type", 1), name("goal_got_reward_done", 2)];
    assert.equal(wait(other), other);
});

test("careerRewrites (round C4ANIM): a goal wrapper's call shows the goal's clock unless unlimited_time", () => {
    const wrapper = checksum(`${PREFIX}AddGoal_HighScore`);
    const call = careerRewrites(new Set(), [wrapper]).get(wrapper);
    assert.ok(call);
    const open = new Tok(0x03, Buffer.alloc(0), 1);
    const close = new Tok(0x04, Buffer.alloc(0), 3);
    const eol = new Tok(0x01, Buffer.alloc(0), 4);
    const timed = call([name(`${PREFIX}AddGoal_HighScore`, 0), open, name("time", 2), close, eol])!;
    assert.deepEqual(
        timed.map((t) => (t.t === 0x16 ? t.name() : t.t)),
        [
            wrapper,
            0x03,
            checksum("time"),
            0x04,
            checksum("show_goal_timer"),
            checksum("can_retry_goal"),
            checksum("active_while_paused"),
            0x01,
        ],
    );
    const unlimited = [name(`${PREFIX}AddGoal_HighScore`, 0), open, name("unlimited_time", 2), close];
    // (round C4GOALEND: every goal's call also carries can_retry_goal, so RETRY LAST GOAL has a goal to retry)
    const retried = call(unlimited)!;
    assert.deepEqual(
        retried.map((t) => (t.t === 0x16 ? t.name() : t.t)),
        [wrapper, 0x03, checksum("unlimited_time"), 0x04, checksum("can_retry_goal"), checksum("active_while_paused")],
    );
    // (round T4GOALS2: and active_while_paused - THPS4's goal update runs a paused goal's active script)
    const already = [
        name(`${PREFIX}AddGoal_HighScore`, 0),
        name("unlimited_time", 1),
        name("can_retry_goal", 2),
        name("active_while_paused", 3),
    ];
    assert.equal(call(already), already);
    // (round PROGOALS: a pro challenge's call is kept - its goal is a tier's, GOAL_TIERS)
    assert.ok(call([name(`${PREFIX}AddGoal_HighScore`, 0), name("pro_specific_challenge", 1)]));
});

test("careerRewrites (round C4GOALUI, C4RULES): MakeSkaterGoto to a brought THPS4 skater script THUG2 has goes to THUG2's", () => {
    const renamed = new Map([
        [checksum("Skater_GoalInit"), checksum(`${PREFIX}Skater_GoalInit`)],
        [checksum("Other"), checksum(`${PREFIX}Other`)],
    ]);
    const goto = careerRewrites(new Set([checksum("Skater_GoalInit")]), [], renamed).get(checksum("MakeSkaterGoto"))!;
    const out = goto([name("MakeSkaterGoto", 0), name(`${PREFIX}Skater_GoalInit`, 1)])!;
    assert.equal(out[1]!.name(), checksum("Skater_GoalInit"));
    // (another brought script is kept - THPS4's own state brought along, round LEFTOUT34B; THUG2's own name is kept)
    const other = [name("MakeSkaterGoto", 0), name(`${PREFIX}Other`, 1)];
    assert.equal(goto(other), other);
    assert.ok(goto([name("MakeSkaterGoto", 0), name("Skater_GoalInit", 1)]));
});
