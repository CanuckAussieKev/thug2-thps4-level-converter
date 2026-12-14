// NOT ORIGINAL (round SAVEIMPORT) - THPS4's career save imported into the ported career: the careers json's
// `save_import` (core's level_port/career_save.ts) made from THPS4's own scripts, and a command that shows what a save would import.
//
// THPS4's save (Save\<name>.CAR in the game's folder - THPS4.exe's path builder 0x00513FF0, written by 0x00512EE0, listed
// and checked by 0x00515270): a 20-byte header (its CRC with its own word zeroed, the summary's CRC, the summary's size,
// the size used, the version - memcard.qb VERSION_OPTIONSANDPROS), the summary structure (cash, goals beaten, the file
// name), then the contents (core's level_port/save_buffer.ts) - options, records, one structure per pro (appearance, info with its stats,
// trick_mapping and specials), CurrentSkater, the career (0x004DCBC0: GoalFlags / LevelFlags 16 levels x 8 words,
// GlobalFlags 16 words, gap checklists, visited levels) and GoalManagerParams (0x004EB9C0: GoalManager_Params -
// goalPoints, totalGoalPointsEarned, cash... - and one record per goal by its id, 0x004E8CE0: levelNum, isLocked,
// hasSeen, hasBeaten, win_record, a competition's gotBronze / gotSilver / gotGold). THPS4's goals live in the goal
// manager: its GoalFlags stay 0.
// What maps, from the scripts (no table here):
//   - a goal: its goal manager record, by its id (the ported goals keep THPS4's ids) - won, or (a main goal) open;
//     the pro challenges and Master goals (the career's goal tiers) are imported only when won - the tiers open them;
//   - goal points, goal points earned and cash: GoalManager_Params';
//   - a global flag: as THPS3's (career_save.ts SaveConstants) - the scripts' flag= of SetGlobalFlag / GetGlobalFlag,
//     the cleared ones left out, and each level list entry's flag (gamemenu.qb level_select_menu_level_info: the
//     level select sets it through a variable); a converted level's LEVEL_UNLOCKED_<x> its ported_career_open_<level>.

import * as fs from "node:fs";
import * as path from "node:path";
import {
    importSave,
    importText,
    openFlag,
    type SaveConstants,
    type SaveImport,
} from "thug2-level-converter-core/level_port/career_save.ts";
import { exitWith, isMain, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import type { Thps4LevelInfo } from "./thps4_career.ts";

export const SAVE_FOLDER = "Save";
export const SAVE_PATTERN = "*.CAR";

// `levels`: THPS4's level list (levelInfo) and the converted levels (THPS4's load script, lower case -> the level's
// name); `tierGoals`: every goal of the career's tiers.
export function saveImport(
    constants: SaveConstants,
    info: readonly Thps4LevelInfo[],
    converted: ReadonlyMap<string, string>,
    tierGoals: readonly string[],
    saveFolder: string,
): SaveImport {
    const openBy = new Map<string, string>();
    for (const l of info) {
        const level = converted.get(l.load);
        if (level !== undefined && l.flag) openBy.set(l.flag, openFlag(level));
    }
    // (a level's own unlock flag too: the level list sets it through a variable - flag=<flag>)
    const globalFlags = [...new Set([...constants.globalFlags, ...openBy.keys()])]
        .filter((flag) => !constants.cleared.has(flag))
        .map((flag) => ({ bit: constants.int(flag), flag: openBy.get(flag) ?? flag }))
        .sort((a, b) => a.bit - b.bit || a.flag.localeCompare(b.flag));
    return {
        game: "THPS4",
        path: saveFolder,
        pattern: SAVE_PATTERN,
        container: "crc_header",
        version: constants.int("VERSION_OPTIONSANDPROS"),
        names: constants.shortNames,
        career: "top",
        level_words: 8,
        global_flags: globalFlags,
        goal_records: true,
        tier_goals: [...new Set(tierGoals)].sort(),
        // (round PERSKATER: THPS4's own steps to its pro challenges and Master goals as the career's tier flags - GOAL_TIERS open_flag)
        params: {
            goal_points: "goalPoints",
            total_goal_points: "totalGoalPointsEarned",
            cash: "cash",
            PRO_CHALLENGES_UNLOCKED: "proChallengesUnlocked",
            TURNED_PRO: "isPro",
        },
        source: "THPS4.exe 0x00512EE0 / 0x00515270 (the file), 0x004DCBC0 (the career), 0x004EB9C0 / 0x004E8CE0 (the goal manager's records); scripts/global_flags.qb, memcard.qb, compress.qb",
    };
}

// The newest save of the folder (THPS4's list shows every .CAR; the import takes the one played last).
export function newestSave(folder: string): string | null {
    if (!fs.existsSync(folder)) return null;
    const saves = fs
        .readdirSync(folder)
        .filter((f) => f.toLowerCase().endsWith(".car"))
        .map((f) => path.join(folder, f))
        .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    return saves[0] ?? null;
}

// node thps4_save.ts <save (.CAR, or the Save folder)> <careers/thps4.json>: what the save would import into the career.
function main(): undefined {
    const [given, json] = process.argv.slice(2);
    if (given === undefined || json === undefined)
        exitWith("usage: thps4_save.ts <name.CAR | Save folder> <careers/thps4.json>");
    const save = fs.statSync(given!).isDirectory() ? newestSave(given!) : given!;
    if (save === null) exitWith(`${given}: no .CAR save`);
    const career = JSON.parse(fs.readFileSync(json!, "utf8")) as {
        save_import?: SaveImport;
        levels: { goals: string[] }[];
        stats?: { names?: { name: string }[]; floor?: number };
        skater_profile?: { skaters?: Record<string, unknown> };
    };
    if (career.save_import === undefined) exitWith(`${json}: no save_import (convert again)`);
    const imported = importSave(career.save_import!, fs.readFileSync(save!), {
        goals: career.levels.flatMap((l) => l.goals),
        stat_names: career.stats?.names?.map((n) => n.name) ?? [],
        stat_floor: career.stats?.floor ?? 0,
        skaters: Object.keys(career.skater_profile?.skaters ?? {}),
    });
    print(`${path.basename(save!)}:\n${importText(imported)}`);
    return undefined;
}

if (isMain(import.meta.url)) runMain(main);
