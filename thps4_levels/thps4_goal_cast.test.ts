// NOT ORIGINAL - tests of round GOALFLOW's goal casts (thps4_goal_cast.ts; no game data): each goal wrapper call given
// the object nodes its goal's scripts, globals and prefix strings name.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { addGoalCasts, GOAL_CAST } from "./thps4_goal_cast.ts";

const nm = (s: string): Tok => nameTok(checksum(s), 0);
const op = (t: number): Tok => new Tok(t, Buffer.alloc(0), 0);
const str = (text: string): Tok => new Tok(0x1b, Buffer.from(`${text}\0`, "latin1"), 0);
const eol = (): Tok => op(0x01);
const key = (k: string): Name => new Name(checksum(k));

test("goal casts: the objects a goal's scripts, globals and prefixes name, added to its wrapper call", () => {
    const text = [
        "sf2_career_goals",
        "SF2_AddGoal_Counter",
        "thps4_AddGoal_Counter",
        "SF2_Goal_Counter_Intro",
        "SF2_Goal_Counter_Deactivate",
        "SF2_Seal_Script",
        "TRG_G_Counter_Ped_Wife",
        "TRG_Seal01",
        "TRG_Seal02",
        "TRG_Shark",
        "TRG_Other_Ped",
        "TRG_Waypoint",
        "seal_list",
        "prefix",
        "Geo_Prefix",
        "G_Seal_Ramp",
    ];
    const names = new Map(text.map((t): [number, string] => [checksum(t), t]));
    const bodies = new Map<number, Tok[]>([
        [checksum("sf2_career_goals"), [nm("SF2_AddGoal_Counter"), eol()]],
        [
            checksum("SF2_AddGoal_Counter"),
            [
                nm("thps4_AddGoal_Counter"),
                op(0x03),
                nm("goal_intro_script"),
                op(0x07),
                nm("SF2_Goal_Counter_Intro"),
                nm("trigger_obj_id"),
                op(0x07),
                nm("TRG_G_Counter_Ped_Wife"),
                nm("Geo_Prefix"),
                op(0x07),
                str("G_Seal_"),
                op(0x04),
                nm("can_retry_goal"),
                eol(),
            ],
        ],
        // (the wrapper names every goal's generic things: not followed)
        [checksum("thps4_AddGoal_Counter"), [nm("TRG_Other_Ped"), eol()]],
        [
            checksum("SF2_Goal_Counter_Intro"),
            [nm("SF2_Seal_Script"), eol(), nm("Kill"), nm("prefix"), op(0x07), str("TRG_Seal0"), eol()],
        ],
        [checksum("SF2_Seal_Script"), [nm("TRG_Shark"), op(0x42), nm("Obj_PlayStream"), nm("seal_list"), eol()]],
    ]);
    const globals = new Map<number, QbValue>([
        [checksum("seal_list"), new Struct([[key("id"), new Name(checksum("TRG_Waypoint"))]])],
    ]);
    const objectNodes = new Map(
        ["TRG_G_Counter_Ped_Wife", "TRG_Seal01", "TRG_Seal02", "TRG_Shark", "TRG_Other_Ped", "G_Seal_Ramp"].map(
            (t): [number, string] => [checksum(t), t],
        ),
    );
    const result = addGoalCasts(
        {
            root: checksum("sf2_career_goals"),
            bodies,
            globals,
            wrappers: new Set([checksum("thps4_AddGoal_Counter")]),
            objectNodes,
        },
        names,
    );
    assert.deepEqual(result, { goals: 1, names: 5 });
    const call = bodies.get(checksum("SF2_AddGoal_Counter"))!;
    const at = call.findIndex((t) => t.name() === checksum(GOAL_CAST));
    // (in a structure of its own at the call's end: the call's bare flags stay its own)
    assert.equal(call[at - 1]!.t, 0x03);
    assert.equal(call.at(-1)!.t, 0x01);
    const cast = call
        .slice(
            at + 3,
            call.findIndex((t, k) => k > at && t.t === 0x06),
        )
        .map((t) => names.get(t.name()!) ?? "");
    assert.deepEqual(cast, ["G_Seal_Ramp", "TRG_G_Counter_Ped_Wife", "TRG_Seal01", "TRG_Seal02", "TRG_Shark"]);
    assert.ok(!cast.includes("TRG_Other_Ped")); // (named only by the wrapper)
    assert.ok(!cast.includes("TRG_Waypoint")); // (not an object node)
});

test("goal casts: a cast node's own trigger script brings the objects it names (round LIONS2)", () => {
    const text = [
        "zoo_career_goals",
        "Zoo_AddGoal_Trickspot3",
        "thps4_AddGoal_Trickspot3",
        "TRG_Elephant_Turd_Dummy",
        "TRG_Elephant_Turd_DummyScript",
        "Zoo_Elephant_Turd_Creator_Wait",
        "Elephant_Turd01",
        "Elephant_Turd01Script",
        "TRG_Not_In_Goal",
        "turd",
    ];
    const names = new Map(text.map((t): [number, string] => [checksum(t), t]));
    const bodies = new Map<number, Tok[]>([
        [checksum("zoo_career_goals"), [nm("Zoo_AddGoal_Trickspot3"), eol()]],
        [
            checksum("Zoo_AddGoal_Trickspot3"),
            [
                nm("thps4_AddGoal_Trickspot3"),
                op(0x03),
                nm("goal_cast_objects"),
                op(0x07),
                nm("TRG_Elephant_Turd_Dummy"),
                op(0x04),
                eol(),
            ],
        ],
        [
            checksum("TRG_Elephant_Turd_DummyScript"),
            [nm("Zoo_Elephant_Turd_Creator_Wait"), nm("turd"), op(0x07), nm("Elephant_Turd01"), eol()],
        ],
        [checksum("Elephant_Turd01Script"), [nm("Obj_PlayStream"), nm("ElephantPoo1"), eol()]],
    ]);
    const objectNodes = new Map(
        ["TRG_Elephant_Turd_Dummy", "Elephant_Turd01", "TRG_Not_In_Goal"].map((t): [number, string] => [
            checksum(t),
            t,
        ]),
    );
    const nodeScripts = new Map([
        [checksum("TRG_Elephant_Turd_Dummy"), checksum("TRG_Elephant_Turd_DummyScript")],
        [checksum("Elephant_Turd01"), checksum("Elephant_Turd01Script")],
        [checksum("TRG_Not_In_Goal"), checksum("TRG_Elephant_Turd_DummyScript")],
    ]);
    const result = addGoalCasts(
        {
            root: checksum("zoo_career_goals"),
            bodies,
            globals: new Map(),
            wrappers: new Set([checksum("thps4_AddGoal_Trickspot3")]),
            objectNodes,
            nodeScripts,
        },
        names,
    );
    assert.deepEqual(result, { goals: 1, names: 2 });
    const call = bodies.get(checksum("Zoo_AddGoal_Trickspot3"))!;
    const at = call.findIndex((t) => t.name() === checksum(GOAL_CAST));
    const cast = call
        .slice(
            at + 3,
            call.findIndex((t, k) => k > at && t.t === 0x06),
        )
        .map((t) => names.get(t.name()!) ?? "");
    assert.deepEqual(cast, ["Elephant_Turd01", "TRG_Elephant_Turd_Dummy"]);
});
