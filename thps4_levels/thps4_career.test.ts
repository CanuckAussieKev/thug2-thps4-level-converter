// NOT ORIGINAL - tests of the THPS4 career's pure parts (no game data): the career JSON from THPS4's level list
// (gamemenu.qb level_select_menu_level_info) and the goal type a wrapper registers.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { type Context, type Source, Thug2, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    animRewrites,
    anyRunner,
    type CareerLevel,
    callLocalCommands,
    callTier,
    careerJson,
    careerMode,
    careerProvided,
    droppedLevelScripts,
    engineNamedLists,
    goalWrapperCallFlags,
    goalWrapperCalls,
    KEPT_IN,
    killZoneScripts,
    namedAnims,
    PREFIX,
    proAnimLists,
    proAnimTypes,
    renames,
    runnerContexts,
    SCREEN_ELEMENT,
    scriptRunners,
    skaterStateAnims,
    skaterStateScripts,
    startupFlags,
    TAKEN_SUFFIX,
    type Thps4LevelInfo,
    wrapperGoalType,
} from "./thps4_career.ts";
import { isCareerMode } from "./thps4_scripts.ts";

const level = (goals: string[]): CareerLevel => ({
    goalsScript: "sch_career_goals",
    nodesName: "sch_career_nodes",
    goals,
    tierGoals: [[], []],
    goalCash: {},
    text: "",
    scripts: new Map(),
    names: new Map(),
    nodeCount: 0,
    leftOutAnims: new Map(),
    animNames: [],
    streams: [],
    vehicles: [],
    models: [],
    pauseText: "",
    rides: false,
    skaterAnims: [],
    assignableTricks: [],
    stringPrefixes: [],
    prefixAudit: [],
    report: [],
});

