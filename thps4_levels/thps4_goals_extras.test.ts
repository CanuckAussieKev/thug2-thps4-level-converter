// NOT ORIGINAL - tests of round C4GOALS' career parts (no game data): the goals' voice-overs, the win-line script, the
// pause items, the stat-point rewrites, the level's hand-offs and its standing peds.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { levelHandOffs, ownScriptPeds, PREFIX } from "./thps4_career.ts";
import { PAUSE_SCRIPTS, pauseItemsScript } from "./thps4_pause.ts";
import { rewardRewrite, rewardStatementRewrites, statRewards } from "./thps4_stats.ts";
import { goalVoices, winStreamRewrite, winStreamScript } from "./thps4_voice.ts";

const nm = (s: string) => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), 0);
const op = (t: number) => new Tok(t, Buffer.alloc(0), 0);
const key = (s: string) => new Name(checksum(s));

test("goalVoices: start lines, endgoal lines as THUG2's _success, numbered lines; goals without one win randomly", () => {
    const have = new Set(
        [
            "Prof_sch_goal_gaps3",
            "Prof_sch_goal_gaps3_endgoal",
            "Jamie_sch_goal_highscore",
            "Prof_Midgoal01",
            "Prof_Success03",
            "Jamie_Far02",
            "tony_avoid01",
        ].map(checksum),
    );
    const v = goalVoices(["sch_goal_gaps3", "sch_goal_highscore"], ["Prof", "Jamie", "Tony", "tony"], ["avoid"], have);
    assert.equal(v.streams.get(checksum("Prof_sch_goal_gaps3")), checksum("Prof_sch_goal_gaps3"));
    assert.equal(v.streams.get(checksum("Prof_sch_goal_gaps3_success")), checksum("Prof_sch_goal_gaps3_endgoal"));
    assert.equal(v.streams.get(checksum("Jamie_sch_goal_highscore")), checksum("Jamie_sch_goal_highscore"));
    for (const line of ["Prof_Midgoal01", "Prof_Success03", "Jamie_Far02", "tony_avoid01"])
        assert.equal(v.streams.get(checksum(line)), checksum(line));
    assert.equal(v.streams.size, 7);
    assert.deepEqual(v.randomWin, ["sch_goal_highscore"]);
    assert.match(v.report, /of 3 pros/); // (Tony / tony: one)
});

