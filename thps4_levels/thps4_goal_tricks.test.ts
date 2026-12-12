import * as assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Local, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import type * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import {
    auditTricks,
    isTrickStructure,
    localGlobalsNs,
    localNs,
    prefixScripts,
    sameTrick,
    streamNames,
    templateScripts,
    trickNames,
    trickRenames,
    withPrefix,
} from "./thps4_goal_tricks.ts";

const n = (text: string): Name => new Name(checksum(text));
const k = (text: string): Name => new Name(checksum(text));
const st = (entries: [string | null, unknown][]): Struct =>
    new Struct(entries.map(([key, v]) => [key === null ? null : k(key), v as never]));

// THPS4's airtricks.qb Trick_MistyFlip and grindlist.qb Trick_DarkSlide / Trick_SprayPaintGrind, as they are
const misty = st([
    ["Scr", n("FlipTrick")],
    [
        "Params",
        st([
            ["Name", new Local("Misty Flip")],
            ["Score", 5000],
            ["Anim", n("MistyFlip")],
            [null, n("IsSpecial")],
        ]),
    ],
]);
const darkslide = st([
    [
        "params",
        st([
            ["Name", new Local("Darkslide")],
            [null, n("IsSpecial")],
        ]),
    ],
    ["Template", n("Template1")],
    ["Prefix", "Trick_Darkslide"],
]);
const spray = st([
    [
        "params",
        st([
            ["Name", new Local("Ghetto Tag Grind")],
            [null, n("IsSpecial")],
        ]),
    ],
    ["Template", n("Template2")],
    ["Prefix", "Trick_SprayPaintGrind2"],
]);
const templates = new Map<number, QbValue>([
    [checksum("Template1"), ["_BS", "_FS", "_BS", "_FS", "_BS_180", "_FS_180"]],
    [checksum("Template2"), ["", "", "_180", "_180"]],
]);

test("isTrickStructure: params with a script or a template", () => {
    assert.equal(isTrickStructure(misty), true);
    assert.equal(isTrickStructure(darkslide), true);
    assert.equal(isTrickStructure(st([["params", st([])]])), false);
    assert.equal(isTrickStructure(n("Trick_Darkslide_BS")), false);
});

test("sameTrick: THUG2's of the same name naming the script and every animation; flags and tuning aside", () => {
    assert.deepEqual(trickNames(misty), [checksum("FlipTrick"), checksum("MistyFlip")]);
    const body = (...t: string[]): Set<number> => new Set(t.map(checksum));
    assert.equal(sameTrick(misty, body("params", "Scr", "FlipTrick", "MistyFlip", "Name")), true);
    // (THUG2's FSShoveIt plays another animation: not the same trick)
    assert.equal(sameTrick(misty, body("params", "Scr", "FlipTrick", "PopShoveIt")), false);
    assert.equal(sameTrick(misty, undefined), false);
    assert.equal(sameTrick(misty, body("FlipTrick", "MistyFlip")), false); // (not a trick structure)
});

test("trickRenames: what THUG2 hasn't as the same trick goes under the prefix", () => {
    const thug2 = {
        globalBodies: new Map([
            [checksum("Trick_The900"), new Set(["params", "Scr", "FlipTrick", "The900"].map(checksum))],
        ]),
    } as unknown as scriptPort.Thug2;
    const the900 = st([
        ["Scr", n("FlipTrick")],
        ["Params", st([["Anim", n("The900")]])],
    ]);
    const names = new Map([
        [checksum("Trick_The900"), "Trick_The900"],
        [checksum("Trick_DarkSlide"), "Trick_DarkSlide"],
    ]);
    const map = trickRenames(
        new Map([
            [checksum("Trick_The900"), the900],
            [checksum("Trick_DarkSlide"), darkslide],
        ]),
        thug2,
        names,
        "thps4_",
        new Set(),
    );
    assert.deepEqual([...map], [[checksum("Trick_DarkSlide"), checksum("thps4_Trick_DarkSlide")]]);
    assert.equal(names.get(checksum("thps4_Trick_DarkSlide")), "thps4_Trick_DarkSlide");
});