test("careerJson: THPS4's order and costs, cash levels at the shop's price, PreReq as levels_open", () => {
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
    const json = careerJson(info, levels, new Map([["level_unlocked_cnv", 15000]])) as {
        levels: Record<string, unknown>[];
        left_out: { what: string }[];
    };
    assert.deepEqual(
        json.levels.map((l) => [l.level, l.unlock]),
        [
            ["thps4_sch", { kind: "start" }],
            ["thps4_sf2", { kind: "points", points: 8 }],
            [
                "thps4_kon",
                {
                    kind: "all",
                    of: [
                        { kind: "levels_open", levels: ["thps4_sf2"] },
                        { kind: "points", points: 8 },
                    ],
                },
            ],
            ["thps4_cnv", { kind: "cash", price: 15000 }],
        ],
    );
    assert.equal(json.levels[0]!.career_qb, "levels\\thps4_sch\\thps4_sch_career.qb");
    assert.ok(!json.left_out.some((l) => l.what === "level Carnival"));
    // (no price in the shop's list: left out, with its reason)
    const unpriced = careerJson(info, levels) as { left_out: { what: string }[] };
    assert.ok(unpriced.left_out.some((l) => l.what === "level Carnival"));
    assert.ok(!json.left_out.some((l) => l.what.includes("PreReq_flags")));
    // (round PROGOALS: the pro challenges are ported - not left out; the tiers after the main goals, in order - round
    // PERSKATER: paying spendable points as every THPS4 goal, opened by the career's flags THPS4's goal_give_rewards sets,
    // the pro challenges each its own pro's)
    assert.ok(!json.left_out.some((l) => l.what.includes("pro challenge")));
    type Tier = { flag: string; spendable: boolean; open_flag: string; skater_param?: string; skater_names?: string };
    assert.deepEqual(
        (json as unknown as { goal_tiers: Tier[] }).goal_tiers.map((t) => [
            t.flag,
            t.spendable,
            t.open_flag,
            t.skater_param ?? null,
            t.skater_names ?? null,
        ]),
        [
            [
                "pro_specific_challenge",
                true,
                "PRO_CHALLENGES_UNLOCKED",
                "pro_challenge_pro_name",
                "thps4_goal_pro_last_name_checksums",
            ],
            ["pro_goal", true, "TURNED_PRO", null, null],
        ],
    );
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

test("goalWrapperCalls: wrappers called directly or through the level's own scripts, in call order", () => {
    // (Alcatraz: alc_goals calls Alc_AddGoal_HighScore, which calls AddGoal_HighScore - Alc_scripts.qb; College calls
    // the AddGoal_* wrappers itself - Sch_Scripts.qb:53+)
    const code = (...names: string[]) =>
        Buffer.concat(names.map((n) => Buffer.from([0x16, ...Buffer.from(Uint32Array.of(checksum(n)).buffer), 0x01])));
    const scripts = new Map<number, Uint8Array>([
        [
            checksum("alc_career_goals"),
            code(
                "InMultiplayerGame",
                "Alc_AddGoal_HighScore",
                "thps4_AddGoal_Skate",
                "Alc_AddGoal_Combo",
                "Alc_AddGoal_Left",
            ),
        ],
        [checksum("Alc_AddGoal_HighScore"), code("thps4_AddGoal_HighScore", "Alc_AddGoal_HighScore")],
        [checksum("Alc_AddGoal_Combo"), code("thps4_AddGoal_Combo")],
        [checksum("Alc_AddGoal_Left"), code("thps4_AddGoal_Minigame")],
        [checksum("thps4_AddGoal_HighScore"), code("GoalManager_AddGoal")],
        [checksum("thps4_AddGoal_Skate"), code("GoalManager_AddGoal")],
        [checksum("thps4_AddGoal_Combo"), code("GoalManager_AddGoal")],
    ]);
    const types = new Map([
        [checksum("thps4_AddGoal_HighScore"), "HighScore"],
        [checksum("thps4_AddGoal_Skate"), "Skate"],
        [checksum("thps4_AddGoal_Combo"), "Combo"],
        [checksum("thps4_AddGoal_Minigame"), "Minigame"], // (not translated: left out)
    ]);
    assert.deepEqual(goalWrapperCalls(checksum("alc_career_goals"), scripts, types), ["HighScore", "Skate", "Combo"]);
});

test("goalWrapperCallFlags / callTier: the bare flags a wrapper call passes, its goal tier (round PROGOALS)", () => {
    // (Alc_Scripts.qb Alc_AddGoal_Gaps4: `AddGoal_Gaps4 { CAREER_ONLY pro_specific_challenge unlocked_by_another
    // pro_challenge_pro_name = "Bam" Goal_Flags = [ got_01 ] }`; Sch_Goals' Master goal passes pro_goal)
    const tok = (t: number, payload: Buffer = Buffer.alloc(0)) => Buffer.from([t, ...payload]);
    const nm = (n: string) => tok(0x16, Buffer.from(Uint32Array.of(checksum(n)).buffer));
    const eq = tok(0x07);
    const eol = tok(0x01);
    const scripts = new Map<number, Uint8Array>([
        [
            checksum("alc_career_goals"),
            Buffer.concat([
                nm("thps4_AddGoal_HighScore"),
                eol,
                nm("Alc_AddGoal_Gaps4"),
                eol,
                nm("thps4_AddGoal_Gaps"),
                tok(0x03),
                eol,
                nm("pro_goal"),
                eol,
                tok(0x04),
                eol,
            ]),
        ],
        [
            checksum("Alc_AddGoal_Gaps4"),
            Buffer.concat([
                nm("thps4_AddGoal_Gaps4"),
                tok(0x03),
                eol,
                nm("CAREER_ONLY"),
                eol,
                nm("pro_specific_challenge"),
                eol,
                nm("pro"),
                eq,
                nm("photoguy"),
                eol,
                nm("Goal_Flags"),
                eq,
                tok(0x05),
                nm("got_01"),
                tok(0x06),
                eol,
                tok(0x04),
                eol,
            ]),
        ],
        [checksum("thps4_AddGoal_HighScore"), eol],
        [checksum("thps4_AddGoal_Gaps4"), eol],
        [checksum("thps4_AddGoal_Gaps"), eol],
    ]);
    const types = new Map([
        [checksum("thps4_AddGoal_HighScore"), "HighScore"],
        [checksum("thps4_AddGoal_Gaps4"), "Gaps4"],
        [checksum("thps4_AddGoal_Gaps"), "Gaps"],
    ]);
    const calls = goalWrapperCallFlags(checksum("alc_career_goals"), scripts, types);
    assert.deepEqual(
        calls.map((c) => c.type),
        ["HighScore", "Gaps4", "Gaps"],
    );
    assert.deepEqual(calls[1]!.flags, ["CAREER_ONLY", "pro_specific_challenge"].map(checksum));
    assert.deepEqual(
        calls.map((c) => callTier(c.flags)),
        [0, 1, 2],
    );
});

test("runnerContexts and callLocalCommands: who runs a handed-out script; CreateLocal / KillLocal as Create / Kill", () => {
    // (THPS4 goal_utilities.qb: create_panel_message style=panel_message_new_record; goal_skate_letters.qb Create_skate:
    // `CreateLocal name=<S_obj_id>`, `RunScriptOnObject id=<S_obj_id> bounce_skate_letter`)
    const n = (s: string) => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), 0);
    const op = (t: number) => new Tok(t, Buffer.alloc(0), 0);
    const body = [
        n("CreateLocal"),
        n("name"),
        op(0x07),
        op(0x2d),
        n("S_obj_id"),
        op(0x01),
        n("RunScriptOnObject"),
        n("id"),
        op(0x07),
        op(0x2d),
        n("S_obj_id"),
        n("bounce_skate_letter"),
        op(0x01),
        n("create_panel_message"),
        n("style"),
        op(0x07),
        n("panel_message_new_record"),
        op(0x01),
        n("RunScriptOnScreenElement"),
        n("id"),
        op(0x07),
        n("goal_message"),
        n("kill_panel_message"),
        op(0x01),
        // (round C4COMBO - goal_combo_scripts.qb ComboLetter_GotLetter)
        n("SpawnSkaterScript"),
        n("ComboLetter_GotLetter2"),
        n("params"),
        op(0x07),
        op(0x03),
        n("id"),
        op(0x07),
        op(0x2d),
        n("id"),
        op(0x04),
        op(0x01),
        // (round PHYS22 - goal_utilities.qb goal_play_cam_anim: `MakeSkaterGoto Skater_GoalInit`, a script of pro_anims.qb)
        n("MakeSkaterGoto"),
        n("Skater_GoalInit"),
        op(0x01),
    ];
    const runners = runnerContexts([body]);
    assert.equal(runners.get(checksum("Skater_GoalInit")), "skater");
    assert.equal(runners.get(checksum("ComboLetter_GotLetter2")), "skater");
    assert.equal(runners.get(checksum("bounce_skate_letter")), "object");
    assert.equal(runners.get(checksum("panel_message_new_record")), SCREEN_ELEMENT);
    assert.equal(runners.get(checksum("kill_panel_message")), SCREEN_ELEMENT);
    assert.equal(runners.has(checksum("S_obj_id")), false);
    assert.equal(callLocalCommands(body), 1);
    assert.equal(body[0]!.name(), checksum("Create"));
});

