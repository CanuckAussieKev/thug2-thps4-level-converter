// NOT ORIGINAL - THPS4's career in THUG2 (the ported-career framework: the decomp's notes career-framework, the content
// pipeline's menu_level/ported_careers.ts, the engine's game/skate/ported_career). Everything is read from the user's
// THPS4 files; nothing of either game is stored.
//
// Per level, a career .qb (`levels\<level>\<level>_career.qb`) that THUG2 loads only in the ported career, after the
// level's own .qb - so the level's own files, free skate and network games stay as they are:
//   <level>_career_goals    THPS4's own goals script of the level (its Levels.qb goals_script, e.g. sch_goals - the
//                           level's AddGoal_* calls) translated, under the career's name;
//   the goal scripts        THPS4's goal system (scripts\goal_*.qb: the AddGoal_* wrappers, each goal type's params
//                           and scripts, goal_utilities' goal_start / goal_success...) brought along under THPS4-prefixed
//                           names (thps4_AddGoal_HighScore, thps4_Goal_HighScore_GenericParams, thps4_goal_start...), so
//                           nothing of THUG2's of the same name is shadowed: THUG2's goal classes run them (make_goal
//                           picks the class from the params' flags as for THUG2's own goals - THPS4's params carry the
//                           same keys);
//   <level>_career_nodes    the THPS4 nodes those goals use that the free-skate level leaves out (pros and goal peds,
//                           pick-ups, goal waypoints, set pieces), appended to the level's node array by the engine
//                           (PortedCareer_AddNodes) - their Links as node names.
// Every goal kind is ported (round T4MINI: the minigames and their bets - thps4_minigames.ts; round T4MINI2: Kona's tour,
// which THUG2's engine runs as THPS4's did - GoalManager_NextTourSpot, THPS4 0x004EF200 -> 0x004E6C30, is THUG2's
// step_to_next_waypoint over the goal's tour_spots - with THPS4's goal_tour.qb, a goal file like the others).

import * as fs from "node:fs";
import * as path from "node:path";
import { openFlag } from "thug2-level-converter-core/level_port/career_save.ts";
import { recordDrop } from "thug2-level-converter-core/level_port/drop_audit.ts";
import * as nodes from "thug2-level-converter-core/level_port/nodes.ts";
import * as pathSpawns from "thug2-level-converter-core/level_port/path_spawns.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { decodeLatin1, valueText } from "thug2-level-converter-core/lib/text.ts";
import { installPath } from "./install_path.ts";
import type { Thps4Animals } from "./thps4_animals.ts";
import type { CollisionBoxes } from "./thps4_bouncy.ts";
import * as thps4CareerModels from "./thps4_career_models.ts";
import * as thps4Cash from "./thps4_cash.ts";
import { fixGlyphs } from "./thps4_glyphs.ts";
import * as thps4GoalCast from "./thps4_goal_cast.ts";
import * as goalTricks from "./thps4_goal_tricks.ts";
import * as thps4Handoff from "./thps4_handoff.ts";
import * as thps4Jumps from "./thps4_jumps.ts";
import * as thps4Minigames from "./thps4_minigames.ts";
import * as thps4ParticleTextures from "./thps4_particle_textures.ts";
import * as thps4Pause from "./thps4_pause.ts";
import * as pedScripts from "./thps4_ped_scripts.ts";
import * as thps4Pictures from "./thps4_pictures.ts";
import { THPS4_PLATFORM } from "./thps4_platform.ts";
import * as thps4Points from "./thps4_points.ts";
import * as thps4Prefixes from "./thps4_prefixes.ts";
import * as thps4ProTricks from "./thps4_pro_tricks.ts";
import * as thps4Races from "./thps4_races.ts";
import * as thps4Rides from "./thps4_rides.ts";
import { spawnOnObjects } from "./thps4_run_on_object.ts";
import { startRunsWhereReset } from "./thps4_run_state.ts";
import * as thps4Scripts from "./thps4_scripts.ts";
import * as thps4Sounds from "./thps4_sounds.ts";
import * as thps4Stats from "./thps4_stats.ts";
import * as thps4Voice from "./thps4_voice.ts";
import * as vehicleModels from "./vehicle_models.ts";

export const PREFIX = pedScripts.PREFIX;
// THPS4's goal system: its scripts folder's goal files (their scripts and globals get PREFIX).
export const GOAL_FILE = /^goal_.*\.qb$/i;
// THPS4's own files the career brings under PREFIX besides the goal files: pro_anims.qb - the goals' pros' scripts
// (GenericProWaiting / GenericProTalking / GenericProSuccess, GenericPro_LookAtSkater, Ped_Ollie...) and their
// animation lists (street_pro_anims_wait, generic_pro_turn_anims...). THUG2 has scripts and lists of the same names
// playing THUG2's animations (its Tony_goal_wait: Ped_CopClipboard1-4), which THPS4's people haven't - an animation
// their set hasn't plays `default`, THPS4's bind pose: College's Tony Hawk stood in a T-pose (round C4ANIM).
// (round T4MINI: and THPS4's minigame files - the minigames' GenericParams and scripts the goal files' AddMinigame_*
// wrappers register them with, minigame_utilities' shared ones - and betting_guy.qb, the betting guy's that
// goal_utilities' AddBettingGuy names: the goal system's files, as the goal files)
export const CAREER_FILE = /^(goal_.*|minigame_.*|betting_guy|pro_anims)\.qb$/i;
const PRO_ANIMS = "pro_anims.qb";
const ADD_GOAL = checksum("GoalManager_AddGoal");
// (rounds T4MINI, T4MINI2: no goal kind is left out any more. LEFT_OUT_GOALS dropped the wrappers' calls by a name test:
// the minigames and bets - 18 minigames in 6 levels - and Kona's tour, "THUG2 has no tour goal": THUG2 has
// GoalManager_NextTourSpot and the tour's spot stepping, as THPS4.)
// The ped animation commands the career keeps where the animations are the running object's (animRewrites).
export const ANIM_COMMANDS = thps4Scripts.ANIM_COMMANDS;

// THPS4 commands script_port leaves out of level scripts that the career's goal scripts keep (THUG2 has them; in the
// career they are the goals' own: freezing the skater for a goal's intro, the goal panels).
export const KEPT_IN = [
    // (the goals' own: freezing the skater for a goal's intro, the goal panels, the letters' hand-offs, the cameras, the
    // intro's speech box - kept in free skate too since round LEFTOUT34B: thps4_scripts.ts KEPT_IN. Earlier rounds: C4COMBO
    // the letters' SpawnSkaterScript / Goal_GotLetter, THPS4INTRO the cameras, LEFTOUT34 Vibrate / DoFlash /
    // SetMusicVolume)
    ...thps4Scripts.KEPT_IN,
    // (round PROPROMPT: and level_select_change_level - THUG2's script, THPS4's own name for it: the goal system's
    // goal_pro_challenges_unlocked_accept ends with `level_select_change_level <...>` (the "Go there now?" prompt's YES
    // takes the skater to the pro challenge's level). script_port's LEFT_OUT keeps a level script from changing level;
    // here it is THPS4's goal screen doing it, as THPS4 did - the ported career's gate in level_select_change_level
    // (ported_career_level_allowed) still decides which levels load. Left out, YES spent the goal points, set the
    // level's flag and went nowhere)
    "level_select_change_level",
    // (the career's object streams - THPS4's own, the converter's stream pack, core stream_pack.ts - are kept by core
    // script_port itself since round NODROP)
    // (the career's ped animations: kept only where every object running the script has every animation it names -
    // animRewrites; the others left out and listed)
    ...ANIM_COMMANDS,
];

// (rounds PROGOALS, PERSKATER) THPS4's goal tiers after its main goals (the career's goal_tiers - the engine's
// ported_career::open_goal_tiers): its pro challenges (a registration with pro_specific_challenge, e.g. Alcatraz's "Bam's
// Pro Specific Challenge"), then its Master goals (pro_goal, e.g. College's "Get all 4 Master's Lip Gaps"). THPS4's goal
// constructor 0x004E5C10 locked both kinds. Its goal_give_rewards opened them (thps4_points.ts TIER_COMMANDS): the pro
// challenges at 90 goal points (points_to_pro_challenge: GoalManager_UnlockProSpecificChallenges 0x004F1E70 - its flag
// proChallengesUnlocked, here the career's flag open_flag), each only for the skater whose pro it is (the goal's
// pro_challenge_pro_name, its last name in goal_pro_last_name_checksums against the skater's name - skater_param /
// skater_names); the Master goals when the skater's own pro challenge was won after that (GoalManager_TurnPro 0x004F0440:
// isPro). Every first win paid a goal point (0x004E9A10), these goals' too: spendable.
export interface GoalTier {
    flag: string;
    title: string;
    spendable: boolean;
    open_flag: string;
    skater_param?: string;
    skater_names?: string;
}
export const GOAL_TIERS: readonly GoalTier[] = [
    {
        flag: "pro_specific_challenge",
        title: "PRO GOALS",
        spendable: true,
        open_flag: "PRO_CHALLENGES_UNLOCKED",
        skater_param: "pro_challenge_pro_name",
        skater_names: `${PREFIX}goal_pro_last_name_checksums`,
    },
    { flag: "pro_goal", title: "MASTER GOALS", spendable: true, open_flag: "TURNED_PRO" },
];
// A wrapper call's tier: 1 + the first of GOAL_TIERS whose flag it passes, else 0 (a main goal).
export function callTier(flags: readonly number[]): number {
    const k = GOAL_TIERS.findIndex((tier) => flags.includes(checksum(tier.flag)));
    return k + 1;
}

