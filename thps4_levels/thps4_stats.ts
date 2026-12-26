// NOT ORIGINAL - THPS4's stat points in the ported career (round C4GOALS; THPS3's are round C3STATS, its converter's
// readCareerStats).
//
// THPS4's skater gets stat points from goals: goal_rewards.qb gives listed goals {reward_stat reward_cash=250}; its
// engine's reward function (Skate4.exe 0x004E9A10) reads goal_rewards[<goal id>] and passes reward_stat (a bare flag
// is 1) to goal_utilities.qb goal_give_rewards, which gives each skater of master_skater_list a point
// (goal_award_stat_point: points_available + 1), says "You got a stat point" and opens the stats screen
// (create_stats_menu, its Done / Back goal_stats_menu_exit). The custom skater starts with every stat 5 and no points
// (skater_profile.qb master_skater_list's `custom`).
// In the ported career:
//   - the career owns its stats (careers/thps4.json `stats`: THPS4's custom skater's - the engine's
//     ported_career, as THPS3's): THPS4's ten, with its stats screen's labels and descriptions (gamemenu.qb
//     stat_names, in its order) - hangtime and flip_speed, no run (round CAREERPHYSICS); and THPS4's physics.qb
//     beside it (careers/thps4_physics.qb, `physics`), the skater physics the career plays with (the pipeline's
//     career_physics.ts);
//   - each goal THPS4 rewards with a stat point is registered with THPS4's reward_stat (rewardRewrite: THUG2's
//     Objective::get_prize_struct gives reward_stat=1 for a goal whose params have the flag - THUG2's goal_rewards has
//     no THPS4 goal);
//   - goal_give_rewards' point goes to the career (AwardStatPoint - the engine's stats_in_career: the career's info),
//     not to THUG2's skater profiles; and its stats screen is THUG2's classic one (the pipeline's career_menus.ts
//     scopeStatsMenu: StatsInCareer), whose Done / Back run THPS4's goal_stats_menu_exit. goal_give_rewards then sets
//     the pad handlers of THPS4's screen's element stats_menu (`SetScreenElementProps id=stats_menu event_handlers=[{pad_back
//     goal_stats_menu_exit}] replace_handlers`): kept, the id naming the career's screen's anchor, THUG2's
//     create_classic_stats_menu's classic_stats_menu container (round PHYS24, port decision D-115 (a); THPS4's
//     stats_menu had only pad_back's sound; the screen's Back already runs goal_stats_menu_exit). Round C4GOALS had left
//     the statement out.

import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

// THPS4's stats (skater_profile.qb's fields).
const THPS4_STATS = [
    "air",
    "hangtime",
    "ollie",
    "speed",
    "spin",
    "switch",
    "flip_speed",
    "rail_balance",
    "lip_balance",
    "manual_balance",
] as const;

export interface CareerStats {
    start: Record<string, number>;
    points_available: number;
    names: { name: string; label: string; description: string }[];
    // (round CAREERRULES) the lowest a stat of the career's skater is lowered to on THPS4's stats screen (STAT_FLOOR)
    floor: number;
    // (round PERSKATER) each skater's own starting stats and points (master_skater_list: every pro's own `info`, the
    // custom skater's) by its name - THPS4 kept each skater's stats apart (its profiles), the career's the same
    skaters: Record<string, Record<string, number>>;
}

// THPS4's stats screen (gamemenu.qb stats_menu_change_stat) lowers a stat no lower than 0 (`if (<Change> < 0)`, `if
// (<stat_value> < 1) return`) nor below stats_menu_get_original_stat_value: the pro's own starting stat (master_skater_list),
// 0 for the custom skater (`if (<name> = custom) return original_stat_value = 0`). The career's stats are its custom
// skater's (careerStats): 0 - THPS4's own floor (SOURCE_STAT_FLOOR).
export const SOURCE_STAT_FLOOR = 0;
// The ported career's floor is 5 - the user's choice, a deliberate difference from THPS4's 0 (docs/careers
// differences.md "Career rules"): no stat of the career, under its game's physics or THUG2's, is lowered below 5.
export const STAT_FLOOR = 5;

// THPS4's physics.qb: staged as careers/<PHYSICS_FILE> (the career's `physics`).
export const PHYSICS_QB = "physics.qb";
export const PHYSICS_FILE = "thps4_physics.qb";

