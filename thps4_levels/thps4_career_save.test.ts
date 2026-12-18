// NOT ORIGINAL - THPS4's "Do you want to save now?" in the career (port decision D-114b, 2026-12-18): the prompt after the
// rewards (goal_want_to_save, then WaitForEvent goal_wait_for_save) is left out - the career saves itself; a memory-card
// save its scripts start still saves the career's own file before going the dialog's way back.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { careerRewrites, PREFIX } from "./thps4_career.ts";

const name = (text: string, i: number): Tok => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(text)).buffer), i);

test("careerRewrites (D-114b): the save prompt and its wait are left out; a save saves the career, then its way back", () => {
    const rewrites = careerRewrites([]);
    assert.equal(rewrites.get(checksum(`${PREFIX}goal_want_to_save`))!([name(`${PREFIX}goal_want_to_save`, 0)]), null);
    const wait = rewrites.get(checksum("WaitForEvent"))!;
    assert.equal(
        wait([
            name("WaitForEvent", 0),
            name("type", 1),
            new Tok(0x07, Buffer.alloc(0), 2),
            name("goal_wait_for_save", 3),
        ]),
        null,
    );
    const other = [name("WaitForEvent", 0), name("type", 1), new Tok(0x07, Buffer.alloc(0), 2), name("goal_done", 3)];
    assert.equal(wait(other), other);
    const save = rewrites.get(checksum(`${PREFIX}launch_beat_goal_save_game_sequence`));
    assert.ok(save);
    const eol = new Tok(0x01, Buffer.alloc(0), 5);
    const out = save([
        name(`${PREFIX}launch_beat_goal_save_game_sequence`, 0),
        name("pad_back_script", 1),
        new Tok(0x07, Buffer.alloc(0), 2),
        name(`${PREFIX}goal_save_reject`, 3),
        name("no_cam_anim", 4),
        eol,
    ])!;
    assert.deepEqual(
        out.map((t) => (t.t === 0x16 ? t.name() : t.t)),
        [checksum("PortedCareer_Save"), 0x01, checksum(`${PREFIX}goal_save_reject`), 0x01],
    );
    assert.deepEqual(
        save([name("launch_beat_goal_save_game_sequence", 0)])!.map((t) => t.name()),
        [checksum("PortedCareer_Save")],
    );
});

test("careerRewrites (round C4ANIM): a goal wrapper's call shows the goal's clock unless unlimited_time", () => {
    const wrapper = checksum(`${PREFIX}AddGoal_HighScore`);
    const call = careerRewrites([wrapper]).get(wrapper);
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

test("careerRewrites (port decision D-110, round PHYS22): MakeSkaterGoto to a brought THPS4 skater script stays THPS4's own", () => {
    const goto = careerRewrites([]).get(checksum("MakeSkaterGoto"))!;
    const own = [name("MakeSkaterGoto", 0), name(`${PREFIX}Skater_GoalInit`, 1)];
    assert.equal(goto(own), own);
    const other = [name("MakeSkaterGoto", 0), name(`${PREFIX}Other`, 1)];
    assert.equal(goto(other), other);
    // (THUG2's own name, from a script that isn't the career's, is kept)
    assert.ok(goto([name("MakeSkaterGoto", 0), name("Skater_GoalInit", 1)]));
});