// (round THPS4INTRO)
const nm = (s: string) => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), 0);
const op = (t: number) => new Tok(t, Buffer.alloc(0), 0);
const EQ = op(0x07);
const NL = op(0x01);

test("careerMode: GameModeEquals is_career asks for the ported career", () => {
    const out = careerMode([nm("GameModeEquals"), nm("is_career")])!;
    assert.deepEqual(
        out.map((t) => t.name()),
        [checksum("GameModeEquals"), checksum("is_ported_career")],
    );
});

test("scriptRunners: triggers, RunScriptOnObject, goal params and callers; anything else not known", () => {
    const S = (n: string) => checksum(n);
    const bodies = new Map<number, Tok[]>([
        [S("intro"), [NL, nm("explain"), NL]],
        [S("explain"), [NL, nm("Obj_PlayAnim"), nm("anim"), EQ, nm("Walk"), NL]],
        [S("starter"), [NL, nm("RunScriptOnObject"), nm("id"), EQ, nm("Painter"), nm("hanging"), NL]],
        [S("hanging"), [NL]],
        [
            S("goals"),
            [
                NL,
                nm("AddGoal"),
                op(0x03),
                nm("trigger_obj_id"),
                EQ,
                nm("Pro"),
                nm("trigger_wait_script"),
                EQ,
                nm("waiting"),
                nm("success"),
                EQ,
                nm("won"),
                op(0x04),
                NL,
            ],
        ],
        [S("waiting"), [NL]],
        [S("won"), [NL]],
        [S("spawner"), [NL, nm("SpawnScript"), nm("spawned"), NL]],
        [S("spawned"), [NL, nm("hanging"), NL]],
    ]);
    const runners = scriptRunners(bodies, new Map(), [[S("Photo"), S("intro")]]);
    assert.deepEqual([...runners.get(S("explain"))!], [S("Photo")]);
    assert.deepEqual([...runners.get(S("waiting"))!], [S("Pro")]);
    assert.equal(runners.get(S("won")), null); // (a goal's success script: no object)
    assert.equal(runners.get(S("spawned")), null);
    assert.equal(runners.get(S("hanging")), null); // (called by a script of runners not known too)
    const global = new Map([
        [
            S("params"),
            new Struct([
                [new Name(S("trigger_obj_id")), new Name(S("Pro2"))],
                [new Name(S("goal_start_trigger_script")), new Name(S("won"))],
            ]),
        ],
    ]);
    assert.equal(scriptRunners(bodies, global, []).get(S("won")), null); // (still named by the goals script's success=)
});

test("scriptRunners (round C4TPOSE): a statement on another object runs the script there", () => {
    const S = (n: string) => checksum(n);
    const COLON = op(0x42);
    const LOCAL = op(0x2d);
    const bodies = new Map<number, Tok[]>([
        // (the trigger script hands its partner on: Lon_Bitch BitchName=TRG_Lon_Bitch_Right)
        [S("leftScript"), [NL, nm("start"), nm("BitchName"), EQ, nm("Right"), NL]],
        [S("start"), [NL, LOCAL, nm("BitchName"), COLON, nm("Obj_SwitchScript"), nm("dodge"), NL]],
        [S("dodge"), [NL]],
        [
            S("intro"),
            [NL, nm("Cop"), COLON, nm("Obj_SpawnScript"), nm("active"), NL, nm("Wife"), COLON, nm("react"), NL],
        ],
        [S("active"), [NL, nm("Obj_SetException"), nm("ex"), EQ, nm("x"), nm("scr"), EQ, nm("check"), NL]],
        [S("check"), [NL]],
        [S("react"), [NL]],
    ]);
    const nodes = new Set(["Left", "Right", "Cop", "Wife"].map(S));
    const runners = scriptRunners(bodies, new Map(), [[S("Left"), S("leftScript")]], new Map(), nodes);
    assert.deepEqual([...runners.get(S("dodge"))!], [S("Right")]);
    assert.deepEqual([...runners.get(S("active"))!], [S("Cop")]);
    assert.deepEqual([...runners.get(S("check"))!], [S("Cop")]); // (its exception: on its own object)
    assert.deepEqual([...runners.get(S("react"))!], [S("Wife")]);
});