// (round PHYSDIFF) Where THPS4's engine itself - its code, not its physics.qb's values - worked differently from
// THUG2's: the career's `physics.engine`, flags the engine's career_physics.h EngineDifference reads while the career
// runs. Each is THPS4.exe's code at the address beside it.
export const PHYSICS_ENGINE: readonly string[] = [
    "no_robot_rail", // 0x0049C9B0: a grind's start without a robot rail's time and nudge
    "bash_counts_every_press", // 0x004D8210: the bash counts Triangle's presses too
    "bash_sets_speed", // 0x004D8210 (from 0x004C93FD while +0x77C is set, -> 0x004963C0): the bash sets the animation's speed every frame it is on, when 0.05 or more off; the skater's reset turns it on (0x004CEA60 at 0x004CED1F)
    "turn_angle_in_place", // 0x00405730 (from 0x004BFD55, 0x004BA72D, 0x004B85F1): the turn about an axis normalises the axis and flattens / normalises both directions in place - the skater's up and forward rows passed to it come back so
    "no_brake_while_turning", // 0x004BFE30: down and left / right never brakes above 50
    "air_spin_before_lean", // 0x004C0B70: in the air the spin (0x004B80E0) before the lean (0x004B8B90)
    "vert_wall_any_normal", // 0x004C0B70: a vert wall followed onto any face found
    "ceiling_unit_off_hit", // 0x004BEB80: slid along a ceiling into something, a whole unit off the hit along its normal
    "bonk_backs_off_wall", // 0x004BE050: a bonk turns the facing along the wall and puts the skater back off it
    "wallride_while_tricking", // 0x004BE050 / 0x004BF240: the wall ride tried mid-trick or bailing too
    "wall_lean_push_right_time", // 0x004BEDC0: the wall lean push timed from right's press when both are held
    "rail_overshoot_always_carried", // 0x004C4030: past a rail node, the overshoot carried on even onto a shorter segment
    "same_grind_whole_rail", // 0x004B0DF0 (from 0x0049C9B0): a grind anywhere on the last grind's rail is the same rail
    "balance_start_by_kind_only", // 0x004D2BB3: DoBalanceTrick reads kind, buttons, tweak and flags only (manual and nose manual two kinds)
    "balance_cleared_at_reset", // 0x004CEA60: the skater's reset clears every balance
    "exception_ends_balance", // 0x004B5CF0: an exception the skater takes ends its balance trick, but SetExceptionThatPreservesBalanceTrick's
    "ground_turn_float_rate", // 0x004B7DA0: the ground turn's rate a float, the velocity turned by rate x frame unrounded
    "ground_snap_acos_unclamped", // (round TWINTH20) 0x004BBD40 (kept to the ground): acos of the turn at 0x004BC32B calls the static CRT acos 0x00574AD0 unclamped - past 1 by rounding its domain path gives the indefinite (0x5BAF10; _matherr 0x005697E7 returns 0), the reach NaN and the skater kept to the ground. Ported as the vanilla exe has it: PartyMod's partymod.dll patches that call to its own clamp, whose fcom branches without fnstsw / sahf and so always gives 1 (reach the Physics_Ground_Snap_Down minimum) - a PartyMod bug, not THPS4's (as THUG1's precedent). TWINTH16's sf2 K 3242 / sch K 28261 notes were PartyMod's function, so the twin (THPS4 under PartyMod) can't check this path
    "spine_lean", // 0x004B8B90 (axis set by 0x004B93A0): a spine transfer leans at Physics_Spine_Lean_stat, no slerp
    "turns_before_grind", // 0x004C8ED0: a script's Rotate turns (0x004C5970) right after the state, before try_grind (0x004C6270)
    "turn_fixed_rate", // 0x004C5970: a Rotate turn steps (degrees / duration) x frame x pi / 180 each frame until its time is up - no last step cut
    "flip_mirrors_pose", // 0x00478C50: the pose mirrored by the channel's flip bit (set by 0x00479570) each frame, the playing animation too
    "cheat_frame_time", // 0x004C99A0-0x004C9A5D: the skater's frame times Matrix_speed in the air (CheatMatrix / CHEAT_MATRIX), times Sim_speed with CHEAT_SIM
    "cheat_slomo", // 0x004C98CE-0x004C996A: CHEAT_SLOMO on - the game's slow motion at slomo_speed (back to 1 when off), the skater's frame with it
    "script_after_tricks", // 0x004C8ED0: the skater's script (0x00412B90) after the trick checks (0x004B6B70 / 0x004B66E0 / 0x004B6950 / 0x004B72E0), before the bash and the state's step
    "wait_whole_ms", // 0x00507340 (Wait) -> 0x00412F70: a timed wait counted down in whole ms, each Update its frame time truncated (0x00411B60 case 2)
    "jump_speed_before_take_off", // 0x004BCAF0: the Jump member adds its speed (pushed off along the drawn normal +0x3770 in vert air going down) before the take-off - from the ground the jump trigger (0x004B90B0) and the vert air start 0x004B9170
    "ped_ai_own_streams", // (port decision D-107) THPS4's generator (0x00402BF0 / 0x00402C40) is drawn only by THPS4's own code - its 18 callers: the skater's balance (0x0049C9B0), its scripts' random choices, its objects' code (0x0048B770, 0x004A13E0...); the port's stand-ins for people (THUG2's ped AI, the PedLogic component) draw from streams of their own
    "terrain_sound_own_streams", // (port decision D-106) 0x00506550 / 0x005064E0 play a terrain sound by the one entry SetTerrainSfxProperties (0x005099E0 -> 0x00506430) gave the terrain for the table - nothing in their call trees draws from the generator; the port plays THUG2's terrain tables, whose choice among a soundAction array draws (THUG2 0x00444760): it draws from streams of its own
    "cam_anim_skip_by_skater_input", // (round PHYS21) the skater's pad handler 0x004B34F0 ends the skippable camera animations (0x0049D2C0 with 1) on an X press only while neither +0x97A (DisablePlayerInput 0x004D26EA / EnablePlayerInput 0x004D21DA) nor +0x97B (NetDisablePlayerInput) is set; THUG2's 0x00587A50 takes the front end's X whatever the skater's input
    "anim_wait_keeps_other_waits", // (round PHYS25) the skater update checks its WaitAnim (+0x3217, 0x004C9402-0x004C947A) only while the script is blocked (wait type +0x3EC = 3, 0x00410BB0): a script no longer blocked has the flag cleared and is left alone; THUG2's 0x0047E030 lets the script go whatever it waits on
    "frame_end_feeler_plumb", // (round PHYS26) the end-of-frame ground feeler (0x004C7D00) from the position 0.001 along the up (0x00589844) and 8 above (0x00589850) to 4800 below (0x0058AFDC) - nearly plumb, so the 0.001 lift after a ground snap is straight up from where the snap left the skater; THUG2's 0x004F8420 starts it 0.01 along the up and ends it uber_frig_current_height x 12 below
    "friction_in_doubles", // (round PHYS27) THPS4 as played and recorded runs PartyMod's physics fixes ("Fixed broken skater friction when autokick was enabled"): its own functions replace the stance friction 0x004BB200 (called at 0x004C0131 - the exe's scales the velocity by its y over its length, the x87 value left on top at 0x004BB295 being y) and the rolling friction 0x004BB730 (0x004C0138) - THUG2's friction and rolling friction worked in SSE2 doubles, the length's square root as floats, w to 0
    "exceptions_at_object_step", // (round TWINTH18) FlagException 0x004A9DE0 -> 0x004A9BF0 only marks the skater's exception record (+0x10); the exception step (vtable +0x50, 0x004A9B90) runs the marked ones at 0x004C9B2A in the skater update 0x004C8ED0, right after try_grind 0x004C6270 - in the order of the global `Exceptions` (0x004CCA45 -> 0x004AA080), exceptionOrder; THUG2's 0x00460470 jumps the script as the event arrives (alc K 2613: a wall bounce's FlailLeft ran its script inside the bounce)
    "turn_angle_acos_unclamped", // 0x00405730 (acos 0x00574AD0 = _CIacos, unclamped): the turn about an axis NaN when its unit vectors' dot product came out past 1 by rounding - the slope turn 0x004BA620 (0x004BA72D), the side collisions' turn along the wall 0x004BF940 (0x004BFD55, the SetExtraPush rate +0x3768) and the vert air turn 0x004B80E0 (0x004B85F1) then take the sign +1 (0x004BA749 / 0x004BFD65 / 0x004B860D) and the whole step (|angle| < step unordered: 0x004BA790 / 0x004BFDA3 / 0x004B8653)
];

