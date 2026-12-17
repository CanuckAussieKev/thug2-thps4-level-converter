// NOT ORIGINAL - THPS4's pro set prefixes (round C4GOALEND): a goal's proset_prefix "ProSet7_" is the start of
// ProSet7_Pipe03's name, which THUG2's prefix rule ("ProSet7") misses, so it goes into the level's string prefixes.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import {
    auditPrefixes,
    auditRowBroken,
    goalPrefixesIn,
    passedPrefixesIn,
    prefixUses,
    prosetNotPrefix,
    stringPrefixes,
    thug2Finds,
} from "./thps4_prefixes.ts";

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

const str = (text: string): [number, Uint8Array] => [0x1b, Buffer.from(`${text}\0`, "latin1")];
const key = (name: string): [number, Uint8Array] => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(checksum(name));
    return [0x16, b];
};
const eq: [number, Uint8Array] = [0x07, Buffer.alloc(0)];

test("prefixUses: every parameter ending _prefix (round C4GOALS2: trigger_prefix, any goal's own)", () => {
    const names = new Map([[checksum("my_prefix"), "my_prefix"]]);
    const script = [
        key("trigger_prefix"),
        eq,
        str("TRG_G_TS_SpineChecker"),
        key("my_prefix"),
        eq,
        str("Foo"),
        key("text"),
        eq,
        str("Bar"),
    ];
    const uses = prefixUses([script], names);
    assert.deepEqual([...uses.keys()].sort(), ["Foo", "TRG_G_TS_SpineChecker"]);
    assert.deepEqual([...(uses.get("TRG_G_TS_SpineChecker") ?? [])], ["trigger_prefix"]);
});

test("passedPrefixesIn: geo / proset prefixes also as TRG_ and NOT forms, the others as they are", () => {
    const script = [key("proset_prefix"), eq, str("ProSet7_"), key("prefix"), eq, str("Foo_")];
    const got = passedPrefixesIn([script]);
    assert.deepEqual([...got].sort(), ["Foo_", "ProSet7NOT_", "ProSet7_", "TRG_ProSet7NOT_", "TRG_ProSet7_"]);
});

test("a node's whole name is found by its prefix text (the engine's string prefixes), and the audit flags the rest", () => {
    // (TRG_G_TS_SpineChecker: THUG2's rule has no prefix for a whole name without closing digits)
    assert.equal(thug2Finds("TRG_G_TS_SpineChecker", "TRG_G_TS_SpineChecker"), false);
    assert.deepEqual(stringPrefixes(["TRG_G_TS_SpineChecker"], ["TRG_G_TS_SpineChecker"]), ["TRG_G_TS_SpineChecker"]);
    const rows = auditPrefixes(
        new Map([
            ["Gone_", new Set(["prefix"])],
            ["TRG_Here", new Set(["trigger_prefix"])],
        ]),
        new Map(),
        [],
        ["Gone_A", "TRG_Here"],
        ["TRG_Here"],
        new Set(["TRG_Here"]),
    );
    assert.deepEqual(
        rows.map((r) => [r.text, auditRowBroken(r)]),
        [
            ["Gone_", true],
            ["TRG_Here", false],
        ],
    );
});

test("goalPrefixesIn: what a goal's own *_prefix parameters make, not a command's prefix= (round GOALSWEEP)", () => {
    const script = [
        key("trigger_prefix"),
        eq,
        str("TRG_Beat"),
        key("prefix"),
        eq,
        str("Gone"),
        key("geo_prefix"),
        eq,
        str("Geo_"),
    ];
    assert.deepEqual([...goalPrefixesIn([script])].sort(), ["GeoNOT_", "Geo_", "TRG_Beat", "TRG_GeoNOT_", "TRG_Geo_"]);
});