test("animRewrites: kept when every runner has the animations, else left out with why", () => {
    const S = (n: string) => checksum(n);
    const text = (n: number) =>
        ["Walk", "Talk", "Photo", "Pigeon", "Obj_PlayAnim", "Obj_WaitAnimFinished", "anim"].find((w) => S(w) === n) ??
        String(n);
    const leftOut = new Map<number, Set<string>>();
    let current: number | null = S("a");
    const runners = new Map<number, Set<number> | null>([
        [S("a"), new Set([S("Photo")])],
        [S("b"), new Set([S("Pigeon")])],
        [S("c"), null],
    ]);
    const sets = new Map([[S("Photo"), new Set([S("Walk")])]]);
    const rw = animRewrites(
        () => current,
        runners,
        (n) => sets.get(n) ?? null,
        text,
        leftOut,
    );
    const play = (a: string) => rw.get(S("Obj_PlayAnim"))!([nm("Obj_PlayAnim"), nm("anim"), EQ, nm(a)]);
    assert.notEqual(play("Walk"), null);
    assert.equal(play("Talk"), null);
    assert.notEqual(rw.get(S("Obj_WaitAnimFinished"))!([nm("Obj_WaitAnimFinished")]), null);
    current = S("b");
    assert.equal(play("Walk"), null);
    current = S("c");
    assert.equal(play("Walk"), null);
    assert.deepEqual(
        [...leftOut].map(([k, v]) => [k, [...v]]),
        [
            [S("a"), ["Obj_PlayAnim: Photo hasn't Talk"]],
            [S("b"), ["Obj_PlayAnim: Pigeon has no THPS4 animation set"]],
            [S("c"), ["Obj_PlayAnim: run by objects not known"]],
        ],
    );
});

test("animRewrites (round C4TPOSE): runners of both sexes keep each branch's animations", () => {
    const S = (n: string) => checksum(n);
    const words = ["Man", "Woman", "Ped_M_Clap", "Ped_F_Wave", "Lost", "Obj_PlayAnim", "anim"];
    const text = (n: number) => words.find((w) => S(w) === n) ?? String(n);
    const leftOut = new Map<number, Set<string>>();
    const runners = new Map<number, Set<number> | null>([[S("spectator"), new Set([S("Man"), S("Woman")])]]);
    const sets = new Map([
        [S("Man"), new Set([S("Ped_M_Clap")])],
        [S("Woman"), new Set([S("Ped_F_Wave")])],
    ]);
    const rw = animRewrites(
        () => S("spectator"),
        runners,
        (n) => sets.get(n) ?? null,
        text,
        leftOut,
    );
    const play = (a: string) => rw.get(S("Obj_PlayAnim"))!([nm("Obj_PlayAnim"), nm("anim"), EQ, nm(a)]);
    assert.notEqual(play("Ped_M_Clap"), null);
    assert.notEqual(play("Ped_F_Wave"), null);
    assert.equal(play("Lost"), null);
    assert.deepEqual([...leftOut.get(S("spectator"))!], ["Obj_PlayAnim: Man, Woman haven't Lost"]);
});

test("animRewrites (round PROGOALS): a statement on another object is checked against that object", () => {
    // (`Bike:Obj_PlayAnim anim=Bike_Flip` in the rider's script: the bike's set, not the rider's)
    const S = (n: string) => checksum(n);
    const words = ["Rider", "Bike", "Rider_Flip", "Bike_Flip", "anim"];
    const text = (n: number) => words.find((w) => S(w) === n) ?? String(n);
    const leftOut = new Map<number, Set<string>>();
    let on: number | null = null;
    const sets = new Map([
        [S("Rider"), new Set([S("Rider_Flip")])],
        [S("Bike"), new Set([S("Bike_Flip")])],
    ]);
    const rw = animRewrites(
        () => S("ride"),
        new Map([[S("ride"), new Set([S("Rider")])]]),
        (n) => sets.get(n) ?? null,
        text,
        leftOut,
        null,
        () => on,
    );
    const play = (a: string) => rw.get(S("Obj_PlayAnim"))!([nm("Obj_PlayAnim"), nm("anim"), EQ, nm(a)]);
    assert.notEqual(play("Rider_Flip"), null);
    assert.equal(play("Bike_Flip"), null); // (the rider's own statement: his set hasn't it)
    on = S("Bike");
    assert.notEqual(play("Bike_Flip"), null);
    assert.equal(play("Rider_Flip"), null);
});

test("animRewrites (round C4TPOSE): runners not known keep THPS4's people's animations", () => {
    const S = (n: string) => checksum(n);
    const words = ["Ped_Cop_Idle1", "Hawk_Fly", "Obj_PlayAnim", "anim"];
    const text = (n: number) => words.find((w) => S(w) === n) ?? String(n);
    const play = (personAnim: ((a: number) => boolean) | null, a: string) => {
        const leftOut = new Map<number, Set<string>>();
        const rw = animRewrites(
            () => S("copper"),
            new Map([[S("copper"), null]]),
            () => null,
            text,
            leftOut,
            personAnim,
        );
        return rw.get(S("Obj_PlayAnim"))!([nm("Obj_PlayAnim"), nm("anim"), EQ, nm(a)]);
    };
    const people = (a: number) => a === S("Ped_Cop_Idle1");
    assert.notEqual(play(people, "Ped_Cop_Idle1"), null);
    assert.equal(play(people, "Hawk_Fly"), null);
    assert.equal(play(null, "Ped_Cop_Idle1"), null);
});

