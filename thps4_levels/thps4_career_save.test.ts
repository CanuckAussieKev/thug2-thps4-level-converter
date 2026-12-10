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
