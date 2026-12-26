// NOT ORIGINAL - THPS4's career items of the pause menu in the ported career (round C4GOALS).
//
// THPS4's pause menu (gamemenu.qb create_pause_menu) has, in its career mode: END CURRENT RUN while a competition's run
// is on (goal_competition.qb goal_comp_end_current_run), RETRY LAST GOAL when GoalManager_CanRetryGoal (goal_utilities
// RetryCurrentGoal, after stop_streams) and END CURRENT GOAL while a goal is active (end_current_goal_run). The ported
// career's mode has is_career=0 (THUG2's story never runs), so THUG2's own career items - its is_career block - never
// show there; the pipeline's pause menu calls the level's `ported_career_pause_items` in a ported career (when the
// career's qb defines it), which adds THPS4's, running THPS4's own scripts as the career brings them (thps4_ names).
// THPS3's career (classic's rules) has its own pause items - classic's - and defines none.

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