type Rewrite = (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null;

// `GameModeEquals is_career` as THUG2's ported career's flag (is_ported_career - the pipeline's mode_portedcareer has
// is_career=0): THPS4's career test. Only College's intro asks it (Sch_Scripts.qb SCH_Ped_ExplainsGoals: in the
// career, with no goal points yet - the career's own, PortedCareer keeps them apart from THUG2's); no THPS4 goal file
// or other level script names is_career.
const WAIT_FOR_SAVE = checksum("goal_wait_for_save");
const UNLIMITED_TIME = checksum("unlimited_time");
const SHOW_GOAL_TIMER = checksum("show_goal_timer");
const CAN_RETRY_GOAL = checksum("can_retry_goal");
const ACTIVE_WHILE_PAUSED = checksum("active_while_paused");
const IS_CAREER = checksum("is_career");
const IS_PORTED_CAREER = checksum("is_ported_career");
export const careerMode: Rewrite = (toks) =>
    toks.map((t) =>
        t.t === 0x16 && t.name() === IS_CAREER
            ? new scriptPort.Tok(0x16, Buffer.from(Uint32Array.of(IS_PORTED_CAREER).buffer), t.i)
            : t,
    );

// The career's statement rewrites: MakeSkaterGoto kept for the skater scripts THUG2 has (SkaterInit - goal_start's reset
// of the skater -, DropIn...), any other target THPS4's own state brought along (core script_port skaterGotoRewrite -
// round LEFTOUT34B; left out before); a goal wrapper's call without unlimited_time given
// show_goal_timer (round PROGOALS: a pro challenge's call is kept - it was left out before).
// A MakeSkaterGoto to a THPS4 skater script the career brings under its prefix goes to THPS4's own (port decision
// D-110, round PHYS22): the skater state THPS4 ran. Rounds C4GOALUI / C4RULES had sent such a goto to THUG2's script of
// the same name when THUG2 had one (`MakeSkaterGoto Skater_GoalInit`: THUG2's Skater_GoalInit, with its Walk and net
// branches and without THPS4's SetSkaterCamLerpReductionTimer time=0) - a substitution, undone. The career's prefixed
// name is a script the career brings, so the goto is kept (it was left out before round C4GOALUI only because the
// prefixed name wasn't looked for).
// (round C4RULES2: the free-skate port's rule - thps4_scripts.ts skaterGotoRewrite: a holding state left out of a
// restart's trigger script; `holds` / `restarts` / `current` as there)
export function careerRewrites(
    wrappers: Iterable<number>,
    holds: ReadonlySet<number> = new Set(),
    restarts: ReadonlySet<number> = new Set(),
    current: () => number | null = () => null,
): Map<number, Rewrite> {
    const goto = thps4Scripts.skaterGotoRewrite(holds, restarts, current);
    // (the goal's clock: THPS4's engine shows the time left of the first active goal with a time limit - every goal
    // without unlimited_time -, THUG2's only of one with show_goal_timer (GoalManager::update_time_display, the
    // Objective's shows_clock); THPS4's goals have none, so the clock never showed in the ported career. Given here,
    // per call, as THPS4 decides it: a goal of THUG2's own is not touched. Round C4ANIM)
    // (the last goal's RETRY LAST GOAL: THPS4's engine lets any goal that was started be retried - the pause menu's
    // item shows while one was tried and not won; THUG2's engine keeps a goal as the last only when its parameters
    // carry can_retry_goal, as each of its own goals' do. Given here, per call, to every goal. Round C4GOALEND)
    // (a paused goal's active script: THPS4's goal update (THPS4.exe 0x004E69A0) runs it whenever the goal is active -
    // the pause, GoalManager_PauseGoal's +0x44, holds only the clock -, THUG2's (0x00554DD0) not while it is paused. A
    // THPS4 goal that sets its last flag while paused is won by its active script (Alcatraz's skitch launch after its
    // second launch, Distract the Guards): the engine runs it for a goal with active_while_paused. Given here, per
    // call, to every goal. Round T4GOALS2)
    const wrapperCall: Rewrite = (toks) => {
        const flags: number[] = [];
        if (!toks.some((t) => t.name() === UNLIMITED_TIME || t.name() === SHOW_GOAL_TIMER)) flags.push(SHOW_GOAL_TIMER);
        if (!toks.some((t) => t.name() === CAN_RETRY_GOAL)) flags.push(CAN_RETRY_GOAL);
        if (!toks.some((t) => t.name() === ACTIVE_WHILE_PAUSED)) flags.push(ACTIVE_WHILE_PAUSED);
        if (flags.length === 0) return toks;
        let end = toks.length;
        while (end > 0 && scriptPort.EOL.includes(toks[end - 1]!.t)) end--;
        const added = flags.map((f) => new scriptPort.Tok(0x16, Buffer.from(Uint32Array.of(f).buffer), toks[0]!.i));
        return [...toks.slice(0, end), ...added, ...toks.slice(end)];
    };
    // THPS4's "Do you want to save now?" after each goal's rewards (goal_utilities goal_give_rewards: goal_want_to_save,
    // then WaitForEvent goal_wait_for_save): left out (port decision D-114b, the user, 2026-12-18 - replacing D-114,
    // which had kept it): THPS4 on PC asked because it never saved by itself; the ported career saves its own file on
    // every goal won and every reward (PortedCareer, the engine's ported_career.cpp), so either answer left the same save.
    // The dialog's scripts are then never reached. A memory-card save the career's scripts start elsewhere still writes
    // the career's file: saveCareer.
    const saveAsk: Rewrite = () => null;
    const saveWait: Rewrite = (toks) => (toks.some((t) => t.name() === WAIT_FOR_SAVE) ? null : toks);
    const out = new Map<number, Rewrite>([
        [checksum("MakeSkaterGoto"), goto],
        [checksum("GameModeEquals"), careerMode],
        [checksum("IsCareerMode"), thps4Scripts.isCareerMode],
        ...thps4Scripts.PAUSE_REWRITES,
        [checksum(`${PREFIX}goal_want_to_save`), saveAsk],
        [checksum("WaitForEvent"), saveWait],
        // (memcard.qb's: the brought scripts' calls name it with the prefix, whether or not it is brought)
        [checksum("launch_beat_goal_save_game_sequence"), saveCareer],
        [checksum(`${PREFIX}launch_beat_goal_save_game_sequence`), saveCareer],
    ]);
    for (const w of wrappers) out.set(w, wrapperCall);
    return out;
}

const PORTED_CAREER_SAVE = checksum("PortedCareer_Save");
const PAD_BACK_SCRIPT = checksum("pad_back_script");
// THPS4's beat-goal save (`launch_beat_goal_save_game_sequence pad_back_script=<script> ...`: the memory-card save, whose
// way out is <script>) as the ported career's: its file written (PortedCareer_Save - the engine's ported_career.cpp),
// then <script> - for the goal's save dialog goal_save_reject, which closes the menu and fires goal_wait_for_save, the
// event goal_give_rewards waits for. With no pad_back_script, only the save.
export const saveCareer: Rewrite = (toks) => {
    const i = toks[0]!.i;
    const out = [scriptPort.nameTok(PORTED_CAREER_SAVE, i)];
    const at = toks.findIndex((t) => t.name() === PAD_BACK_SCRIPT);
    const after = at >= 0 ? toks[at + 2] : undefined;
    if (after !== undefined && toks[at + 1]!.t === 0x07 && after.name() !== null)
        out.push(new scriptPort.Tok(0x01, Buffer.alloc(0), i), scriptPort.nameTok(after.name()!, i));
    let end = toks.length;
    while (end > 0 && scriptPort.EOL.includes(toks[end - 1]!.t)) end--;
    return [...out, ...toks.slice(end)];
};

// THPS4's CreateLocal / KillLocal (skutils.qb: `create <...>` / `kill <...>` - the goals' S-K-A-T-E / C-O-M-B-O letters,
// pick-ups and props: goal_skate_letters.qb Create_skate, goal_combo_scripts.qb) called as the Create / Kill they pass
// their parameters to, so the translator checks their nodes as any Create / Kill's. A source edit (each statement that
// starts with one), not a translator rewrite: a rewrite's new command isn't the one the translator then checks.
export const LOCAL_COMMANDS: ReadonlyMap<number, number> = new Map([
    [checksum("CreateLocal"), checksum("Create")],
    [checksum("KillLocal"), checksum("Kill")],
    // (round C4CASH: THPS4's cash commands the engine's - thps4_cash.ts)
    ...thps4Cash.COMMAND_EDITS,
    // (round GOALTRICKS 2: THPS4's picture commands the engine's - thps4_pictures.ts)
    ...thps4Pictures.COMMAND_EDITS,
    // (round T4MINI: THPS4's minigame and betting commands the engine's - thps4_minigames.ts)
    ...thps4Minigames.COMMAND_EDITS,
]);
// Where a command is called: a statement's start, or a condition's (after if / elseif / while's `if`, NOT, AND, OR)
// - round T4MINI: THPS4's minigame record and bet tests are conditions (`if GoalManager_CheckMinigameRecord ...`).
const CONDITION_STARTS: ReadonlySet<number> = new Set([0x25, 0x27, 0x39, 0x32, 0x33]);
export function callLocalCommands(body: scriptPort.Tok[]): number {
    let changed = 0;
    for (let k = 0; k < body.length; k++) {
        const tok = body[k]!;
        if (
            tok.t !== 0x16 ||
            (k > 0 && !scriptPort.EOL.includes(body[k - 1]!.t) && !CONDITION_STARTS.has(body[k - 1]!.t))
        )
            continue;
        const to = LOCAL_COMMANDS.get(tok.name()!);
        if (to === undefined) continue;
        body[k] = new scriptPort.Tok(0x16, Buffer.from(Uint32Array.of(to).buffer), tok.i);
        changed += 1;
    }
    return changed;
}

// The goal type a wrapper registers (its `GoalManager_CreateGoalName goal_type = "<type>"`), or null.
export function wrapperGoalType(body: readonly scriptPort.Tok[]): string | null {
    const key = checksum("goal_type");
    for (let k = 0; k + 2 < body.length; k++) {
        const v = body[k + 2]!;
        if (body[k]!.name() === key && body[k + 1]!.t === 0x07 && (v.t === 0x1b || v.t === 0x1c)) {
            const end = v.p.indexOf(0);
            return v.p.subarray(0, end < 0 ? v.p.length : end).toString("latin1");
        }
    }
    return null;
}

// The context of a screen element's own scripts: a panel message's style= script and RunScriptOnScreenElement's script
// run on the element (THUG2's CScreenElement: its members DoMorph / SetProps / GetProps / Die - thug2_members.ts "object
// class 00649FF4" - and CObject's). THPS4's goal panels (goal_utilities.qb: panel_message_new_record morphs, then fires
// panel_message_new_record_done, which goal_play_cam_anim waits for) need them: translated as no object's, their morphs
// were left out, the event fired before the waiter waited, and a won goal never handed the skater back (CAREER4c,
// College's High Score won in the workspace).
export const SCREEN_ELEMENT = scriptPort.addContext(
    "screenelement",
    new Set(["object", "object class 00649FF4"]),
    new Set(),
);

// What a career script whose object isn't known (context none) may run on its object: everything THUG2's objects have
// (every component and object kind a member names). Round C4HIT: such scripts - THPS4's goal data hands them on
// (`scr=` in a goal's object list, a goal param's script run by `RunScriptOnObject id=<id> <param>`), so no rule here
// can name their object - lost every object command: College's kegs never got their radius (goal_collect.qb
// set_goal_collect_exception's Obj_SetInnerRadius: the frat boys were never knocked), nor rose and spun when hit; the
// frat boys' fall lost its Die. Those commands were left out because THUG2 crashed on a member whose component the
// object hasn't; the game now reports that and goes on (src/script_qb/cscript_exec.cpp invoke_method_by_name), and with
// no object at all a member does nothing - so THPS4's own command is kept and runs on whatever runs the script, as in
// THPS4. Scripts with a known object keep that object's rule.
// (round C4RULES: the free-skate port's rule too - thps4_scripts.ts, where it is defined now)
export const anyRunner = thps4Scripts.anyRunner;

// Who runs the scripts the statements of `bodies` hand to something else: a screen element - `style=<script>`,
// `RunScriptOnScreenElement id=.. <script>` -, an object - `RunScriptOnObject id=.. <script>` (the goals' pros and
// pick-ups: goal_utilities.qb GenericProSuccess, goal_skate_letters.qb bounce_skate_letter; their Obj_* members) - or the
// skater - `SpawnSkaterScript <script>` (round C4COMBO: the letters' GotLetter2, whose IsInBail / OnGround are the
// skater's; translated as no object's they were never true) - by the script's first unnamed name. A script handed to
// both a screen element and another counts as the screen element's. (round PHYS22) `MakeSkaterGoto` / `MakeSkaterGosub
// <script>` hand it to the skater too - THPS4's Skater_GoalInit, which goal_play_cam_anim sends the skater to (port
// decision D-110), lives among the pros' scripts in pro_anims.qb; translated as a ped's, its skater commands were left
// out (NotInBail, StopBalanceTrick, ClearTrickQueue, SetRollingFriction, DisablePlayerInput...).
// (`only`: just those commands' hand-offs - skaterStateScripts)
export function runnerContexts(
    bodies: Iterable<readonly scriptPort.Tok[]>,
    only?: ReadonlySet<number>,
): Map<number, scriptPort.Context> {
    const style = checksum("style");
    const commands = new Map<number, scriptPort.Context>(
        (
            [
                [checksum("RunScriptOnScreenElement"), SCREEN_ELEMENT],
                [checksum("RunScriptOnObject"), scriptPort.OBJECT],
                [checksum("SpawnSkaterScript"), scriptPort.SKATER],
                [checksum("MakeSkaterGoto"), scriptPort.SKATER],
                [checksum("MakeSkaterGosub"), scriptPort.SKATER],
            ] as [number, scriptPort.Context][]
        ).filter(([k]) => only === undefined || only.has(k)),
    );
    const out = new Map<number, scriptPort.Context>();
    const put = (name: number, context: scriptPort.Context): void => {
        if (out.get(name) !== SCREEN_ELEMENT) out.set(name, context);
    };
    for (const body of bodies) {
        for (let k = 0; k < body.length; k++) {
            const tok = body[k]!;
            if (tok.t !== 0x16) continue;
            if (only === undefined && tok.name() === style && body[k + 1]?.t === 0x07 && body[k + 2]?.t === 0x16)
                put(body[k + 2]!.name()!, SCREEN_ELEMENT);
            const context = commands.get(tok.name()!);
            if (context === undefined) continue;
            for (let j = k + 1; j < body.length && body[j]!.t !== 0x01 && body[j]!.t !== 0x02; j++) {
                const t = body[j]!;
                if (t.t === 0x2d) {
                    j += 1; // (a local: <name>)
                    continue;
                }
                if (t.t !== 0x16) continue;
                if (body[j + 1]?.t === 0x07) {
                    j += body[j + 2]?.t === 0x2d ? 3 : 2; // (a key and its value)
                    continue;
                }
                put(t.name()!, context);
                break;
            }
        }
    }
    return out;
}

// (round PHYS23, port decision D-112) The scripts the statements of `bodies` make the skater's state - `MakeSkaterGoto` /
// `MakeSkaterGosub <script>` (runnerContexts' skater hand-offs, without SpawnSkaterScript: a spawned script runs beside
// the skater's own) - in `defined` (the career's sources). Such a state is the skater's own script, as a skater file's
// state brought along is (core Translator.skaterStates, round PUSHPED / D-108): it keeps every command THUG2 has that
// LEFT_OUT keeps level scripts from running on the skater. THPS4's Skater_GoalInit (pro_anims.qb, D-110) lost
// NotifyBailDone and `SwitchOffAtomic special_item` - THPS4.exe 0x0050DD00 tells the server the bail is done (message
// 0x45, as THUG2's 0x005A1050), SwitchOffAtomic hides the skater's geometry by name, as THUG2's model member.
export function skaterStateScripts(
    bodies: Iterable<readonly scriptPort.Tok[]>,
    defined: ReadonlySet<number>,
): Set<number> {
    const goto = new Set([checksum("MakeSkaterGoto"), checksum("MakeSkaterGosub")]);
    const out = new Set<number>();
    for (const [name, context] of runnerContexts(bodies, goto))
        if (context === scriptPort.SKATER && defined.has(name)) out.add(name);
    return out;
}

// One THPS4 script file read again for the career (its bytes, so its names can be changed).
interface FileSource {
    data: Buffer;
    label: string;
}

export function goalScriptFiles(thps4Dir: string): FileSource[] {
    const folder = installPath(resolveInstall(thps4Dir, "thps4"), "data", "scripts");
    return fs
        .readdirSync(folder)
        .sort()
        .filter((f) => f.toLowerCase().endsWith(".qb"))
        .map((f) => ({ data: fs.readFileSync(path.join(folder, f)), label: f.toLowerCase() }));
}

// The renames: every script and global a goal file (CAREER_FILE) defines -> PREFIX + its name (PREFIX + its name +
// TAKEN_SUFFIX where that is a name of any level's people - `taken`, thps4_levels allPeopleNames: the checksum ignores
// case, so thps4_Ped_Ollie is THPS4_ped_ollie); THPS4's generic ped's files (round T4PEDS: thps4_ped_scripts.ts
// pedFiles - the same renames as the free-skate level's, which defines them); the level's goals script -> the career's
// name.
export const TAKEN_SUFFIX = pedScripts.TAKEN_SUFFIX;
export function renames(
    sources: readonly scriptPort.Source[],
    names: Map<number, string>,
    goalsScript: number,
    careerGoals: string,
    taken: ReadonlySet<number> = new Set(),
    pedFiles: ReadonlySet<string> = pedScripts.pedFiles(sources),
): Map<number, number> {
    const out = new Map<number, number>();
    const add = (from: number, to: string): void => {
        const value = checksum(to);
        out.set(from, value);
        names.set(value, to);
    };
    for (const s of sources) {
        if (!CAREER_FILE.test(s.label)) continue;
        for (const name of [...s.scripts.keys(), ...s.globals.keys()]) {
            const text = names.get(name) ?? s.names.get(name);
            if (text === undefined) continue;
            if (out.has(name)) continue;
            const to = PREFIX + text;
            add(name, taken.has(checksum(to)) ? to + TAKEN_SUFFIX : to);
        }
    }
    for (const [from, to] of pedScripts.pedRenames(sources, pedFiles, names, taken))
        if (!out.has(from)) out.set(from, to);
    add(goalsScript, careerGoals);
    return out;
}

// (round T4PEDS: renamedSource is thps4_ped_scripts.ts's - the free-skate level renames THPS4's generic ped's files too)
export const renamedSource = pedScripts.renamedSource;

// The goal types of the goal wrappers (`wrapperTypes`: script -> type) that the script `root` calls, directly or through
// the other translated scripts it calls (`scripts`), depth first in the order the calls are written; a wrapper that
// wasn't translated (a goal kind left out) gives nothing. Each script is followed once.
export function goalWrapperCalls(
    root: number,
    scripts: ReadonlyMap<number, Uint8Array>,
    wrapperTypes: ReadonlyMap<number, string>,
): string[] {
    return goalWrapperCallFlags(root, scripts, wrapperTypes).map((c) => c.type);
}

// (round PROGOALS) The same calls with the bare flags each passes its wrapper (`thps4_AddGoal_Gaps4 { ... pro_specific_challenge
// ... }`: the names of the call's parameters - at its structure's top level, or on its line - that no `=` follows or
// precedes): THPS4's goal tier flags are among them (GOAL_TIERS).
export interface WrapperCall {
    type: string;
    flags: number[];
}
export function goalWrapperCallFlags(
    root: number,
    scripts: ReadonlyMap<number, Uint8Array>,
    wrapperTypes: ReadonlyMap<number, string>,
): WrapperCall[] {
    const calls: WrapperCall[] = [];
    const seen = new Set<number>();
    const walk = (name: number): void => {
        if (seen.has(name)) return;
        seen.add(name);
        const code = scripts.get(name);
        if (code === undefined) return;
        const toks = [...scriptPort.plainTokens(code)];
        for (let k = 0; k < toks.length; k++) {
            const [t, p] = toks[k]!;
            if (t !== 0x16) continue;
            const n = scriptPort.u32(p);
            const type = wrapperTypes.get(n);
            if (type === undefined) {
                walk(n);
                continue;
            }
            if (seen.has(n) || !scripts.has(n)) continue;
            seen.add(n);
            calls.push({ type, flags: callFlags(toks, k + 1) });
        }
    };
    walk(root);
    return calls;
}

// The bare names a call passes, from token `from` to its line's end (a structure's lines are inside it).
function callFlags(toks: readonly [number, Buffer][], from: number): number[] {
    const flags: number[] = [];
    let depth = 0;
    for (let k = from; k < toks.length; k++) {
        const [t, p] = toks[k]!;
        if (scriptPort.EOL.includes(t)) {
            if (depth === 0) break;
            continue;
        }
        if (t === 0x03 || t === 0x05) depth += 1;
        else if (t === 0x04 || t === 0x06) depth -= 1;
        else if (t === 0x16 && depth <= 1 && toks[k + 1]?.[0] !== 0x07 && toks[k - 1]?.[0] !== 0x07)
            flags.push(scriptPort.u32(p));
        if (depth < 0) break;
    }
    return flags;
}

// The names a translated script or a global value names.
function namesIn(code: Uint8Array): number[] {
    const out: number[] = [];
    for (const [t, p] of scriptPort.plainTokens(code)) if (t === 0x16) out.push(scriptPort.u32(p));
    return out;
}
// Two prefix use tables as one (each text's keys together).
function mergeUses(
    a: ReadonlyMap<string, ReadonlySet<string>>,
    b: ReadonlyMap<string, ReadonlySet<string>>,
): Map<string, Set<string>> {
    const out = new Map<string, Set<string>>();
    for (const m of [a, b]) for (const [t, k] of m) out.set(t, new Set([...(out.get(t) ?? []), ...k]));
    return out;
}

function valueNames(value: qb.QbValue, out: number[] = []): number[] {
    if (value instanceof Name) out.push(value.value);
    else if (Array.isArray(value)) for (const v of value) valueNames(v, out);
    else if (value instanceof Struct) for (const [, v] of value.entries) valueNames(v, out);
    return out;
}

// The goal params' keys naming a script goal_utilities runs on the goal's trigger_obj_id (THPS4 goal_utilities.qb:
// `RunScriptOnObject id=<trigger_obj_id> <trigger_wait_script>` and the others).
const TRIGGER_SCRIPT_KEYS: ReadonlySet<number> = new Set(
    ["trigger_wait_script", "next_trigger_script", "goal_start_trigger_script", "trigger_success_script"].map(checksum),
);
const TRIGGER_OBJ_ID = checksum("trigger_obj_id");
const RUN_ON_OBJECT = checksum("RunScriptOnObject");
const OBJ_SET_EXCEPTION = checksum("Obj_SetException");
const OBJ_SPAWN_SCRIPT = checksum("Obj_SpawnScript");
const OBJ_SWITCH_SCRIPT = checksum("Obj_SwitchScript");
const SCR = checksum("scr");
// (a node's Type names its kind, not a script: College's pros of Type=Ped_Ollie aren't THPS4's Ped_Ollie script)
const NODE_TYPE = checksum("Type");
const GOTO = checksum("goto");
const NODE_ARRAY = checksum("NodeArray");
// (THPS4's goto keeping the caller's parameters: London's Lon_Copper -> Lon_Copper_Walk; round C4ANIM)
const GOTOS: ReadonlySet<number> = new Set([GOTO, checksum("GotoPreserveParams")]);
const ID = checksum("id");
const TRIGGER_SCRIPT = checksum("TriggerScript");

// The objects (node names) that run each script of `bodies` - null where one of them isn't known. A script runs on:
// the nodes whose TriggerScript it is (`triggers`: [node, script]); `RunScriptOnObject id=<node> <script>`'s node; the
// trigger_obj_id of the goal params (a statement's or structure's, a global's) that name it under TRIGGER_SCRIPT_KEYS;
// and the objects of every script calling it (a statement starting with it, or `goto` it). A goal wrapper's params
// without a trigger_obj_id have the wrapper's own (`defaults`: wrapper -> node - its generic params' trigger_obj_id).
// Round C4ANIM - also the objects of the script that hands it to its own object (`Obj_SpawnScript <script>`,
// `Obj_SetException ... scr=<script>`: College's Sch_Race_Friend_Alerted, the friends' exception); of the scripts that
// call the parameter it is passed under (`<script_name> <script_params>`: THPS4's GenericPro_RunScript runs the pro
// lists' script_name entries - Ped_Ollie...); and `RunScriptOnObject id=<trigger_obj_id> <script>` runs it on every
// goal's trigger object (goal_utilities' GenericProWaiting / GenericProSuccess on the goals' pros).
// Round C4TPOSE - a statement on another object (`<node>:<script>`, `<node>:Obj_SpawnScript <script>`, `<node>:
// Obj_SetException scr=<script>`; `<param>:...` on every node passed anywhere as `<param> = <node>` - London's girls
// hand each other `BitchName`) runs it on that object; Obj_SwitchScript as Obj_SpawnScript.
// (The node array's TriggerScript entries are `triggers`, not a script named elsewhere.) Named anywhere else - a
// SpawnScript, a speech box's pad_choose_script, a parameter set to it, RunScriptOnObject with another id passed in -
// or by nothing, its runners aren't known (null), nor those of what it calls.
export function scriptRunners(
    bodies: ReadonlyMap<number, readonly scriptPort.Tok[]>,
    globals: ReadonlyMap<number, qb.QbValue>,
    triggers: Iterable<readonly [number, number]>,
    defaults: ReadonlyMap<number, number> = new Map(),
    // the level's node names (a `<param>:` prefix's objects are the nodes passed as it); without: every name passed
    nodes: ReadonlySet<number> | null = null,
    // (round PROGOALS) given: filled with every goal's trigger_obj_id (the kept wrappers' calls' and the globals')
    goalObjectsOut: Set<number> | null = null,
): Map<number, Set<number> | null> {
    const direct = new Map<number, Set<number>>();
    const unknown = new Set<number>();
    const callers = new Map<number, Set<number>>(); // callee -> callers
    const add = (script: number, node: number): void => {
        if (!direct.has(script)) direct.set(script, new Set());
        direct.get(script)!.add(node);
    };
    for (const [node, script] of triggers) if (bodies.has(script)) add(script, node);
    const call = (callee: number, caller: number): void => {
        if (!callers.has(callee)) callers.set(callee, new Set());
        callers.get(callee)!.add(caller);
    };
    // the scripts calling a parameter (a statement starting with `<name>`): name -> scripts
    const paramCallers = new Map<number, Set<number>>();
    for (const [script, body] of bodies) {
        body.forEach((t, k) => {
            const lineStart = k === 0 || scriptPort.EOL.includes(body[k - 1]!.t);
            const param = body[k + 1];
            if (!lineStart || t.t !== 0x2d || param?.t !== 0x16) return;
            if (!paramCallers.has(param.name()!)) paramCallers.set(param.name()!, new Set());
            paramCallers.get(param.name()!)!.add(script);
        });
    }
    // the nodes passed under each parameter name (`<param> = <node>`, a statement's or a global's)
    const passed = new Map<number, Set<number>>();
    const pass = (param: number, value: number): void => {
        if (nodes !== null && !nodes.has(value)) return;
        if (!passed.has(param)) passed.set(param, new Set());
        passed.get(param)!.add(value);
    };
    for (const body of bodies.values()) {
        body.forEach((t, k) => {
            const v = body[k + 2];
            if (t.t === 0x16 && body[k + 1]?.t === 0x07 && v?.t === 0x16) pass(t.name()!, v.name()!);
        });
    }
    const walkPassed = (value: qb.QbValue): void => {
        if (Array.isArray(value)) for (const v of value) walkPassed(v);
        else if (value instanceof Struct)
            for (const [k, v] of value.entries) {
                if (k !== null && v instanceof Name) pass(k.value, v.value);
                else walkPassed(v);
            }
    };
    for (const value of globals.values()) walkPassed(value);
    const goalObjects = new Set<number>(); // every trigger_obj_id named
    const goalRuns = new Set<number>(); // the scripts RunScriptOnObject id=<trigger_obj_id> runs
    // a scope's (a statement's or a structure's) `key = <name>` pairs and its trigger_obj_id
    interface Scope {
        object: number | null;
        pairs: [number, number][];
    }
    const settle = (scope: Scope): void => {
        for (const [k, v] of scope.pairs) {
            if (TRIGGER_SCRIPT_KEYS.has(k) && scope.object !== null) add(v, scope.object);
            else if (paramCallers.has(k)) for (const c of paramCallers.get(k)!) call(v, c);
            else unknown.add(v);
        }
    };
    const walkGlobal = (value: qb.QbValue): void => {
        if (Array.isArray(value)) {
            for (const v of value) walkGlobal(v);
            return;
        }
        if (!(value instanceof Struct)) return;
        const scope: Scope = { object: null, pairs: [] };
        for (const [k, v] of value.entries) {
            if (v instanceof Name) {
                if (k !== null && k.value === TRIGGER_OBJ_ID) {
                    scope.object = v.value;
                    goalObjects.add(v.value);
                } else if (k !== null && (k.value === TRIGGER_SCRIPT || k.value === NODE_TYPE)) continue;
                else if (bodies.has(v.value)) scope.pairs.push([k?.value ?? 0, v.value]);
            } else walkGlobal(v);
        }
        settle(scope);
    };
    for (const value of globals.values()) walkGlobal(value);
    for (const [script, body] of bodies) {
        const scopes: Scope[] = [{ object: null, pairs: [] }];
        let lineStart = true;
        let runOn: { id: number | null; target: number | null; seen: boolean; goal: boolean } | null = null;
        let gotoNext = false;
        let command = 0; // (the line's first name)
        let on: Set<number> | null = null; // (the line's `<object>:` prefix's objects)
        const runOnPrefix = (target: number): void => {
            if (on!.size) for (const node of on!) add(target, node);
            else unknown.add(target);
        };
        for (let k = 0; k < body.length; k++) {
            const tok = body[k]!;
            const top = scopes.at(-1)!;
            if (scriptPort.EOL.includes(tok.t)) {
                if (scopes.length === 1) {
                    if (runOn !== null && runOn.target !== null) {
                        if (runOn.id !== null) add(runOn.target, runOn.id);
                        else if (runOn.goal) goalRuns.add(runOn.target);
                        else unknown.add(runOn.target);
                    }
                    runOn = null;
                    settle(top);
                    scopes[0] = { object: null, pairs: [] };
                }
                lineStart = true;
                gotoNext = false;
                if (scopes.length === 1) on = null;
                if (scopes.length === 1) command = 0; // (a structure may span lines: its statement's command kept)
                continue;
            }
            if (tok.t === 0x03) {
                scopes.push({ object: scopes.length === 1 ? (defaults.get(command) ?? null) : null, pairs: [] });
                continue;
            }
            if (tok.t === 0x04) {
                if (scopes.length > 1) settle(scopes.pop()!);
                continue;
            }
            if (tok.t === 0x2d) {
                // (`<param> = <script>`: a goal param's script - TRIGGER_SCRIPT_KEYS, run on the goal's trigger object
                // - or one a script calls by the param)
                const param = body[k + 1]?.name() ?? null;
                const value = body[k + 3];
                if (lineStart && scopes.length === 1 && param !== null && body[k + 2]?.t === 0x42) {
                    on = new Set(passed.get(param) ?? []);
                    k += 2; // (the line's command next)
                    continue;
                }
                if (lineStart && param !== null && body[k + 2]?.t === 0x07 && value?.t === 0x16) {
                    const v = value.name()!;
                    if (bodies.has(v)) {
                        if (TRIGGER_SCRIPT_KEYS.has(param)) goalRuns.add(v);
                        else if (paramCallers.has(param)) for (const c of paramCallers.get(param)!) call(v, c);
                        else unknown.add(v);
                    }
                    k += 3;
                    lineStart = false;
                    continue;
                }
                k += 1; // (a local: <name>)
                lineStart = false;
                continue;
            }
            if (tok.t !== 0x16) continue;
            const name = tok.name()!;
            const keyed = body[k + 1]?.t === 0x07;
            if (keyed) {
                const value = body[k + 2];
                if (value?.t === 0x16) {
                    const v = value.name()!;
                    if (name === TRIGGER_OBJ_ID) {
                        top.object = v;
                        goalObjects.add(v);
                    } else if (runOn !== null && name === ID) runOn.id = v;
                    else if (name === SCR && command === OBJ_SET_EXCEPTION && bodies.has(v)) {
                        if (on !== null) runOnPrefix(v);
                        else call(v, script);
                    } else if (bodies.has(v)) top.pairs.push([name, v]);
                } else if (runOn !== null && name === ID) {
                    runOn.id = null;
                    runOn.goal = value?.t === 0x2d && body[k + 3]?.name() === TRIGGER_OBJ_ID;
                }
                k += value?.t === 0x2d ? 3 : 2;
                lineStart = false;
                continue;
            }
            if (lineStart && scopes.length === 1 && body[k + 1]?.t === 0x42) {
                on = new Set([name]);
                k += 1; // (the line's command next)
                continue;
            }
            if (lineStart || gotoNext) {
                lineStart = false;
                if (scopes.length === 1) command = name;
                if (on !== null && scopes.length === 1 && bodies.has(name)) {
                    runOnPrefix(name);
                    continue;
                }
                if (name === RUN_ON_OBJECT && scopes.length === 1) {
                    runOn = { id: null, target: null, seen: false, goal: false };
                    continue;
                }
                if (GOTOS.has(name)) {
                    gotoNext = true;
                    continue;
                }
                gotoNext = false;
                if (bodies.has(name)) {
                    if (!callers.has(name)) callers.set(name, new Set());
                    callers.get(name)!.add(script);
                }
                continue;
            }
            if (runOn !== null && !runOn.seen && scopes.length === 1) {
                runOn.seen = true;
                if (bodies.has(name)) runOn.target = name;
                continue;
            }
            // (Obj_SpawnScript's / Obj_SwitchScript's script: on the spawning script's object, or the prefix's)
            if (
                (command === OBJ_SPAWN_SCRIPT || command === OBJ_SWITCH_SCRIPT) &&
                scopes.length === 1 &&
                bodies.has(name)
            ) {
                if (on !== null) runOnPrefix(name);
                else call(name, script);
                command = 0;
                continue;
            }
            if (bodies.has(name)) unknown.add(name);
        }
        if (runOn !== null && runOn.target !== null) {
            if (runOn.id !== null) add(runOn.target, runOn.id);
            else if (runOn.goal) goalRuns.add(runOn.target);
            else unknown.add(runOn.target);
        }
        settle(scopes[0]!);
    }
    for (const script of goalRuns) for (const node of goalObjects) add(script, node);
    if (goalObjectsOut !== null) for (const node of goalObjects) goalObjectsOut.add(node);
    // the objects of the callers added, to a fixed point
    const runners = new Map<number, Set<number>>();
    for (const name of bodies.keys()) runners.set(name, new Set(direct.get(name) ?? []));
    for (let grew = true; grew; ) {
        grew = false;
        for (const [callee, from] of callers) {
            const set = runners.get(callee)!;
            for (const c of from) {
                for (const node of runners.get(c) ?? []) {
                    if (!set.has(node)) {
                        set.add(node);
                        grew = true;
                    }
                }
            }
        }
    }
    // not known: named elsewhere, run by nothing known, or called by such a script
    const notKnown = new Set<number>(unknown);
    for (const [name, set] of runners) if (!set.size) notKnown.add(name);
    const calls = new Map<number, number[]>(); // caller -> callees
    for (const [callee, from] of callers) for (const c of from) calls.set(c, [...(calls.get(c) ?? []), callee]);
    const todo = [...notKnown];
    while (todo.length) {
        for (const callee of calls.get(todo.pop()!) ?? []) {
            if (!notKnown.has(callee)) {
                notKnown.add(callee);
                todo.push(callee);
            }
        }
    }
    const out = new Map<number, Set<number> | null>();
    for (const [name, set] of runners) out.set(name, notKnown.has(name) ? null : set);
    return out;
}

// The names of the animations a ped animation statement plays (its `anim...=<name>` parameters, every choice of a
// `anim=random(@a @b)` - round C4ANIM: College's Sch_FratGuy / Sch_SecurityGuard_Listening / Sch_TrashedWaiting), or
// null when one is passed in (`anim=<anim>`) or isn't a name.
export function namedAnims(toks: readonly scriptPort.Tok[], text: (n: number) => string): number[] | null {
    const out: number[] = [];
    for (let k = 1; k + 2 < toks.length; k++) {
        const t = toks[k]!;
        if (t.t !== 0x16 || toks[k + 1]!.t !== 0x07 || !text(t.name()!).toLowerCase().includes("anim")) continue;
        const v = toks[k + 2]!;
        if (v.t !== 0x16 && !scriptPort.RANDOMS.includes(v.t)) return null;
        // (the one value - a name or a random's choices; bare flags after it are flags: core's animValue, round BATCH10.
        // Every name up to the next parameter was read as a choice: JKU_Ped_SkateShop01's flag after its random.)
        const value = scriptPort.animValue(toks, k + 2, scriptPort.randomChoices(toks));
        if (value.params.length || !value.names.length) return null;
        out.push(...value.names);
        k += 2;
    }
    return out;
}

// The career's rewrites of the ped animation commands (ANIM_COMMANDS): a statement kept when every object running the
// script being translated (`runners`, scriptRunners) is a THPS4 person (`anims`: the animations its set can have - its
// reference's in THPS4's allanims, thps4_peds.ts nodeAnims; null for one that isn't, undefined for a name no node of
// the level has - College's TRG_G_COLLECT2_Pro, a goal's trigger_obj_id: it runs nothing) and every animation it names is
// one of some runner's (the script's own branches choose between runners); otherwise left out, and why in `leftOut`
// (script -> reasons). An animation passed in (the pros' lists' `Obj_PlayAnim anim=<element>`) is kept for such objects: the level loads every THPS4 animation the career names
// (CareerLevel.animNames) - one its set still hasn't plays THPS4's `default`, as THPS4 itself did.
export function animRewrites(
    current: () => number | null,
    runners: ReadonlyMap<number, Set<number> | null>,
    anims: (node: number) => ReadonlySet<number> | null | undefined,
    text: (n: number) => string,
    leftOut: Map<number, Set<string>>,
    personAnim: ((anim: number) => boolean) | null = null,
    // (round PROGOALS) the object of the `object:command` being translated, else null (scriptPort Translator.onTarget):
    // its command checked against that object alone - Kona's BMX Doubles' `TRG_BMX_Bike:Obj_PlayAnim Anim=BMX_Backflip`
    // in the rider's script was checked against the rider's set and left out
    target: () => number | null = () => null,
): Map<number, Rewrite> {
    const note = (script: number, why: string): null => {
        if (!leftOut.has(script)) leftOut.set(script, new Set());
        leftOut.get(script)!.add(why);
        return null;
    };
    const check: Rewrite = (toks) => {
        const script = current();
        if (script === null) return null;
        const command = text(toks[0]!.name()!);
        const on = target();
        const objects = on !== null ? new Set([on]) : runners.get(script);
        const named = namedAnims(toks, text);
        if (objects === undefined || objects === null) {
            // (round C4TPOSE: runners not known - London's cops and girls, San Francisco's fisherman and wife, whose
            // scripts are handed on by a passed-in object (`<BitchName>:Obj_SwitchScript`) or a goal's start: kept when
            // what it names is THPS4's people's animations, which the level then loads - played on one of THPS4's
            // people as THPS4 did, on any other object its set's `default` or nothing, as for an animation passed in)
            if (personAnim === null || (named ?? []).some((a) => !personAnim(a)))
                return note(script, `${command}: run by objects not known`);
            return toks;
        }
        const sets: ReadonlySet<number>[] = [];
        for (const node of objects) {
            const set = anims(node);
            if (set === undefined) continue; // (no such object in the level: it runs nothing)
            if (set === null) return note(script, `${command}: ${text(node)} has no THPS4 animation set`);
            sets.push(set);
        }
        // (round C4TPOSE: an animation some runner has is kept - which runner plays it is the script's own choice, as
        // in THPS4: Kona's Kon_Spectator plays Ped_M_* under `Sex=Male`, Ped_F_* under `Sex=Female`, its runners men
        // and a woman. Requiring every runner to have it left both branches empty: nothing played, the bind pose.)
        const missing = (named ?? []).filter((a) => sets.length > 0 && !sets.some((set) => set.has(a)));
        if (missing.length) {
            const who = [...objects]
                .filter((n) => anims(n) !== undefined)
                .map(text)
                .join(", ");
            return note(
                script,
                `${command}: ${who} ${sets.length > 1 ? "have" : "has"}n't ${missing.map(text).join(", ")}`,
            );
        }
        return toks;
    };
    return new Map(ANIM_COMMANDS.map((c) => [checksum(c), check]));
}

// The goal types THPS4's pro scripts ask animation lists for: the `type="<x>"` of the statements that run a pro's
// script or ask for its lists (goal_utilities' RunScriptOnObject ... params={type="midgoal"}, GenericProSuccess's
// GoalManager_GetGoalAnimations type="success") - lower case. A statement on an object (`<object>:<command>`) counts
// by its command: THPS4's RunScriptOnObject is the port's `<trigger_obj_id>:Obj_SpawnScript` by the time the lists are
// found (thps4_run_on_object.ts, round C4PEDANIM) - round C4SPINE: without it only GenericProSuccess's "success" was
// found, and the waiting, talking and mid-goal pros asked THUG2's lists (generic_pro_anims_wait: calls on 4 of its 10
// entries, THPS4's on 1) - College's pros called out over each other.
const LIST_ASKERS: ReadonlySet<number> = new Set(
    ["RunScriptOnObject", "GoalManager_GetGoalAnimations", "SpawnScript", "Obj_SpawnScript"].map(checksum),
);
const MEMBER = 0x42; // `object:command`
export function proAnimTypes(bodies: Iterable<readonly scriptPort.Tok[]>): string[] {
    const out = new Set<string>();
    const type = checksum("type");
    for (const body of bodies) {
        let command = 0;
        let start = 0;
        body.forEach((t, k) => {
            if (k === 0 || scriptPort.EOL.includes(body[k - 1]!.t)) {
                command = t.name() ?? 0;
                start = k;
            } else if (body[k - 1]!.t === MEMBER && k - start <= 3) command = t.name() ?? 0;
            const v = body[k + 2];
            if (!LIST_ASKERS.has(command) || t.name() !== type || body[k + 1]?.t !== 0x07) return;
            if (v === undefined || (v.t !== 0x1b && v.t !== 0x1c)) return;
            const end = v.p.indexOf(0);
            const value = v.p
                .subarray(0, end < 0 ? v.p.length : end)
                .toString("latin1")
                .toLowerCase();
            if (/^[a-z0-9_]+$/.test(value)) out.add(value);
        });
    }
    return [...out].sort();
}

// The pro animation lists as THPS4 finds them, for THUG2 to find. THUG2's GoalManager_GetGoalAnimations (0x0055A470,
// ObjectiveNpc 0x0055F270) and THPS4's (its exe formats "%s_goal_%s" and "generic_pro_anims_%s" alike) look for the
// list <goal name>_<type>, then <pro>_goal_<type>, then take generic_pro_anims_<type> found or not. The pro is the one
// giving the goal as it is asked: the goal's `pro`, or - to the skater who is that pro - its `alternate_pro`, or none
// (round THPS4DRIFT: each goal's list was once settled here from its `pro`, so Tony Hawk met a second Tony Hawk
// waiting as himself, where THPS4's waits with the generic list). THUG2 has lists of THPS4's names playing its own
// animations (Tony_goal_wait: Ped_CopClipboard1-4) that THPS4's people haven't, so the career has THPS4's under
// PREFIX + their name, which the engine finds in a career that has the type's generic list (src/game/goals/goal_ped.cpp):
// every goal's own list under its own name, every pro's and alternate's THPS4 has, and the generic one - an empty list
// where THPS4's is undefined (nothing played, as THPS4 - GenericProTalking's "talking"). The goals: the wrappers the
// goals script `root` calls (through the scripts it calls), their `pro="<name>"` and `alternate_pro="<name>"`.
// Returns name -> [its text, its value].
export function proAnimLists(
    root: number,
    bodies: ReadonlyMap<number, readonly scriptPort.Tok[]>,
    globals: ReadonlyMap<number, qb.QbValue>,
    wrapperTypes: ReadonlyMap<number, string>,
    careerBodies: readonly (readonly scriptPort.Tok[])[],
    level: string,
): Map<number, [string, qb.QbValue]> {
    const proKeys: ReadonlySet<number> = new Set(["pro", "alternate_pro"].map(checksum));
    const goals = new Map<string, Set<string>>(); // goal type (lower) -> the pros who may give it
    const seen = new Set<number>();
    const walk = (script: number): void => {
        if (seen.has(script)) return;
        seen.add(script);
        const body = bodies.get(script) ?? [];
        let command = 0;
        body.forEach((t, k) => {
            const lineStart = k === 0 || scriptPort.EOL.includes(body[k - 1]!.t);
            if (lineStart) {
                command = t.name() ?? 0;
                const type = wrapperTypes.get(command);
                if (type !== undefined) {
                    const pros = goals.get(type.toLowerCase()) ?? new Set<string>();
                    goals.set(type.toLowerCase(), pros);
                    // (the statement's tokens: its structure may span lines)
                    for (let j = k + 1, depth = 0; j + 2 < body.length; j++) {
                        if (body[j]!.t === 0x03) depth += 1;
                        else if (body[j]!.t === 0x04) depth -= 1;
                        else if (depth <= 0 && scriptPort.EOL.includes(body[j]!.t)) break;
                        const v = body[j + 2]!;
                        const key = body[j]!.name();
                        if (
                            key !== null &&
                            proKeys.has(key) &&
                            body[j + 1]!.t === 0x07 &&
                            (v.t === 0x1b || v.t === 0x1c)
                        ) {
                            const end = v.p.indexOf(0);
                            pros.add(
                                v.p
                                    .subarray(0, end < 0 ? v.p.length : end)
                                    .toString("latin1")
                                    .toLowerCase(),
                            );
                        }
                    }
                } else if (bodies.has(command)) walk(command);
            }
        });
    };
    walk(root);
    const isList = (name: number): boolean => {
        let value = globals.get(name);
        for (let hops = 0; value instanceof Name && hops < 8; hops++) value = globals.get(value.value);
        return Array.isArray(value);
    };
    const out = new Map<number, [string, qb.QbValue]>();
    const add = (name: string, value: qb.QbValue): void => void out.set(checksum(name), [name, value]);
    // (THPS4's list `name`, as the sources have it - renamed or not - under PREFIX + name)
    const bring = (name: string): boolean => {
        const renamed = checksum(PREFIX + name);
        if (isList(renamed)) add(PREFIX + name, globals.get(renamed)!);
        else if (isList(checksum(name))) add(PREFIX + name, new Name(checksum(name)));
        else return false;
        return true;
    };
    for (const t of goals.size ? proAnimTypes(careerBodies) : []) {
        for (const [type, pros] of goals) {
            const goal = `${level}_goal_${type}_${t}`;
            if (isList(checksum(goal))) add(goal, globals.get(checksum(goal))!);
            else if (isList(checksum(PREFIX + goal))) add(goal, new Name(checksum(PREFIX + goal)));
            for (const pro of pros) bring(`${pro}_goal_${t}`);
        }
        if (!bring(`generic_pro_anims_${t}`)) add(`${PREFIX}generic_pro_anims_${t}`, []);
    }
    return out;
}

// The lists under the names the engine makes up (proAnimLists'), where the translation declares them as the career's own
// copies (core scopedGlobalName: `thps4_global_<name>`, every script's reference renamed - not the engine's, which
// formats the name): each `<name> = <its copy>`. Without them no goal's list was found since those copies, and every
// waiting pro played THUG2's of the name.
export function engineNamedLists(
    lists: ReadonlyMap<number, readonly [string, qb.QbValue]>,
    copyOf: (name: number) => string | null,
): string {
    return [...lists]
        .flatMap(([name, [text]]) => {
            const copy = copyOf(name);
            return copy === null ? [] : [`${text} = ${copy}\n`];
        })
        .join("");
}

// The scripts a value's `script_name=<script>` entries name (an alias's list followed).
function scriptNameValues(value: qb.QbValue, globals: ReadonlyMap<number, qb.QbValue>, depth = 0): number[] {
    const key = checksum("script_name");
    if (depth > 8) return [];
    if (value instanceof Name) {
        const target = globals.get(value.value);
        return target === undefined ? [] : scriptNameValues(target, globals, depth + 1);
    }
    if (Array.isArray(value)) return value.flatMap((v) => scriptNameValues(v, globals, depth + 1));
    if (!(value instanceof Struct)) return [];
    const out: number[] = [];
    for (const [k, v] of value.entries) {
        if (k !== null && k.value === key && v instanceof Name) out.push(v.value);
        else out.push(...scriptNameValues(v, globals, depth + 1));
    }
    return out;
}

// The THPS4 scripts the converted level's own scripts name but don't have, which the career brings (round C4GOALS): a
// level script hands a goal its part by name - College's banners, TRGP_G_Gaps2_BannerNNScript -> Sch_Gap2_TriggerPoly
// Flagscript=sch_Goal_gaps2_got_N, whose GoalManager_SetGoalFlag is a goal command the free-skate level leaves out (and
// so the script with it). Without the career's copy the name runs nothing and the banner never counted. Only the
// scripts the career may translate (THPS4's level files and goal files under their own names - a goal file's script is
// renamed and so never named by the level); THUG2's own and the level's own are used as they are.
export function levelHandOffs(
    levelNamed: Iterable<number> | undefined,
    careerBodies: ReadonlyMap<number, unknown>,
    levelScripts: ReadonlySet<number>,
    thug2Scripts: ReadonlySet<number>,
): number[] {
    const out = new Set<number>();
    for (const name of levelNamed ?? []) {
        if (careerBodies.has(name) && !levelScripts.has(name) && !thug2Scripts.has(name)) out.add(name);
    }
    return [...out].sort((a, b) => a - b);
}

// (round T4MINI2) The level scripts the career takes as they are (the translator's `provided`): the level's, less those
// whose definition there isn't THPS4's - THUGPRO's (TP-73 writes THUGPRO's goal scripts into the free-skate level, over
// ours or beside them: Shipyard's Jnk_AddGoal_Skate / _Combo / _MedCombo / _ProCombo, which THPS4's Jnk_Goals calls and
// free skate never brought, were THUGPRO's) - where THPS4 has a script of that name (`sourceBodies`): a career runs its
// source game's scripts; THUGPRO's versions are for network games, which never load the career. `shadowed` gets the
// names taken out (the audit's count).
// (round T4MINI2) What the skater's own commands kept in the career need: the THPS4 clips (`human`: its clips on the
// skater's skeleton, goalTricks.humanSkeletonAnims) THUG2's skater hasn't, named by an animation parameter (a key
// saying anim: PlayAnim's Anim=, a script's anim2=) in the scripts the skater runs or that play a clip with PlayAnim;
// and the kept PlayAnim / SetRollingFriction statements, with the scripts another object may run one in (no
// `<object>:` before it, in a script not only the skater runs - the converter's runner "none" is a runner not known).
const PLAY_ANIM = checksum("PlayAnim");
export function skaterStateAnims(
    out: ReadonlyMap<number, Uint8Array>,
    contexts: ReadonlyMap<number, ReadonlySet<scriptPort.Context>>,
    human: ReadonlySet<number>,
    thug2Anims: ReadonlySet<number>,
    text: (n: number) => string,
): { anims: Set<number>; statements: number; notSkater: number[]; named: Set<number> } {
    const commands = new Set(thps4Rides.RIDE_KEPT_IN.map((c) => checksum(c)));
    const anims = new Set<number>();
    let statements = 0;
    const notSkater: number[] = [];
    const named = new Set<number>(); // (every name the skater's scripts write: the globals they hand on among them)
    for (const [script, code] of out) {
        const ctx = [...(contexts.get(script) ?? [])];
        const skaterOnly = ctx.length > 0 && ctx.every((c) => c === scriptPort.SKATER);
        const toks = [...scriptPort.plainTokens(code)];
        // (the skater's scripts: those it runs, and those playing a clip with PlayAnim - THPS4's skater command, only
        // its skater runs it)
        const skaters =
            ctx.includes(scriptPort.SKATER) || toks.some(([t, p]) => t === 0x16 && scriptPort.u32(p) === PLAY_ANIM);
        toks.forEach(([t, p], k) => {
            if (t !== 0x16) return;
            const name = scriptPort.u32(p);
            if (skaters) named.add(name);
            if (commands.has(name)) {
                statements++;
                const onObject = toks[k - 1]?.[0] === 0x42; // (`<object>:command`)
                if (!onObject && !skaterOnly && !notSkater.includes(script)) notSkater.push(script);
            }
            if (!skaters || toks[k + 1]?.[0] !== 0x07) return;
            const value = toks[k + 2];
            if (value?.[0] !== 0x16 || !text(name).toLowerCase().includes("anim")) return;
            const anim = scriptPort.u32(value[1]);
            if (human.has(anim) && !thug2Anims.has(anim)) anims.add(anim);
        });
    }
    return { anims, statements, notSkater, named };
}

export function careerProvided(
    levelScripts: Iterable<number>,
    notSource: ReadonlySet<number>,
    sourceBodies: ReadonlyMap<number, unknown>,
    shadowed: number[] = [],
): Set<number> {
    const out = new Set<number>();
    for (const s of levelScripts) {
        if (notSource.has(s) && sourceBodies.has(s)) shadowed.push(s);
        else out.add(s);
    }
    return out;
}

// (round WATERKILL) The kill zones' trigger scripts the career runs as THPS4's: the free-skate level writes a kill
// zone's trigger script as one THUG2 kill command line (core nodes.killScripts: the script followed with no goal on -
// an `if GoalManager_GoalIsActive` read false -, or THUGPRO's TP-76 kill zone), and the career used it as it was.
// Alcatraz's water (agt_WaterKill01Script... -> ALC_KillWater -> Alc_KillSkater Water) restarts the skater at the
// active goal's own restart node (the tram skitch launch: TRG_G_Gap_RestartNode, the tram made again) and only with no
// goal on at the level's: the career always took that last branch. In a ported career the source game's scripts
// decide (THUGPRO's kill zones are its levels' net games'): every such script THPS4 defines (`bodies`) is translated
// again from THPS4's body, run on the skater as a trigger, and its copy replaces the level's in the career only. A
// kill zone THUGPRO added (no THPS4 body) stays the level's.
export function killZoneScripts(
    killZones: ReadonlySet<number>,
    bodies: ReadonlyMap<number, readonly scriptPort.Tok[]>,
): number[] {
    return [...killZones].filter((s) => bodies.has(s)).sort((a, b) => a - b);
}

// (rounds TETRIS, THPS4GOALS3) The level's scripts whose free-skate translation left a statement out: the free-skate
// translation is made for a world without the career - THPS4's goal commands left out of every script it brings
// (PC-THPS4-8's left_out_commands), a statement passing a node only the career makes left out ("node not converted") -
// and the career used the level's translations as they were. San Francisco's ledge and rail triggers call
// SF2_Tetris_TrickCheck, whose `GoalManager_EditGoal params={trick_flag=1}` tells the trick-list goal a trick went into
// or off the ledge (THUG2's trick-list goal checks the landed tricks only while its trick_flag is set -
// skate/trick_goals.cpp FallingTricksGoal::check_tricks); its tackle boxes' trigger scripts (TRGP_Fisherman0n_BoxScript)
// were empty, their call passing the closed box the seal goal creates. Every script the free-skate translation
// brought (`contexts`) and left something out of (`dropped`: thps4_scripts.ts DropRecordingTranslator): the career
// translates it again, in the contexts the level ran it in, and its copy replaces the level's in the career only.
// (Before, round TETRIS took only the scripts with a statement of a PC-THPS4-8 command - goalCommandScripts.)
export function droppedLevelScripts(
    contexts: ReadonlyMap<number, ReadonlySet<scriptPort.Context>>,
    dropped: ReadonlySet<number>,
): number[] {
    return [...contexts.keys()].filter((s) => dropped.has(s)).sort((a, b) => a - b);
}

// The level's peds running their own THPS4 trigger script (the free-skate level's node carries THPS4's TriggerScript:
// thps4_scripts.ts Nodes, every ped - round C4RULES2, every mode; round T4PEDS, those handed to THPS4's generic ped
// too). In the career
// they are made as the career's scripted peds under their own names, so the career's copy replaces the level's
// (PortedCareer_AddNodes: a career node of a level node's name takes its place), and their scripts are translated
// again for the career (its goal commands, streams and speech boxes - the free-skate translation leaves those out):
// College's tennis players, basketball players, jocks, its intro photographer. Before, free skate made these peds
// standing THUG2 peds (thps4_ped_stand) and the career took the ones whose script called a script the career brings
// (runsOwn); College's intro photographer was the career's by name (CAREER_ONLY_PEDS). THPS4's animals are peds like
// any other here (merge onto v1.34.0: they ran their own scripts in free skate since round C4ANIMALS, but were left out
// of the career's copies by their names' "anl_" prefix - Zoo's elephants kept the free-skate translation in the career).
// `genericAi`: the scripts handing their ped to THPS4's generic ped (thps4_ped_scripts.genericAiScripts): it runs the
// level's translation of THPS4's generic ped in every mode (round T4PEDS; before, THUG2's ped AI stood in for it).
export function ownScriptPeds(
    converted: readonly Struct[],
    array: readonly qb.QbValue[],
    names: ReadonlyMap<number, string>,
    genericAi: ReadonlySet<number> = new Set(),
): Set<number> {
    const runs = new Map<number, number>();
    for (const n of converted) {
        const name = n.get("Name");
        const script = n.get("TriggerScript");
        if (name instanceof Name && script instanceof Name && nodes.classOf(n, names) === "pedestrian")
            runs.set(name.value, script.value);
    }
    const out = new Set<number>();
    for (const n of array) {
        if (!(n instanceof Struct) || nodes.classOf(n, names) !== "pedestrian") continue;
        const name = n.get("Name");
        const trigger = n.get("TriggerScript");
        if (!(name instanceof Name) || !(trigger instanceof Name) || runs.get(name.value) !== trigger.value) continue;
        if (genericAi.has(trigger.value)) continue;
        out.add(name.value);
    }
    return out;
}

export interface CareerInput {
    thps4: string;
    port: thps4Scripts.Port;
    files: readonly FileSource[]; // goalScriptFiles(): THPS4's scripts folder
    levelFiles: readonly string[]; // the level's own .qb files (its node array's, its _scripts.qb)
    array: readonly qb.QbValue[]; // THPS4's node array
    names: Map<number, string>;
    sectors: ReadonlySet<number>;
    collisionBoxes?: CollisionBoxes; // (round THPS4DRIFT) the collision objects' boxes: the bouncy objects' sizes
    converted: readonly Struct[]; // the free-skate level's nodes (and its peds and cars)
    // the Vehicles whose THPS4 model THUG2 has (vehicle_models.ts): the career's cars made as the level's are
    vehicleModels?: ReadonlyMap<number, thps4Scripts.VehicleModel> | undefined;
    // (round FLOATGOAL) the scripts the Vehicles' THPS4 models hand the skater, by the Vehicle's node name
    // (vehicle_models.ts modelScripts): brought for each kept Vehicle, run on the skater
    modelScripts?: ReadonlyMap<number, vehicleModels.ModelScripts> | undefined;
    levelScripts: ReadonlySet<number>; // the scripts the level's .qb defines (used as they are)
    // (round T4MINI2) those of them that are THUGPRO's (TP-73's goal scripts): not THPS4's, whatever their names -
    // careerProvided
    levelThugpro?: ReadonlySet<number> | undefined;
    // (round NODROP) the objects those scripts create (script_port objectsCreated): `name:` statements on them are kept
    levelCreated?: { names: Iterable<number>; prefixes: Iterable<string> } | undefined;
    // (rounds TETRIS, THPS4GOALS3) the free-skate translation's scripts with their contexts, and those it left a
    // statement out of: droppedLevelScripts
    freeSkateContexts?: ReadonlyMap<number, ReadonlySet<scriptPort.Context>> | undefined;
    freeSkateDropped?: ReadonlySet<number> | undefined;
    // (round WATERKILL) the level's trigger scripts the free-skate level made a kill zone's command line (core
    // nodes.killScripts, THUGPRO's TP-76): the career runs THPS4's own instead - killZoneScripts
    killZones?: ReadonlySet<number> | undefined;
    // every name the level's .qb scripts name (round C4GOALS: levelHandOffs - the THPS4 scripts they call that only the
    // career brings)
    levelNamed?: ReadonlySet<number> | undefined;
    struct: Struct | undefined; // THPS4's level structure (Levels.qb level_<x>)
    level: string; // the converted level's name (sch)
    // the career nodes' peds made THPS4's own people (their node names THPS4's; the names table the career's): how many
    people?: ((careerNodes: Struct[], names: Map<number, string>) => number) | undefined;
    // a THPS4 node's animations as THPS4's own person, null when not known (thps4_peds.ts nodeAnims) - for the ped
    // animation commands (animRewrites); without it they are all left out
    anims?: ((node: number) => ReadonlySet<number> | null | undefined) | undefined;
    // whether an animation is one of THPS4's people's (a man's or a woman's set) - for the ped animation commands of
    // scripts whose runners aren't known (animRewrites)
    personAnim?: ((anim: number) => boolean) | undefined;
    // THPS4's load script (lower case) -> the converted level's name, for every level of the run (round C4PROPTS: the career's
    // level table - thps4_points.ts); without it the table is left as THUG2's
    levelNames?: ReadonlyMap<string, string> | undefined;
    // the names a rename must not take: every level's people's globals (thps4_levels allPeopleNames - their profiles...)
    taken?: ReadonlySet<number> | undefined;
    // (round C4ANIMALS) THPS4's animals as themselves (thps4_animals.ts): the career's made as the level's are
    animals?: Thps4Animals | null | undefined;
}

export interface CareerLevel {
    goalsScript: string; // <level>_career_goals
    nodesName: string; // <level>_career_nodes
    goals: string[]; // the goal ids the goals script registers (<level>_goal_<type>, as THPS4's GoalManager_CreateGoalName)
    // (round PROGOALS) the goals of each tier after the main one (GOAL_TIERS' order); the rest are main goals
    tierGoals: string[][];
    goalCash: Record<string, number>; // (round C4CASH) what each of them pays in cash (goal_rewards.qb reward_cash)
    // (round CAREERUI) the level's cash icons' career flags, in icon order (THPS4's game progress: CASH ICONS n / total)
    cashIcons?: string[];
    text: string; // NeverScript: the globals and the career nodes
    scripts: Map<number, Buffer>;
    names: Map<number, string>;
    nodeCount: number;
    // the ped animation commands left out (animRewrites): script -> reasons
    leftOutAnims: Map<string, string[]>;
    // every name the career's scripts and globals name - the level's THPS4 animation sets load those that are their
    // animations (thps4_peds.ts animScripts' `more`): the pros' lists, the goal peds' scripts (round C4ANIM)
    animNames: number[];
    // the streams the career's scripts play on objects (Obj_PlayStream <name>), for the stream pack
    streams: number[];
    // the career nodes that are Vehicles of THPS4's models (their models written by the level's converter)
    vehicles: number[];
    // THPS4's models the career's scripts name (vehicle_models' form: Arrow/Arrow.mdl), for the level's converter to write
    models: string[];
    // NeverScript of the level's pause menu items (thps4_pause.ts), empty when the career brought none of their scripts
    pauseText: string;
    // whether a goal puts the skater on a ride (thps4_rides.ts): the level loads the ride animations
    rides: boolean;
    // (round SPECIALTRICK) THPS4's skater animations the brought tricks play that THUG2's skater hasn't (their names):
    // the content pipeline's thps4_skater retargets them (careerJson skater_anims), the level loads them as the rides'
    skaterAnims: string[];
    // (round GOALTRICKS 2) the brought tricks the level's goals look up in the key map that THUG2 has no trick of (their
    // career names, thps4_goal_tricks.ts assignableTricks): the career makes them assignable in Edit Tricks
    // (careerJson tricks)
    assignableTricks: string[];
    // the prefixes the career passes that THUG2's prefix rule misses for some node of the level or the career
    // (thps4_prefixes.ts): the level's <node array>_string_prefixes
    stringPrefixes: string[];
    // every prefix text the scripts pass against the nodes (thps4_prefixes.ts auditPrefixes)
    prefixAudit: thps4Prefixes.PrefixAuditRow[];
    report: string[];
}

const NODE_CLASSES_KEPT = new Set(["gameobject", "pedestrian", "waypoint", "vehicle", "levelobject"]);

export function careerLevel(input: CareerInput): CareerLevel | null {
    const { port, array, struct, level } = input;
    const names = new Map(input.names); // (a copy: the level's own name table stays as the free-skate port made it)
    const goalsValue = struct?.get("goals_script");
    if (!(goalsValue instanceof Name)) return null;
    const goalsScript = `${level}_career_goals`;
    const nodesName = `${level}_career_nodes`;
    const report: string[] = [];
    // the sources (THPS4's scripts folder, then the level's own files - later ones win), renamed
    // (round FLOATGOAL: the Vehicles' models' scripts - each model's once; renamed with the rest: they call the level's)
    const modelSources = [
        ...new Map([...(input.modelScripts?.values() ?? [])].map((m) => [m.file, m.source])).values(),
    ];
    const sources = [
        ...input.files.map((f) => new scriptPort.Source(fixGlyphs(f.data), f.label)),
        ...input.levelFiles.map((p) => new scriptPort.Source(fixGlyphs(fs.readFileSync(p)), "level")),
        ...modelSources,
    ];
    for (const s of sources) for (const [k, v] of s.names) if (!names.has(k)) names.set(k, v);
    // (round REACH-T4NODES2, D-151: THPS4's own particle textures by their own names, in every translation of its scripts)
    const textureRenames = thps4ParticleTextures.ownTextureRenames(port.sources);
    const pedFiles = pedScripts.pedFiles(sources); // (round T4PEDS)
    const map = renames(sources, names, goalsValue.value, goalsScript, input.taken, pedFiles);
    // (round SPECIALTRICK: THPS4's trick structures. Round CAREERMOVES: none renamed - the career's trick set, THPS4's
    // tricks under their own names, is in use while the career runs (the pipeline's career_tricks.ts), so a goal's
    // trick is THPS4's by its name, given or looked up in the key map)
    const thps4Tricks = goalTricks.trickStructures(sources);
    const trickMap = new Map<number, number>();
    for (const s of sources) renamedSource(s, map);
    // (round GOALTRICKS: each reference by its role - a trick the goal gives under its career name, a trick it looks up
    // in the player's key map THUG2's of the name - thps4_goal_tricks.ts resolvedTrick)
    const trickSet = new Set(thps4Tricks.keys());
    for (const s of sources) goalTricks.resolveTrickRefs(s, trickSet, trickMap, port.thug2.globals);
    // (round C4PEDANIM: THPS4's RunScriptOnObject spawns the script on the object - thps4_run_on_object.ts)
    const onObjects = spawnOnObjects(sources);
    names.set(checksum("Obj_SpawnScript"), "Obj_SpawnScript");
    names.set(checksum(thps4Jumps.LANDS_WHERE_STARTED), thps4Jumps.LANDS_WHERE_STARTED);
    report.push(
        `  RunScriptOnObject: ${onObjects.spawned} spawned on the object, ${onObjects.kept} kept (they set handlers)`,
    );
    // (round COMBOTIME: the skater's run state reset where THPS4's engine reset it - RunStarted before each reset of
    // the skater: thps4_run_state.ts)
    const runStarts = startRunsWhereReset(sources, port.thug2.scripts);
    for (const n of ["RunStarted", "Skater"]) names.set(checksum(n), n);
    report.push(`  RunStarted before a reset of the skater: ${runStarts.added} added, ${runStarts.already} there`);
    // (round C4PROPTS: THPS4's pro points - the level table goal_give_rewards reads, its global flags, the HUD's goal points
    // scripts: thps4_points.ts)
    const levelTable =
        input.levelNames === undefined ? null : thps4Points.levelTable(levelInfo(input.files), input.levelNames, names);
    for (const s of sources)
        if (s.label === thps4Points.GOAL_UTILITIES) thps4Points.editGoalUtilities(s, names, levelTable);
    // The candidate career nodes: THPS4's nodes the free-skate level hasn't (by name), made as the free-skate port makes
    // its objects (thps4_scripts.Nodes) - every GameObject as a pick-up (its model where THUG2 has it).
    const levelNames = new Set<number>();
    for (const n of input.converted) {
        const v = n.get("Name");
        if (v instanceof Name) levelNames.add(v.value);
    }
    const allNames = new Set<number>();
    const byName = new Map<number, number>();
    array.forEach((n, i) => {
        if (n instanceof Struct && n.get("Name") instanceof Name) {
            allNames.add((n.get("Name") as Name).value);
            byName.set((n.get("Name") as Name).value, i);
        }
    });
    const made = new thps4Scripts.Nodes(
        array,
        names,
        input.sectors,
        new Set(),
        new Set(),
        port.assets,
        input.vehicleModels ?? new Map(),
    );
    made.career = true;
    made.collisionBoxes = input.collisionBoxes ?? new Map(); // (round THPS4DRIFT)
    // (round GOALITEMS: the goal objects draw THPS4's own models - thps4_career_models.ts OwnModels)
    const ownModels = new thps4CareerModels.OwnModels(port.vehicles);
    made.ownModel = (m) => ownModels.path(m);
    thps4Scripts.useAnimals(made, input.animals); // (round C4ANIMALS)
    const gameObjects = new Set<number>();
    for (const n of array) {
        if (n instanceof Struct && nodes.classOf(n, names) === "gameobject" && n.get("Name") instanceof Name)
            gameObjects.add((n.get("Name") as Name).value);
    }
    made.goalObjects = gameObjects;
    made.raceWaypoints = thps4Races.raceWaypointIds(sources); // (round C4RACE)
    const candidates = new Map<number, Struct>(); // name -> made node
    const sourceIndex = new Map<number, number>(); // name -> index in THPS4's array
    // (round C4RULES2: a ped runs his own trigger script; round T4PEDS: one handing him to THPS4's generic ped runs the
    // level's copy - ownScriptPeds)
    const ambient = ownScriptPeds(input.converted, array, names, pedScripts.genericAiScripts(sources, map));
    if (ambient.size) report.push(`the level's peds running THPS4's own scripts, the career's copies: ${ambient.size}`);
    for (const [name, i] of byName) {
        // (the level's peds running THPS4 scripts of their own: the career's copies in their place - ownScriptPeds)
        if (levelNames.has(name) && !ambient.has(name)) continue;
        const node = array[i] as Struct;
        if (!NODE_CLASSES_KEPT.has(nodes.classOf(node, names))) continue;
        const c = made.convert(node);
        if (c === null || !made.ids.has(c)) continue;
        candidates.set(name, c);
        sourceIndex.set(name, i);
    }

    // The scripts: the goals script and what it reaches, the globals its statements name (the goals' params) and the
    // scripts those name (a goal's init / activate / success...), to a fixed point.
    const objects = new Map<number, scriptPort.ObjectContext>();
    for (const n of input.converted) {
        const v = n.get("Name");
        if (!(v instanceof Name)) continue;
        const cls = nodes.classOf(n, names);
        const context =
            cls === "vehicle" ? scriptPort.VEHICLE : cls === "pedestrian" ? scriptPort.NONE : scriptPort.OBJECT;
        if (["levelobject", "gameobject", "vehicle", "pedestrian"].includes(cls))
            objects.set(v.value, [context, n.hasFlag("CreatedAtStart")]);
    }
    for (const [k, v] of made.objects) if (candidates.has(k)) objects.set(k, v);
    objects.set(checksum("Skater"), [scriptPort.SKATER, true]);
    // (round PORTGAP: the career brings from every THPS4 script file but the skater's - core gameScriptFile; before, the
    // level's, the vehicles' model scripts, the goal files - CAREER_FILE -, the designers' and shared helper files, the
    // files defining a script the level's nodes name and the generic ped's files)
    const translatable = scriptPort.gameScriptFile;
    const nodeNames = new Set([...levelNames, ...candidates.keys()]);
    // the goal wrappers (a goal file's script calling GoalManager_CreateGoalName goal_type=... and GoalManager_AddGoal:
    // thps4_AddGoal_*, and - round T4MINI - thps4_AddMinigame_* / thps4_AddBettingGuy) and their goal types; the
    // minigames' (their GenericParams carry `minigame`: thps4_minigames.ts) apart - registered, not counted as goals
    const wrapperTypes = new Map<number, string>();
    const minigameWrappers = new Set<number>();
    const goalGlobals = new Map<number, qb.QbValue>();
    for (const s of sources) if (CAREER_FILE.test(s.label)) for (const [k, v] of s.globals) goalGlobals.set(k, v);
    for (const s of sources) {
        if (!GOAL_FILE.test(s.label)) continue;
        for (const [name, body] of s.scripts) {
            const type = wrapperGoalType(body);
            if (type === null || !body.some((t) => t.name() === ADD_GOAL)) continue;
            wrapperTypes.set(name, type);
            if (thps4Minigames.isMinigameWrapper(body, goalGlobals)) minigameWrappers.add(name);
        }
    }
    const rewrites = careerRewrites(
        wrapperTypes.keys(),
        thps4Scripts.holdingStates(port.sources),
        thps4Scripts.restartScripts(array, names),
        () => translator?.translating ?? null,
    );
    // (round T3GLASS: LoadSound's file is THPS4's own - thps4_sounds.ts)
    for (const [k, v] of thps4Sounds.soundRewrites(thps4Sounds.brought)) rewrites.set(k, v);
    for (const [k, v] of thps4Jumps.JUMP_REWRITES) rewrites.set(k, v); // (round VERTLAND: thps4_jumps.ts)
    // (round C4GOALS: the win line - THPS4's endgoal line, else a random Success line: thps4_voice.ts)
    const [winStream, winRewrite] = thps4Voice.winStreamRewrite(level);
    rewrites.set(winStream, winRewrite);
    names.set(checksum(thps4Voice.winStreamScriptName(level)), thps4Voice.winStreamScriptName(level));
    // (round C4LUGE / LUGE: THPS4's luge / slalom / shopping-cart rides - its own ride scripts - thps4_rides.ts)
    const rides = new thps4Rides.Rides(sources, translatable);
    const gotoKey = checksum("MakeSkaterGoto");
    rewrites.set(
        gotoKey,
        rides.gotoRewrite(rewrites.get(gotoKey)!, (n) => names.get(n) ?? ""),
    );
    // (round PROVIDEO: a call of a THUG2 script that runs Cleanup - which unloads this career file and so stopped the
    // calling script half-way: the pro challenges' movie left a blank loading screen up - run as a script of its own:
    // thps4_handoff.ts)
    const handedOff = new Set<string>();
    for (const [k, v] of thps4Handoff.handOffRewrites(
        thps4Handoff.thug2LevelUnloaders(port.thug2.root),
        () => translator?.translating ?? null,
        handedOff,
    ))
        rewrites.set(k, v);
    const runners = runnerContexts(sources.flatMap((s) => [...s.scripts.values()]));
    const skaterStates = skaterStateScripts(
        sources.flatMap((s) => [...s.scripts.values()]),
        new Set(sources.flatMap((s) => [...s.scripts.keys()])),
    );
    if (skaterStates.size)
        report.push(
            `the skater's states its statements name, the skater's own scripts (D-112): ${[...skaterStates]
                .map((n) => names.get(n) ?? n.toString(16))
                .sort()
                .join(", ")}`,
        );
    // (round C4ANIM: THPS4's pro animation scripts - pro_anims.qb's - run on the goals' pros, peds: their animations,
    // turns and jumps kept - as objects' they were left out, and the pros stood still) - those no statement hands to
    // someone else (round PHYS22: Skater_GoalInit is the skater's)
    for (const s of sources)
        if (s.label === PRO_ANIMS)
            for (const name of s.scripts.keys()) if (!runners.has(name)) runners.set(name, scriptPort.PED);
    for (const s of sources) for (const body of s.scripts.values()) callLocalCommands(body);
    // (round CASHRIDE: the cash icons' own trigger scripts call the framework's set-up script - thps4_cash.ts iconInitCalls)
    let iconCalls = 0;
    for (const s of sources) for (const body of s.scripts.values()) iconCalls += thps4Cash.iconInitCalls(body);
    if (iconCalls) {
        names.set(checksum(thps4Cash.ICON_SCRIPT), thps4Cash.ICON_SCRIPT);
        report.push(`cash icons' Init_Cash_Icon as the framework's ported_career_cash_icon: ${iconCalls}`);
    }
    // (round T4MINI: THPS4's RunObjectMemberFunction as THUG2's object call - thps4_minigames.ts)
    let memberCalls = 0;
    for (const s of sources) for (const body of s.scripts.values()) memberCalls += thps4Minigames.memberCalls(body);
    if (memberCalls) report.push(`RunObjectMemberFunction as object calls: ${memberCalls}`);
    // (round C4GOALS: the models the scripts name by string - the goal arrows - THPS4's own: thps4_career_models.ts)
    const careerModels = thps4CareerModels.careerModelStrings(
        sources.flatMap((s) => [...s.scripts.values()]),
        port.vehicles,
    );
    // (the ped animation commands: kept where the objects running them have the animations - animRewrites)
    const bodies = new Map<number, scriptPort.Tok[]>();
    const sourceGlobals = new Map<number, qb.QbValue>();
    for (const s of sources) {
        for (const [k, v] of s.scripts) bodies.set(k, v);
        for (const [k, v] of s.globals) sourceGlobals.set(k, v);
    }
    // (round C4LUGE: the goals' geometry - goal_start's `create prefix=<geo_prefix>` / TRG_<geo_prefix>: the race's
    // cones and bail checker as career nodes, the checkpoint sectors' trigger scripts translated again for the career)
    const rideReach = thps4Rides.rideLevelScripts(new Set(bodies.keys()), bodies, rides.states);
    const geoPrefixes = thps4Rides.geoPrefixes(checksum(goalsScript), bodies, rideReach);
    const geoTriggers = thps4Rides.geometryTriggers(
        array,
        names,
        [...geoPrefixes.goal, ...geoPrefixes.created],
        input.levelScripts,
        bodies,
    );
    // (and the level's scripts starting a ride, with their level callers: the free-skate level leaves the ride out)
    const rideLevel = thps4Rides.rideLevelScripts(input.levelScripts, bodies, rides.states);
    for (const s of thps4Rides.skaterTriggers(array, names, rideLevel)) geoTriggers.add(s);
    const shadowed: number[] = [];
    const provided = careerProvided(
        [...input.levelScripts].filter((s) => !geoTriggers.has(s) && !rideLevel.has(s)),
        input.levelThugpro ?? new Set(),
        bodies,
        shadowed,
    );
    report.push(
        `level scripts that are THUGPRO's where THPS4 has its own - the career's THPS4's: ${shadowed.length}${shadowed.length ? ` (${shadowed.map((s) => names.get(s) ?? s.toString(16)).join(", ")})` : ""}`,
    );
    if (rideLevel.size)
        report.push(
            `level scripts translated again for the rides: ${[...rideLevel].map((s) => names.get(s) ?? s).join(", ")}`,
        );
    // (the career's GameObjects run THPS4's trigger scripts, every one - made.triggers: thps4_scripts.ts Nodes, career;
    // round C4VEH. Before, only the ones the ride goals create did - College's race checker -, the others were THUG2-goal
    // pick-ups, their scripts left out)
    if (geoTriggers.size)
        report.push(`goal geometry trigger scripts: ${[...geoTriggers].map((s) => names.get(s) ?? s).join(", ")}`);
    const nodeTriggers: [number, number][] = [];
    for (const n of array) {
        const nodeName = n instanceof Struct ? n.get("Name") : undefined;
        const trigger = n instanceof Struct ? n.get("TriggerScript") : undefined;
        if (nodeName instanceof Name && trigger instanceof Name)
            nodeTriggers.push([nodeName.value, map.get(trigger.value) ?? trigger.value]);
    }
    // (round ANIMAUDIT: and the waypoints' scripts by what walks there, as free skate - the career's copies of Zoo's
    // penguins' and monkey's scripts had no known runner and lost their animations)
    const nodeRuns = [
        ...nodeTriggers,
        ...pathSpawns.pathRunners(array, names).map(([o, s]): [number, number] => [o, map.get(s) ?? s]),
    ];
    // (a goal wrapper's own trigger_obj_id: its generic params' - thps4_AddGoal_Collect's Goal_Collect_GenericParams)
    const wrapperObjects = new Map<number, number>();
    for (const w of wrapperTypes.keys()) {
        for (const t of bodies.get(w) ?? []) {
            const value = t.t === 0x16 ? sourceGlobals.get(t.name()!) : undefined;
            const object = value instanceof Struct ? value.get("trigger_obj_id") : undefined;
            if (object instanceof Name) wrapperObjects.set(w, object.value);
        }
    }
    // (the scripts and globals the career may bring only: a file it never brings - betting_guy.qb's
    // `<ai> = GenericProWaiting`, minigame_bet.qb's trigger_obj_id=TRG_MG_RoundCounter02 - names nothing it runs)
    const runnerBodies = new Map<number, scriptPort.Tok[]>();
    const runnerGlobals = new Map<number, qb.QbValue>();
    for (const s of sources) {
        if (!translatable(s.label)) continue;
        for (const [k, v] of s.scripts) runnerBodies.set(k, v);
        // (not the node array: its scripts' runners are nodeRuns' - levelAnimCommands)
        for (const [k, v] of s.globals) if (k !== NODE_ARRAY) runnerGlobals.set(k, v);
    }
    const triggerObjects = new Set<number>();
    const scriptObjects = scriptRunners(
        runnerBodies,
        runnerGlobals,
        nodeRuns,
        wrapperObjects,
        nodeNames,
        triggerObjects,
    );
    // (round PROGOALS) A goal's trigger object is there while its goal is: THPS4's goal_utilities
    // GoalManager_InitGoalTrigger makes it (`create name=<trigger_obj_id>`) when the goal is set up, before any of the
    // goal's scripts run - its commands are kept as an at-start object's. Kona's BMX Doubles pro challenge moved its
    // giver TRG_G_COUNTER_Pro (`Obj_MoveToNode`), whose commands were left out as an object never created.
    for (const node of triggerObjects) {
        const found = objects.get(node);
        if (found !== undefined && Array.isArray(found)) objects.set(node, [found[0], true]);
    }
    const leftOutAnims = new Map<number, Set<string>>();
    const nameText = (n: number): string => names.get(n) ?? `#${n.toString(16).padStart(8, "0")}`;
    for (const [k, v] of animRewrites(
        () => translator?.translating ?? null,
        scriptObjects,
        input.anims ?? (() => null),
        nameText,
        leftOutAnims,
        input.personAnim ?? null,
        () => translator?.onTarget ?? null,
    ))
        rewrites.set(k, v);
    // (round C4GOALS: THPS4's stat points - each goal THPS4 rewards with one registered with its reward_stat, and
    // goal_give_rewards' point the career's: thps4_stats.ts)
    const statRewards = thps4Stats.statRewards(
        sourceGlobals.get(checksum(`${PREFIX}goal_rewards`)) ?? sourceGlobals.get(checksum("goal_rewards")),
    );
    for (const [wrapper, type] of wrapperTypes) {
        const points = statRewards.get(checksum(`${level}_goal_${type.toLowerCase()}`));
        if (points) rewrites.set(wrapper, thps4Stats.rewardRewrite(points, rewrites.get(wrapper)));
    }
    for (const [k, v] of thps4Stats.rewardStatementRewrites(checksum(`${PREFIX}goal_award_stat_point`)))
        rewrites.set(k, v);
    // (round C4CASH: THPS4's cash - each goal it pays cash for registered with its reward_cash, and goal_give_rewards'
    // GoalManager_AddCash the career's: thps4_cash.ts)
    const cashRewards = thps4Cash.cashRewards(
        sourceGlobals.get(checksum(`${PREFIX}goal_rewards`)) ?? sourceGlobals.get(checksum("goal_rewards")),
    );
    for (const [wrapper, type] of wrapperTypes) {
        const amount = cashRewards.get(checksum(`${level}_goal_${type.toLowerCase()}`));
        if (amount) rewrites.set(wrapper, thps4Cash.rewardCashRewrite(amount, rewrites.get(wrapper)));
    }
    // (round C4POLISH: THPS4's panel messages in its small font)
    const panelKey = checksum(thps4Cash.PANEL_MESSAGE);
    rewrites.set(panelKey, thps4Cash.panelFontRewrite(rewrites.get(panelKey)));
    for (const name of thps4Cash.PROVIDED) provided.add(name);
    for (const name of thps4Points.PROVIDED) provided.add(name);
    for (const name of thps4Pictures.PROVIDED) provided.add(name);
    for (const name of thps4Minigames.PROVIDED) provided.add(name);
    const thug2 = port.thug2;
    let translator: scriptPort.Translator | null = null;
    let out = new Map<number, Buffer>();
    const roots: [number, scriptPort.Context][] = [
        [checksum(goalsScript), scriptPort.NONE],
        ...[...geoTriggers].map((s): [number, scriptPort.Context] => [s, scriptPort.SKATER]),
    ];
    // (rounds T4MINI, GOALSWEEP: the scripts THPS4's engine starts by name)
    for (const script of thps4Minigames.engineScripts(PREFIX, bodies)) roots.push([script, scriptPort.NONE]);
    const rootSet = new Set<number>(roots.map(([r]) => r));
    // (the career's own peds' trigger scripts too - College's intro: no goal names them, and the scripts and globals
    // they name - the intro's speech box script, its text - are brought by the rounds below; the scripts they call run
    // on the ped too: `runners` gives the rounds' roots of them his context, not none - SCH_Ped_ExplainsGoals' path,
    // animation and stream members)
    // (a root's callees run on its object: `runners` gives the rounds' roots of them its context, not none)
    // (and so do the scripts it hands to its object: an exception's scr=, Obj_SpawnScript's - College's Viper's take-off,
    // the race friends' cheer; round C4COMBO)
    const settled = new Set<number>(); // (the scripts runnersSettled gave a context: a root's hand-off takes them)
    const addRoot = (script: number, context: scriptPort.Context): boolean => {
        if (rootSet.has(script)) return false;
        roots.push([script, context]);
        rootSet.add(script);
        const todo = [script];
        while (todo.length) {
            const body = bodies.get(todo.pop()!) ?? [];
            let statement = 0;
            body.forEach((t, k) => {
                const name = t.t === 0x16 ? t.name()! : 0;
                const lineStart = k === 0 || scriptPort.EOL.includes(body[k - 1]!.t);
                if (lineStart) statement = name;
                const before = k > 0 ? body[k - 1]! : null;
                const handed =
                    (statement === OBJ_SPAWN_SCRIPT &&
                        before !== null &&
                        before.t === 0x16 &&
                        before.name() === statement) ||
                    (statement === OBJ_SET_EXCEPTION &&
                        k > 1 &&
                        before!.t === 0x07 &&
                        body[k - 2]!.t === 0x16 &&
                        body[k - 2]!.name() === SCR);
                // (and `goto <script>`: on the same object - College's Sch_GoalFratGuy's Sch_GoalFratGuyFall; round C4ANIM)
                const gone = before !== null && before.t === 0x16 && GOTOS.has(before.name()!) && !GOTOS.has(name);
                if ((lineStart || handed || gone) && bodies.has(name) && (!runners.has(name) || settled.has(name))) {
                    settled.delete(name);
                    runners.set(name, context);
                    todo.push(name);
                    // (a script already brought as a root with no object: run on this one instead)
                    const i = roots.findIndex(([r, c]) => r === name && c === scriptPort.NONE);
                    if (i >= 0) roots[i] = [name, context];
                }
            });
        }
        return true;
    };
    for (const [node, script, context] of made.triggers) {
        if (ambient.has(node) && candidates.has(node)) addRoot(script, context);
    }
    // (round C4GOALS: THPS4's pause menu items' scripts - thps4_pause.ts)
    for (const text of thps4Pause.PAUSE_SCRIPTS) {
        const script = checksum(text);
        if (bodies.has(script)) addRoot(script, scriptPort.NONE);
    }
    const handOffs = levelHandOffs(input.levelNamed, runnerBodies, input.levelScripts, thug2.scripts);
    for (const script of handOffs) addRoot(script, runners.get(script) ?? scriptPort.NONE);
    if (handOffs.length)
        report.push(
            `level scripts' hand-offs brought: ${handOffs.map((n) => names.get(n) ?? n.toString(16)).join(", ")}`,
        );
    // (rounds TETRIS, THPS4GOALS3: the level's scripts that lost a statement in free skate, the career's own -
    // droppedLevelScripts)
    const freeSkateContexts = input.freeSkateContexts ?? new Map<number, ReadonlySet<scriptPort.Context>>();
    const droppedLevel = droppedLevelScripts(freeSkateContexts, input.freeSkateDropped ?? new Set()).filter(
        (s) => input.levelScripts.has(s) && !rootSet.has(s),
    );
    // (round T4MINI2) A level script free skate brought from THPS4's goal and minigame files (CAREER_FILE) has its THPS4
    // body here under the career's name (renames: thps4_<name>), not its own: the career translates that copy and the
    // level's name gets it too - before, the level's copy stayed as free skate left it (College's tennis:
    // MG_TP_TakeShot, Pong_Playing... without their PlayAnim), though listed as translated again.
    const levelCopies = new Map<number, number>();
    const careerCopy = (script: number): number => {
        const copy = map.get(script);
        if (bodies.has(script) || copy === undefined || !bodies.has(copy)) return script;
        levelCopies.set(script, copy);
        return copy;
    };
    for (const script of droppedLevel) {
        provided.delete(script);
        const own = careerCopy(script);
        const [first, ...more] = [...(freeSkateContexts.get(script) ?? [])];
        addRoot(own, first ?? scriptPort.NONE);
        for (const context of more) roots.push([own, context]);
    }
    if (droppedLevel.length)
        report.push(
            `level scripts free skate left a statement out of, translated again: ${droppedLevel
                .map((n) => names.get(n) ?? n.toString(16))
                .sort()
                .join(", ")}`,
        );
    // (round WATERKILL: the kill zones' trigger scripts, THPS4's own in the career - killZoneScripts)
    const killZoneLevel = killZoneScripts(input.killZones ?? new Set(), bodies).filter((s) => !rootSet.has(s));
    for (const script of killZoneLevel) {
        provided.delete(script);
        addRoot(script, scriptPort.SKATER);
    }
    if (killZoneLevel.length)
        report.push(`kill zones run as THPS4's: ${killZoneLevel.length} trigger scripts translated again`);
    // (round C4ANIM: the goals' pro animation lists as THPS4 finds them - proAnimLists -, under the names the engine's
    // GoalManager_GetGoalAnimations looks for in a career; the scripts their entries run (script_name) on the pro)
    const proLists = proAnimLists(
        checksum(goalsScript),
        bodies,
        sourceGlobals,
        wrapperTypes,
        sources.filter((s) => CAREER_FILE.test(s.label)).flatMap((s) => [...s.scripts.values()]),
        level,
    );
    for (const [name, [text, value]] of proLists) {
        names.set(name, text);
        sources[0]!.globals.set(name, value);
        for (const script of scriptNameValues(value, sourceGlobals))
            if (bodies.has(script) && !runners.has(script)) runners.set(script, scriptPort.PED);
    }
    if (proLists.size) report.push(`pro animation lists: ${proLists.size}`);
    // (round C4TPOSE: a script no root's hand-off gives a context runs in its known runners' (scriptRunners) when they
    // agree - each runner's trigger script's context, else its object's, a pedestrian's the ped's: the scripts the goal
    // params hand to their trigger objects - College's Sch_TrashedWaiting, Your Buddy's wait in the bin -, the ones a
    // statement hands to another object - London's cops' and girls'. Translated as no object's, their Obj_PlayAnim /
    // Obj_CycleAnim were left out without a word and the peds stood in the bind pose. Settled before each round, after
    // the roots: their hand-offs come first)
    const nodeClass = new Map<number, string>();
    for (const n of array) {
        const v = n instanceof Struct ? n.get("Name") : undefined;
        if (n instanceof Struct && v instanceof Name) nodeClass.set(v.value, nodes.classOf(n, names));
    }
    const nodeContext = (node: number): scriptPort.Context | undefined => {
        const trigger = made.triggers.find(([n]) => n === node);
        if (trigger !== undefined) return trigger[2] as scriptPort.Context;
        const object = objects.get(node);
        const own = Array.isArray(object) ? object[0] : object;
        return own === scriptPort.NONE && nodeClass.get(node) === "pedestrian" ? scriptPort.PED : own;
    };
    const runnersSettled = (): void => {
        for (const [script, objects] of scriptObjects) {
            if (runners.has(script) || !objects?.size) continue;
            const contexts = new Set([...objects].map(nodeContext));
            const [context] = contexts;
            if (contexts.size === 1 && context !== undefined && context !== scriptPort.NONE) {
                runners.set(script, context);
                settled.add(script);
            }
        }
        // (a script already brought as a root with no object: run on its runners instead)
        for (let i = 0; i < roots.length; i++) {
            const [root, context] = roots[i]!;
            const settledContext = runners.get(root);
            if (context === scriptPort.NONE && settled.has(root) && settledContext !== undefined)
                roots[i] = [root, settledContext];
        }
    };
    // (round GOALFLOW: each goal's cast - the objects its scripts name, who may speak while it runs: thps4_goal_cast.ts)
    const objectNodes = new Map<number, string>();
    for (const [node, cls] of nodeClass)
        if (thps4GoalCast.OBJECT_CLASSES.has(cls) && names.has(node)) objectNodes.set(node, names.get(node)!);
    const nodeScripts = new Map<number, number>();
    for (const n of array) {
        const v = n instanceof Struct ? n.get("Name") : undefined;
        const trigger = n instanceof Struct ? n.get("TriggerScript") : undefined;
        if (v instanceof Name && trigger instanceof Name) nodeScripts.set(v.value, trigger.value);
    }
    const cast = thps4GoalCast.addGoalCasts(
        {
            root: checksum(goalsScript),
            bodies: runnerBodies,
            globals: runnerGlobals,
            wrappers: new Set(wrapperTypes.keys()),
            objectNodes,
            nodeScripts,
        },
        names,
    );
    report.push(`goal casts: ${cast.goals} goals, ${cast.names} objects`);
    // (round BATCH9: a pro challenge played with the player's own key map - every trick it checks required, its panel
    // spelling each trick from the player's binding: thps4_pro_tricks.ts. The level's scripts: its own files' and the
    // level designers' shared ones - thps4_scripts SOURCES: Kona's trick checker is CPF_Scripts.qb's)
    const proLevelBodies = new Map<number, scriptPort.Tok[]>();
    const proLevelGlobals = new Map<number, qb.QbValue>();
    for (const s of sources)
        if (s.label === "level" || thps4Scripts.SOURCES.includes(s.label)) {
            for (const [k, v] of s.scripts) proLevelBodies.set(k, v);
            for (const [k, v] of s.globals) proLevelGlobals.set(k, v);
        }
    const nodeTexts = new Map<number, string>();
    for (const [node] of nodeTriggers) if (names.has(node)) nodeTexts.set(node, names.get(node)!);
    for (const node of nodeClass.keys()) if (names.has(node)) nodeTexts.set(node, names.get(node)!);
    const proTricks = thps4ProTricks.proChallengeTricks(
        {
            root: checksum(goalsScript),
            bodies: runnerBodies,
            globals: runnerGlobals,
            wrappers: new Set(wrapperTypes.keys()),
            texts: thps4ProTricks.trickTexts(thps4Tricks, sourceGlobals, (n) => names.get(n) ?? ""),
            levelBodies: proLevelBodies,
            levelGlobals: proLevelGlobals,
            nodeTriggers: new Map(nodeTriggers),
            nodeTexts,
        },
        names,
    );
    report.push(
        `pro challenges' tricks: ${proTricks.challenges} challenges; checked tricks not all required ${proTricks.unrequiredBefore} -> ${proTricks.unrequiredAfter}; panel lines with presses before a binding ${proTricks.pressedBefore} -> ${proTricks.pressedAfter}`,
    );
    for (const line of [...proTricks.added.map((a) => `required: ${a}`), ...proTricks.respelled])
        report.push(`  ${line}`);
    for (const script of new Set(proTricks.changed)) {
        if (!input.levelScripts.has(script) || rootSet.has(script)) continue;
        provided.delete(script);
        const [first, ...more] = [...(freeSkateContexts.get(script) ?? [])];
        addRoot(script, first ?? scriptPort.NONE);
        for (const context of more) roots.push([script, context]);
    }
    const globals = new Set<number>();
    const goalPrefixes = thps4Prefixes.goalPrefixesIn(
        sources.flatMap((s) => [...s.scripts.values()].map((body) => body.map((t) => [t.t, t.p] as const))),
        names,
    );
    const created = {
        names: input.levelCreated?.names ?? [],
        prefixes: [...(input.levelCreated?.prefixes ?? []), ...goalPrefixes],
    };
    const rounds = (): void => {
        runnersSettled();
        for (let round = 0; round < 20; round++) {
            translator = new scriptPort.Translator(sources, thug2, translatable, nodeNames, allNames, names, {
                scopeGlobals: "thps4", // (round CAREERGLOBALS: a global of THUG2's name is THPS4's own copy)
                levelLabels: ["level"], // (round PORTGAP 4: THPS4's state once for every level - core levelLabels)
                platform: THPS4_PLATFORM, // (round PLATFORMTESTS: THPS4 PC's platform answers, D-157)
                proximInside: true, // (round PROXIMFIRE: THPS4's `if Inside` is the engine's Inside command - its ProximNodes are THUG2's)
                // (round REACH-T4NODES2, D-151: THPS4's own particle textures by their own names - thps4_particle_textures.ts)
                renames: textureRenames,
                provided,
                auditPart: "career",
                // (round PUSHPED, D-108: THPS4's skater states - Ped_FallDownState's SkaterPushPed - are the career's
                // skater layer's, by name - core skaterGotoRewrite's comment)
                skaterLayer: true,
                objects,
                created,
                full: true,
                railTriggers: true, // (round T4GOALS: THPS4 rail nodes' TRIGGER_LAND_ON / _SKATE_ONTO / _SKATE_OFF - core RAIL_TRIGGER_ARRAYS)
                objectExceptions: true, // (round T4GOALS3: core OBJECT_EXCEPTION_RENAMES)
                rewrites,
                // (round T4MINI2: and the skater's own animation and friction commands - THPS4 runs PlayAnim /
                // SetRollingFriction only on its skater: its minigame states (minigame_pong.qb Pong_OnGround's
                // SetRollingFriction 1000, Pong_Playing's PlayAnim Anim=Ped_TP_SkaterIdle) and the goals' skater
                // outros, with THPS4's clips retargeted - skaterStateAnims - as the rides' are)
                keptIn: [...KEPT_IN, ...thps4Rides.RIDE_KEPT_IN],
                // (round GOALOUTRO: an object's scripts too - a script handed to an object a parameter names
                // (`<trigger_obj_id>:Obj_SpawnScript GenericProTalking`, the port of THPS4's RunScriptOnObject) is checked
                // as a game object's, and the pros' own scripts (pro_anims.qb, run on the goals' pros) with it lost every
                // Obj_PlayAnim / Obj_WaitAnimFinished in every level - the goal givers stood frozen in their last pose
                // through their speech and success. The object a parameter names isn't known here, as C4HIT's: THPS4's
                // command is kept, and on an object without the component the game reports it and goes on)
                components: { [scriptPort.NONE]: anyRunner(thug2), [scriptPort.OBJECT]: anyRunner(thug2) },
            });
            // (round PHYS23, D-112: the skater's states the career's own statements name - skaterStateScripts)
            for (const state of skaterStates) translator.skaterStates.add(state);
            out = translator.run(roots);
            let grew = false;
            const visit = (name: number, scopedUse = false): void => {
                if (globals.has(name)) return;
                const value = translator!.globals.get(name);
                // (round CAREERGLOBALS: a global of THUG2's name the translation scoped - THPS4's own copy, a name it read - is brought)
                const scoped = scopedUse && value !== undefined && translator!.scopeOf(name) !== null;
                if (!scoped && (value === undefined || thug2.startUpDefines(name) || translator!.where.has(name))) {
                    if (translator!.canBring(name) && !rootSet.has(name)) {
                        rootSet.add(name);
                        roots.push([name, runners.get(name) ?? scriptPort.NONE]);
                        grew = true;
                    }
                    return;
                }
                globals.add(name);
                for (const n of valueNames(value)) visit(n);
            };
            for (const n of proLists.keys()) visit(n);
            for (const code of out.values()) for (const n of namesIn(code)) visit(n);
            for (const n of translator.usedGlobals) visit(n, true); // (the scoped ones: their names are THPS4's in the source)
            if (!grew) break;
        }
    };
    rounds();
    if (handedOff.size)
        report.push(`calls that unload the career's file run as scripts of their own: ${handedOff.size}`);
    // (round BATCH6) Every translation whose scripts the career writes contributes the globals its scripts name - the
    // career's own rule above (a name that is a global of the translation's sources, not THUG2's, not a script), followed
    // through the globals' values. The career tricks' and the rides' scripts are translated apart (their own sources):
    // before, their globals were never written - the same gap THPS3GOALS part 3 closed for THPS3's goal peds.
    const separateGlobals: number[] = [];
    const bringGlobals = (
        code: Iterable<Uint8Array>,
        own: ReadonlyMap<number, qb.QbValue>,
        scopedBy: scriptPort.Translator | null = null,
    ): void => {
        const tr = translator!;
        const visit = (name: number): void => {
            if (globals.has(name)) return;
            const value = tr.globals.get(name) ?? own.get(name);
            if (value === undefined || thug2.startUpDefines(name) || tr.where.has(name)) return;
            if (!tr.globals.has(name)) tr.globals.set(name, value);
            globals.add(name);
            separateGlobals.push(name);
            for (const n of valueNames(value)) visit(n);
        };
        for (const c of code) for (const n of namesIn(c)) visit(n);
        // (round CAREERGLOBALS: the globals the apart translation scoped - THPS4's own copies of THUG2's names)
        for (const name of scopedBy?.usedGlobals ?? []) {
            const value = tr.globals.get(name) ?? own.get(name);
            if (value === undefined || globals.has(name)) continue;
            if (!tr.globals.has(name)) tr.globals.set(name, value);
            if (tr.scopeOf(name) === null) continue;
            globals.add(name);
            separateGlobals.push(name);
            for (const n of valueNames(value)) visit(n);
        }
    };
    // the career nodes: the candidates the scripts and globals name (or create by prefix), with the waypoints their
    // links reach - and their trigger scripts brought too (a pick-up's, a ped's, a car's), on their objects; to a fixed
    // point (a ped's script creates the next ped: the race's officer and friends)
    const kept = new Set<number>();
    // (round C4PROPTS: the level's cash icons - thps4_cash.ts: each a career node with the framework's pick-up script,
    // paying init_cash_icon's amount, its flag the career's)
    const iconAmount = thps4Cash.iconAmount(
        sources.map((s) => s.scripts.get(checksum("init_cash_icon"))).find(Boolean),
    );
    const icons = [...candidates.keys()]
        .filter((n) => thps4Cash.iconFlag(level, names.get(n) ?? "") !== null)
        .sort((a, b) => (names.get(a) ?? "").localeCompare(names.get(b) ?? ""));
    const iconPrefix = icons.length > 0 && iconAmount !== null ? [thps4Cash.ICON_PREFIX] : [];
    const pathContexts = pathSpawns.pathContexts(array, names);
    // (round C4VEH) The names a script and everything it calls or hands on (any script name in it, to a fixed point)
    // name; memoised. A candidate THPS4 creates at the start whose trigger script reaches a kept node's name.
    const reached = new Map<number, Set<number>>();
    const reachOf = (script: number): Set<number> => {
        const done = reached.get(script);
        if (done !== undefined) return done;
        const out = new Set<number>();
        const todo = [script];
        const seen = new Set<number>();
        while (todo.length) {
            const s = todo.pop()!;
            if (seen.has(s)) continue;
            seen.add(s);
            for (const t of bodies.get(s) ?? []) {
                if (t.t !== 0x16) continue;
                out.add(t.name()!);
                if (bodies.has(t.name()!)) todo.push(t.name()!);
            }
        }
        reached.set(script, out);
        return out;
    };
    const thps4Named = thps4Scripts.namedByThps4([...port.sources, ...sources], array, names);
    const objectClasses = new Set(["gameobject", "levelobject", "pedestrian", "vehicle"]);
    const isObject = (name: number): boolean =>
        objectClasses.has(nodes.classOf(array[sourceIndex.get(name)!] as Struct, names));
    const atStartTalksToKept = (name: number): boolean => {
        const source = array[sourceIndex.get(name)!] as Struct;
        const trigger = source.get("TriggerScript");
        if (!source.hasFlag("CreatedAtStart") || !(trigger instanceof Name) || !bodies.has(trigger.value)) return false;
        for (const n of reachOf(trigger.value)) if (n !== name && kept.has(n)) return true;
        return false;
    };
    // (round C4VEH) The level's scripts the career's world runs, translated again for it. The free-skate level's
    // translations are made for a world without the career: a statement on an object only the career creates is left
    // out there ("object never created" - THUG2 would run it on the skater), and so are THPS4's goal panels. The career
    // ran them as they were: Alcatraz's seagulls never told the tour's counter they had flown (Alc_Bird_Fly's
    // `tpo_Race2_SeagullCounter:obj_setflag`), Ranger Ron's stops said nothing. The career's world: the level's objects
    // the career names that the level doesn't create at the start (the career creates them: Ranger Ron's cart
    // TRG_G_Race2_Tram01) and the ones the level creates at the start whose trigger script talks to one of those or to a
    // career node (the seagulls); their trigger scripts, the SpawnObjScript of every waypoint their paths reach (the
    // cart's stops, alc_Race2_Arrived*) and every level script those reach are the career's own - the career's copy
    // replaces the level's in the career only (loaded after it).
    const retranslated = new Set<number>();
    // (round C4RULES2: the level's peds the career makes again - ownScriptPeds - run the career's translation of their
    // scripts, not the free-skate level's: their trigger scripts and every level script those reach)
    for (const name of ambient) {
        const trigger = (array[byName.get(name)!] as Struct).get("TriggerScript");
        if (!(trigger instanceof Name) || !candidates.has(name)) continue;
        for (const s of [trigger.value, ...reachOf(trigger.value)])
            if (input.levelScripts.has(s) && bodies.has(s) && provided.delete(s)) retranslated.add(s);
    }
    const worldNodes = new Set<number>();
    const levelAtStart = (name: number): boolean => {
        const o = objects.get(name);
        return Array.isArray(o) && o[1] === true;
    };
    const worldContext = (name: number): scriptPort.Context => {
        const o = objects.get(name);
        const own = Array.isArray(o) ? o[0] : scriptPort.NONE;
        return own === scriptPort.NONE && nodeClass.get(name) === "pedestrian" ? scriptPort.PED : own;
    };
    // (round C4RULES: a path goes through any linked node - Obj_FollowPathLinked follows every link -, not only waypoints)
    const waypointLinks = (node: Struct): number[] => {
        const links = node.get("Links");
        if (!Array.isArray(links)) return [];
        return links.filter((v): v is number => typeof v === "number" && array[v] instanceof Struct);
    };
    const careerWorld = (named: ReadonlySet<number>): boolean => {
        const before = worldNodes.size;
        for (const name of named)
            if (levelNames.has(name) && objects.has(name) && !levelAtStart(name)) worldNodes.add(name);
        for (const [name, i] of byName) {
            if (!levelNames.has(name) || worldNodes.has(name) || !levelAtStart(name)) continue;
            const trigger = (array[i] as Struct).get("TriggerScript");
            if (!(trigger instanceof Name) || !input.levelScripts.has(trigger.value)) continue;
            for (const n of reachOf(trigger.value))
                if (n !== name && (worldNodes.has(n) || kept.has(n))) {
                    worldNodes.add(name);
                    break;
                }
        }
        if (worldNodes.size === before) return false;
        const found: [number, scriptPort.Context][] = [];
        for (const name of worldNodes) {
            const node = array[byName.get(name)!] as Struct;
            const trigger = node.get("TriggerScript");
            if (trigger instanceof Name && input.levelScripts.has(trigger.value))
                found.push([trigger.value, worldContext(name)]);
            const seen = new Set<number>();
            const todo = waypointLinks(node);
            while (todo.length) {
                const at = todo.pop()!;
                if (seen.has(at)) continue;
                seen.add(at);
                const waypoint = array[at] as Struct;
                const spawn = pathSpawns.pathScript(waypoint);
                const wname = waypoint.get("Name");
                if (spawn !== null && input.levelScripts.has(spawn.value)) {
                    const who = wname instanceof Name ? pathContexts.get(wname.value) : undefined;
                    found.push([spawn.value, who?.size ? [...who][0]! : worldContext(name)]);
                }
                todo.push(...waypointLinks(waypoint));
            }
        }
        let grew = false;
        for (const [script] of found)
            for (const s of [script, ...reachOf(script)])
                if (input.levelScripts.has(s) && bodies.has(s) && provided.delete(s)) {
                    retranslated.add(s);
                    grew = true;
                }
        for (const [script, context] of found) if (addRoot(script, context)) grew = true;
        return grew;
    };
    for (let pass = 0; pass < 20; pass++) {
        const keptBefore = kept.size;
        const named = new Set<number>();
        for (const code of out.values()) for (const n of namesIn(code)) named.add(n);
        for (const g of globals) for (const n of valueNames(translator!.globals.get(g)!)) named.add(n);
        const todo: number[] = [];
        // (round C4GOALS2: and every prefix the career's scripts pass as a goal's parameter - trigger_prefix: College's
        // spine transfer checker TRG_G_TS_SpineChecker, a Ghost the goal's `create prefix=<trigger_prefix>` makes -,
        // not only the ride goals' geo_prefix and the Creates' prefix=)
        const passed = [...thps4Prefixes.passedPrefixes(out.values(), names)].map((t) => t.toLowerCase());
        for (const name of candidates.keys()) {
            const text = (names.get(name) ?? "").toLowerCase();
            const created = [...translator!.createdPrefixes, ...geoPrefixes.goal, ...passed, ...iconPrefix];
            if (named.has(name) || created.some((p) => text.startsWith(p))) todo.push(name);
            // (the level's peds running scripts of their own - College's intro photographer: run by his trigger
            // script, named by no goal - ownScriptPeds)
            else if (ambient.has(name)) todo.push(name);
            // (round C4VEH: and the nodes THPS4 creates at the start whose own script talks to the career's nodes - its
            // trigger script, or what it calls or hands on, names a kept one: Alcatraz's three seagulls, scared off the
            // awning, set the tour's counter's flags - tpo_Race2_SeagullCounter. No goal names or creates them, so they
            // were left out and the tour's first stop never ended)
            else if (atStartTalksToKept(name)) todo.push(name);
            // (round CAREERSHOP3: and every other node THPS4 creates at the start or names anywhere - a minigame's or a
            // left-out goal's objects, named by their own goal's parameters and scripts: Alcatraz's baseball, College's
            // basketball and betting counters, Carnival's balloon - namedByThps4. Ported though their goal isn't; only
            // what THPS4 names nowhere stays out. Objects: a waypoint THPS4 marks CreatedAtStart creates nothing - the
            // paths come with the objects that walk them, through their Links, below)
            else if (isObject(name) && thps4Named(array[sourceIndex.get(name)!] as Struct)) todo.push(name);
        }
        while (todo.length) {
            const name = todo.pop()!;
            if (kept.has(name) || !candidates.has(name)) continue;
            kept.add(name);
            const links = (array[sourceIndex.get(name)!] as Struct).get("Links");
            if (Array.isArray(links)) {
                for (const i of links) {
                    const target = typeof i === "number" ? array[i] : undefined;
                    const v = target instanceof Struct ? target.get("Name") : undefined;
                    if (v instanceof Name) todo.push(v.value);
                }
            }
        }
        // (a pass that kept more nodes runs again: a node it kept may be what an at-start node's script talks to)
        let grew = kept.size > keptBefore;
        // (the cash icons too - round CASHRIDE: their own scripts, calling the framework's pick-up - thps4_cash.ts)
        for (const [node, script, context] of made.triggers)
            if (kept.has(node) && addRoot(script, context)) grew = true;
        // (round FLOATGOAL: a kept Vehicle's model's scripts, run on the skater - College's parade floats' gaps)
        for (const [node, model] of input.modelScripts ?? [])
            if (kept.has(node))
                for (const script of model.triggers) if (addRoot(script, scriptPort.SKATER)) grew = true;
        // (round C4VEH: the kept bouncy objects' CollideScript - thps4_scripts.ts collideEntries)
        for (const [node, script] of made.collideScripts)
            if (kept.has(node) && addRoot(script, scriptPort.BOUNCY)) grew = true;
        // (round C4SKITCH: the scripts the kept waypoints' SpawnObjScript hands the objects arriving at them, run for the
        // kinds of walker that follow the path - College's Viper: Sch_ChaseDoneCheck at the lap's end sets the goal's flag
        // while the skater still skitches, the turns' Sch_Chase* the car's steering)
        for (const name of kept) {
            const spawn = pathSpawns.pathScript(candidates.get(name)!);
            if (spawn === null || !bodies.has(spawn.value)) continue;
            const who = pathContexts.get(name);
            if (addRoot(spawn.value, who?.size ? [...who][0]! : scriptPort.OBJECT)) grew = true;
        }
        if (careerWorld(named)) grew = true;
        if (!grew) break;
        rounds();
    }
    for (const [script, copy] of levelCopies) {
        const code = out.get(copy);
        if (code !== undefined) out.set(script, code);
    }
    report.push(
        `level scripts of THPS4's goal / minigame files translated again as the career's copies: ${levelCopies.size}${
            levelCopies.size ? ` (${[...levelCopies.keys()].map(nameText).sort().join(", ")})` : ""
        }; without a copy: ${[...levelCopies.values()].filter((c) => !out.has(c)).length}`,
    );
    if (retranslated.size)
        report.push(
            `level scripts translated again for the career's world: ${retranslated.size} (${[...retranslated]
                .map((s) => names.get(s) ?? s.toString(16))
                .sort()
                .slice(0, 12)
                .join(", ")}${retranslated.size > 12 ? ", ..." : ""})`,
        );
    const tr = translator!;
    // the nodes written: Links as names
    const careerNodes: Struct[] = [];
    const linksKey = checksum("Links");
    const available = (script: number): boolean =>
        out.has(script) || thug2.scripts.has(script) || input.levelScripts.has(script);
    for (const name of [...kept].sort((a, b) => sourceIndex.get(a)! - sourceIndex.get(b)!)) {
        const node = candidates.get(name)!;
        const entries = node.entries.map(([k, v]): qb.Entry => {
            if (k === null || k.value !== linksKey || !Array.isArray(v)) return [k, v];
            const linked = v.flatMap((i) => {
                const target = typeof i === "number" ? array[i] : undefined;
                const n = target instanceof Struct ? target.get("Name") : undefined;
                return n instanceof Name && (levelNames.has(n.value) || kept.has(n.value)) ? [n] : [];
            });
            return [k, linked];
        });
        const script = node.get("TriggerScript");
        // (a path script - SpawnObjScript, SwitchObjScript - nothing brought or THUG2 has is taken off with its params,
        // as the free-skate port does)
        // (round C4RULES: one test for every script key - the career's own, THUG2's, or the level's: the free-skate
        // level's translation, which the career loads with it. A waypoint's spawn script the level already had was
        // taken off: College's TRG_Ped_Playa_Nav90 lost Car_HeightCheck)
        const spawn = pathSpawns.pathScript(node);
        const spawnGone = spawn !== null && !available(spawn.value);
        const filtered = entries.filter(
            ([k, v]) =>
                !(spawnGone && pathSpawns.isPathScriptKey(k)) &&
                !(k !== null && k.value === linksKey && Array.isArray(v) && v.length === 0) &&
                !(k !== null && k.value === checksum("TriggerScript") && v instanceof Name && !available(v.value)),
        );
        // (a node made with its script run on it - a Vehicle's, a level object's - carries it as THPS4's did: the made
        // node's entries name it only for the peds; College's Viper took off on its own script - round C4COMBO)
        const trigger = made.triggers.find(([node]) => node === name);
        // (round C4VEH: a bouncy object's CollideScript nothing brought is taken off with its params)
        const collide = node.get("CollideScript");
        if (collide instanceof Name && !available(collide.value)) {
            const gone = new Set(["CollideScript", "CallbackParams"].map(checksum));
            const rest = filtered.filter(([k]) => k === null || !gone.has(k.value));
            filtered.length = 0;
            filtered.push(...rest);
        }
        if (!(script instanceof Name) && trigger !== undefined && out.has(trigger[1]))
            filtered.push([new Name(checksum("TriggerScript")), new Name(trigger[1])]);
        if (iconPrefix.length > 0 && icons.includes(name)) {
            const flags = icons.map((n) => thps4Cash.iconFlag(level, names.get(n)!)!);
            const own = thps4Cash.iconEntries(
                thps4Cash.iconFlag(level, names.get(name)!)!,
                flags,
                iconAmount!,
                // (the icon's model as every goal object's - made: THPS4's own where its install has it, OwnModels)
                typeof node.get("model") === "string" ? (node.get("model") as string) : "none",
                names,
                filtered.some(([k]) => k !== null && k.value === checksum("TriggerScript")),
            );
            const rest = filtered.filter(([k]) => k === null || !own.drop.has(k.value));
            filtered.length = 0;
            filtered.push(...rest, ...own.add);
        }
        careerNodes.push(new Struct(filtered));
    }
    // the goal ids: the level's <level>_goal_<type> from the wrappers it calls (GoalManager_CreateGoalName forms
    // "%l_goal_%t" with the level's prefix - THPS4 goal_utilities). The goals script may call them through the level's
    // own wrappers (Alcatraz: alc_goals -> Alc_AddGoal_HighScore -> AddGoal_HighScore, Alc_scripts.qb): the scripts it
    // calls are followed, depth first in statement order (goalWrapperCalls).
    // (round PROGOALS: and each goal's tier - the flags its call passes, callTier)
    // (round T4MINI: the minigames apart - THPS4's TOTAL GOALS counts the goal points its goals' wins give, and a
    // minigame never wins)
    const minigameTypes = new Map([...minigameWrappers].map((w) => [w, wrapperTypes.get(w)!]));
    const goalTypes = new Map([...wrapperTypes].filter(([w]) => !minigameWrappers.has(w)));
    const minigames = goalWrapperCalls(checksum(goalsScript), out, minigameTypes).map(
        (type) => `${level}_goal_${type.toLowerCase()}`,
    );
    if (minigames.length) report.push(`minigames: ${minigames.join(", ")}`);
    const calls = goalWrapperCallFlags(checksum(goalsScript), out, goalTypes);
    const goals = calls.map((c) => `${level}_goal_${c.type.toLowerCase()}`);
    const tierGoals: string[][] = GOAL_TIERS.map(() => []);
    calls.forEach((c, k) => {
        const tier = callTier(c.flags);
        if (tier > 0) tierGoals[tier - 1]!.push(goals[k]!);
    });
    report.push(
        `goal tiers: ${goals.length - tierGoals.flat().length} main, ${GOAL_TIERS.map((t, k) => `${tierGoals[k]!.length} ${t.title.toLowerCase()}`).join(", ")}`,
    );
    // (round THPS4PEDS: the peds THPS4's own people - thps4_peds.ts, through the level's converter)
    const people = input.people?.(careerNodes, names) ?? 0;
    if (people) report.push(`career peds as THPS4's own people: ${people}`);
    // (the THPS4 models the career's scripts name, as their THUG2 paths - written by the level's converter)
    const strings = new Set<string>();
    for (const code of out.values())
        for (const [t, p] of scriptPort.plainTokens(code))
            if (t === 0x1b || t === 0x1c) strings.add(decodeLatin1(qb.rstripNul(p)).toLowerCase());
    const models = careerModels.filter((f) => strings.has(vehicleModels.thug2ModelName(f)));
    // (round GOALITEMS: and the THPS4 models the written nodes draw - the goal objects', the cash icons' among them)
    const nodeModels: string[] = [];
    for (const n of careerNodes) {
        const m = n.get("model") ?? n.get("Model");
        if (typeof m === "string") nodeModels.push(m);
    }
    for (const f of ownModels.files(nodeModels)) if (!models.includes(f)) models.push(f);
    if (models.length) report.push(`career models (THPS4's): ${models.join(", ")}`);
    // the streams the scripts play on objects (Obj_PlayStream <name>: the first name after it)
    const streams = new Set<number>();
    const playStream = checksum("Obj_PlayStream");
    for (const code of out.values()) {
        const toks = [...scriptPort.plainTokens(code)];
        toks.forEach(([t, p], k) => {
            const next = toks[k + 1];
            if (t === 0x16 && scriptPort.u32(p) === playStream && next !== undefined && next[0] === 0x16)
                streams.add(scriptPort.u32(next[1]));
        });
    }
    const animsLeftOut = new Map<string, string[]>();
    for (const [script, why] of [...leftOutAnims].sort(([a], [b]) => nameText(a).localeCompare(nameText(b)))) {
        if (!out.has(script)) continue; // (a script translated in an earlier round only)
        animsLeftOut.set(nameText(script), [...why].sort());
    }
    if (animsLeftOut.size) {
        report.push(
            `ped animation commands left out in ${animsLeftOut.size} scripts: ${[...animsLeftOut]
                .map(([s, w]) => `${s} (${w.join("; ")})`)
                .join(", ")}`,
        );
    }
    tr.usedGlobals = globals;
    // (round SPECIALTRICK: the trick structures the career brings - THPS4's, renamed above -, a grind's scripts where
    // THUG2 hasn't them, the skater animations and streams they need: thps4_goal_tricks.ts)
    const broughtTricks = new Map<number, Struct>();
    for (const g of globals) {
        const value = tr.globals.get(g);
        if (goalTricks.isTrickStructure(value)) broughtTricks.set(g, value);
    }
    const grindScripts = goalTricks.prefixScripts(broughtTricks, tr.globals, bodies, PREFIX, names);
    for (const [g, text] of grindScripts.prefixes) {
        const changed = goalTricks.withPrefix(broughtTricks.get(g)!, text);
        tr.globals.set(g, changed);
        broughtTricks.set(g, changed);
    }
    const trickCode: Buffer[] = [];
    if (grindScripts.scripts.size) {
        const source = translator!.where.get([...grindScripts.scripts.keys()][0]!)!;
        const copy = thps4Rides.renamed(source, grindScripts.scripts);
        // (the THUG2 scripts they call - Grind, BackwardsGrind - run on the skater as THUG2's own grinds call them: given,
        // the component check would see Grind's ped branch - `if ObjType = OBJECT_TYPE_PED` - as the skater's)
        const called = new Set<number>();
        for (const n of grindScripts.scripts.values())
            for (const t of copy.scripts.get(n) ?? [])
                if (t.t === 0x16 && thug2.scripts.has(t.name()!)) called.add(t.name()!);
        const trickTranslator = new scriptPort.Translator([copy], thug2, () => true, [], [], names, {
            scopeGlobals: "thps4", // (round CAREERGLOBALS)
            platform: THPS4_PLATFORM, // (round PLATFORMTESTS: THPS4 PC's platform answers, D-157)
            proximInside: true, // (round PROXIMFIRE: THPS4's `if Inside` is the engine's Inside command - its ProximNodes are THUG2's)
            renames: textureRenames, // (round REACH-T4NODES2, D-151)
            objects: new Map([[checksum("Skater"), [scriptPort.SKATER, true]]]),
            full: true,
            railTriggers: true, // (round T4GOALS: THPS4 rail nodes' TRIGGER_LAND_ON / _SKATE_ONTO / _SKATE_OFF - core RAIL_TRIGGER_ARRAYS)
            objectExceptions: true, // (round T4GOALS3: core OBJECT_EXCEPTION_RENAMES)
            keptIn: [...KEPT_IN, ...thps4Rides.RIDE_KEPT_IN],
            provided: called,
            auditPart: "career tricks",
            skaterLayer: true, // (round PUSHPED: the career's skater layer holds THPS4's skater states)
        });
        const roots = [...grindScripts.scripts.values()].map((n): [number, scriptPort.Context] => [
            n,
            scriptPort.SKATER,
        ]);
        for (const [k, v] of trickTranslator.run(roots)) {
            out.set(k, v);
            trickCode.push(v);
        }
        bringGlobals(trickCode, trickTranslator.globals, trickTranslator);
        if (trickTranslator.leftOut.size)
            report.push(
                `trick scripts: left out ${[...trickTranslator.leftOut].map(([k, v]) => `${k} x${v}`).join(", ")}`,
            );
    }
    const thps4SkaterAnims = goalTricks.skaterAnimSet(sources);
    const skaterAnims = new Set<number>();
    const trickNamesUsed = [
        ...[...broughtTricks.values()].flatMap((v) => goalTricks.valueNames(v)),
        // (round CAREERMOVES: every THPS4 trick - the career's trick set plays them all)
        ...[...thps4Tricks.values()].flatMap((v) => goalTricks.valueNames(v)),
        ...trickCode.flatMap((c) => goalTricks.codeNames(c)),
    ];
    for (const n of trickNamesUsed) if (thps4SkaterAnims.has(n) && !thug2.anims.has(n)) skaterAnims.add(n);
    // (round T4MINI2) the clips the skater's scripts name - its minigame states, its goal outros: THPS4's clips on the
    // skater's skeleton THUG2's skater hasn't, retargeted by the content pipeline as the tricks' are
    const stateAnims = skaterStateAnims(
        out,
        translator!.contexts,
        goalTricks.humanSkeletonAnims(sources),
        thug2.anims,
        nameText,
    );
    for (const n of stateAnims.anims) skaterAnims.add(n);
    // (round T4GOALS) and the clips the globals its skater's scripts name hold: a minigame's trick list hands its clip
    // to the script as a parameter (minigame_baseball.qb Baseball_swings' `params = { Anim = Ped_MLB_Hit }`, played by
    // swing's PlayAnim Anim = <Anim>) - the same test (THPS4's clips on the skater's skeleton THUG2's skater hasn't)
    const humanAnims = goalTricks.humanSkeletonAnims(sources);
    let globalClips = 0;
    for (const g of globals) {
        const value = translator!.globals.get(g);
        if (value === undefined || !stateAnims.named.has(g)) continue;
        for (const n of goalTricks.valueNames(value))
            if (humanAnims.has(n) && !thug2.anims.has(n) && !skaterAnims.has(n)) {
                skaterAnims.add(n);
                globalClips++;
            }
    }
    report.push(
        `the skater's scripts' THPS4 clips (minigames, outros): ${stateAnims.anims.size} kept${
            stateAnims.anims.size ? ` (${[...stateAnims.anims].map(nameText).join(", ")})` : ""
        }, ${globalClips} more its globals name; PlayAnim / SetRollingFriction kept: ${stateAnims.statements}, ${stateAnims.notSkater.length} scripts with one another object may run${
            stateAnims.notSkater.length
                ? ` (${stateAnims.notSkater.map((n) => `${nameText(n)} [${[...(translator!.contexts.get(n) ?? [])].join("/")}]`).join(", ")})`
                : ""
        }`,
    );
    // (round WATERKILL's clips of THUG2's skater states the career's scripts send the skater into - FlailingFall - are
    // the content pipeline's since round BATCH9, for every career: menu_level/career_anims.ts stateAnims)
    for (const v of broughtTricks.values()) for (const s of goalTricks.streamNames(v)) streams.add(s);
    for (const c of trickCode) for (const s of goalTricks.codeStreams(c)) streams.add(s);
    // (the audit: every THPS4 trick the career's scripts and globals name - THUG2's, brought, or missing)
    const trickAudit = goalTricks.auditTricks(
        thps4Tricks.keys(),
        trickMap,
        [
            ...[...out.values()].flatMap((c) => goalTricks.codeNames(c)),
            ...[...globals].flatMap((g) => goalTricks.valueNames(tr.globals.get(g)!)),
        ],
        broughtTricks,
        thug2.globals,
    );
    // (round GOALTRICKS: and by role - every reference in the career's scripts and the globals it writes, trick
    // structures' own values aside)
    const careerTrickNames = new Map<number, number>([...trickSet].map((t) => [t, t]));
    for (const [from, to] of trickMap) careerTrickNames.set(to, from);
    const roleRefs: { trick: number; role: goalTricks.TrickRole; name: number }[] = [];
    const refNames = new Set(careerTrickNames.keys());
    for (const code of out.values())
        for (const r of goalTricks.codeTrickRefs(goalTricks.codeToks(code), refNames))
            roleRefs.push({ trick: careerTrickNames.get(r.trick)!, role: goalTricks.roleOf(r.key), name: r.trick });
    for (const g of globals) {
        const value = tr.globals.get(g)!;
        if (goalTricks.isTrickStructure(value)) continue;
        for (const r of goalTricks.valueTrickRefs(value, refNames))
            roleRefs.push({ trick: careerTrickNames.get(r.trick)!, role: goalTricks.roleOf(r.key), name: r.trick });
    }
    const roleAudit = goalTricks.auditRoles(roleRefs, thug2.globals);
    const assignable = goalTricks.assignableTricks(roleRefs, thug2.globals);
    report.push(
        `goal trick references: given ${roleAudit.awardThug2} THUG2's, ${roleAudit.awardBrought} brought; looked up in the key map ${roleAudit.keymapThug2} THUG2's, ${roleAudit.keymapBrought} brought, ${roleAudit.unmappable} unmappable${
            roleAudit.keymapUnmappable.size
                ? ` (THUG2 has no trick of the name: ${[...roleAudit.keymapUnmappable].map(nameText).join(", ")})`
                : ""
        }`,
    );
    report.push(
        `goal tricks: ${trickAudit.thug2.length} THUG2's (the same trick), ${trickAudit.brought.length} brought, ${trickAudit.missing.length} missing${
            trickAudit.missing.length ? `: ${trickAudit.missing.map(nameText).join(", ")}` : ""
        }`,
    );
    if (broughtTricks.size)
        report.push(
            `tricks brought (THPS4's, not THUG2's): ${[...broughtTricks.keys()].map(nameText).join(", ")}; grind scripts (THPS4's): ${[...grindScripts.scripts.values()].map(nameText).join(", ") || "none"}; skater animations to retarget: ${
                [...skaterAnims].map(nameText).join(", ") || "none"
            }`,
        );
    // every name the career's scripts and globals name: the level loads those that are its THPS4 people's animations
    const animNames = new Set<number>();
    for (const code of out.values()) for (const n of namesIn(code)) animNames.add(n);
    for (const g of globals) for (const n of valueNames(tr.globals.get(g)!)) animNames.add(n);
    // (round C4LUGE: the ride scripts - THPS4's ride states for the skater)
    const rideScripts = rides.scripts(thug2, names, [...KEPT_IN, ...thps4Rides.RIDE_KEPT_IN]);
    for (const [k, v] of rideScripts.scripts) out.set(k, v);
    bringGlobals(rideScripts.scripts.values(), rideScripts.globals, rideScripts.translator);
    for (const g of separateGlobals) for (const n of valueNames(tr.globals.get(g)!)) animNames.add(n);
    report.push(
        `separate translations' own globals: ${separateGlobals.length}${
            separateGlobals.length ? ` (${separateGlobals.map(nameText).join(", ")})` : ""
        }`,
    );
    // (round LUGE: a ride starts with THPS4's own ShoppingCart_Start, under its career name)
    const rideStart = checksum(thps4Rides.RIDE_PREFIX + "ShoppingCart_Start");
    const rideStarted = [...out.values()].some((code) => namesIn(code).includes(rideStart));
    if (rides.any || rides.states.size)
        report.push(
            `rides: ${rideStarted ? "started" : "none started"}, states ${[...rides.states].map(nameText).join(", ") || "none"}${
                rideScripts.leftOut.size
                    ? `; left out ${[...rideScripts.leftOut].map(([k, v]) => `${k} x${v}`).join(", ")}`
                    : ""
            }`,
        );
    names.set(IS_PORTED_CAREER, "is_ported_career"); // (careerMode's, isCareerMode's)
    names.set(checksum("GameModeEquals"), "GameModeEquals");
    names.set(SHOW_GOAL_TIMER, "show_goal_timer"); // (careerRewrites')
    names.set(CAN_RETRY_GOAL, "can_retry_goal"); // (careerRewrites')
    names.set(PORTED_CAREER_SAVE, "PortedCareer_Save"); // (careerRewrites' saveCareer)
    names.set(ACTIVE_WHILE_PAUSED, "active_while_paused"); // (careerRewrites')
    names.set(checksum(thps4Cash.ADD_CASH), thps4Cash.ADD_CASH); // (round C4CASH: the cash commands, LOCAL_COMMANDS')
    names.set(checksum(thps4Cash.GET_CASH), thps4Cash.GET_CASH);
    names.set(checksum(thps4Pictures.LOAD_TEXTURE), thps4Pictures.LOAD_TEXTURE); // (round GOALTRICKS 2)
    names.set(checksum(thps4Pictures.UNLOAD_TEXTURE), thps4Pictures.UNLOAD_TEXTURE);
    names.set(checksum("reward_cash"), "reward_cash");
    let text = tr.globalsNs();
    text += engineNamedLists(proLists, (name) => {
        const copy = tr.scopeOf(name);
        return copy === null ? null : qb.nameText(copy, names);
    });
    text += `${nodesName} = [\n${careerNodes.map((n) => `    ${qb.toNs(n, names, 1)}`).join("\n")}\n]\n`;
    let bytes = 0;
    for (const code of out.values()) bytes += code.length;
    const worst = [...tr.leftOut].sort((a, b) => b[1] - a[1]);
    report.push(
        `career: ${goals.length} goals, ${out.size} scripts (${bytes} bytes), ${globals.size} globals, ${careerNodes.length} nodes of ${candidates.size} candidates; left out ${worst.length} kinds: ${worst
            .slice(0, 25)
            .map(([k, v]) => `${k} x${v}`)
            .join(", ")}`,
    );
    report.push(`career nodes by kind: ${valueText(countBy(careerNodes, names))}`);
    // (the prefixes the career's scripts pass, and - round C4GOALS2 - the level's own scripts: the free-skate level's
    // `create prefix=TRG_Foo` meets THUG2's prefix rule too)
    const levelBodies = [...input.levelScripts].flatMap((n) => {
        const body = bodies.get(n);
        return body === undefined ? [] : [body.map((t): [number, Uint8Array] => [t.t, t.p])];
    });
    // (round LONGROUND: and the globals the career writes - the goals' parameter structures' geo_prefix ...)
    const globalUses = thps4Prefixes.prefixValuesIn(
        [...globals].flatMap((g) => {
            const value = translator!.globals.get(g);
            return value === undefined ? [] : [value];
        }),
        names,
    );
    const usedPrefixes = new Set([
        ...thps4Prefixes.passedPrefixes(out.values(), names),
        ...thps4Prefixes.passedPrefixesIn(levelBodies, names),
        ...thps4Prefixes.prefixTexts(globalUses),
    ]);
    const listed = new Set(
        thps4Prefixes.stringPrefixes(
            usedPrefixes,
            [...levelNames, ...kept].map((n) => names.get(n) ?? "").filter((t) => t !== ""),
        ),
    );
    const prefixAudit = thps4Prefixes.auditPrefixes(
        mergeUses(thps4Prefixes.prefixUses([...out.values()].map(thps4Prefixes.compiledTokens), names), globalUses),
        thps4Prefixes.prefixUses(levelBodies, names),
        usedPrefixes,
        array.flatMap((n) => {
            const v = n instanceof Struct ? n.get("Name") : undefined;
            return v instanceof Name ? [names.get(v.value) ?? ""] : [];
        }),
        [...levelNames, ...kept].map((n) => names.get(n) ?? ""),
        listed,
    );
    const broken = prefixAudit.filter(thps4Prefixes.auditRowBroken);
    report.push(
        `prefix audit: ${prefixAudit.length} prefix texts, ${broken.length} broken${broken.length ? `: ${broken.map((r) => `${r.text} (THPS4 ${r.original}, here ${r.converted}, found ${r.found})`).join(", ")}` : ""}`,
    );
    return {
        goalsScript,
        nodesName,
        goals: [...new Set(goals)],
        tierGoals: tierGoals.map((ids) => [...new Set(ids)]),
        goalCash: thps4Cash.goalCash([...new Set(goals)], cashRewards),
        cashIcons: iconPrefix.length > 0 ? icons.map((n) => thps4Cash.iconFlag(level, names.get(n)!)!) : [],
        text,
        scripts: out,
        names,
        nodeCount: careerNodes.length,
        leftOutAnims: animsLeftOut,
        animNames: [...animNames].sort((a, b) => a - b),
        streams: [...streams].sort((a, b) => a - b),
        vehicles: [...kept].filter((k) => input.vehicleModels?.has(k) === true),
        models,
        pauseText: thps4Pause.pauseItemsScript(new Set(thps4Pause.PAUSE_SCRIPTS.filter((t) => out.has(checksum(t))))),
        rides: rideStarted,
        skaterAnims: [...skaterAnims].map(nameText).sort(),
        assignableTricks: assignable.map(nameText).sort(),
        stringPrefixes: [...listed].sort(),
        prefixAudit,
        report,
    };
}

function countBy(list: readonly Struct[], names: ReadonlyMap<number, string>): Map<string, number> {
    const out = new Map<string, number>();
    for (const n of list) {
        const c = nodes.classOf(n, names);
        out.set(c, (out.get(c) ?? 0) + 1);
    }
    return out;
}

// --- the career's JSON (careers/thps4.json: the framework's format 1) ------------------------------------------------

export interface ConvertedCareerLevel {
    base: string; // THPS4's folder name (sch)
    name: string; // the converted level's name
    load: string; // its load script in Levels.qb (Load_<name>)
    display: string; // THPS4's own name for it
    result: CareerLevel;
}

const GAMEMENU = "gamemenu.qb";
const LEVEL_INFO = "level_select_menu_level_info";

// THPS4's level list (gamemenu.qb level_select_menu_level_info, :4165-4178): its order, the goal points each level
// costs (points_to_unlock: 0 open from the start, -1 bought with cash in the secrets shop), the levels that must be open
// first (PreReq_flags, LEVEL_UNLOCKED_<x>).
export interface Thps4LevelInfo {
    text: string;
    load: string; // its load script (lower case)
    points: number;
    after: string[]; // the levels' load scripts (lower case) whose flags PreReq_flags names
    flag: string;
}

export function levelInfo(files: readonly FileSource[]): Thps4LevelInfo[] {
    const file = files.find((f) => f.label === GAMEMENU);
    if (!file) return [];
    const source = new scriptPort.Source(file.data, file.label);
    const list = source.globals.get(checksum(LEVEL_INFO));
    if (!Array.isArray(list)) return [];
    const text = (v: qb.QbValue | undefined): string =>
        v instanceof Name ? (source.names.get(v.value) ?? "") : typeof v === "string" ? v : "";
    const out: Thps4LevelInfo[] = [];
    for (const entry of list) {
        if (!(entry instanceof Struct)) continue;
        const points = entry.get("points_to_unlock");
        const prereq = entry.get("PreReq_flags");
        out.push({
            text: text(entry.get("text")),
            load: text(entry.get("level")).toLowerCase(),
            points: typeof points === "number" ? points : 0,
            after: Array.isArray(prereq) ? prereq.map((p) => text(p)) : [],
            flag: text(entry.get("flag")),
        });
    }
    // (PreReq_flags name flags; each level's own flag says which level it is)
    const byFlag = new Map(out.map((l) => [l.flag.toLowerCase(), l.load]));
    for (const l of out) l.after = l.after.map((f) => byFlag.get(f.toLowerCase()) ?? f);
    return out;
}

// (round T3CHEATS4) The flags THPS4 sets for every game at start-up: startup.qb default_system_startup's SetGlobalFlag
// statements outside any `if` (LEVEL_UNLOCKED_SCH; those under `if IsTrue DEMO_BUILD` / `if NOT IsDemo` are the demo's
// or the created park's), by checksum.
const STARTUP = "startup.qb";
const STARTUP_SCRIPT = "default_system_startup";
export function startupFlags(files: readonly FileSource[]): Set<number> {
    const out = new Set<number>();
    const file = files.find((f) => f.label === STARTUP);
    if (!file) return out;
    const q = new qb.QbFile(file.data, file.label);
    let depth = 0;
    for (const statement of q.scripts.get(checksum(STARTUP_SCRIPT)) ?? []) {
        const [first] = statement;
        if (first === undefined) continue;
        // (if / endif)
        if (first[0] === 0x25 || first[0] === 0x47) depth++;
        else if (first[0] === 0x28 || first[0] === 0x4a) depth--;
        const name = (k: number): number | undefined =>
            statement[k]?.[0] === 0x16 ? statement[k]![1].readUInt32LE(0) : undefined;
        if (depth === 0 && statement.length === 4 && name(0) === checksum("SetGlobalFlag") && name(3) !== undefined)
            out.add(name(3)!);
    }
    return out;
}

// (round T3CHEATS4) A level's lock in THPS4's own level select outside a career, for the manifest's `source_lock`
// (thug2-content-pipeline level_select.ts; the engine's new_frontend_data.cpp with respect_locks=1): gamemenu.qb
// level_select_menu_add_item lists every level_select_menu_level_info entry, open when its flag is set (GetGlobalFlag
// flag=<flag>), else locked (not in a career: level_select_invalid_choice) - never hidden. A flag THPS4 sets at start-up
// (startupFlags) is always set: no lock. Otherwise the flag is the career's - the ported career's open flag of the level
// (core career_save.openFlag, as the save import maps LEVEL_UNLOCKED_<x> - thps4_save.ts). `levelOf`: a load script
// (lower case) -> the converted level's name. By level name.
export function levelSelectLocks(
    files: readonly FileSource[],
    levelOf: ReadonlyMap<string, string>,
): Map<string, { career: string; flag: string }> {
    const startup = startupFlags(files);
    const out = new Map<string, { career: string; flag: string }>();
    for (const info of levelInfo(files)) {
        const name = levelOf.get(info.load);
        if (name === undefined || info.flag === "" || startup.has(checksum(info.flag))) continue;
        out.set(name, { career: "thps4", flag: openFlag(name) });
    }
    return out;
}

// THPS4's secrets shop's level prices (secrets_menu.qb secret_levels - the shop's list of levels: `{name="Carnival Level"
// price=15000 flag=LEVEL_UNLOCKED_CNV}`): the level's flag (lower case) -> its price in cash. What a level with
// points_to_unlock -1 costs (round C4CASHLVL).
const SECRETS = "secrets_menu.qb";
const SECRET_LEVELS = "secret_levels";
export function levelPrices(files: readonly FileSource[]): Map<string, number> {
    const out = new Map<string, number>();
    const file = files.find((f) => f.label === SECRETS);
    if (!file) return out;
    const source = new scriptPort.Source(file.data, file.label);
    const list = source.globals.get(checksum(SECRET_LEVELS));
    if (!Array.isArray(list)) return out;
    for (const entry of list) {
        if (!(entry instanceof Struct)) continue;
        const flag = entry.get("flag");
        const price = entry.get("price");
        if (flag instanceof Name && typeof price === "number" && price > 0)
            out.set((source.names.get(flag.value) ?? "").toLowerCase(), price);
    }
    return out;
}

export function careerJson(
    info: readonly Thps4LevelInfo[],
    levels: readonly ConvertedCareerLevel[],
    prices: ReadonlyMap<string, number> = new Map(),
): Record<string, unknown> {
    const byLoad = new Map(levels.map((l) => [`load_${l.base.toLowerCase()}`, l]));
    const leftOut: { what: string; reason: string; source: string }[] = [];
    const careerLevels: Record<string, unknown>[] = [];
    const goalCash: Record<string, number> = {}; // (round C4CASH) goal id -> what it pays
    const levelOf = new Map<string, string>(); // THPS4 load script -> converted level name
    for (const l of levels) levelOf.set(`load_${l.base.toLowerCase()}`, l.name);
    info.forEach((entry, k) => {
        const source = `scripts/gamemenu.qb level_select_menu_level_info[${k}] (:${4168 + k})`;
        const level = byLoad.get(entry.load);
        if (!level) {
            leftOut.push({
                what: `level ${entry.text}`,
                reason: "not converted (no THPS4 level folder for it, or Created Park)",
                source,
            });
            return;
        }
        // (round C4CASHLVL: a level bought with cash in THPS4's secrets shop (points_to_unlock -1) - Carnival and Chicago:
        // the career's level list sells it, at the shop's own price, instead of the shop)
        const cashPrice = entry.points < 0 ? prices.get(entry.flag.toLowerCase()) : undefined;
        if (entry.points < 0 && cashPrice === undefined) {
            leftOut.push({
                what: `level ${entry.text}`,
                reason: "bought with cash in THPS4's secrets shop (points_to_unlock -1) and no price in the shop's list (secrets_menu.qb secret_levels)",
                source,
            });
            return;
        }
        const after = entry.after
            .filter((a) => a !== entry.load)
            .flatMap((a) => (levelOf.has(a) ? [levelOf.get(a)!] : []));
        // (THPS4's PreReq_flags: the levels that must be open before this one can be bought - the framework's
        // levels_open part, with the goal-point price, in an all rule)
        const price = { kind: "points", points: entry.points };
        const unlock =
            cashPrice !== undefined
                ? { kind: "cash", price: cashPrice }
                : entry.points === 0
                  ? { kind: "start" }
                  : after.length
                    ? { kind: "all", of: [{ kind: "levels_open", levels: after }, price] }
                    : price;
        careerLevels.push({
            level: level.name,
            load_script: level.load,
            title: entry.text,
            goals_script: level.result.goalsScript,
            goals: level.result.goals,
            // (round PROGOALS: the goals of each tier after the main one, in goal_tiers' order - what the level's
            // pro and Master goals are; the engine reads each goal's tier from its own flags)
            tier_goals: level.result.tierGoals,
            unlock,
            source,
            career_qb: `levels\\${level.name}\\${level.name}_career.qb`,
            career_nodes: level.result.nodesName,
        });
        Object.assign(goalCash, level.result.goalCash);
    });
    // (round NODROP: the drop audit - each goal / level the career leaves out, under its level)
    for (const l of leftOut) {
        const at = /^(\w+): /.exec(l.what);
        const level = at ? at[1]! : "career";
        recordDrop(
            "career goals",
            `${l.reason.split(":")[0]}: ${at ? l.what.slice(at[0].length) : l.what}`,
            1,
            `thps4/${level}`,
        );
    }
    return {
        format: 1,
        id: "thps4",
        title: "THPS4 CAREER",
        game: "THPS4",
        // (THPS4's CGoal::Win 0x004E6470 rewards a goal won the first time with one goal point - 0x004E9A10)
        points: { kind: "goal_points", per_goal: 1 },
        flow: "career",
        // (round PROGOALS: the goal tiers after the main goals - GOAL_TIERS)
        goal_tiers: GOAL_TIERS.map((t) => ({
            flag: t.flag,
            title: t.title,
            spendable: t.spendable,
            open_flag: t.open_flag,
            ...(t.skater_param !== undefined ? { skater_param: t.skater_param } : {}),
            ...(t.skater_names !== undefined ? { skater_names: t.skater_names } : {}),
            source: "scripts/goal_utilities.qb (the goal constructor 0x004E5C10 locks both flags; goal_give_rewards opens them)",
        })),
        // (round C4CASH: THPS4's goal_rewards.qb reward_cash per goal - the engine's cash, the HUD's and the progress screen's)
        cash: { goals: goalCash, source: "scripts/goal_rewards.qb reward_cash" },
        // (round C4RACE: the goal scripts the engine starts by name - the race's next waypoint, the horse's spots, the ped
        // arrow... - THPS4's, under PREFIX, while the career runs)
        script_prefix: PREFIX,
        // (round T4GOALS3: the meta button map THPS4 PC read its text's \m tags through - THPS4.exe names only
        // meta_button_map_xbox, beside its ButtonsXbox font, as its IsXBOX is true; THUG2's array of that name has
        // gamemenu.qb's values for every tag THPS4's text uses, \m0-\mc. Port decision D-102)
        meta_button_map: "meta_button_map_xbox",
        // (round T4GOALS4: THPS4's VIEW GOALS - GoalManager_AddViewGoalsList 0x004EC440 adding each goal through
        // view_goals_menu_add_item, create_view_goals_menu around it - listed the goals with their records, no count of
        // those won)
        view_goals_count: false,
        // (round SPECIALTRICK: THPS4's skater animations the career's tricks play that THUG2's skater hasn't - the
        // content pipeline's thps4_skater retargets them onto THUG2's skeleton: thps4_goal_tricks.ts)
        skater_anims: [...new Set(levels.flatMap((l) => l.result.skaterAnims))].sort(),
        levels: careerLevels,
        left_out: leftOut,
    };
}
