// NOT ORIGINAL - tests of the THPS4 career's pure parts (no game data): the career JSON from THPS4's level list
// (gamemenu.qb level_select_menu_level_info) and the goal type a wrapper registers.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { type CareerLevel, careerJson, type Thps4LevelInfo, wrapperGoalType } from "./thps4_career.ts";

const level = (goals: string[]): CareerLevel => ({
    goalsScript: "sch_career_goals",
    nodesName: "sch_career_nodes",
    goals,
    text: "",
    scripts: new Map(),
    names: new Map(),
    nodeCount: 0,
    leftOutGoals: [],
    report: [],
});

test("careerJson: THPS4's order and costs, cash levels left out, PreReq recorded", () => {
    // (as gamemenu.qb:4168-4170, 4175: College 0, Kona 8 after SF/Alcatraz, Carnival -1)
    const info: Thps4LevelInfo[] = [
        { text: "College", load: "load_sch", points: 0, after: [], flag: "LEVEL_UNLOCKED_SCH" },
        { text: "San Francisco", load: "load_sf2", points: 8, after: [], flag: "LEVEL_UNLOCKED_SF2" },
        { text: "Kona", load: "load_kon", points: 8, after: ["load_sf2"], flag: "LEVEL_UNLOCKED_KON" },
        { text: "Carnival", load: "load_cnv", points: -1, after: [], flag: "LEVEL_UNLOCKED_CNV" },
    ];
    const levels = ["sch", "sf2", "kon", "cnv"].map((base) => ({
        base,
        name: `thps4_${base}`,
        load: `load_thps4_${base}`,
        display: base,
        result: level([`thps4_${base}_goal_highscore`]),
    }));
    const json = careerJson(info, levels) as { levels: Record<string, unknown>[]; left_out: { what: string }[] };
    assert.deepEqual(
        json.levels.map((l) => [l.level, l.unlock]),
        [
            ["thps4_sch", { kind: "start" }],
            ["thps4_sf2", { kind: "points", points: 8 }],
            ["thps4_kon", { kind: "points", points: 8 }],
        ],
    );
    assert.equal(json.levels[0]!.career_qb, "levels\\thps4_sch\\thps4_sch_career.qb");
    assert.ok(json.left_out.some((l) => l.what === "level Carnival"));
    assert.ok(json.left_out.some((l) => l.what.startsWith("Kona: PreReq_flags (thps4_sf2")));
});

test("wrapperGoalType: the goal_type string a wrapper gives GoalManager_CreateGoalName", () => {
    const name = (s: string) => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), 0);
    const body = [
        name("GoalManager_CreateGoalName"),
        name("goal_type"),
        new Tok(0x07, Buffer.alloc(0), 0),
        new Tok(0x1b, Buffer.from("HighScore\0", "latin1"), 0),
    ];
    assert.equal(wrapperGoalType(body), "HighScore");
    assert.equal(wrapperGoalType([name("goal_type")]), null);
});
