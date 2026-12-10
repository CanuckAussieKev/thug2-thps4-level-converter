import assert from "node:assert/strict";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { fixGlyphs, glyphText } from "./thps4_glyphs.ts";

test("goal text: \\d codes become \\b codes", () => {
    assert.equal(
        glyphText("Hold \\d7 while behind the car. Press \\d3."),
        "Hold \\b7 while behind the car. Press \\b3.",
    );
    assert.equal(glyphText("a manual (\\d7\\d4 or \\d4\\d7) down"), "a manual (\\b7\\b4 or \\b4\\b7) down");
    assert.equal(glyphText("Spine Transfers (\\de + \\df) over"), "Spine Transfers (\\be + \\bf) over");
    assert.equal(glyphText("Use \\d6 and \\d5 to turn."), "Use \\b6 and \\b5 to turn.");
});

test("paths and words are left alone", () => {
    assert.equal(glyphText("anims\\anl_dog\\default.ska"), "anims\\anl_dog\\default.ska");
    assert.equal(glyphText("movies\\day"), "movies\\day");
    assert.equal(glyphText("a path \\default here"), "a path \\default here");
    assert.equal(glyphText("Wallride (\\b0) and \\m1"), "Wallride (\\b0) and \\m1");
});

test("a QB string token is changed in place", () => {
    const text = Buffer.from("Hold \\d7 to skitch\0", "latin1");
    const len = Buffer.alloc(4);
    len.writeUInt32LE(text.length);
    const data = Buffer.concat([Buffer.from([0x1b]), len, text, Buffer.from([0x00])]);
    const out = fixGlyphs(data);
    const strings = [...qb.tokens(out)].filter(([, t]) => t === 0x1b).map(([, , p]) => p.toString("latin1"));
    assert.deepEqual(strings, ["Hold \\b7 to skitch\0"]);
    assert.equal(out.length, data.length);
});