const str = (s: string) => new Tok(0x1b, Buffer.from(`${s}\0`, "latin1"), 0);
const local = (s: string) => [op(0x2d), nm(s)];

test("scriptRunners (round C4ANIM): scr= / Obj_SpawnScript hand-offs, <param> calls, goals' trigger objects", () => {
    const S = (n: string) => checksum(n);
    const bodies = new Map<number, Tok[]>([
        [
            S("friend"),
            [NL, nm("Obj_SetException"), nm("Ex"), EQ, nm("SkaterInRadius"), nm("scr"), EQ, nm("alerted"), NL],
        ],
        [S("alerted"), [NL, nm("Obj_PlayAnim"), NL]],
        [S("guard"), [NL, nm("Obj_SpawnScript"), nm("vo"), NL]],
        [S("vo"), [NL]],
        // goal_utilities: `<trigger_wait_script> = waiting`, RunScriptOnObject id=<trigger_obj_id> <...>
        [S("start"), [NL, ...local("trigger_wait_script"), EQ, nm("waiting"), NL]],
        [S("success"), [NL, nm("RunScriptOnObject"), nm("id"), EQ, ...local("trigger_obj_id"), nm("cheer"), NL]],
        [S("waiting"), [NL]],
        [S("cheer"), [NL, nm("runscript"), NL]],
        [S("runscript"), [NL, ...local("script_name"), ...local("script_params"), NL]],
        [S("ollie"), [NL]],
        [S("goals"), [NL, nm("AddGoal"), op(0x03), NL, nm("trigger_obj_id"), EQ, nm("Pro"), op(0x04), NL]],
        [S("minigame"), [NL, nm("AddMinigame"), op(0x03), NL, nm("trigger_obj_id"), EQ, nm("Counter"), op(0x04), NL]],
    ]);
    const lists = new Map<number, QbValue>([
        [S("list"), [new Struct([[new Name(S("script_name")), new Name(S("ollie"))]])]],
        [S("node"), new Struct([[new Name(S("Type")), new Name(S("ollie"))]])], // (a node's Type: no script)
    ]);
    const goalObjects = new Set<number>();
    const runners = scriptRunners(
        bodies,
        lists,
        [
            [S("Friend1"), S("friend")],
            [S("Guard"), S("guard")],
        ],
        new Map(),
        null,
        goalObjects,
    );
    // (round PROGOALS: every goal's trigger object handed back - the career keeps its commands as an at-start object's;
    // round T4MINI2: a minigame's too - no goal kind is left out)
    assert.deepEqual([...goalObjects], [S("Pro"), S("Counter")]);
    assert.deepEqual([...runners.get(S("alerted"))!], [S("Friend1")]);
    assert.deepEqual([...runners.get(S("vo"))!], [S("Guard")]);
    // (every goal's trigger object)
    assert.deepEqual([...runners.get(S("waiting"))!], [S("Pro"), S("Counter")]);
    assert.deepEqual([...runners.get(S("cheer"))!], [S("Pro"), S("Counter")]);
    assert.deepEqual([...runners.get(S("ollie"))!], [S("Pro"), S("Counter")]);
});

test("namedAnims / animRewrites (round C4ANIM): random choices checked, passed-in kept for THPS4 people", () => {
    const S = (n: string) => checksum(n);
    const words = ["Clap", "Cheer", "Talk", "Obj_PlayAnim", "anim", "Pro", "Car", "Ghost", "element"];
    const text = (n: number) => words.find((w) => S(w) === n) ?? String(n);
    // (a random's choices are the tokens its jumps go to: `targets`, by the tokens' source indices)
    const indexed = (toks: Tok[]): Tok[] =>
        toks.map((t, i) => new Tok(t.t, t.p, i, t.t === 0x2f ? [i + 1, i + 3] : null));
    const randomPlay = indexed([nm("Obj_PlayAnim"), nm("anim"), EQ, op(0x2f), nm("Clap"), op(0x2e), nm("Cheer"), NL]);
    assert.deepEqual(namedAnims(randomPlay, text), [S("Clap"), S("Cheer")]);
    // (round BATCH10: a bare flag after the random is a flag, not a choice - core's animValue)
    const flagAfter = indexed([
        nm("Obj_PlayAnim"),
        nm("anim"),
        EQ,
        op(0x2f),
        nm("Clap"),
        op(0x2e),
        nm("Cheer"),
        nm("Cycle"),
        NL,
    ]);
    assert.deepEqual(namedAnims(flagAfter, text), [S("Clap"), S("Cheer")]);
    const passed = [nm("Obj_PlayAnim"), nm("anim"), EQ, ...local("element")];
    assert.equal(namedAnims(passed, text), null);
    const leftOut = new Map<number, Set<string>>();
    let current: number | null = S("pro");
    const runners = new Map<number, Set<number> | null>([
        [S("pro"), new Set([S("Pro"), S("Ghost")])],
        [S("car"), new Set([S("Car")])],
    ]);
    const sets = new Map([[S("Pro"), new Set([S("Clap"), S("Cheer")])]]);
    const rw = animRewrites(
        () => current,
        runners,
        (n) => (n === S("Ghost") ? undefined : (sets.get(n) ?? null)),
        text,
        leftOut,
    );
    const play = rw.get(S("Obj_PlayAnim"))!;
    assert.notEqual(play(randomPlay), null);
    assert.notEqual(play(passed), null); // (Ghost: no such node - runs nothing)
    current = S("car");
    assert.equal(play(passed), null);
});