// (round TWINTH18) The skater's exception list: THPS4.exe makes the skater's exception records in the order of the global
// `Exceptions` (tricks.qb; 0x004CCA45 -> 0x004AA080), and its exception step (0x004A9B90) runs the marked ones in that order -
// the career's physics `exceptions`, the engine's exceptions_at_object_step order. Empty without it.
export function exceptionOrder(files: readonly { data: Uint8Array; label: string }[]): string[] {
    for (const file of files) {
        const q = new qb.QbFile(file.data, file.label);
        const list = q.globals.find(([k]) => k.value === checksum("Exceptions"))?.[1];
        if (!Array.isArray(list)) continue;
        return list.flatMap((v) => {
            if (!(v instanceof Name)) return [];
            const text = q.names.get(v.value);
            if (text === undefined)
                throw new FormatError(`${file.label}: Exceptions entry ${v.value.toString(16)} has no name`);
            return [text];
        });
    }
    return [];
}

// THPS4's stats screen's rows (gamemenu.qb stat_names: {name string description}, in its order).
function statNames(files: readonly { data: Uint8Array; label: string }[]): CareerStats["names"] {
    const file = files.find((f) => f.label === "gamemenu.qb");
    if (file === undefined) throw new FormatError("THPS4's scripts\\gamemenu.qb not found");
    const q = new qb.QbFile(file.data, file.label);
    const list = q.globals.find(([k]) => k.value === checksum("stat_names"))?.[1];
    if (!Array.isArray(list)) throw new FormatError("gamemenu.qb: stat_names not found");
    const byChecksum = new Map<number, string>(THPS4_STATS.map((s) => [checksum(s), s]));
    const out: CareerStats["names"] = [];
    for (const row of list) {
        const name = row instanceof Struct ? row.get("name") : undefined;
        const stat = name instanceof Name ? byChecksum.get(name.value) : undefined;
        const label = row instanceof Struct ? row.get("string") : undefined;
        const description = row instanceof Struct ? row.get("description") : undefined;
        if (stat === undefined || typeof label !== "string")
            throw new FormatError("gamemenu.qb: a stat_names row that isn't one of THPS4's stats");
        out.push({ name: stat, label, description: typeof description === "string" ? description : "" });
    }
    if (out.length !== THPS4_STATS.length) throw new FormatError(`gamemenu.qb: ${out.length} stat_names, 10 expected`);
    return out;
}

