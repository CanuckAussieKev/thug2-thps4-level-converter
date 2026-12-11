// NOT ORIGINAL - THPS4's pro set prefixes (round C4GOALEND): a goal's proset_prefix "ProSet7_" is the start of
// ProSet7_Pipe03's name, which THUG2's prefix rule ("ProSet7") misses, so it goes into the level's string prefixes.

import assert from "node:assert/strict";
import { test } from "node:test";
import { prosetNotPrefix, stringPrefixes, thug2Finds } from "./thps4_prefixes.ts";

test("prosetNotPrefix: the text without its last character, then NOT_ (GoalManager_GetProsetNotPrefix)", () => {
    assert.equal(prosetNotPrefix("ProSet7_"), "ProSet7NOT_");
});

test("stringPrefixes: a pro set's prefix is listed when THUG2's rule misses its nodes", () => {
    assert.equal(thug2Finds("ProSet7_Pipe03", "ProSet7_"), false);
    assert.equal(thug2Finds("ProSet7_Pipe03", "ProSet7"), true);
    const names = ["ProSet7_Pipe03", "ProSet7_Pipe04", "TRG_ProSet7_RestartNode", "ProSet2NOT_Sidewalks01"];
    assert.deepEqual(stringPrefixes(["ProSet7_", "TRG_ProSet7_", "ProSet2NOT_", "ProSet9_"], names), [
        "ProSet2NOT_",
        "ProSet7_",
        "TRG_ProSet7_",
    ]);
});
