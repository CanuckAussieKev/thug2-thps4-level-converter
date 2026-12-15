// NOT ORIGINAL - thps4_voice.ts skaterVoiceStreams: THPS4's skaters' voice streams (round SKATERUI).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { skaterVoiceStreams } from "./thps4_voice.ts";

// THPS4-format tokens: a name, '=', a string, an integer, structure / array brackets, a line end.
const name = (n: string): Buffer => Buffer.concat([Buffer.from([0x16]), u32(checksum(n))]);
const u32 = (v: number): Buffer => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(v >>> 0);
    return b;
};
const str = (s: string): Buffer =>
    Buffer.concat([Buffer.from([0x1b]), u32(s.length + 1), Buffer.from(`${s}\0`, "latin1")]);
const int = (v: number): Buffer => Buffer.concat([Buffer.from([0x17]), u32(v)]);
const EQ = Buffer.from([0x07]);
const EOL = Buffer.from([0x01]);

test("skaterVoiceStreams: each skater's first name (+ m and f when not a pro) x each PlaySkaterStream type and count THPS4 has", () => {
    const profile = Buffer.concat([
        name("master_skater_list"),
        EQ,
        Buffer.from([0x05]),
        Buffer.from([0x03]),
        name("first_name"),
        EQ,
        str("Tony"),
        name("is_pro"),
        EQ,
        int(1),
        Buffer.from([0x04]),
        Buffer.from([0x03]),
        name("first_name"),
        EQ,
        str("Custom"),
        name("is_pro"),
        EQ,
        int(0),
        Buffer.from([0x04]),
        Buffer.from([0x06]),
        EOL,
        Buffer.from([0x00]),
    ]);
    const bails = Buffer.concat([
        EOL,
        name("PlaySkaterStream"),
        name("type"),
        EQ,
        str("bail"),
        EOL,
        name("PlaySkaterStream"),
        name("type"),
        EQ,
        str("SSGo"),
        Buffer.concat([Buffer.from([0x16]), u32(0x58492707)]),
        EQ,
        int(2),
        EOL,
        Buffer.from([0x00]),
    ]);
    const have = new Set(
        [
            "Tony_bail01",
            "Tony_bail10",
            "Tony_SSGo02",
            "Tony_SSGo03",
            "Customm_bail01",
            "Customf_bail05",
            "Hawk_bail01",
        ].map(checksum),
    );
    const r = skaterVoiceStreams(
        [
            { data: profile, label: "skater_profile.qb" },
            { data: bails, label: "bails.qb" },
        ],
        have,
    );
    assert.deepEqual(r.voices, ["Tony", "Customm", "Customf"]);
    assert.deepEqual(
        [...r.types],
        [
            ["bail", 10],
            ["SSGo", 2],
        ],
    );
    // (Tony_SSGo03 is past the call's count; Hawk_bail01 is no THPS4 skater's)
    assert.deepEqual(
        new Set(r.streams),
        new Set(["Tony_bail01", "Tony_bail10", "Tony_SSGo02", "Customm_bail01", "Customf_bail05"].map(checksum)),
    );
});