// (round PERSKATER) Every skater of master_skater_list's own starting stats and points_available, by its name (the file's
// own spelling, lower case).
function skaterStats(q: qb.QbFile, list: readonly qb.QbValue[]): Record<string, Record<string, number>> {
    const out: Record<string, Record<string, number>> = {};
    for (const s of list) {
        const name = s instanceof Struct ? s.get("name") : undefined;
        const text = name instanceof Name ? q.nameOf(name.value) : undefined;
        if (!(s instanceof Struct) || text === undefined) continue;
        const own: Record<string, number> = {};
        for (const stat of [...THPS4_STATS, "points_available"]) {
            const v = s.get(stat);
            if (typeof v === "number" && Number.isInteger(v)) own[stat] = v;
        }
        out[text.toLowerCase()] = own;
    }
    return out;
}

// The career's starting stats: THPS4's custom skater's (skater_profile.qb master_skater_list `name=custom`).
export function careerStats(files: readonly { data: Uint8Array; label: string }[]): CareerStats {
    const file = files.find((f) => f.label === "skater_profile.qb");
    if (file === undefined) throw new FormatError("THPS4's scripts\\skater_profile.qb not found");
    const q = new qb.QbFile(file.data, file.label);
    const list = q.globals.find(([k]) => k.value === checksum("master_skater_list"))?.[1];
    const custom = Array.isArray(list)
        ? list.find(
              (s): s is Struct =>
                  s instanceof Struct &&
                  s.get("name") instanceof Name &&
                  (s.get("name") as Name).value === checksum("custom"),
          )
        : undefined;
    if (custom === undefined) throw new FormatError("skater_profile.qb: master_skater_list's custom skater not found");
    const number = (key: string): number => {
        const v = custom.get(key);
        if (typeof v !== "number" || !Number.isInteger(v)) throw new FormatError(`skater_profile.qb: custom's ${key}`);
        return v;
    };
    const start: Record<string, number> = {};
    for (const stat of THPS4_STATS) start[stat] = number(stat);
    return {
        start,
        points_available: number("points_available"),
        names: statNames(files),
        floor: STAT_FLOOR,
        skaters: skaterStats(q, list as qb.QbValue[]),
    };
}

