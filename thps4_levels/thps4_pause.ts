// NOT ORIGINAL - THPS4's career items of the pause menu in the ported career (round C4GOALS).
//
// THPS4's pause menu (gamemenu.qb create_pause_menu) has, in its career mode: END CURRENT RUN while a competition's run
// is on (goal_competition.qb goal_comp_end_current_run), RETRY LAST GOAL when GoalManager_CanRetryGoal (goal_utilities
// RetryCurrentGoal, after stop_streams) and END CURRENT GOAL while a goal is active (end_current_goal_run). The ported
// career's mode has is_career=0 (THUG2's story never runs), so THUG2's own career items - its is_career block - never
// show there; the pipeline's pause menu calls the level's `ported_career_pause_items` in a ported career (when the
// career's qb defines it), which adds THPS4's, running THPS4's own scripts as the career brings them (thps4_ names).
// THPS3's career (classic's rules) has its own pause items - classic's - and defines none.

import * as levelPauseMenu from "thug2-level-converter-core/level_port/level_pause.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import type * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

// (thps4_career.ts PREFIX: the career brings THPS4's goal files' scripts under it - not imported, that module imports
// this one)
const PREFIX = "thps4_";

// The pipeline's hook (menu_level/make_menu_level.ts) calls this script, when it exists, in a ported career's pause menu.
export const PAUSE_ITEMS_SCRIPT = "ported_career_pause_items";
// THPS4's scripts the items run: brought as career roots under their thps4_ names.
export const PAUSE_SCRIPTS: readonly string[] = [
    `${PREFIX}RetryCurrentGoal`,
    `${PREFIX}end_current_goal_run`,
    `${PREFIX}goal_comp_end_current_run`,
];

// NeverScript of the items (THPS4's order and conditions; THUG2's item ids - the new front end's labels - and its text
// style). Only the items whose script the career brought (`brought`).
export function pauseItemsScript(brought: ReadonlySet<string>): string {
    const lines: string[] = [];
    const [retry, end, comp] = PAUSE_SCRIPTS as [string, string, string];
    if (brought.has(comp)) {
        lines.push(
            "    if GoalManager_IsInCompetition {",
            "        GoalManager_GetGoalParams Name=<goal_id> ",
            "        if GotParam already_ended_run {",
            "            if (<already_ended_run> = 0) {",
            `                add_roundbar_menu_item text="END CURRENT RUN" id=menu_end_run pad_choose_script=${comp} pad_choose_params={goal_id=<goal_id>} `,
            "            } ",
            "        } ",
            "    } ",
        );
    }
    if (brought.has(retry)) {
        lines.push(
            "    if GoalManager_CanRetryGoal {",
            `        add_roundbar_menu_item text="RETRY LAST GOAL" id=menu_retry_goal pad_choose_script=menu_select pad_choose_params={stop_streams menu_select_script=${retry}} `,
            "    } ",
        );
    }
    if (brought.has(end)) {
        lines.push(
            "    if GoalManager_HasActiveGoals {",
            `        add_roundbar_menu_item text="END CURRENT GOAL" id=menu_end_current_goal pad_choose_script=menu_select pad_choose_params={menu_select_script=${end}} `,
            "    } ",
        );
    }
    return lines.length ? `script ${PAUSE_ITEMS_SCRIPT} {\n${lines.join("\n")}\n}\n` : "";
}