test("the win line: GoalManager_PlayGoalWinStream calls the level's script, which plays THPS4's random Success line", () => {
    const [command, rewrite] = winStreamRewrite("sch");
    assert.equal(command, checksum("GoalManager_PlayGoalWinStream"));
    const out = rewrite([nm("GoalManager_PlayGoalWinStream"), nm("Name"), op(0x07), nm("goal_id"), op(0x01)])!;
    assert.equal(out[0]!.name(), checksum("sch_goal_play_win_stream"));
    assert.equal(out.length, 5);
    const text = winStreamScript("sch", ["sch_goal_a", "sch_goal_b"]);
    assert.match(text, /^script sch_goal_play_win_stream \{\n/);
    assert.match(text, /if \(\(<Name> = sch_goal_a\) or \(<Name> = sch_goal_b\)\)/);
    assert.match(text, /GoalManager_PlayGoalStream <\.\.\.> Type="Success" play_random/);
    assert.equal(
        winStreamScript("sch", []),
        "script sch_goal_play_win_stream {\n    GoalManager_PlayGoalWinStream <...> \n}\n",
    );
});

test("pauseItemsScript: THPS4's career items, each only when the career brought its script", () => {
    assert.equal(PAUSE_SCRIPTS[0], `${PREFIX}RetryCurrentGoal`);
    assert.equal(pauseItemsScript(new Set()), "");
    const all = pauseItemsScript(new Set(PAUSE_SCRIPTS));
    assert.match(all, /^script ported_career_pause_items \{/);
    assert.ok(all.indexOf("END CURRENT RUN") < all.indexOf("RETRY LAST GOAL"));
    assert.ok(all.indexOf("RETRY LAST GOAL") < all.indexOf("END CURRENT GOAL"));
    assert.match(all, /menu_select_script=thps4_RetryCurrentGoal/);
    assert.match(all, /id=menu_end_current_goal pad_choose_script=menu_select/);
    const retry = pauseItemsScript(new Set([PAUSE_SCRIPTS[0]!]));
    assert.ok(retry.includes("RETRY LAST GOAL") && !retry.includes("END CURRENT"));
});

test("stat points: goal_rewards' reward_stat, the wrapper call given it, the point the career's", () => {
    const rewards = new Struct([
        [
            key("sch_goal_highscore"),
            new Struct([
                [null, key("reward_stat")],
                [key("reward_cash"), 250],
            ]),
        ],
        [key("sch_goal_gaps"), new Struct([[key("reward_cash"), 500]])],
        [key("sch_goal_combo"), new Struct([[key("reward_stat"), 2]])],
    ]);
    const points = statRewards(rewards);
    assert.equal(points.get(checksum("SCH_goal_highscore")), 1);
    assert.equal(points.get(checksum("sch_goal_combo")), 2);
    assert.equal(points.has(checksum("sch_goal_gaps")), false);
    const call = [nm("thps4_AddGoal_HighScore"), nm("pro"), op(0x07), nm("x"), op(0x01)];
    const one = rewardRewrite(1, undefined)(call)!;
    assert.deepEqual(
        one.map((t) => t.t),
        [0x16, 0x16, 0x07, 0x16, 0x16, 0x01],
    );
    assert.equal(one[4]!.name(), checksum("reward_stat"));
    const two = rewardRewrite(2, () => call)(call)!;
    assert.equal(two.length, 8);
    assert.equal(two[6]!.p.readInt32LE(0), 2);
    assert.equal(rewardRewrite(1, () => null)(call), null); // (a call the career leaves out stays out)
    const statements = rewardStatementRewrites(checksum(`${PREFIX}goal_award_stat_point`));
    const each = statements.get(checksum("ForEachIn"))!;
    const award = each([
        nm("ForEachIn"),
        nm("master_skater_list"),
        nm("do"),
        op(0x07),
        nm(`${PREFIX}goal_award_stat_point`),
        op(0x01),
    ])!;
    assert.deepEqual(
        award.map((t) => [t.t, t.name()]),
        [
            [0x16, checksum("AwardStatPoint")],
            [0x01, null],
        ],
    );
    const other = [nm("ForEachIn"), nm("list"), nm("do"), op(0x07), nm("something"), op(0x01)];
    assert.equal(each(other), other);
    const props = statements.get(checksum("SetScreenElementProps"))!;
    // (round PHYS24, D-115 (a): kept, stats_menu naming the career's stats screen's anchor)
    assert.deepEqual(
        props([nm("SetScreenElementProps"), nm("id"), op(0x07), nm("stats_menu"), op(0x01)])!.map((t) => t.name()),
        [checksum("SetScreenElementProps"), checksum("id"), null, checksum("classic_stats_menu"), null],
    );
    const plain = [nm("SetScreenElementProps"), nm("id"), op(0x07), nm("other"), op(0x01)];
    assert.deepEqual(props(plain), plain);
});

test("levelHandOffs: the THPS4 scripts the level's scripts name and only the career brings", () => {
    const career = new Map<number, unknown>([
        [checksum("sch_Goal_gaps2_got_1"), []],
        [checksum("Sch_Level_Own"), []],
        [checksum("SkaterInit"), []],
    ]);
    const named = ["sch_Goal_gaps2_got_1", "Sch_Level_Own", "SkaterInit", "Unknown"].map(checksum);
    assert.deepEqual(
        levelHandOffs(named, career, new Set([checksum("Sch_Level_Own")]), new Set([checksum("SkaterInit")])),
        [checksum("sch_Goal_gaps2_got_1")],
    );
    assert.deepEqual(levelHandOffs(undefined, career, new Set(), new Set()), []);
});

test("ownScriptPeds: the level's peds that run their own THPS4 trigger script (round C4RULES2)", () => {
    const names = new Map<number, string>();
    const k = (s: string) => {
        names.set(checksum(s), s);
        return new Name(checksum(s));
    };
    const ped = (name: string, type: string, trigger: string) =>
        new Struct([
            [k("Name"), k(name)],
            [k("Class"), k("Pedestrian")],
            [k("Type"), k(type)],
            [k("TriggerScript"), k(trigger)],
        ]);
    const array = [
        ped("TRG_Tennis", "Ped_M", "TRG_TennisScript"),
        ped("TRG_Generic", "Ped_M", "TRG_GenericScript"),
        ped("TRG_Pigeon", "Anl_Pigeon", "TRG_PigeonScript"),
        ped("TRG_Walker", "Ped_M", "TRG_WalkerScript"),
    ];
    const made = (n: string, script: string) =>
        new Struct([
            [k("Name"), k(n)],
            [k("Class"), k("Pedestrian")],
            [k("TriggerScript"), k(script)],
        ]);
    // (every ped runs its own trigger script - round T4PEDS: the generic ped's too; the walker is a copy of another
    // name; the pigeon, an animal running its own script, is a ped like any other - merge onto v1.34.0)
    const converted = [
        made("TRG_Tennis", "TRG_TennisScript"),
        made("TRG_Generic", "TRG_GenericScript"),
        made("TRG_Pigeon", "TRG_PigeonScript"),
    ];
    assert.deepEqual(
        [...ownScriptPeds(converted, array, names)],
        [checksum("TRG_Tennis"), checksum("TRG_Generic"), checksum("TRG_Pigeon")],
    );
    // (one handing his ped to THPS4's generic ped runs the level's copy in the career too)
    converted.push(made("TRG_Walker", "TRG_WalkerScript"));
    assert.deepEqual(
        [
            ...ownScriptPeds(
                converted,
                array,
                names,
                new Set([checksum("TRG_WalkerScript"), checksum("TRG_GenericScript")]),
            ),
        ],
        [checksum("TRG_Tennis"), checksum("TRG_Pigeon")],
    );
});