test("prefixScripts: THUG2's grind scripts when it has them all, else THPS4's under the prefix", () => {
    assert.deepEqual(templateScripts(darkslide, templates), [
        "Trick_Darkslide_BS",
        "Trick_Darkslide_FS",
        "Trick_Darkslide_BS_180",
        "Trick_Darkslide_FS_180",
    ]);
    const thug2Scripts = new Set(
        ["Trick_Darkslide_BS", "Trick_Darkslide_FS", "Trick_Darkslide_BS_180", "Trick_Darkslide_FS_180"].map(checksum),
    );
    const bodies = new Map([
        [checksum("Trick_SprayPaintGrind2"), 1],
        [checksum("Trick_SprayPaintGrind2_180"), 1],
    ]);
    const names = new Map<number, string>();
    const out = prefixScripts(
        new Map([
            [checksum("thps4_Trick_DarkSlide"), darkslide],
            [checksum("thps4_Trick_SprayPaintGrind"), spray],
        ]),
        templates,
        bodies,
        thug2Scripts,
        "thps4_",
        names,
    );
    assert.deepEqual(out.thug2s, [checksum("thps4_Trick_DarkSlide")]);
    assert.deepEqual(
        [...out.scripts],
        [
            [checksum("Trick_SprayPaintGrind2"), checksum("thps4_Trick_SprayPaintGrind2")],
            [checksum("Trick_SprayPaintGrind2_180"), checksum("thps4_Trick_SprayPaintGrind2_180")],
        ],
    );
    assert.equal(out.prefixes.get(checksum("thps4_Trick_SprayPaintGrind")), "thps4_Trick_SprayPaintGrind2");
    assert.equal(withPrefix(spray, "thps4_Trick_SprayPaintGrind2").get("Prefix"), "thps4_Trick_SprayPaintGrind2");
});

test("streamNames: a trick's Stream", () => {
    const grind = st([["Params", st([["Stream", n("GhettoTagGrind")]])]]);
    assert.deepEqual(streamNames(grind), [checksum("GhettoTagGrind")]);
});

test('localNs / localGlobalsNs: a global with a local string written in NeverScript\'s %"..." form', () => {
    const names = new Map([
        [checksum("thps4_Trick_DarkSlide"), "thps4_Trick_DarkSlide"],
        [checksum("params"), "params"],
        [checksum("Name"), "Name"],
        [checksum("IsSpecial"), "IsSpecial"],
        [checksum("Template"), "Template"],
        [checksum("Template1"), "Template1"],
        [checksum("Prefix"), "Prefix"],
    ]);
    assert.equal(localNs(new Local('a "b"'), names), '%"a \\"b\\""');
    const text = localGlobalsNs(
        [checksum("thps4_Trick_DarkSlide"), checksum("plain")],
        new Map<number, never>([
            [checksum("thps4_Trick_DarkSlide"), darkslide as never],
            [checksum("plain"), st([["Prefix", "x"]]) as never],
        ]),
        names,
    );
    assert.match(text, /^thps4_Trick_DarkSlide = \{/);
    assert.match(text, /Name=%"Darkslide"/);
    assert.match(text, /Prefix="Trick_Darkslide"/);
    assert.doesNotMatch(text, /plain/); // (no local string: core's globalsNs writes it)
});

test("auditTricks: every trick named is THUG2's, brought or missing", () => {
    const a = checksum("Trick_The900");
    const b = checksum("Trick_DarkSlide");
    const bRenamed = checksum("thps4_Trick_DarkSlide");
    const c = checksum("Trick_Nowhere");
    const audit = auditTricks(
        [a, b, c, checksum("Trick_Unused")],
        new Map([
            [b, bRenamed],
            [c, checksum("thps4_Trick_Nowhere")],
        ]),
        [a, bRenamed, checksum("thps4_Trick_Nowhere")],
        new Map([[bRenamed, darkslide]]),
        new Set([a]),
    );
    assert.deepEqual(audit, { thug2: [a], brought: [bRenamed], missing: [checksum("thps4_Trick_Nowhere")] });
});