// --- (round FSPAUSE) THPS4's own pause menu in free skate (core level_port/level_pause.ts) ---------------------------
//
// THPS4's pause menu is gamemenu.qb's create_pause_menu: `make_sprite_menu_item text="..." id=<item>
// pad_choose_script=<script>` under tests of the game's state (its picture beside each - make_text_sprite texture=PA_* -
// from the pause menu's own textures). In free skate (its game mode mode_freeskate: is_freeskate - not a career, a goal
// attack or a single session; not a network or split-screen game; no park editor) it is Continue, Change level, Save
// Game, Instant Replay, Options, Goto Restart and Debug Menu (only `if ! CD`), View Gaps (not in the park editor's
// level), Set Cust Restart / Goto Cust Restart (no goal running, the skater's input on), Quit (menu_confirm_quit).
// levelPause evaluates it for a level (core evaluateMenu, by these rules): the items every ported pause menu has by
// the pipeline's item (SHARED_ITEMS), those the port has no system for in free skate not made and named in the convert
// report (UNMAPPED), our own items (core OUR_ITEMS) before the way out. The ported level's pause list is then drawn by
// the new front end (the pipeline's career_pause.ts) - THPS4's sprite menu never runs: the pause menu is THUG2's
// create_pause_menu (the pipeline's host entry), and with it THPS4's PA_* pictures, which the port doesn't bring.
export const FREE_SKATE_PAUSE_SOURCE = "gamemenu.qb";
export const FREE_SKATE_PAUSE_SCRIPT = "create_pause_menu";
const c = checksum;
export const FREE_SKATE_SHARED: ReadonlyMap<number, string> = new Map([
    [c("menu_continue"), "continue"],
    [c("menu_level_select"), "change_level"],
    [c("menu_options"), "options"],
    [c("menu_skip_to_gap"), "view_gaps"],
    // (Quit: menu_confirm_quit's "Quit?" - Yes leaves the level for the game's front end, as THPS3's Quit: D-93)
    [c("menu_skateshop"), "leave_game"],
]);
export const FREE_SKATE_UNMAPPED: ReadonlyMap<number, string> = new Map([
    [
        c("menu_save_game"),
        "Save Game: there is no memory card; free skate has nothing of its own to save (as THPS3's, D-170)",
    ],
    [c("menu_view_replay"), "Instant Replay: THUG2 has no instant replay viewer (as the career's, career_pause.ts)"],
    [
        c("menu_skip_to_restart"),
        "Goto Restart: a development item (only `if ! CD`) with no new front end screen - under debug_mode the tools' DEBUG OPTIONS",
    ],
    [c("debug_menu"), "Debug Menu: only `if ! CD` - under debug_mode the tools' DEBUG OPTIONS, the same CD test"],
    [c("menu_set_custom"), "Set Cust Restart: YOUR OPTIONS' SET RESTART"],
    [c("menu_skip_to_custom"), "Goto Cust Restart: YOUR OPTIONS' GOTO RESTART"],
]);
// The tests decided for free skate. GotParam: free skate's pause is opened by its Start (handle_start_pressed, no
// parameters - no_exit is an end of a run's, no_sound a menu's way back); CustomParkMode: a ported level is no park.
export const FREE_SKATE_DECIDED: ReadonlyMap<number, boolean> = new Map([
    [c("InNetGame"), false],
    [c("InSplitScreenGame"), false],
    [c("CustomParkMode"), false],
    [c("GotParam"), false],
    [c("IsObserving"), false],
]);
// The ways out of the list: our items go before them (core withOurItems).
// The menu as data (core freeSkatePause): our items go before its way out (Quit).
export const FREE_SKATE_PAUSE: levelPauseMenu.PauseMenuData = {
    source: FREE_SKATE_PAUSE_SOURCE,
    script: FREE_SKATE_PAUSE_SCRIPT,
    itemCommands: ["make_sprite_menu_item"],
    shared: FREE_SKATE_SHARED,
    unmapped: FREE_SKATE_UNMAPPED,
    decided: FREE_SKATE_DECIDED,
    waysOut: new Set(["leave_game"]),
};

// THPS4's create_pause_menu evaluated for the level `base` (THPS4's level name: its load script is load_<base>) in free
// skate. Null: THPS4's gamemenu.qb has no create_pause_menu.
export function levelPause(
    sources: readonly scriptPort.Source[],
    base: string,
    nameText: (name: number) => string,
): levelPauseMenu.LevelPause | null {
    return levelPauseMenu.freeSkatePause(sources, FREE_SKATE_PAUSE, base, nameText);
}

// The level's pause list (NeverScript, for the level's .qb).
export function levelPauseNs(pause: levelPauseMenu.LevelPause, nameText: (name: number) => string): string {
    return levelPauseMenu.levelPauseNs(pause, "thps4_pause_", () => false, nameText);
}