test("proAnimLists: THPS4's lists of the goals' pros and alternates and its generic one, prefixed - or an empty one", () => {
    const S = (n: string) => checksum(n);
    const bodies = new Map<number, Tok[]>([
        [
            S("sch_career_goals"),
            [
                NL,
                nm("thps4_AddGoal_Tetris"),
                op(0x03),
                nm("pro"),
                EQ,
                str("Tony"),
                nm("alternate_pro"),
                EQ,
                str("Jamie"),
                op(0x04),
                NL,
            ],
        ],
        [S("pro_waits"), [NL, nm("RunScriptOnObject"), op(0x03), nm("type"), EQ, str("wait"), op(0x04), NL]],
        [S("pro_talks"), [NL, nm("RunScriptOnObject"), op(0x03), nm("type"), EQ, str("Talking"), op(0x04), NL]],
    ]);
    const list = [new Struct([[new Name(S("anims")), [new Name(S("Idle"))]]])];
    const globals = new Map<number, unknown>([
        [S("thps4_tony_goal_wait"), new Name(S("thps4_street_wait"))],
        [S("jamie_goal_wait"), list],
        [S("thps4_street_wait"), list],
        [S("thps4_generic_pro_anims_wait"), list],
    ]);
    const out = proAnimLists(
        S("sch_career_goals"),
        bodies,
        globals as Map<number, never>,
        new Map([[S("thps4_AddGoal_Tetris"), "Tetris"]]),
        [...bodies.values()],
        "sch",
    );
    assert.deepEqual(
        [...out.values()].map(([n, v]) => [n, v instanceof Name ? v.value : v]),
        [
            ["thps4_generic_pro_anims_talking", []],
            ["thps4_tony_goal_wait", S("thps4_street_wait")],
            ["thps4_jamie_goal_wait", S("jamie_goal_wait")],
            ["thps4_generic_pro_anims_wait", list],
        ],
    );
});

test("engineNamedLists: a list declared as the career's copy is found by the name the engine formats (round THPS4DRIFT)", () => {
    const lists = new Map<number, [string, never[]]>([
        [1, ["thps4_generic_pro_anims_wait", []]],
        [2, ["sch_goal_kill_midgoal", []]],
    ]);
    assert.equal(
        engineNamedLists(lists, (name) => (name === 1 ? "thps4_global_thps4_generic_pro_anims_wait" : null)),
        "thps4_generic_pro_anims_wait = thps4_global_thps4_generic_pro_anims_wait\n",
    );
});

test("renames (round C4ANIM): a goal file's name that is one of the level's people's takes TAKEN_SUFFIX", () => {
    const S = (n: string) => checksum(n);
    const names = new Map<number, string>([
        [S("Ped_Ollie"), "Ped_Ollie"],
        [S("Ped_Land"), "Ped_Land"],
    ]);
    const source = {
        label: "pro_anims.qb",
        scripts: new Map([
            [S("Ped_Ollie"), []],
            [S("Ped_Land"), []],
        ]),
        globals: new Map(),
        names: new Map(),
    } as unknown as Source;
    const map = renames([source], names, S("sch_goals"), "sch_career_goals", new Set([S("THPS4_ped_ollie")]));
    assert.equal(names.get(map.get(S("Ped_Ollie"))!), `${PREFIX}Ped_Ollie${TAKEN_SUFFIX}`);
    assert.equal(names.get(map.get(S("Ped_Land"))!), `${PREFIX}Ped_Land`);
});

test("anyRunner (round C4HIT): a career script whose object isn't known keeps every object command", () => {
    // (College's set_goal_collect_exception: its Obj_SetInnerRadius - objectproximity - and the kegs' Obj_RotX /
    // Obj_MoveToRelPos - motion - were left out, the frat boys never knocked)
    const [members] = Thug2.memberTable();
    const any = anyRunner({ members });
    for (const c of ["objectproximity", "motion", "object", "sound", "skater", "object class 00649FF4"])
        assert.ok(any.has(c), c);
    for (const who of members.values()) for (const w of who) assert.ok(any.has(w), w);
});

test("isCareerMode: THPS4's IsCareerMode as the ported career's flag", () => {
    const made = isCareerMode([nm("IsCareerMode")])!;
    assert.deepEqual(
        made.map((t) => t.name()),
        [checksum("GameModeEquals"), checksum("is_ported_career")],
    );
});

