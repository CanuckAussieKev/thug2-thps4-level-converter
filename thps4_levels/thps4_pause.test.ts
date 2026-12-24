import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import * as pause from "./thps4_pause.ts";

// (a script's tokens from words: `name`, `=`, "string", `if` / `else` / `endif`, `!`, `return`, `;` a line end)
const NAMES = new Map<number, string>();
function toks(text: string): scriptPort.Tok[] {
    const out: scriptPort.Tok[] = [];
    const t = (k: number, p: Buffer = Buffer.alloc(0)): scriptPort.Tok => new scriptPort.Tok(k, p, out.length);
    const words: Record<string, number> = { ";": 0x01, "=": 0x07, if: 0x25, else: 0x26, endif: 0x28, "!": 0x39 };
    words.return = 0x29;
    for (const word of text.match(/"[^"]*"|\S+/g) ?? []) {
        if (word in words) out.push(t(words[word]!));
        else if (word.startsWith('"')) out.push(t(0x1b, Buffer.from(`${word.slice(1, -1)}\0`, "latin1")));
        else {
            NAMES.set(checksum(word), word);
            out.push(scriptPort.nameTok(checksum(word), out.length));
        }
    }
    return out;
}
const source = (label: string, scripts: Record<string, string>, globals: [string, QbValue][] = []): scriptPort.Source =>
    Object.assign(Object.create(scriptPort.Source.prototype) as scriptPort.Source, {
        label,
        names: NAMES,
        scripts: new Map(Object.entries(scripts).map(([k, v]) => [checksum(k), toks(v)])),
        globals: new Map(globals.map(([k, v]) => [checksum(k), v])),
    });
const item = (id: string): string => `make_sprite_menu_item text = "x" id = ${id} ; make_text_sprite texture = PA_x ; `;
const nameText = (n: number): string => NAMES.get(n) ?? `#${n}`;
const mode = new Struct(
    ["is_career", "is_singlesession", "is_goal_attack"]
        .map((f): [Name, QbValue] => [new Name(checksum(f)), 0])
        .concat([[new Name(checksum("is_freeskate")), 1]]),
);

// (THPS4's gamemenu.qb create_pause_menu, cut down to its shape)
const GAMEMENU = source("gamemenu.qb", {
    create_pause_menu:
        "if CustomParkMode editing ; SetParkEditorPauseMode Pause ; endif ; " +
        "if inNetGame ; else ; if InSplitScreenGame ; create_mp_pause_menu ; return ; endif ; endif ; " +
        "if ! GotParam no_exit ; " +
        item("menu_continue") +
        "endif ; if GameModeEquals is_career ; " +
        item("menu_view_goals") +
        "endif ; if inNetGame ; " +
        item("menu_options") +
        "else ; if ! IsTrue bootstrap_build ; " +
        item("menu_level_select") +
        item("menu_save_game") +
        "endif ; " +
        item("menu_view_replay") +
        item("menu_options") +
        "if ! IsTrue DEMO_BUILD ; if ! CD ; " +
        item("menu_skip_to_restart") +
        item("debug_menu") +
        "endif ; endif ; if ! levelis load_sk4ed_gameplay ; " +
        item("menu_skip_to_gap") +
        "endif ; endif ; " +
        "if inNetGame ; else ; if ! GoalManager_HasActiveGoals count_all ; " +
        item("menu_set_custom") +
        "endif ; endif ; " +
        "if inNetGame ; else ; if CustomParkMode testing ; " +
        item("menu_back_to_editor") +
        "else ; " +
        item("menu_skateshop") +
        "endif ; endif ;",
});
const STARTUP = source("startup.qb", {}, [
    ["bootstrap_build", 0],
    ["DEMO_BUILD", 0],
    ["mode_freeskate", mode],
]);

test("THPS4's free-skate pause list: its items in its order, ours before Quit, the rest named (round FSPAUSE)", () => {
    const got = pause.levelPause([GAMEMENU, STARTUP], "alc", nameText)!;
    assert.deepEqual(
        got.entries.map((e) => ("shared" in e ? e.shared : "own")),
        ["continue", "change_level", "options", "view_gaps", "your_options", "tools", "leave_game"],
    );
    assert.deepEqual(got.unmapped, [
        "menu_save_game",
        "menu_view_replay",
        "menu_skip_to_restart",
        "debug_menu",
        "menu_set_custom",
    ]);
    assert.match(
        pause.levelPauseNs(got, nameText),
        /^script ported_level_pause_list \{\n {4}return items=\[ported_pause_continue ported_pause_change_level ported_pause_options ported_pause_view_gaps ported_pause_your_options ported_pause_tools ported_pause_leave_game\]/,
    );
    // (the park editor's level: no View Gaps)
    const editor = pause.levelPause([GAMEMENU, STARTUP], "sk4ed_gameplay", nameText)!;
    assert.ok(!editor.entries.some((e) => "shared" in e && e.shared === "view_gaps"));
});
