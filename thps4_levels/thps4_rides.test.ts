// NOT ORIGINAL - tests of the THPS4 rides' pure parts (no game data): the ride start as THUG2's Vehicle_Start, the
// goals' geometry prefixes, the level scripts translated again and the level's ride animations.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { stringPrefixes, stringPrefixesNs, thug2Finds } from "./thps4_prefixes.ts";
import { geoPrefixes, rideAnims, rideLevelScripts, rideStart } from "./thps4_rides.ts";

const n = (s: string): Tok => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), 0);
const op = (t: number): Tok => new Tok(t, Buffer.alloc(0), 0);
const str = (s: string): Tok => new Tok(0x1b, Buffer.from(`${s}\0`, "latin1"), 0);
const EQ = 0x07;
const EOL = 0x01;
const texts = new Map(["luge", "slalom", "shoppingcart", "Vehicle_Start", "luge_params"].map((s) => [checksum(s), s]));
const text = (v: number): string => texts.get(v) ?? "?";

test("a THPS4 ride start is THUG2's Vehicle_Start with the ride's params and THPS4's overrides", () => {
    // MakeSkaterGoto ShoppingCart_Start params={racemode=luge CarMode turn_friction=0}
    const toks = [
        n("MakeSkaterGoto"),
        n("ShoppingCart_Start"),
        n("params"),
        op(EQ),
        op(0x03),
        n("racemode"),
        op(EQ),
        n("luge"),
        n("CarMode"),
        n("turn_friction"),
        op(EQ),
        new Tok(0x17, Buffer.from(Uint32Array.of(0).buffer), 0),
        op(0x04),
        op(EOL),
    ];
    const out = rideStart(toks, text)!;
    assert.deepEqual(
        out.map((t) => (t.t === 0x16 ? t.name() : t.t)),
        [
            checksum("Vehicle_Start"),
            checksum("params"),
            EQ,
            0x03,
            checksum("luge_params"),
            checksum("turn_friction"),
            EQ,
            0x17,
            0x04,
            EOL,
        ],
    );
    // (an unknown racemode, another target: not a ride start)
    const other = toks.map((t) => (t.name() === checksum("luge") ? n("gurney") : t));
    assert.equal(rideStart(other, text), null);
    assert.equal(rideStart([n("MakeSkaterGoto"), n("SkaterInit"), op(EOL)], text), null);
});

test("the goals' prefixes: geo_prefix and trigger_prefix of a goal's statement, Create's of a ride script", () => {
    const bodies = new Map<number, Tok[]>([
        [
            checksum("goals"),
            [
                n("AddGoal_Race3"),
                n("goal_start_script"),
                op(EQ),
                n("race_start"),
                n("geo_prefix"),
                op(EQ),
                str("G_RACE3_CHECK"),
                op(EOL),
                n("AddGoal_Gaps"),
                n("geo_prefix"),
                op(EQ),
                str("G_GAPS"),
                op(EOL),
                n("AddGoal_Trickspot"),
                n("trigger_prefix"),
                op(EQ),
                str("TRG_G_TS_SpineChecker"),
                op(EOL),
            ],
        ],
        [
            checksum("race_start"),
            [
                n("Create"),
                n("prefix"),
                op(EQ),
                str("G_RACE_GEO1"),
                op(EOL),
                n("Create"),
                n("name"),
                op(EQ),
                n("TRG_BailCheck"),
                op(EOL),
                n("MakeSkaterGoto"),
                n("ShoppingCart_Start"),
                op(EOL),
            ],
        ],
    ]);
    const reach = rideLevelScripts(new Set(bodies.keys()), bodies, new Set());
    assert.deepEqual([...reach], [checksum("race_start")]);
    const got = geoPrefixes(checksum("goals"), bodies, reach);
    // (round C4GOALS2: the other goals' geo_prefix and trigger_prefix too - a goal makes them all)
    assert.deepEqual(got.goal, ["g_gaps", "g_race3_check", "trg_g_gaps", "trg_g_race3_check", "trg_g_ts_spinechecker"]);
    assert.deepEqual(got.created, ["g_race_geo1"]);
    assert.deepEqual([...got.createdNames], [checksum("TRG_BailCheck")]);
});

test("the level scripts starting a ride and their level callers", () => {
    const bodies = new Map<number, Tok[]>([
        [checksum("start"), [n("MakeSkaterGoto"), n("ShoppingCart_Start"), op(EOL)]],
        [checksum("restart"), [n("start"), op(EOL)]],
        [checksum("brake"), [n("MakeSkaterGoto"), n("LugeBrake"), op(EOL)]],
        [checksum("other"), [n("Wait"), op(EOL)]],
    ]);
    const got = rideLevelScripts(new Set(bodies.keys()), bodies, new Set([checksum("LugeBrake")]));
    assert.deepEqual([...got].sort(), [checksum("start"), checksum("restart"), checksum("brake")].sort());
});

test("the ride animations: run by the level's load_level_anims, made when there is none", () => {
    const withAnims = rideAnims("script load_level_anims {\n    animload_THPS6_human \n}\n");
    assert.match(withAnims, /script load_level_anims \{\n {4}thps4_ride_anims \n {4}animload_THPS6_human/);
    assert.match(withAnims, /if ScriptExists animload_thps4_skater_vehicles/);
    assert.match(rideAnims("x = 1\n"), /script load_level_anims \{\n {4}thps4_ride_anims \n\}/);
});

test("THPS4's prefix= texts THUG2's prefix rule misses", () => {
    assert.equal(thug2Finds("G_RACE3_CHECKPOINT_01", "G_RACE3_CHECKPOINT"), true);
    assert.equal(thug2Finds("G_RACE3_CHECKPOINT_01", "G_RACE3_CHECKPOINT_"), true);
    assert.equal(thug2Finds("G_RACE3_CHECK_CONE01", "G_RACE3_CHECK"), true);
    assert.equal(thug2Finds("G_RACE3_CHECKPOINT_01", "G_RACE3_CHECK"), false);
    assert.equal(thug2Finds("TRG_G_RACE3_Checker", "TRG_G_RACE3_Check"), false);
    assert.equal(thug2Finds("TRG_Ped", "TRG"), false);
    assert.deepEqual(
        stringPrefixes(
            ["G_RACE3_CHECK", "TRG_G_RACE3_Check", "G_Gap_", "Nothing"],
            ["G_RACE3_CHECKPOINT_01", "G_RACE3_CHECK_CONE01", "TRG_G_RACE3_Checker", "G_Gap_01"],
        ),
        ["G_RACE3_CHECK", "TRG_G_RACE3_Check"],
    );
    assert.equal(stringPrefixesNs("sch_NodeArray", []), "");
    assert.match(
        stringPrefixesNs("sch_NodeArray", ["G_RACE3_CHECK"]),
        /^sch_NodeArray_string_prefixes = \[\n {4}"G_RACE3_CHECK"\n\]\n$/,
    );
});