test("proAnimTypes: the type= a pro's script is run with, on an object (`<obj>:Obj_SpawnScript`) too", () => {
    const name = (n: string) => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(n)).buffer), 0);
    const text = (v: string) => new Tok(0x1b, Buffer.from(`${v}\0`, "latin1"), 0);
    const op = (t: number) => new Tok(t, Buffer.alloc(0), 0);
    const eol = op(0x01);
    // <trigger_obj_id>:Obj_SpawnScript GenericProWaiting params={type="wait"}
    const spawned = [
        op(0x2d),
        name("trigger_obj_id"),
        op(0x42),
        name("Obj_SpawnScript"),
        name("GenericProWaiting"),
        name("params"),
        op(0x07),
        op(0x03),
        name("type"),
        op(0x07),
        text("wait"),
        op(0x04),
        eol,
    ];
    // GoalManager_GetGoalAnimations type="success"
    const asked = [name("GoalManager_GetGoalAnimations"), name("type"), op(0x07), text("Success"), eol];
    // printf type="nope" (not a list asker)
    const other = [name("printf"), name("type"), op(0x07), text("nope"), eol];
    assert.deepEqual(proAnimTypes([spawned, asked, other]), ["success", "wait"]);
});

test("animRewrites (round GOALOUTRO): a runner with no animated model doesn't decide for the people running the script", () => {
    const S = (n: string) => checksum(n);
    const words = ["Pro", "Ghost", "Ped_M_Clap", "Obj_PlayAnim", "anim"];
    const text = (n: number) => words.find((w) => S(w) === n) ?? String(n);
    const leftOut = new Map<number, Set<string>>();
    const runners = new Map<number, Set<number> | null>([[S("shared"), new Set([S("Pro"), S("Ghost")])]]);
    const rw = animRewrites(
        () => S("shared"),
        runners,
        (n) => (n === S("Pro") ? new Set([S("Ped_M_Clap")]) : undefined),
        text,
        leftOut,
    );
    assert.notEqual(rw.get(S("Obj_PlayAnim"))!([nm("Obj_PlayAnim"), nm("anim"), EQ, nm("Ped_M_Clap")]), null);
    assert.equal(leftOut.size, 0);
});

test("droppedLevelScripts: the brought scripts free skate left a statement out of (round THPS4GOALS3)", () => {
    const S = (n: string) => checksum(n);
    const contexts = new Map(["box", "tetris", "plain"].map((n) => [S(n), new Set<Context>(["skater"])]));
    // (a script not brought in free skate isn't the level's: the career brings it anyway)
    const dropped = new Set([S("box"), S("tetris"), S("notBrought")]);
    assert.deepEqual(
        droppedLevelScripts(contexts, dropped),
        [S("box"), S("tetris")].sort((a, b) => a - b),
    );
    assert.deepEqual(droppedLevelScripts(contexts, new Set()), []);
});

test("callLocalCommands: THPS4's AddTextureToVram / RemoveTextureFromVram as the engine's picture commands (round GOALTRICKS 2)", () => {
    const body = [nm("AddTextureToVram"), op(0x01), nm("RemoveTextureFromVram"), op(0x01)];
    assert.equal(callLocalCommands(body), 2);
    assert.equal(body[0]!.name(), checksum("PortedCareer_LoadTexture"));
    assert.equal(body[2]!.name(), checksum("PortedCareer_UnloadTexture"));
});

test("killZoneScripts: the kill zones THPS4 defines run as THPS4's in the career; THUGPRO's own stay the level's (round WATERKILL)", () => {
    // (Alcatraz: agt_WaterKill01Script -> ALC_KillWater; a kill zone THUGPRO added has no THPS4 body)
    const water = checksum("agt_WaterKill01Script");
    const added = checksum("THUGPRO_KillZone01Script");
    const bodies = new Map<number, Tok[]>([[water, []]]);
    assert.deepEqual(killZoneScripts(new Set([water, added]), bodies), [water]);
    for (const m of ["KillSkater", "SK3_KillSkater", "SK3_KillSkater_Water"]) assert.ok(KEPT_IN.includes(m), m);
    // (round PROPROMPT: goal_pro_challenges_unlocked_accept ends with `level_select_change_level <...>` - YES goes to the
    // pro challenge's level; script_port's LEFT_OUT would drop it)
    assert.ok(KEPT_IN.includes("level_select_change_level"));
});

test("careerProvided (round T4MINI2): a level script that is THUGPRO's is not taken where THPS4 has its own", () => {
    const S = (n: string) => checksum(n);
    const level = [S("Jnk_AddGoal_Skate"), S("Jnk_Trashcan"), S("thugpro_helper")];
    const thugpro = new Set([S("Jnk_AddGoal_Skate"), S("thugpro_helper")]);
    const thps4 = new Map([
        [S("Jnk_AddGoal_Skate"), []],
        [S("Jnk_Trashcan"), []],
    ]);
    const shadowed: number[] = [];
    const provided = careerProvided(level, thugpro, thps4, shadowed);
    // (THUGPRO's Jnk_AddGoal_Skate: THPS4's translated by the career; THUGPRO's own helper, which THPS4 hasn't, stays)
    assert.deepEqual([...provided], [S("Jnk_Trashcan"), S("thugpro_helper")]);
    assert.deepEqual(shadowed, [S("Jnk_AddGoal_Skate")]);
});

