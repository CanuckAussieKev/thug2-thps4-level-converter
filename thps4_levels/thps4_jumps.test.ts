import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok } from "thug2-level-converter-core/level_port/script_port.ts";
import { JUMP_REWRITES, LANDS_WHERE_STARTED, OBJ_JUMP } from "./thps4_jumps.ts";

test("a THPS4 jump keeps its arguments and says it lands where it started", () => {
    const out = JUMP_REWRITES.get(OBJ_JUMP)!([nameTok(OBJ_JUMP, 0), nameTok(checksum("speed"), 1)]);
    assert.deepEqual(
        out.map((t) => t.name()),
        [OBJ_JUMP, checksum("speed"), checksum(LANDS_WHERE_STARTED)],
    );
});