// (round PERSKATER) What THPS4 kept per skater, as the career's per_skater (the engine's ported_career.h): one career for
// every skater - a save's .CAR held one `career` and one GoalManagerParams (written 0x004DCBC0 / 0x004EB9C0: goals won,
// goal points, cash, the levels bought, isPro, proChallengesUnlocked), whoever skated -, but each skater its own stats and
// stat points (each profile's `info`; a pro starts from its own master_skater_list stats - `start`), and a stat point
// given to every skater (goal_award_stat_point over master_skater_list - points_to_all). (Each pro's own pro challenge -
// the goal tiers' skater_param - is the career's goal_tiers.)
export interface PerSkater {
    progress: boolean;
    stats: boolean;
    points_to_all: boolean;
    start: Record<string, Record<string, number>>;
    source: string;
}
export function perSkater(skaters: Record<string, Record<string, number>>): PerSkater {
    return {
        progress: false,
        stats: true,
        points_to_all: true,
        start: skaters,
        source: "THPS4.exe 0x004DCBC0 / 0x004EB9C0 (one career a save); skater_profile.qb master_skater_list; goal_utilities.qb goal_award_stat_point",
    };
}

// The goals THPS4 rewards with stat points (goal_rewards.qb goal_rewards: <goal id> -> its reward_stat, a bare flag 1),
// by goal id's checksum.
export function statRewards(goalRewards: qb.QbValue | undefined): Map<number, number> {
    const out = new Map<number, number>();
    if (!(goalRewards instanceof Struct)) return out;
    for (const [goal, rewards] of goalRewards.entries) {
        if (goal === null || !(rewards instanceof Struct)) continue;
        const value = rewards.get("reward_stat");
        if (typeof value === "number") out.set(goal.value, value);
        else if (rewards.hasFlag("reward_stat")) out.set(goal.value, 1);
    }
    return out;
}

const REWARD_STAT = checksum("reward_stat");
const FOR_EACH_IN = checksum("ForEachIn");
const AWARD_STAT_POINT = checksum("AwardStatPoint");
const SET_PROPS = checksum("SetScreenElementProps");
const STATS_MENU = checksum("stats_menu");
// The career's stats screen's anchor (THUG2's gamemenu_stats.qb create_classic_stats_menu: its ContainerElement).
export const STATS_SCREEN_ANCHOR = "classic_stats_menu";

// A goal wrapper's call given THPS4's reward_stat for its goal (`points` of them; 1: the bare flag), composed after
// the career's own rewrite of it (`then`).
export function rewardRewrite(
    points: number,
    then: ((toks: scriptPort.Tok[]) => scriptPort.Tok[] | null) | undefined,
): (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null {
    return (toks) => {
        const done = then === undefined ? toks : then(toks);
        if (done === null || done.some((t) => t.name() === REWARD_STAT)) return done;
        let end = done.length;
        while (end > 0 && scriptPort.EOL.includes(done[end - 1]!.t)) end--;
        const i = done[0]!.i;
        const flag = scriptPort.nameTok(REWARD_STAT, i);
        const added =
            points === 1
                ? [flag]
                : [
                      flag,
                      new scriptPort.Tok(0x07, Buffer.alloc(0), i),
                      new scriptPort.Tok(0x17, Buffer.from(Int32Array.of(points).buffer), i),
                  ];
        return [...done.slice(0, end), ...added, ...done.slice(end)];
    };
}

// goal_give_rewards' statements: `ForEachIn master_skater_list do=<award script>` -> `AwardStatPoint` (the career's
// point), `SetScreenElementProps id=stats_menu ...` kept with the career's stats screen's anchor for stats_menu (D-115).
export function rewardStatementRewrites(
    awardScript: number,
): Map<number, (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null> {
    return new Map([
        [
            FOR_EACH_IN,
            (toks) =>
                toks.some((t) => t.name() === awardScript)
                    ? [
                          scriptPort.nameTok(AWARD_STAT_POINT, toks[0]!.i),
                          ...toks.filter((t) => scriptPort.EOL.includes(t.t)).slice(-1),
                      ]
                    : toks,
        ],
        [
            SET_PROPS,
            (toks) =>
                toks.map((t) => (t.name() === STATS_MENU ? scriptPort.nameTok(checksum(STATS_SCREEN_ANCHOR), t.i) : t)),
        ],
    ]);
}