test("skaterStateAnims (round T4MINI2): the THPS4 clips the skater's scripts play, and PlayAnim another object may run", () => {
    // (minigame_pong.qb Pong_Playing: `PlayAnim Anim = Ped_TP_SkaterIdle Cycle`, run by the skater; MG_TP_TakeShot,
    // spawned on it by the ball, `PlayAnim Anim = Ped_TP_SkaterRunningHit`; a ped's Obj_PlayAnim of a tennis clip)
    const tok = (t: number, payload: Buffer = Buffer.alloc(0)) => Buffer.from([t, ...payload]);
    const nm = (n: string) => tok(0x16, Buffer.from(Uint32Array.of(checksum(n)).buffer));
    const eq = tok(0x07);
    const eol = tok(0x01);
    const out = new Map<number, Uint8Array>([
        [
            checksum("Pong_Playing"),
            Buffer.concat([nm("PlayAnim"), nm("Anim"), eq, nm("Ped_TP_SkaterIdle"), nm("Cycle"), eol]),
        ],
        [
            checksum("MG_TP_TakeShot"),
            Buffer.concat([nm("PlayAnim"), nm("Anim"), eq, nm("Ped_TP_SkaterRunningHit"), eol]),
        ],
        [checksum("MG_TennisPlayer"), Buffer.concat([nm("Obj_PlayAnim"), nm("Anim"), eq, nm("Ped_TP_Idle"), eol])],
        [checksum("Deactivate"), Buffer.concat([nm("Skater"), tok(0x42), nm("SetRollingFriction"), eol])],
    ]);
    const contexts = new Map<number, ReadonlySet<Context>>([
        [checksum("Pong_Playing"), new Set<Context>(["skater"])],
        [checksum("MG_TP_TakeShot"), new Set<Context>(["none"])],
        [checksum("MG_TennisPlayer"), new Set<Context>(["object"])],
        [checksum("Deactivate"), new Set<Context>(["none"])],
    ]);
    const human = new Set(
        ["Ped_TP_SkaterIdle", "Ped_TP_SkaterRunningHit", "Ped_TP_Idle", "Cycle"].map((n) => checksum(n)),
    );
    const text = (n: number) => (n === checksum("Anim") ? "Anim" : "x");
    const got = skaterStateAnims(out, contexts, human, new Set(), text);
    assert.deepEqual([...got.anims], [checksum("Ped_TP_SkaterIdle"), checksum("Ped_TP_SkaterRunningHit")]);
    assert.equal(got.statements, 3);
    // (TakeShot's runner isn't known; the deactivate names the skater)
    assert.deepEqual(got.notSkater, [checksum("MG_TP_TakeShot")]);
});

// (round T3CHEATS4) The flags THPS4 sets at start-up: default_system_startup's SetGlobalFlag outside any if.
test("startupFlags: default_system_startup's SetGlobalFlag outside an if", () => {
    const n = (s: string): number[] => {
        const v = checksum(s);
        return [0x16, v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
    };
    const set = (flag: string): number[] => [...n("SetGlobalFlag"), ...n("flag"), 0x07, ...n(flag), 0x01];
    const bytes = Buffer.from([
        0x23,
        ...n("default_system_startup"),
        0x01,
        ...set("LEVEL_UNLOCKED_SCH"),
        0x25,
        ...n("IsDemo"),
        0x01,
        ...set("LEVEL_UNLOCKED_SF2"),
        0x28,
        0x01,
        0x24,
        0x01,
        0x00,
    ]);
    assert.deepEqual([...startupFlags([{ data: bytes, label: "startup.qb" }])], [checksum("LEVEL_UNLOCKED_SCH")]);
});

test("skaterStateScripts (port decision D-112, round PHYS23): the scripts MakeSkaterGoto / Gosub name, if brought", () => {
    // (goal_utilities.qb goal_play_cam_anim: `MakeSkaterGoto Skater_GoalInit` - pro_anims.qb's, no skater file of the
    // converter's: its NotifyBailDone / SwitchOffAtomic stay, as in a skater state)
    const n = (s: string) => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), 0);
    const op = (t: number) => new Tok(t, Buffer.alloc(0), 0);
    const body = [
        n("MakeSkaterGoto"),
        n("Skater_GoalInit"),
        op(0x01),
        n("MakeSkaterGosub"),
        n("Other_Own"),
        op(0x01),
        n("MakeSkaterGoto"),
        n("Not_Brought"),
        op(0x01),
        n("SpawnSkaterScript"),
        n("Spawned"),
        op(0x01),
    ];
    const defined = new Set([checksum("Skater_GoalInit"), checksum("Other_Own"), checksum("Spawned")]);
    assert.deepEqual(
        [...skaterStateScripts([body], defined)].sort(),
        [checksum("Skater_GoalInit"), checksum("Other_Own")].sort(),
    );
});
