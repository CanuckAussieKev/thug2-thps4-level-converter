// NOT ORIGINAL - a THPS4 level's scripts, game objects, waypoints, peds and vehicles for free skate in THUG2
// (thps4_levels/thps4_levels.ts). Nothing of either game is stored: everything is read from the user's files.
//
// THPS4's node arrays are close to THUG2's (the same classes and keys, legacy Position); its compiled scripts too:
// thug2-level-converter-core/level_port/script_port.ts translates them (THPS4's long-form if / else, its random tokens without weights,
// its switch without jumps, `object:command`). What's made of the nodes:
//   LevelObject        THUG2's LevelObject (THPS4's sectors are in the object's own space, as THUG2's): moved by its
//                      trigger script (run by the object).
//   GameObject Ghost   THUG2's ghost game object (model="none"): a script's controller; so is a GameObject of another
//                      Type THPS4 creates at the start with a trigger script (College's car generators), except the
//                      cash icons THPS4 kills outside career (round VEH2).
//   GameObject (model) the game modes' flags (TRG_CTF_Red / _Base, TRG_Flag_Red...: capture the flag, the lobby's
//                      team flags) kept - THPS4's are THUG2's own (Type Flag_Red, gameobjects\flags\ models THUG2 has,
//                      trigger scripts calling Team_Flag / Team_Flag_Base, which THUG2 has), and THUG2's net\ctf.qb
//                      and SK4_Scripts create them by those names; the goal pick-ups (money, letters, icons, tapes)
//                      left out - goals aren't ported.
//   Vehicle            Car_Generic01 cars: THUG2's own cars (peds_cars.ts); the others (trams, rides, trains, cranes,
//                      cars on their own paths: moved by their scripts) THUG2 Vehicles of their THPS4 model
//                      (vehicle_models.ts: the model in THUG2's files, its rails and skitch hooks; the car skeleton
//                      where THPS4's has it) - THPS4's own class, as THUGPRO keeps them (round VEH).
//   Pedestrian         THPS4's own person running its own trigger script with its Links (round C4RULES2: every
//                      mode; round T4PEDS: one handed to THPS4's generic ped - CPF_PedGeneric / Ped_InitAI - too,
//                      THPS4's generic ped scripts brought under THPS4's names: thps4_ped_scripts.ts); animals as
//                      themselves with their own trigger script (thps4_animals.ts - the `animals` hook), else left out.
//   Waypoint           kept (the objects' paths), ped paths as peds_cars.ts makes them.
//   ProximNode         THUG2's own ProximNode (Type, radius, TriggerScript - the same node and engine path; round
//                      PROXIMFIRE) with THPS4's lifecycle (ProximAlwaysLive - round SCHCRASH): the engine runs the
//                      script on the way in and out, Kill / Create leave it, and nothing runs as it's made.
//   ParticleEmitter    kept as THPS4 has it (round REACH-T4NODES): the engine's own class makes it as THPS4 did - its
//                      TriggerScript run at once, the particle system it makes named as the node
//                      (career_particles::create_from_emitter_node); its textures: thps4_particle_textures.ts.
// The scripts brought along: the nodes' trigger scripts (sectors' and rails' run by the skater, objects' by the
// object) and THPS4's level structure's setup_script / startup_script, run from the level's own setup script.

import * as fs from "node:fs";
import * as path from "node:path";
import { rewriteBouncyObjects } from "thug2-level-converter-core/level_port/bouncy_object.ts";
import { recordDrops } from "thug2-level-converter-core/level_port/drop_audit.ts";
import * as menuScreens from "thug2-level-converter-core/level_port/menu_screens.ts";
import * as nodes from "thug2-level-converter-core/level_port/nodes.ts";
import * as pathSpawns from "thug2-level-converter-core/level_port/path_spawns.ts";
import * as pedsCars from "thug2-level-converter-core/level_port/peds_cars.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct, Vector } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { truthy } from "thug2-level-converter-core/lib/json.ts";
import { Float, parseIntStrict } from "thug2-level-converter-core/lib/numbers.ts";
import { decodeLatin1, valueText } from "thug2-level-converter-core/lib/text.ts";
import * as thugproKills from "thug2-thugpro-compat/thugpro_kills.ts";
import { installPath } from "./install_path.ts";
import type { Animal, Thps4Animals } from "./thps4_animals.ts";
import * as thps4CareerModels from "./thps4_career_models.ts";
import { fixGlyphs } from "./thps4_glyphs.ts";
import * as thps4Jumps from "./thps4_jumps.ts";
import * as thps4ParticleTextures from "./thps4_particle_textures.ts";
import * as pedScripts from "./thps4_ped_scripts.ts";
import { THPS4_PLATFORM } from "./thps4_platform.ts";
import { spawnOnObjects } from "./thps4_run_on_object.ts";
import { startRunsWhereReset } from "./thps4_run_state.ts";
import * as thps4Sounds from "./thps4_sounds.ts";
import { MODEL_SCRIPTS, type ModelScripts, VehicleModels } from "./vehicle_models.ts";

// THPS4's level designers' shared script files: with the level's own ("level"), the level scripts the pro challenges'
// trick checker reads (thps4_career.ts proLevelBodies - Kona's is CPF_Scripts.qb's). (Round PORTGAP: what a level's
// scripts bring is no longer chosen by file - every file but the skater's, core gameScriptFile; before, these, the shared
// helper files skutils.qb / proset.qb, the files defining a script the level's nodes name, the vehicles' model scripts
// and the generic ped's files. Goals, menus, peds' and the skater's scripts were THPS4's game, not the level's.)
export const SOURCES = [
    "ajc_scripts.qb",
    "alf_scripts.qb",
    "bdj_scripts.qb",
    "cjr_scripts.qb",
    "cpf_scripts.qb",
    "jku_scripts.qb",
    "js_scripts.qb",
    "sk4_scripts.qb",
];
// THPS4's commands left out although THUG2 has them (besides script_port.LEFT_OUT) - goals, the skater's career,
// cameras, THPS4's panels: a port change (PC-THPS4-8), its list in thug2-thugpro-compat/thugpro/thps4_levels.json port_changes, given
// to convert() as options.leftOut by thps4_levels.ts.
// The skater's components (`if onground`, `if skitching`, `if doingtrick`...), its by-name members (TriggerType...) and
// the translation of THPS4's TRIGGER_* types to THUG2's TriggerType arrays are script_port's (shared with THPS3, THUG1
// and THAW: SKATER_COMPONENTS, the member table, triggerType).

// MakeSkaterGoto (script_port's LEFT_OUT: goals and cutscenes send the skater into their own scripts) kept by one rule
// in free skate and the career (round C4RULES2 - free skate kept it by a list of two names, DropIn and StartSkating1,
// the career for every state THUG2 has): kept where THUG2's skater has the state, except in a restart's trigger script a
// state that holds the skater (skaterGotoRewrite).
// THPS4's holding states (holdingStates): its skater state script takes the pad away and never moves on - no
// EnablePlayerInput, no goto (tricks.qb FreezeSkater, EndOfRun, goal_utilities' Skater_GoalInit, alc_LongFall's
// FlailingFall). THPS4 lets something else send the skater on: a goal's next state, the game's restart. A restart's own
// trigger script runs after the restart has reset the skater, so a hold there outlasts it - THPS4's skate shop's
// restart (TRG_SS_Skater01Script) froze the skater under the shop's menu camera and its front end's menu sent him on
// (startup.qb, MakeSkaterGoto StartSkating1 on leaving the menu), which the port hasn't: kept, the skater stayed frozen
// at every restart of the playable shop. Every other restart script's state moves on by itself (DropIn).
// (round LEFTOUT34: Vibrate and DoFlash are THUG2's with THPS4's meaning - THPS4.exe's skater member Vibrate
// 0x004D4751, Actuator / Percent / Duration / Off as THUG2's vibration component reads them; DoFlash 0x0050D450, THUG2's
// 0x005A0680 line for line - kept where the skater runs them: a member / script_port ON_RUNNING_SKATER; SetMusicVolume
// [n (100)] 0x00508ED0, THUG2's 0x0044D460)
// (round LEFTOUT34B: free skate keeps what the career keeps - THUG2's own commands with THPS4's meaning, run where THPS4
// runs them: free skate is full gameplay too. The goals' and cut scenes' commands - the skater frozen for an intro, the
// panels, the cameras the level's LoadCameras loads, the letters' hand-offs (thps4_career.ts KEPT_IN had them alone).
// SpawnSkaterScript is no longer script_port's LEFT_OUT: its script runs on the skater - SCRIPT_COMMANDS)
export const KEPT_IN = [
    "MakeSkaterGoto",
    "create_speech_box",
    "PauseSkaters",
    "UnPauseSkaters",
    "DisablePlayerInput",
    "EnablePlayerInput",
    "PauseGame",
    "UnPauseGame",
    "LaunchPanelMessage",
    "Goal_GotLetter",
    "PlaySkaterCamAnim",
    "KillSkaterCamAnim",
    "SetSkaterCamAnimSkippable",
    "restore_start_key_binding",
    "Vibrate",
    "DoFlash",
    "SetMusicVolume",
    // (round LEFTOUT34B: THPS4's skater member KillSkater [node=] - THPS4.exe 0x004D0F96 in the skater's member function
    // 0x004D08E0: the skater reset, put at `node`, else at the first restart the script's node links to, else the skate
    // module's restart - THUG2's (Rider::invoke_method_by_name 0x005835D0) line for line; and SK3_KillSkater, THPS4's
    // SK4_Scripts.qb script that THUG2 has under the name with the same parameters (NodeName, nomessage, deathsound).
    // Left out, a pro challenge's out-of-bounds reset did nothing - College's roof ramps)
    "KillSkater",
    "SK3_KillSkater",
    // (round WATERKILL: and SK3_KillSkater_Water, its water kin in the same file - FallWater, a death message, then
    // SK3_Killskater_Finish water r=100 g=100 b=200 <...>: THUG2's copy (scripts\game\skutils.qb) the same with the same
    // parameters. Left out, Alcatraz's alc_KillSkater2 Water - the skater's fall into the bay - did nothing: the goal's
    // restart node never reached. SK3_KillSkater_Pungee was never left out)
    "SK3_KillSkater_Water",
    // (round T4GOALS: and SetState, THPS4's skater member - its state by name, ground / air / lip; THUG2's
    // SetState (SkaterCorePhysics: change_phase 0x00509A80) takes the same names. Left out, Alcatraz's baseball minigame
    // (minigame_baseball.qb Baseball_start's SetState Lip) left the skater skating on the ground: the swing's X an
    // ollie; and the out-of-bounds scripts' SetState ground before their kill (San Francisco, College) did nothing)
    "SetState",
];
// (round T4GOALS3) THPS4's exception commands, members of its objects (THPS4.exe's member dispatch 0x004A4620: the
// object's own exception table, +0x348), as the decomp's engine's members that keep them on the object (its
// src/engine/objects/object_exceptions.h). THUG2's names are scripts setting / clearing the handlers of the CALLING
// script: `<trigger_obj_id>:Obj_ClearExceptions` (goal_start) cleared its caller's and left the object's (a retried
// combo goal lost at once to the letters' SkaterLanded exception, never cleared), and one in a script spawned on an
// object set it on that script. Every THPS4 statement of them: 317 / 60 / 244 (21 / 22 / 20 on another object).
// The rule is core script_port's since round T4GOALS5 (OBJECT_EXCEPTION_RENAMES, TranslatorOptions.objectExceptions -
// THPS3's too); every THPS4 translator sets objectExceptions.
// (the rule and its parts are core script_port's since round LEFTOUT34B - THPS3's too)
export const MOVES_ON = scriptPort.MOVES_ON;
export const holdingStates = scriptPort.holdingStates;
// The trigger scripts of `array`'s restarts.
export const restartScripts = (array: readonly qb.QbValue[], _names?: ReadonlyMap<number, string>): Set<number> =>
    scriptPort.restartScripts(array);
export const skaterGotoRewrite = scriptPort.skaterGotoRewrite;

// What a script whose object isn't known (context none) may run on its object: everything THUG2's objects have (every
// component and object kind a member names) - thps4_career.ts's comment has the history (round C4HIT). THUG2 crashed on
// a member whose component the object hasn't; the game now reports that and goes on (src/script_qb/cscript_exec.cpp
// invoke_method_by_name), and with no object at all a member does nothing - so THPS4's own command is kept and runs on
// whatever runs the script, as in THPS4. (Round C4RULES: free skate too - San Francisco's SF2_Wife_Checking /
// SF2_Wife_Reacting lost their Obj_FlagSet / Obj_ClearFlag there.)
export function anyRunner(thug2: Pick<scriptPort.Thug2, "members">): Set<string> {
    const out = new Set<string>(scriptPort.COMPONENT_NAMES);
    for (const who of thug2.members.values()) for (const w of who) out.add(w);
    return out;
}

// A translated script (THUG2 code: script header, statements, end) with no statement left.
// (round CAREERSHOP) The objects a script of THPS4's creates: every `create name=<x>` and `create prefix=<x>` statement
// of the sources' scripts (THPS4's tokens: the command's name at a line's start, then `name` / `prefix` `=` <x> on its
// line). THPS4's game - not only the scripts a level's conversion brings - creates a level's objects: its boardshop
// (boardshop.qb boardshop_create_main_menu) makes the skate shop's TRG_Deck_Main, MainTrucks and MainJets for the deck
// page. An object one of them creates is no "made object nothing creates" (convert's second pass): another translation
// (the career's, the front end's, make_menu_level's) brings the script that creates it.
// (round CAREERSHOP2) A create whose name or prefix is a parameter (`create name=<box_id>`: secrets_menu.qb's van boxes,
// from its secret_types list's box_id; goal_utilities.qb `create name=<trigger_obj_id>`, `create prefix=<geo_prefix>`:
// a goal's pro and its objects, from the goal's parameters) creates what the sources give that parameter: every value
// of an entry of that name in their scripts' statements and their globals (a name for name=, a string for prefix=) -
// and a prefix made from one by FormatText (goal_utilities.qb `FormatText TextName=geo_trigger_prefix "TRG_%p"
// p=<geo_prefix>`: its TRG_ objects). A prefix creates every node whose name starts with it (THPS4's Create prefix=,
// case aside, as script_port's createdPrefixes).
// A node of a node array: a structure with a Position or a Class (its Name is its own, not a mention of it).
const isNodeStruct = (s: Struct): boolean => s.get("Position") !== undefined || s.get("Class") !== undefined;
export interface GameCreated {
    names: Set<number>;
    prefixes: Set<string>; // (lower case)
}
export function createdByName(sources: readonly scriptPort.Source[]): GameCreated {
    const create = checksum("create");
    const nameKey = checksum("name");
    const prefixKey = checksum("prefix");
    const formatText = checksum("FormatText");
    const textName = checksum("TextName");
    const out: GameCreated = { names: new Set(), prefixes: new Set() };
    const nameParams = new Set<number>();
    const prefixParams = new Set<number>();
    const text = (tok: scriptPort.Tok): string => decodeLatin1(qb.rstripNul(tok.p));
    const lines = (toks: readonly scriptPort.Tok[]): scriptPort.Tok[][] => {
        const all: scriptPort.Tok[][] = [];
        let line: scriptPort.Tok[] = [];
        for (const tok of toks) {
            if (tok.t === 0x01 || tok.t === 0x02) {
                if (line.length) all.push(line);
                line = [];
            } else line.push(tok);
        }
        if (line.length) all.push(line);
        return all;
    };
    // a local's name at line[at] (`<x>`: the 0x2D token, then the name)
    const localName = (line: readonly scriptPort.Tok[], at: number): number | null => {
        const next = line[at + 1];
        return line[at]?.t === 0x2d && next?.t === 0x16 && next.p.length >= 4 ? scriptPort.u32(next.p) : null;
    };
    const isName = (tok: scriptPort.Tok | undefined, value: number): boolean =>
        tok?.t === 0x16 && tok.p.length >= 4 && scriptPort.u32(tok.p) === value;
    const scriptLines = sources.flatMap((source) => [...source.scripts.values()].flatMap(lines));
    for (const line of scriptLines) {
        if (!isName(line[0], create)) continue;
        for (let k = 1; k + 1 < line.length; k++) {
            if (line[k]!.t !== 0x07) continue;
            const key = line[k - 1];
            const value = line[k + 1]!;
            const param = localName(line, k + 1); // (`<x>`)
            if (isName(key, nameKey)) {
                if (value.t === 0x16) out.names.add(scriptPort.u32(value.p));
                else if (param !== null) nameParams.add(param);
            } else if (isName(key, prefixKey)) {
                if (value.t === 0x1b || value.t === 0x1c) out.prefixes.add(text(value).toLowerCase());
                else if (param !== null) prefixParams.add(param);
            }
        }
    }
    // the parameters' values: `<param> = <value>` in a statement, an entry of a global's structures
    const values = new Map<number, qb.QbValue[]>();
    const add = (k: number, v: qb.QbValue): void => {
        const list = values.get(k) ?? [];
        list.push(v);
        values.set(k, list);
    };
    const formats: [number, string, number[]][] = []; // [TextName, format, the parameters it reads]
    for (const line of scriptLines) {
        for (let k = 1; k + 1 < line.length; k++) {
            const key = line[k - 1]!;
            const value = line[k + 1]!;
            if (line[k]!.t !== 0x07 || key.t !== 0x16 || key.p.length < 4) continue;
            if (value.t === 0x16 && value.p.length >= 4) add(scriptPort.u32(key.p), new Name(scriptPort.u32(value.p)));
            else if (value.t === 0x1b || value.t === 0x1c) add(scriptPort.u32(key.p), text(value));
        }
        if (isName(line[0], formatText)) {
            const at = line.findIndex((t, k) => isName(t, textName) && line[k + 1]?.t === 0x07);
            const format = line.find((t) => t.t === 0x1b || t.t === 0x1c);
            if (at < 0 || format === undefined || line[at + 2]?.t !== 0x16) continue;
            const reads: number[] = [];
            for (let k = 1; k + 1 < line.length; k++) {
                const local = line[k]!.t === 0x07 ? localName(line, k + 1) : null;
                if (local !== null) reads.push(local);
            }
            formats.push([scriptPort.u32(line[at + 2]!.p), text(format), reads]);
        }
    }
    // (round CAREERSHOP3: a node's own Name is no parameter's value - London's Lon_CarCreate_Wait creates name=<name>,
    // and every node of Lon.qb's node array counted as created by it)
    const visit = (v: qb.QbValue): void => {
        if (Array.isArray(v)) for (const x of v) visit(x);
        else if (v instanceof Struct) {
            const node = isNodeStruct(v);
            for (const [k, x] of v.entries) {
                if (k !== null && !(node && k.value === nameKey)) add(k.value, x);
                visit(x);
            }
        }
    };
    for (const source of sources) for (const v of source.globals.values()) visit(v);
    for (const p of nameParams) for (const v of values.get(p) ?? []) if (v instanceof Name) out.names.add(v.value);
    const prefixesOf = (p: number): string[] =>
        (values.get(p) ?? []).filter((v): v is string => typeof v === "string").map((v) => v.replace(/\0+$/, ""));
    for (const p of prefixParams) {
        for (const v of prefixesOf(p)) out.prefixes.add(v.toLowerCase());
        // (a prefix FormatText made: its %x the values of the parameter it reads)
        for (const [made, format, reads] of formats) {
            if (made !== p) continue;
            for (const r of reads) {
                for (const v of prefixesOf(r)) out.prefixes.add(format.replace(/%[a-z]/i, v).toLowerCase());
            }
        }
    }
    out.prefixes.delete("");
    return out;
}

// Whether `created` (createdByName) makes the node named `name` (its text `text`).
export function isGameCreated(created: GameCreated, name: number, text: string): boolean {
    if (created.names.has(name)) return true;
    const low = text.toLowerCase();
    for (const p of created.prefixes) if (low.startsWith(p)) return true;
    return false;
}

// (round CAREERSHOP3) The nodes THPS4 creates or names: a node THPS4 creates at the start (CreatedAtStart) or that
// anything of THPS4's data names - a statement of any script of the sources (every THPS4 script file and the level's
// own), a global's value (a goal's or minigame's parameters: minigame_bet.qb's trigger_obj_id=TRG_MG_RoundCounter02),
// another node's field (a waypoint's spawn params), a `create prefix=` its name starts with (createdByName) - is ported
// (the user, 2026-12-15: whatever its class or flags; only what THPS4 names nowhere stays out). `array`: the level's
// THPS4 node array (a node's own Name is not a mention of it).
export function namedByThps4(
    sources: readonly scriptPort.Source[],
    array: readonly qb.QbValue[],
    names: ReadonlyMap<number, string>,
): (node: Struct) => boolean {
    const named = new Set<number>();
    const nameKey = checksum("Name");
    // (a node - in any node array - doesn't name itself by its Name: isNodeStruct)
    const visit = (v: qb.QbValue): void => {
        if (v instanceof Name) named.add(v.value);
        else if (v instanceof Struct) {
            const node = isNodeStruct(v);
            for (const [k, x] of v.entries) if (!(node && k !== null && k.value === nameKey)) visit(x);
        } else if (Array.isArray(v)) for (const x of v) visit(x);
    };
    for (const s of sources) {
        for (const body of s.scripts.values())
            for (const tok of body) if (tok.t === 0x16 && tok.p.length >= 4) named.add(scriptPort.u32(tok.p));
        for (const v of s.globals.values()) visit(v);
    }
    visit([...array]);
    const created = createdByName(sources);
    return (node) => {
        const name = node.get("Name");
        if (!(name instanceof Name)) return false;
        return (
            node.hasFlag("CreatedAtStart") ||
            named.has(name.value) ||
            isGameCreated(created, name.value, names.get(name.value) ?? "")
        );
    };
}

export function isEmptyScript(code: Uint8Array): boolean {
    let tokensLeft = 0;
    for (const [t] of scriptPort.plainTokens(code)) if (![0x01, 0x02, 0x23, 0x24].includes(t)) tokensLeft += 1;
    return tokensLeft <= 1; // (the script's name)
}

// THPS4's `IsCareerMode` as THUG2's ported career's flag (`GameModeEquals is_ported_career` - the pipeline's
// mode_portedcareer has is_career=0, which THUG2's IsCareerMode reads: false in a ported level in every mode). THPS4's
// career in a ported level is only ever the ported career. Round C4PEDANIM: College's Sch_Setup creates the trash can
// Your Buddy stands in (G_Collect_Trashcan) only `if IsCareerMode` - he stood in the open; Sch_MG_Wires and
// Sch_GarbageDayTrigger ask it too, as Alcatraz's, Carnival's, Hoffman's, London's, San Francisco's and Zoo's scripts.
export const IS_PORTED_CAREER = "is_ported_career";
export function isCareerMode(toks: scriptPort.Tok[]): scriptPort.Tok[] | null {
    if (toks.length !== 1) return toks;
    const i = toks[0]!.i;
    const name = (text: string): scriptPort.Tok =>
        new scriptPort.Tok(0x16, Buffer.from(Uint32Array.of(checksum(text)).buffer), i);
    return [name("GameModeEquals"), name(IS_PORTED_CAREER)];
}

// THPS4's PauseSkaters / UnPauseSkaters (THPS4.exe 0x0050D220 / 0x0050D2B0) pause and resume the run clock as well as
// the skaters (the byte +0x3C that PauseClock / UnPauseClock, 0x0050D3B0 / 0x0050D3C0, set): THUG2's with the engine's
// `clock` flag (round LEFTOUT34B). PauseClock / UnPauseClock are the engine's own commands (core ENGINE_CFUNC_NAMES).
export const PAUSE_REWRITES: ReadonlyMap<number, (toks: scriptPort.Tok[]) => scriptPort.Tok[]> = new Map(
    ["PauseSkaters", "UnPauseSkaters"].map((m) => [checksum(m), scriptPort.withBareFlag("clock")]),
);
export const REWRITES = new Map<number, (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null>([
    [checksum("IsCareerMode"), isCareerMode],
    ...PAUSE_REWRITES,
]);
// (round C4RULES2: no ped is the career's alone any more - College's intro photographer, TRG_IntroPed, was made only in
// the career (CAREER_ONLY_PEDS); he is made in every mode and runs his own trigger script, as every THPS4 ped with one
// (Nodes.convert): THPS4's Sch_Scripts.qb SCH_Ped_ExplainsGoals kills him - `Die` - outside the career, IsCareerMode
// being the ported career's flag there (isCareerMode).)

// The level's own setup script (runs THPS4's setup / startup scripts): not <level>_setup - with THPS4's level names
// (alc) that is THPS4's own setup script's name (its Levels.qb: setup_script=alc_setup), which it spawns.
export const setupName = (level: string): string => `${level}_ported_setup`;
// The game modes' flags (see the top): THPS4's own nodes under the names THUG2's scripts look for, with THUG2's
// flag models. (As thug2-level-converter-core/thaw/thaw_scripts.ts keeps THAW's.)
export const FLAG_MODELS = "gameobjects\\flags\\";
export const GAME_MODE_NAMES = /^trg_(ctf_(red|blue|green|yellow)(_base)?|flag_(red|blue|green|yellow))$/i;
// THPS4's cash icons: the names initialize_cash_icons forms ("TRG_CASH_ICON_0%i" / "TRG_CASH_ICON_%i", 1..25 -
// THPS4's scripts\cash_icons.qb 39-60) and kills outside career.
export const CASH_ICONS = /^trg_cash_icon_\d\d$/i;
const FLAG_KEYS = new Set(["Type", "model", "lod_dist1", "lod_dist2"].map(checksum));
// How many kinds of left-out statements the report lists.
export const REPORTED = parseIntStrict(process.env.THPS4_SCRIPTS_REPORTED ?? "15");

function read(file: string): Buffer {
    return fs.readFileSync(file);
}

function key(names: Map<number, string>, text: string): Name {
    const value = checksum(text);
    if (!names.has(value)) names.set(value, text);
    return new Name(value);
}

const nameOf = (node: Struct): number | null => {
    const name = node.get("Name");
    return name instanceof Name ? name.value : null;
};

const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

// (Python's `x.get("Links") or []`: the links when there are some)
function linksOf(node: Struct): qb.QbValue[] {
    const links = node.get("Links");
    if (!truthy(links)) return [];
    if (!Array.isArray(links)) throw new TypeError("Links is not a list");
    return links;
}

export class Port {
    // What bringing THPS4 levels' scripts along needs, read once: THUG2's commands (script_port.Thug2), THPS4's script
    // files (script_port.Source), THUG2's assets (profiles, models).
    readonly thug2: scriptPort.Thug2;
    readonly assets: pedsCars.Thug2Assets;
    readonly vehicles: VehicleModels;
    readonly sources: scriptPort.Source[];

    // (round T4PEDS) THPS4's generic ped's files and their renames (thps4_ped_scripts.ts), `sources` renamed once
    private peds: { files: Set<string>; renames: Map<number, number>; texts: Map<number, string> } | null = null;

    constructor(thps4Dir: string, thug2Dir: string) {
        this.thug2 = new scriptPort.Thug2(thug2Dir);
        this.assets = new pedsCars.Thug2Assets(thug2Dir);
        this.vehicles = new VehicleModels(thps4Dir);
        const folder = installPath(resolveInstall(thps4Dir, "thps4"), "data", "scripts");
        this.sources = fs
            .readdirSync(folder)
            .sort()
            .filter((f) => f.toLowerCase().endsWith(".qb"))
            .map((f) => new scriptPort.Source(fixGlyphs(read(path.join(folder, f))), f.toLowerCase()));
    }

    // (round T4PEDS) THPS4's generic ped's files (pedScripts.pedFiles) and the renames of their scripts and globals
    // (pedScripts.pedRenames: `taken`, the names THPS4's people take - the career's renames take the same); the first
    // call renames `sources`. The new names are added to `names`.
    pedScripts(
        names: Map<number, string>,
        taken: ReadonlySet<number> = new Set(),
    ): { files: ReadonlySet<string>; renames: ReadonlyMap<number, number> } {
        if (this.peds === null) {
            const files = pedScripts.pedFiles(this.sources);
            const texts = new Map<number, string>();
            for (const s of this.sources) for (const [k, v] of s.names) if (!texts.has(k)) texts.set(k, v);
            const renames = pedScripts.pedRenames(this.sources, files, texts, taken);
            for (const s of this.sources) pedScripts.renamedSource(s, renames);
            this.peds = { files, renames, texts };
        }
        for (const v of this.peds.renames.values()) if (!names.has(v)) names.set(v, this.peds.texts.get(v)!);
        return this.peds;
    }
}

export function profile(model: string, assets: pedsCars.Thug2Assets): string {
    // A THUG2 ped profile like THPS4's ped type: its pro, a guard, a worker, a woman, else any man.
    const text = model.toLowerCase();
    if (text.startsWith("pedpro_")) {
        for (const candidate of [`PedPro_${model.slice(7)}`, `PedPro_${model.slice(7)}_skateboard`]) {
            if (assets.profileExists(candidate)) return candidate;
        }
    }
    for (const [part, found] of [
        ["security", "Ped_Security_Guard_01"],
        ["guard", "Ped_Security_Guard_01"],
        ["cop", "Ped_Security_Guard_01"],
        ["welder", "Ped_Construction_Worker_01"],
        ["worker", "Ped_Construction_Worker_01"],
        ["female", "random_female_profile"],
        ["girl", "random_female_profile"],
        ["skank", "random_female_profile"],
        ["skateboard", "Ped_Skateboard_a"],
        ["grommit", "Ped_Skateboard_a"],
    ] as const) {
        if (text.includes(part) && assets.profileExists(found)) return found;
    }
    return "random_male_profile";
}

type Trigger = [number, number, scriptPort.Context]; // (node name, script, context)

// A kept Vehicle's model: the node's model in THUG2 (vehicle_models.thug2ModelName) and whether its sectors are on bones.
export interface VehicleModel {
    model: string;
    boned: boolean;
}

// (round TWINTH19) THPS4's own suspension of a moving object (a Pedestrian, Vehicle, GameObject or LevelObject node):
// `SourceSuspension = {Class SuspendDistance lod_dist1 NeverSuspend}` as THPS4's node had them (each only when it did), for
// the THPS4 career's engine, which suspends the object's update by distance as THPS4.exe did (career_physics
// suspend_as_source: a ped at DefaultMovingObjectSuspendDistance, a SuspendDistance of 0 at lod_dist1, other objects
// never). The node's own SuspendDistance / lod_dist keys stay THUG2's (a net game's suspension and its drawing).
export const SOURCE_SUSPENSION = "SourceSuspension";
const SUSPENDED_CLASSES = new Set(["pedestrian", "vehicle", "gameobject", "levelobject"]);
export function sourceSuspension(node: Struct, names: Map<number, string>): qb.Entry[] {
    const cls = nodes.classOf(node, names);
    if (!SUSPENDED_CLASSES.has(cls)) return [];
    const entries: qb.Entry[] = [];
    const source = node.get("Class");
    if (source instanceof Name) entries.push([key(names, "Class"), source]);
    for (const k of ["SuspendDistance", "lod_dist1"]) {
        const value = node.get(k);
        if (typeof value === "number") entries.push([key(names, k), value]);
    }
    if (node.hasFlag("NeverSuspend")) entries.push([null, key(names, "NeverSuspend")]);
    return [[key(names, SOURCE_SUSPENSION), new Struct(entries)]];
}

export class Nodes {
    // The THPS4 node array's nodes made THUG2's (see the top); kept whole by nodes.convertNodes (asIs), placeholders
    // (Class=LeftOut) where left out, so the Links (indices) stay right.
    readonly array: readonly qb.QbValue[];
    readonly names: Map<number, string>;
    readonly sectors: ReadonlySet<number>;
    readonly assets: pedsCars.Thug2Assets;
    readonly collides: ReadonlySet<number>; // the collision objects' names (CollisionMode=Geometry needs one)
    readonly movingNames: ReadonlySet<number>; // nodes peds_cars.ts made again (peds, cars)
    readonly pedPaths: ReadonlySet<number>; // array indices of the waypoints peds_cars.ts made again
    readonly vehicleModels: ReadonlyMap<number, VehicleModel>; // the Vehicles kept: their THUG2 model (vehicle_models.ts)
    readonly ids = new Set<Struct>();
    readonly triggers: Trigger[] = [];
    // (round C4VEH, the career's: the bouncy objects' CollideScript - node name, script - run when the skater hits one)
    readonly collideScripts: [number, number][] = [];
    readonly objects = new Map<number, [scriptPort.Context, boolean]>(); // node name -> (context, created at start)
    readonly gameModeObjects = new Set<number>(); // the game-mode flags (created by THUG2's game modes, not at start)
    // (round REACH-T4NODES) THPS4's particle emitter nodes (emitter): kept whether or not a script creates them, as THPS4
    // has them in its node array
    readonly emitters = new Set<number>();
    // TP-73: the goal pick-ups THUGPRO's goal scripts name (its goals make them by name: S-K-A-T-E, C-O-M-B-O letters)
    goalObjects: ReadonlySet<number> = new Set();
    // the career's nodes (thps4_career.ts)
    career = false;
    // (round GOALITEMS) a THPS4 node's model as THUG2's path to THPS4's own model (thps4_career_models.ownModels), null
    // when THPS4's install hasn't the file
    ownModel: ((model: string) => string | null) | null = null;
    // (round C4RACE) the nodes the career's race goals name as their waypoints (thps4_races.ts): objects, not path points
    raceWaypoints: ReadonlySet<number> = new Set();
    // (round C4ANIMALS) THPS4's animals - its peds on a skeleton of their own - as themselves: the node's animal
    // (thps4_animals.ts Thps4Animals.animal), null when it isn't one or doesn't convert; isAnimal: whether it is one.
    animals: ((node: Struct) => Animal | null) | null = null;
    isAnimal: (node: Struct) => boolean = () => false;
    // (round CAREERSHOP2) a node of THPS4's whose model is a skin on one of its skeletons, as its skin on that skeleton
    // (thps4_animals.ts Thps4Animals.skinned), null when it isn't one or doesn't convert
    skinned: ((node: Struct) => Omit<Animal, "set"> | null) | null = null;
    // (round CAREERSHOP3) whether THPS4 creates the node at the start or names it anywhere (namedByThps4)
    thps4Named: (node: Struct) => boolean = (node) => node.hasFlag("CreatedAtStart");
    // (round PORTGAP 4) whether a script of THPS4's creates the node by its name or a prefix of it (createdByName)
    thps4Creates: (name: number, text: string) => boolean = () => false;
    readonly counts = new Map<string, number>();
    private index: Map<qb.QbValue, number> | null = null;

    constructor(
        array: readonly qb.QbValue[],
        names: Map<number, string>,
        sectors: ReadonlySet<number>,
        movingNames: ReadonlySet<number>,
        pedPaths: ReadonlySet<number>,
        assets: pedsCars.Thug2Assets,
        vehicleModels: ReadonlyMap<number, VehicleModel> = new Map(),
        collides: ReadonlySet<number> = new Set(),
    ) {
        this.array = array;
        this.names = names;
        this.sectors = sectors;
        this.assets = assets;
        this.collides = collides;
        this.movingNames = movingNames;
        this.pedPaths = pedPaths;
        this.vehicleModels = vehicleModels;
    }

    // (round NODROP) the nodes left out, by why - the drop audit's
    readonly dropped = new Map<string, number>();

    count(what: string): void {
        this.counts.set(what, (this.counts.get(what) ?? 0) + 1);
    }

    leftOut(what: string | null): Struct {
        if (what) {
            this.count(what);
            this.dropped.set(what, (this.dropped.get(what) ?? 0) + 1);
        }
        return new Struct([[key(this.names, "Class"), key(this.names, "LeftOut")]]);
    }

    // (round C4RULES: every link THPS4's node has - to any node; nodes.convertNodes then drops the ones to nodes the
    // port doesn't make, and thps4_levels.ts moves the ones to waypoints peds_cars made again onto the new copy
    // (redirectMadeAgain). Only links to waypoints were kept: an object's path through another object's node broke -
    // Carnival's Mad Hatter teacups follow a ring of waypoint, teacup, waypoint, teacup... (Obj_FollowPathLinked goes
    // through any linked node), and each cup stopped at its first waypoint)
    private links(node: Struct): number[] {
        const links = node.get("Links");
        if (!Array.isArray(links)) return [];
        const out = links.filter(
            (v): v is number => isInt(v) && 0 <= v && v < this.array.length && this.array[v] instanceof Struct,
        );
        return [...new Set(out)];
    }

    private made(node: Struct, entries: qb.Entry[], context: scriptPort.Context | null, script = true): Struct {
        const s = new Struct([...entries, ...sourceSuspension(node, this.names)]);
        this.ids.add(s);
        const name = node.get("Name");
        const trigger = node.get("TriggerScript");
        if (script && trigger instanceof Name && name instanceof Name && context !== null) {
            this.triggers.push([name.value, trigger.value, context]);
        }
        if (name instanceof Name && context !== null)
            this.objects.set(name.value, [context, node.hasFlag("CreatedAtStart")]);
        return s;
    }

    private base(node: Struct, cls: string, keys: readonly string[] = []): qb.Entry[] {
        // Position, Angles, Name, Class, flags, the listed keys as they are; Links to waypoints.
        const n = this.names;
        const angles = node.get("Angles");
        const entries: qb.Entry[] = [
            [key(n, "Position"), node.get("Position")!],
            [key(n, "Angles"), truthy(angles) ? angles! : new Vector("vector", [0.0, 0.0, 0.0])],
            [key(n, "Name"), node.get("Name")!],
            [key(n, "Class"), key(n, cls)],
        ];
        for (const f of ["CreatedAtStart", "AbsentInNetGames"]) if (node.hasFlag(f)) entries.push([null, key(n, f)]);
        // (THPS4's TrickObject and its Cluster stay on every node kind made here - the trams' waypoints, the buses, the
        // TV game object - as THUGPRO's have them: graffiti names the cluster; round TPGEO3)
        if (node.hasFlag("TrickObject")) {
            entries.push([null, key(n, "TrickObject")]);
            const cluster = node.get("Cluster");
            if (cluster !== undefined) entries.push([key(n, "Cluster"), cluster]);
        }
        for (const k of keys) {
            const value = node.get(k);
            if (value !== undefined) entries.push([key(n, k), value]);
        }
        // (round GOALSWEEP: what the object tells its model's own trigger scripts about itself - THUG2's triggers read it
        // too: ActivationZoneModule::get_trigger_node. Left off, London's five wallride buses were all "some bus", and none
        // counted for the goal)
        const params = node.get("ModelTriggerScriptParams");
        if (params instanceof Struct) entries.push([key(n, "ModelTriggerScriptParams"), params]);
        const links = this.links(node);
        if (links.length) entries.push([key(n, "Links"), links]);
        return entries;
    }

    // (round C4VEH) The career's bouncy objects keep THPS4's CollideScript - the script THPS4 runs on the object when the
    // skater knocks it: Alcatraz's tour counts its three kegs so (alc_Race2_HitBottle) - with its params, the last
    // non-empty CollideScriptParams (THPS4's nodes repeat the key), as THUG2's CallbackParams: THUG2's rigid body runs
    // CollideScript with them (rigidbody_component.cpp, as THUG2's Australia's tables, AU_Table_Knock). The career takes
    // it off again when the script isn't brought (thps4_career.ts). Round C4RULES: free skate the same (convert() takes it
    // off when not brought) - it was left out there, the level's own knock scripts lost.
    private collideEntries(node: Struct): qb.Entry[] {
        const n = this.names;
        const script = node.get("CollideScript");
        const name = node.get("Name");
        if (!(script instanceof Name) || !(name instanceof Name)) return [];
        this.collideScripts.push([name.value, script.value]);
        const params = node.entries
            .filter(([k, v]) => k !== null && k.value === checksum("CollideScriptParams") && v instanceof Struct)
            .map(([, v]) => v as Struct)
            .filter((v) => v.entries.length > 0)
            .at(-1);
        return [
            [key(n, "CollideScript"), script],
            ...(params === undefined ? [] : ([[key(n, "CallbackParams"), params]] as qb.Entry[])),
        ];
    }

    private collision(node: Struct): qb.Entry[] {
        const name = node.get("Name");
        if (name instanceof Name && this.collides.has(name.value)) {
            return [[key(this.names, "CollisionMode"), key(this.names, "Geometry")]];
        }
        return [];
    }

    convert(node: Struct): Struct | null {
        // The THUG2 node, a placeholder, or null (nodes.convertNodes's own: restarts, rails, sectors, crowns).
        const n = this.names;
        const cls = nodes.classOf(node, n);
        const name = node.get("Name");
        if (["restart", "railnode", "levelgeometry", "genericnode"].includes(cls)) return null;
        if (!(name instanceof Name) || !(node.get("Position") instanceof Vector)) {
            return this.leftOut("nodes without a name or position");
        }
        const objectEntries = (): qb.Entry[] => [
            [key(n, "Type"), key(n, "Normal")],
            [key(n, "SuspendDistance"), 0],
            [key(n, "lod_dist1"), 10000],
            [key(n, "lod_dist2"), 10001],
        ];
        if (cls === "levelobject") {
            if (!this.sectors.has(name.value)) {
                // (round CAREERSHOP3: a level object with collision and nothing drawn - the Zoo's LionCollision, THPS4's
                // wall round the lions, created at the start - is THPS4's collision object: kept as the level's
                // geometry node of its collision when THPS4 creates or names it (namedByThps4); left out only when
                // THPS4 names it nowhere, or when it has neither)
                if (this.collides.has(name.value) && this.thps4Named(node)) {
                    this.count("collision-only level objects (geometry nodes)");
                    return null;
                }
                return this.leftOut("level objects without a sector");
            }
            if (node.hasFlag("Bouncy")) {
                // (round FIX: THPS4's bouncy props - cans, cones, signs, hurdles - stay THUG2's bouncy objects, as THUGPRO's
                // ports have them: THUG2 makes a LevelObject with the Bouncy flag a rigid body - composite object +
                // bouncyobj_add_components: suspend, rigidbody, model, sound - src/engine/objects/node_objects.cpp
                // create_node_object 0x00468EC0; without it a game object that draws and, without CollisionMode, doesn't
                // collide. CollisionMode kept as THPS4 and THUGPRO have it - the rigid body doesn't read it. THPS4's own Type kept (a tag only: entity.cpp). THPS4's bounce fields - Bounciness, Gravity,
                // UpMagnitude, ConstRot, BounceRot, HitSound... - THUG2 doesn't read; its CollideScript / BounceScript
                // (rigidbody_component.cpp) name THPS4 scripts this port doesn't bring along: left out.)
                this.count("bouncy objects");
                const type = node.get("Type");
                return this.made(
                    node,
                    [
                        ...this.base(node, "LevelObject"),
                        ...this.collision(node),
                        [null, key(n, "Bouncy")],
                        // (round BOUNCEALL: THPS4's bouncy object ran its CollideScript only for a hit at rest, not again
                        // while it was still bouncing - THPS4.exe 0x004981A0, state +0x712 != 2; THUG2's rigid body runs it
                        // at every push, again after its 1/12 s pusher pause. The engine reads this flag per body.)
                        [null, key(n, "CollideScriptAtRestOnly")],
                        [key(n, "Type"), type instanceof Name ? type : key(n, "Normal")],
                        [key(n, "SuspendDistance"), 0],
                        [key(n, "lod_dist1"), 10000],
                        [key(n, "lod_dist2"), 10001],
                        ...this.collideEntries(node),
                    ],
                    scriptPort.BOUNCY,
                );
            }
            this.count("level objects");
            return this.made(
                node,
                [...this.base(node, "LevelObject"), ...this.collision(node), ...objectEntries()],
                scriptPort.OBJECT,
            );
        }
        if (cls === "gameobject") {
            const model = node.get("model");
            if (
                typeof model === "string" &&
                model.toLowerCase().startsWith(FLAG_MODELS) &&
                GAME_MODE_NAMES.test(qb.nameText(name.value, n)) &&
                this.assets.modelExists(model)
            ) {
                // (kept although not created at the start: THUG2's game modes create them by name)
                this.count("game-mode flags");
                this.gameModeObjects.add(name.value);
                return this.made(
                    node,
                    [
                        ...this.base(node, "GameObject"),
                        ...node.entries.filter(([k]) => k !== null && FLAG_KEYS.has(k.value)),
                        [null, key(n, "NeverSuspend")],
                    ],
                    scriptPort.OBJECT,
                );
            }
            if (this.goalObjects.has(name.value)) {
                // (TP-73: a pick-up of THUGPRO's goals - the goal makes it by name when it starts; THPS4's own trigger
                // script, THPS4's goal code, not run: THUG2's goal gives the pick-up its own)
                this.count("goal objects (THUGPRO's goals)");
                this.gameModeObjects.add(name.value);
                const m = node.get("model") ?? node.get("Model");
                // (round GOALITEMS: a career's pick-up draws THPS4's own model - ownModel, thps4_career_models.ts -
                // wherever THPS4 has the file; only a model THUG2 alone has stays THUG2's. Kept only where THUG2 had the
                // path, the THPS4-only ones - Alcatraz's keys and escape tools, Hollywood's pizzas, the Junkyard's
                // rivets, College's garbage-day cash and race arrows - were made "none": collected, never seen)
                const own = this.career && typeof m === "string" && this.ownModel !== null ? this.ownModel(m) : null;
                const kept = own ?? (typeof m === "string" && this.assets.modelExists(m) ? m : "none");
                const type = node.get("Type");
                return this.made(
                    node,
                    [
                        ...this.base(node, "GameObject"),
                        ...(type instanceof Name ? ([[key(n, "Type"), type]] as qb.Entry[]) : []),
                        [key(n, "model"), kept],
                        [key(n, "SuspendDistance"), 0],
                        [key(n, "lod_dist1"), 2500],
                        [key(n, "lod_dist2"), 5000],
                    ],
                    scriptPort.OBJECT,
                    // (round C4VEH: the career's run THPS4's trigger script, as THPS4 does - the career ports THPS4's goal
                    // code, not THUG2's goals: Alcatraz's tour counters, the races' arrows, London's bus-wallride ghosts
                    // that send the bus, the Zoo's chase manager. Not run, the goals waited for them for ever - Ranger
                    // Ron's cart stood at the first stop)
                    this.career,
                );
            }
            if (nodes.typeOf(node, n) !== "ghost") {
                // (round VEH2: a GameObject of another Type THPS4 makes at the level's start, with a trigger script, runs it
                // in free skate too - College's car generators TRG_Car_Generator_North / _South, Type Combo_B, whose
                // Sch_CarGenerator_North / _South create the random traffic (Sch_Scripts.qb 2589-2653): made the script
                // object a Ghost is. Not the cash icons: THPS4's load_level runs initialize_cash_icons (Levels.qb 464),
                // which kills TRG_CASH_ICON_01..25 outside career (cash_icons.qb 39-60). The others stay goal objects.)
                // (round CAREERSHOP3: with a trigger script or without - THPS4 creates it at the start either way: College's
                // TRG_MG_Sch_GarbageDay, the garbage-day minigame's holder of the SkaterLanded exception CPF_Scripts.qb sets,
                // was left out as a goal object)
                // (round PORTGAP 4: and one a THPS4 script creates by its name - thps4Creates -, made as THPS4 makes it,
                // not there until that script creates it: College's basketball minigame's TRG_MG_BB_AnimControl, which
                // Basketball2 creates and then waits on its flag - left out, the wait never ended. Not the cash icons,
                // as above. What no script creates is left out again after the scripts are translated - "not created")
                const cash = CASH_ICONS.test(qb.nameText(name.value, n));
                const atStart = node.hasFlag("CreatedAtStart") && !cash;
                const created = !cash && !atStart && this.thps4Creates(name.value, n.get(name.value) ?? "");
                if (!atStart && !created) return this.leftOut("goal objects");
                this.count(
                    atStart
                        ? "script objects (other types, created at the start)"
                        : "script objects (other types, created by a THPS4 script)",
                );
            } else this.count("script objects");
            // (round CAREERSHOP: the object draws THPS4's own model wherever THPS4's install has its file - a Ghost draws
            // its model in THPS4: the skate shop's decks TRG_Deck_01..10, TRG_Deck_Main that boardshop.qb hides and
            // unhides. Converted as the career's pick-ups' (ownModel, thps4_career_models.ts) in every mode; "none" only
            // for a model THPS4 hasn't (or a skin: modelLost in the report))
            const m = node.get("model") ?? node.get("Model");
            // (round CAREERSHOP2: a skin on a THPS4 skeleton drawn on it - its skeleton and set named as THPS4's node
            // named them, Thps4Animals.skinned)
            const skin = this.skinned === null ? null : this.skinned(node);
            const own =
                skin !== null ? skin.model : typeof m === "string" && this.ownModel !== null ? this.ownModel(m) : null;
            if (typeof m === "string" && own === null && m.replace(/\0+$/, "").toLowerCase() !== "none")
                this.count("script objects whose THPS4 model doesn't convert (model none)");
            if (skin !== null) this.count("script objects drawn as THPS4's skin on its skeleton");
            return this.made(
                node,
                [
                    ...this.base(node, "GameObject"),
                    [key(n, "Type"), key(n, "Ghost")],
                    [null, key(n, "NeverSuspend")],
                    [key(n, "model"), own ?? "none"],
                    ...(skin === null
                        ? []
                        : ([
                              [key(n, "SkeletonName"), key(n, skin.skeleton)],
                              [key(n, "AnimName"), key(n, skin.anims)],
                          ] as qb.Entry[])),
                    [key(n, "lod_dist1"), 400],
                    [key(n, "lod_dist2"), 401],
                ],
                scriptPort.OBJECT,
            );
        }
        if (cls === "waypoint" && this.career && this.raceWaypoints.has(name.value)) {
            // (a race goal's waypoint: its exception - the skater within a radius - needs an object, thps4_races.ts)
            this.count("race waypoints (ghost objects)");
            return this.made(
                node,
                [
                    ...this.base(node, "GameObject"),
                    [key(n, "Type"), key(n, "Ghost")],
                    [null, key(n, "NeverSuspend")],
                    [key(n, "model"), "none"],
                    [key(n, "lod_dist1"), 400],
                    [key(n, "lod_dist2"), 401],
                ],
                scriptPort.OBJECT,
            );
        }
        if (cls === "waypoint") {
            const at = this.indexOf(node);
            if (at !== undefined && this.pedPaths.has(at)) return this.leftOut(null);
            this.count("waypoints");
            // (SpawnObjScript / params: the script an object arriving at the node runs - path_spawns.ts; convert() takes
            // them off the waypoints no object can run it for)
            return this.made(
                node,
                [...this.base(node, "Waypoint"), ...pathSpawns.spawnEntries(node)],
                scriptPort.OBJECT,
            );
        }
        if (cls === "vehicle") {
            if (this.movingNames.has(name.value)) return this.leftOut(null);
            const vehicle = this.vehicleModels.get(name.value);
            if (vehicle !== undefined) {
                // (round VEH: THUG2's Vehicle - spawn_automobile, car_add_components - of THPS4's model in THUG2's
                // files: the same motion component as a LevelObject's (its scripts' Obj_ commands are the same
                // members; the VEHICLE context has every component the OBJECT one has), its model's collision
                // (car_add_components gives every Vehicle without NoCollision its model's - THUG2's own Vehicle nodes
                // carry no CollisionMode, and London's wallride bus TRG_Lon_Car_BusWallride04 has none in THPS4 either),
                // rails and skitch hooks, the car skeleton where THPS4's node names it (its cars and trams: THPS4's
                // car.ske is THUG2's). THPS4's Type, suspend and LOD distances - THUG2's own vehicles' units.)
                this.count(vehicle.boned ? "vehicles (THPS4's models, car skeleton)" : "vehicles (THPS4's models)");
                const type = node.get("Type");
                const skeleton = node.get("SkeletonName");
                const entries: qb.Entry[] = [
                    ...this.base(node, "Vehicle"),
                    [key(n, "Type"), type instanceof Name ? type : key(n, "Default")],
                    [key(n, "model"), vehicle.model],
                ];
                if (vehicle.boned && skeleton instanceof Name) entries.push([key(n, "skeletonName"), skeleton]);
                for (const k of ["SuspendDistance", "lod_dist1", "lod_dist2"]) {
                    const value = node.get(k);
                    if (value !== undefined) entries.push([key(n, k), value]);
                }
                return this.made(node, entries, scriptPort.VEHICLE);
            }
            return this.leftOut("vehicles without a model");
        }
        if (cls === "pedestrian") {
            if (this.movingNames.has(name.value)) return this.leftOut(null);
            // (round C4ANIMALS: THPS4's animals are themselves - THPS4's model, skeleton and animations - in the career and
            // free skate alike, with THPS4's trigger script; one that doesn't convert is left out, never made a man)
            if (this.isAnimal(node)) {
                const animal = this.animals?.(node) ?? null;
                if (animal === null) return this.leftOut("animals (not converted)");
                this.count("animals (THPS4's own)");
                const entries: qb.Entry[] = [
                    ...this.base(node, "Pedestrian"),
                    [key(n, "Type"), node.get("Type") ?? key(n, "Default")],
                    [null, key(n, "NoPedLogic")],
                    [null, key(n, "dont_target")],
                    [key(n, "SkeletonName"), key(n, animal.skeleton)],
                    [key(n, "AnimName"), key(n, animal.anims)],
                    [key(n, "model"), animal.model],
                ];
                for (const k of ["SuspendDistance", "lod_dist1", "lod_dist2"]) {
                    const value = node.get(k);
                    if (value !== undefined) entries.push([key(n, k), value]);
                }
                return this.made(node, entries, scriptPort.PED);
            }
            // (the career's peds with THPS4's own trigger script - College's intro photographer, the race's officer
            // and friends, the gaps3 thieves: their script moves, animates and arms them as THPS4 does; a standing
            // ped's thps4_ped_stand in its place left the officer still and the friends deaf to the skater - round
            // C4COMBO)
            // (round C4RULES2: in every mode, not only the career - every THPS4 ped runs its own trigger script with its
            // Links. Free skate made them standing THUG2 peds without their Links: Alcatraz's dock workers and guards
            // stood instead of walking their beat, London's cops, College's jocks, the skate shop's pros...)
            // (round T4PEDS: and one handed to THPS4's generic ped - CPF_PedGeneric / Ped_InitAI -, which THUG2's ped AI
            // stood in for: standing (thps4_ped_stand, its Links taken off) or walking its path (thps4_walkers.ts). THPS4's
            // generic ped is scripts, brought under THPS4's names - thps4_ped_scripts.ts)
            return this.scriptedPed(node);
        }
        if (cls === "proximnode") {
            // (round PROXIMFIRE) THPS4's proximity nodes are THUG2's own ProximNodes: the same node - Type (Camera in every
            // THPS4 level), a sphere of `radius` in the level's units round the node, its TriggerScript - and the same
            // engine path (src/engine/objects/proximity.cpp: proximity_notify runs the script on the way in and out,
            // its Inside command telling which). THPS4's scripts ask `if Inside` - the command, not a parameter - often
            // in a script the node's own calls (London's Lon_Proxim_SB, Lon_SFX_Proxim, Lon_Proxim_Garage; Junkyard's
            // Jnk_SFX_Proxim; College's Sch_KegBO_Killer), so the translator keeps it THUG2's Inside (proximInside).
            // They create the objects near them - Carnival's Mad Hatter teacups, the Zoo's penguins, San Francisco's
            // ocean sounds -, stop the cranes, set the sounds. Round C4RULES's ghost watchers (THUG2's object
            // proximity, the skater's distance, `GotParam Inside`) lost Inside in every called script (15 of THPS4's 45
            // nodes) and watched the skater instead of the camera. The script runs on the skater (THUG2 starts it on
            // him). No run of it at the start from the level's setup script any more: the engine runs it itself, on
            // the way out, for each skater as the node is made (nearby_zone_add_node), and the setup's run - spawned
            // after the first frame's entries - read Inside as the last entry left it and ran the inside side of nodes
            // the camera wasn't in.
            const script = node.get("TriggerScript");
            const radius = node.get("radius");
            const known = typeof radius === "number" || radius instanceof Float;
            if (!(script instanceof Name) || !known) return this.leftOut("proximity nodes");
            this.count("proximity nodes");
            // (round SCHCRASH) with THPS4's lifecycle - ProximAlwaysLive (the engine's proximity.h always_live): THPS4's
            // nodes start with the camera counted inside and run no script as they are made, and Kill / Create don't
            // switch them (THPS4.exe 0x004AF550 / 0x004AF630 / 0x004AF660). THPS4's scripts rely on it: College's
            // TRG_Clock_SoundsKillerScript kills `prefix=TRG_Clock_Sounds`, its own node among them - under THUG2's
            // lifecycle (switched off, its way-out script run at once) an endless recursion as the level loaded.
            const entries = this.base(node, "ProximNode", ["Type", "radius", "Shape"]);
            entries.push([null, key(this.names, "ProximAlwaysLive")]);
            return this.made(node, entries, scriptPort.SKATER);
        }
        if (cls === "particleemitter") return this.emitter(node);
        return this.leftOut(`${cls || "unknown"} nodes`);
    }

    // (round REACH-T4NODES) THPS4's particle emitter node - Hollywood's hydrant spews TRG_Spew_01..05, London's fountains
    // TRG_Lon_Fountain* / TRG_Lon_PS2_Fountain*: made as THPS4 makes it, by the engine's own class (the decomp's
    // career_particles::create_from_emitter_node). THPS4.exe's create of a ParticleEmitter node (0x0050A990 ->
    // 0x0049B5D0) runs its TriggerScript at once with no object and the node's Params - the script is a
    // CreateParticleSystem name=Particle_UnNamed with the system's emit script (EmitScript<node>, its setpos / setcolor...)
    // - then gives the system it made the node's name; Kill / Visible / Invisible / IsAlive of the name reach that
    // system (0x0050ACD0 / 0x0050CAB0 / 0x0050CC50). The node as THPS4 has it: every field kept (ForceY, Type... which
    // THPS4's engine doesn't read either), its TriggerScript brought, run with no object.
    private emitter(node: Struct): Struct {
        this.count("particle emitters (THPS4's, made by their trigger script)");
        this.emitters.add((node.get("Name") as Name).value);
        const entries = this.base(node, "ParticleEmitter");
        const written = new Set(entries.map(([k, v]) => k?.value ?? (v instanceof Name ? v.value : -1)));
        for (const [k, v] of node.entries) {
            if (k === null ? v instanceof Name && written.has(v.value) : written.has(k.value)) continue;
            entries.push([k, v]);
        }
        return this.made(node, entries, scriptPort.NONE);
    }

    // A ped as THPS4 has him: his own trigger script run on him (PED context - the path, animation and stream members),
    // his Links to his path; no ped logic (his script moves him: NoPedLogic, as the animals). A THUG2 profile / rig of his
    // Type first; thps4_peds.ts then makes him THPS4's own person. One without a trigger script runs nothing, as in
    // THPS4 (he rests in his idle: thps4_peds.ts ownPeople's DefaultAnimName).
    private scriptedPed(node: Struct): Struct {
        const n = this.names;
        const type = node.get("Type");
        if (!(type instanceof Name)) throw new TypeError("a pedestrian's Type is not a name");
        const chosen = profile(n.get(type.value) ?? "", this.assets);
        const rig = this.assets.rig(chosen);
        const trigger = node.get("TriggerScript");
        this.count(trigger instanceof Name ? "peds running their own script" : "peds without a script");
        const entries: qb.Entry[] = [
            ...this.base(node, "Pedestrian"),
            [key(n, "Type"), key(n, rig.type)],
            [null, key(n, "NoPedLogic")],
            [key(n, "skeletonName"), key(n, rig.skeleton)],
            [key(n, "AnimName"), key(n, rig.anims)],
            [key(n, "profile"), key(n, chosen)],
            [key(n, "SuspendDistance"), 0],
            [key(n, "lod_dist1"), 200],
            [key(n, "lod_dist2"), 201],
        ];
        if (trigger instanceof Name) entries.push([key(n, "TriggerScript"), trigger]);
        return this.made(node, entries, scriptPort.PED);
    }

    indexOf(node: Struct): number | undefined {
        if (this.index === null) {
            this.index = new Map();
            this.array.forEach((x, k) => {
                this.index!.set(x, k);
            });
        }
        return this.index.get(node);
    }
}

export function pedPaths(
    array: readonly qb.QbValue[],
    names: ReadonlyMap<number, string>,
    moving: readonly Struct[],
): Set<number> {
    // The array indices of the waypoints peds_cars.ts made again (reached from the peds' / cars' Links).
    const made = movingNames(moving);
    const out = new Set<number>();
    for (const node of array) {
        if (!(node instanceof Struct)) continue;
        const name = nameOf(node);
        if (name !== null && made.has(name) && ["pedestrian", "vehicle"].includes(nodes.classOf(node, names))) {
            for (const link of linksOf(node)) {
                if (isInt(link)) for (const i of pedsCars.follow(array, link, names)) out.add(i);
            }
        }
    }
    return out;
}

export function dropZeroAngles(converted: readonly Struct[], names: ReadonlyMap<number, string>): number {
    // Angles=(0, 0, 0) taken off the rails and level geometry nodes (THUG2's CVector pool: 9500 for all scripts).
    let dropped = 0;
    for (const node of converted) {
        const angles = node.get("Angles");
        if (
            ["railnode", "levelgeometry"].includes(nodes.classOf(node, names)) &&
            angles instanceof Vector &&
            !angles.values.some((v) => v !== 0)
        ) {
            node.remove("Angles");
            dropped += 1;
        }
    }
    return dropped;
}

export function movingNames(moving: readonly Struct[]): Set<number> {
    const out = new Set<number>();
    for (const n of moving) {
        const name = nameOf(n);
        if (name !== null) out.add(name);
    }
    return out;
}

export interface ConvertResult {
    converted: Struct[];
    kills: Map<number, string>;
    scripts: Map<number, Buffer>;
    text: string;
    hasSetup: boolean;
    report: string;
    translator: DropRecordingTranslator;
    models: string[]; // (round CAREERSHOP) THPS4's model files the kept objects draw (vehicle_models' form)
}

// (round THPS4GOALS3) The free-skate translator, recording which scripts lost a statement (any reason the translator
// notes: a command THUG2 lacks, a goal command, a node free skate doesn't make...). The career translates each of those
// again in its own world (thps4_career.ts freeSkateDropped) - the free-skate translation is made for a world without
// the career's objects and goals, and the career ran it as it was: SF2's tackle boxes' trigger scripts
// (TRGP_Fisherman0n_BoxScript) were empty there - their call passes the closed box only the goal creates - and grinding
// a box did nothing in the career.
export class DropRecordingTranslator extends scriptPort.Translator {
    readonly droppedIn = new Set<number>();

    override note(reason: string): void {
        if (this.translating !== null) this.droppedIn.add(this.translating);
        super.note(reason);
    }

    // (round GOALSWEEP) and the scripts with a statement on an object free skate never makes: it was kept, on the
    // script's own object - the skater, for a trigger script. The career makes the object and ran that version: Alcatraz's
    // bottles and cart race turns, London's parking warden and the car to skitch, Kona's gap goal, the Junkyard's
    // crane and San Francisco's fishermen told the skater what their goals' objects wait for.
    protected override objectNotMade(): void {
        if (this.translating !== null) this.droppedIn.add(this.translating);
    }
}

// This project's own choices in convert() (port changes - thug2-thugpro-compat/thugpro/thps4_levels.json port_changes, README
// "Our own changes"; thps4_levels.ts passes them, all off with --no-port-changes):
//   leftOut              (PC-THPS4-8) THPS4 commands left out of the brought scripts besides script_port's
//   neverCreated         (PC-THPS4-6) the made objects no script creates left out (the waypoints nothing uses no
//                        longer: round REACH-T4NODES)
//   emptyRestartScripts  (PC-THPS4-9) a restart's trigger script with nothing left in it dropped
export interface ConvertOptions {
    leftOut?: readonly string[];
    neverCreated?: boolean;
    emptyRestartScripts?: boolean;
    goalObjects?: ReadonlySet<number>; // (TP-73) goal pick-ups kept for THUGPRO's goal scripts
    killKey?: string; // (TP-76) THUGPRO's load key of the level: its kill zones (thugpro_kills.ts)
    animals?: Thps4Animals | null; // (round C4ANIMALS) THPS4's animals as themselves (thps4_animals.ts)
    // (rounds C4ANIMALS, C4RULES2) the ped animation commands (Obj_PlayAnim, Obj_CycleAnim, Obj_WaitAnimFinished) kept
    // where the objects running the script have the animations: the career's rule (thps4_career.ts animRewrites) for
    // the level's scripts - the animals' and the peds' own trigger scripts walk, idle and react as THPS4 played them.
    // Without it they are left out (script_port LEFT_OUT).
    animCommands?: AnimCommands | null;
    // (round FLOATGOAL) the scripts the Vehicles' THPS4 models hand the skater (vehicle_models.ts modelScripts), by the
    // Vehicle's node name: brought with the level's for each kept Vehicle, run on the skater
    modelScripts?: ReadonlyMap<number, ModelScripts>;
    // (round T4PEDS) the names THPS4's people take (thps4_levels allPeopleNames): THPS4's generic ped's renames keep off
    // them as the career's do (Port.pedScripts)
    taken?: ReadonlySet<number> | undefined;
    // (round WINCAM) the scripts THPS4's engine starts by name in the level, none of its scripts calling them - the
    // level's cameras' script keys (thps4_cameras.ts cameraScripts): brought as roots, with no object's commands
    engineRoots?: readonly number[];
    // (round TRIGGERONLY) the scripts the level writes by other means - the cars' own (peds_cars, `moving`'s): the
    // TriggerScripts list's scripts brought here leave them alone (core keptRoots)
    writtenElsewhere?: ReadonlySet<number>;
}

type Rewrite = (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null;
// The ped animation commands kept where the animations are the running object's (the career's thps4_career.ts
// animRewrites; the level's options.animCommands).
// (round T4PEDS: and Obj_SetAnimCycleMode - THUG2's animation blender member, THPS4's generic ped's walk / idle loops
// end their cycle with it before Obj_WaitAnimFinished; left out, the wait never ended: 11 statements in the levels'
// own scripts, 30 with the generic ped's)
export const ANIM_COMMANDS = ["Obj_PlayAnim", "Obj_CycleAnim", "Obj_WaitAnimFinished", "Obj_SetAnimCycleMode"] as const;
// The rewrites of the ped animation commands: `current` the script being translated, `triggers` the made nodes'
// [node, trigger script], `sources` the scripts that may be brought; the commands left out with why in `leftOut`.
export type AnimCommands = (
    current: () => number | null,
    triggers: readonly (readonly [number, number])[],
    sources: readonly scriptPort.Source[],
    leftOut: Map<number, Set<string>>,
    target: () => number | null, // (the object of the `object:command` being translated - animRewrites)
) => Map<number, Rewrite>;

// (round C4ANIMALS) `made`'s animals THPS4's own (Nodes.animals / isAnimal).
export function useAnimals(made: Nodes, animals: Thps4Animals | null | undefined): void {
    if (animals === null || animals === undefined) return;
    made.animals = (node) => animals.animal(node);
    made.isAnimal = (node) => animals.isAnimal(node);
    made.skinned = (node) => animals.skinned(node);
}

export function convert(
    port: Port,
    array: readonly qb.QbValue[],
    names: Map<number, string>,
    levelSources: readonly scriptPort.Source[],
    killsIn: Map<number, string>,
    sectors: ReadonlySet<number>,
    moving: readonly Struct[],
    struct: Struct | undefined,
    level: string,
    vehicleModels: ReadonlyMap<number, VehicleModel> = new Map(),
    collides: ReadonlySet<number> = new Set(),
    options: ConvertOptions = {},
): ConvertResult {
    // The level's node array made THUG2's with its scripts (see the top). levelSources: script_port.Source of the
    // level's own .qb files; killsIn: the kill scripts (nodes.killScripts); sectors: the scene's sector checksums;
    // moving: peds_cars.ts's nodes for the level; struct: THPS4's level structure; vehicleModels: the Vehicle nodes
    // whose THPS4 model is there (VehicleModels.plan), with their THUG2 model; collides: the collision objects' names. Returns the
    // converted nodes, kills, the scripts {name: THUG2 bytes}, NeverScript text to add (globals, setup script, ped
    // scripts), whether there's a setup script, the report line and the Translator.
    const made = new Nodes(
        array,
        names,
        sectors,
        movingNames(moving),
        pedPaths(array, names, moving),
        port.assets,
        vehicleModels,
        collides,
    );
    made.goalObjects = options.goalObjects ?? new Set();
    // (round T4PEDS: THPS4's generic ped under THPS4's names - its files' scripts and globals, and every name of them in
    // the level's and the models' scripts: thps4_ped_scripts.ts)
    const peds = port.pedScripts(names, options.taken);
    for (const s of [...levelSources, ...[...(options.modelScripts?.values() ?? [])].map((m) => m.source)])
        pedScripts.renamedSource(s, peds.renames);
    made.thps4Named = namedByThps4([...port.sources, ...levelSources], array, names); // (round CAREERSHOP3)
    const creates = createdByName([...port.sources, ...levelSources]);
    made.thps4Creates = (name, text) => isGameCreated(creates, name, text); // (round PORTGAP 4)
    useAnimals(made, options.animals);
    // (round CAREERSHOP) the objects' own THPS4 models, as the career's (thps4_career.ts sets its own)
    const ownModels = new thps4CareerModels.OwnModels(port.vehicles);
    if (made.ownModel === null) made.ownModel = (m) => ownModels.path(m);
    const madeKept: Struct[] = [];
    for (const node of array) {
        const replaced = node instanceof Struct ? made.convert(node) : made.leftOut(null);
        madeKept.push(replaced === null ? (node as Struct) : replaced);
    }
    // trigger scripts of the sectors and rails (the skater's) and the made nodes', wanted before convertNodes
    // (and the restarts': run by the skater put there - THPS4's drop-ins, MakeSkaterGoto DropIn)
    const wanted = new Set<number>();
    for (const node of madeKept) {
        const script = node.get("TriggerScript");
        if (script instanceof Name && ["levelgeometry", "railnode", "restart"].includes(nodes.classOf(node, names))) {
            if (!killsIn.has(script.value)) wanted.add(script.value);
        }
    }
    // (round FLOATGOAL: the Vehicles' models' scripts - each model's once)
    const modelSources = [...new Set([...(options.modelScripts?.values() ?? [])].map((m) => m.source))];
    for (const s of modelSources) for (const [k, v] of s.names) if (!names.has(k)) names.set(k, v);
    // (round GOALSWEEP: THPS4's bouncy objects' own commands as the rigid bodies' - core bouncy_object.ts)
    const [sources] = rewriteBouncyObjects([...port.sources, ...levelSources, ...modelSources]);
    // (round C4PEDANIM: THPS4's RunScriptOnObject spawns the script on the object - thps4_run_on_object.ts)
    spawnOnObjects(sources);
    names.set(checksum("Obj_SpawnScript"), "Obj_SpawnScript");
    names.set(checksum(thps4Jumps.LANDS_WHERE_STARTED), thps4Jumps.LANDS_WHERE_STARTED);
    // (round COMBOTIME: the skater's run state reset where THPS4's engine reset it - thps4_run_state.ts)
    startRunsWhereReset(sources, port.thug2.scripts);
    for (const n of ["RunStarted", "Skater"]) names.set(checksum(n), n);
    for (const n of ["GameModeEquals", IS_PORTED_CAREER]) names.set(checksum(n), n); // (isCareerMode's)
    const allNames = new Set<number>();
    for (const n of array) if (n instanceof Struct && nameOf(n) !== null) allNames.add(nameOf(n)!);
    const rewrites = new Map([
        ...REWRITES,
        ...thps4Jumps.JUMP_REWRITES, // (round VERTLAND: a jump lands where THPS4's did - thps4_jumps.ts)
        ...thps4Sounds.soundRewrites(thps4Sounds.brought), // (round T3GLASS: LoadSound's file is THPS4's own - thps4_sounds.ts)
        [
            checksum("MakeSkaterGoto"),
            skaterGotoRewrite(holdingStates(port.sources), restartScripts(array, names), () => tr?.translating ?? null),
        ],
    ]);
    // (round REACH6: geometry nodes without a scene sector need nothing here - the engine looks the sector up checked,
    // so Visible / Invisible / Create / Kill / Shatter of one are kept as THPS4 wrote them)
    // Twice: the made objects not there at the start that no brought script creates (goals' peds, pick-ups, the
    // goals' level objects...) are left out the second time - THUG2's script heap didn't hold College's node
    // array with all of them (the array came out null: a crash loading).
    let never = new Set<number>();
    const gameCreated = createdByName(sources);
    let converted: Struct[] = [];
    let stats = new Map<string, number>();
    let kills = killsIn;
    let provided = new Set<number>();
    let starts: number[] = [];
    let out = new Map<number, Buffer>();
    let tr: DropRecordingTranslator | null = null;
    let spawnPlans: pathSpawns.SpawnPlan[] = [];
    let killReport: string[] = [];
    // (round C4ANIMALS: the ped animation commands kept for the objects that have the animations - options.animCommands)
    const animLeftOut = new Map<number, Set<string>>();
    const animCommands = options.animCommands?.(
        () => tr?.translating ?? null,
        made.triggers.map(([node, script]) => [node, script] as const),
        sources.filter((s) => scriptPort.gameScriptFile(s.label)),
        animLeftOut,
        () => tr?.onTarget ?? null,
    );
    for (const [k, v] of animCommands ?? []) rewrites.set(k, v);
    const keptIn = [...KEPT_IN, ...(animCommands === undefined ? [] : ANIM_COMMANDS)];
    // (round TRIGGERONLY: the last pass brings the TriggerScripts list's scripts too - after the objects nothing creates
    // are found from what the nodes' and the level's own scripts reach, never from scripts THPS4 never runs)
    let final = !options.neverCreated;
    for (let pass = 0; pass < 2; pass++) {
        const kept = madeKept.map((n) => {
            const name = nameOf(n);
            return made.ids.has(n) && name !== null && never.has(name) ? made.leftOut(null) : n;
        });
        const ids = kept.filter((n) => made.ids.has(n));
        [converted, stats] = nodes.convertNodes(kept, names, killsIn, [], ids, wanted);
        kills = nodes.addKillRestarts(converted, killsIn, names);
        // TP-76: the kill zones as THUGPRO's (thug2-thugpro-compat/thugpro_kills.ts; its install set by cmdConvert)
        if (options.killKey !== undefined) {
            killReport = [];
            kills = thugproKills.killZones(options.killKey, kills, converted, names, killReport);
        }

        // the scripts
        const nodeNames = new Set<number>();
        for (const n of [...converted, ...moving]) if (nameOf(n) !== null) nodeNames.add(nameOf(n)!);
        const objects = new Map<number, scriptPort.ObjectContext>();
        for (const [k, v] of made.objects) if (!never.has(k)) objects.set(k, v);
        for (const node of moving) {
            const name = nameOf(node);
            if (name !== null && ["pedestrian", "vehicle"].includes(nodes.classOf(node, names))) {
                objects.set(name, [scriptPort.NONE, node.hasFlag("CreatedAtStart")]);
            }
        }
        objects.set(checksum("Skater"), [scriptPort.SKATER, true]);
        provided = new Set([...kills.keys(), ...["LoadTerrain"].map(checksum)]);
        const translator = new DropRecordingTranslator(
            sources,
            port.thug2,
            scriptPort.gameScriptFile, // (round PORTGAP: every THPS4 script file but the skater's - SOURCES)
            nodeNames,
            allNames,
            names,
            {
                scopeGlobals: "thps4", // (round CAREERGLOBALS: a global of THUG2's name is THPS4's own copy)
                levelLabels: ["level"], // (round PORTGAP 4: THPS4's state once for every level - core levelLabels)
                platform: THPS4_PLATFORM, // (round PLATFORMTESTS: THPS4 PC's platform answers, D-157)
                proximInside: true, // (round PROXIMFIRE: THPS4's `if Inside` is the engine's Inside command - its ProximNodes are THUG2's)
                // (round REACH-T4NODES2, D-151: THPS4's own particle textures by their own names - thps4_particle_textures.ts)
                // (round FSMENUS2, D-189: and the level's calls of a helper of THUG2's pause menu THPS4 defines - a panel,
                // a speech box's close... (core menu_screens.ts: no screen) - THPS4's, under its own name thps4_src_<name>,
                // which the content pipeline's level layer brings; THUG2's pause menu keeps THUG2's)
                renames: menuScreens.addedRenames(
                    thps4ParticleTextures.ownTextureRenames(port.sources),
                    menuScreens.ownHelperRenames("thps4", menuScreens.thug2MenuDefinitions(port.thug2.root), (n) =>
                        port.sources.some((s) => s.scripts.has(n)),
                    ),
                ),
                // (round FREEANIMS2, D-118: a model's scripts are written once, into its .qb, for free skate and the
                // career - the states they send the skater to stay by name, as the career's skater layer has them)
                sharedLabels: [MODEL_SCRIPTS],
                provided,
                leftOut: options.leftOut ?? [],
                auditPart: "free skate",
                objects,
                full: true,
                railTriggers: true, // (round T4GOALS: THPS4 rail nodes' TRIGGER_LAND_ON / _SKATE_ONTO / _SKATE_OFF - core RAIL_TRIGGER_ARRAYS)
                objectExceptions: true, // (round T4GOALS3: core OBJECT_EXCEPTION_RENAMES)
                rewrites,
                keptIn,
                // (round NODROP: a game object's stream commands kept - nodes.supportStreams gives the objects that run them
                // the component, PC-THPS4-13)
                components: { [scriptPort.NONE]: anyRunner(port.thug2), [scriptPort.OBJECT]: ["stream"] },
            },
        );
        tr = translator;
        const roots: [number, scriptPort.Context][] = [...wanted].map((s) => [s, scriptPort.SKATER]);
        // The waypoints' SpawnObjScript (round FIX2): kept for the scripts that can run for the objects walking the
        // path - THUG2's own (Car_Accel01) or brought along here; the plan is applied after the last pass
        const usable = (script: number, context: scriptPort.Context): boolean =>
            translator.scriptAvailable(script) &&
            (!port.thug2.scripts.has(script) || translator.thug2ScriptOk(script, [context]));
        spawnPlans = [converted, moving].map((array) => pathSpawns.planSpawns(array, names, usable));
        for (const plan of spawnPlans) roots.push(...plan.roots);
        for (const [nodeName, script, context] of made.triggers)
            if (!never.has(nodeName)) roots.push([script, context]);
        // (round FLOATGOAL: a kept Vehicle's model's scripts, run on the skater - vehicle_models.ts modelScripts)
        for (const [nodeName, model] of options.modelScripts ?? [])
            if (nodeNames.has(nodeName)) for (const script of model.triggers) roots.push([script, scriptPort.SKATER]);
        // (round C4RULES: the bouncy objects' CollideScript in free skate too - collideEntries)
        for (const [nodeName, script] of made.collideScripts)
            if (!never.has(nodeName)) roots.push([script, scriptPort.BOUNCY]);
        starts = [];
        for (const k of ["setup_script", "startup_script"]) {
            const value = struct?.get(k);
            if (value instanceof Name && translator.canBring(value.value)) starts.push(value.value);
        }
        for (const s of starts) roots.push([s, scriptPort.NONE]);
        for (const s of options.engineRoots ?? []) if (translator.canBring(s)) roots.push([s, scriptPort.NONE]);
        // (round TRIGGERONLY: every script of the level's TriggerScripts list, run or not - THPS4's engine never reads the
        // list, the scripts no kept node runs are THPS4's leftovers, brought all the same with the list: core keptRoots)
        const triggerContexts = new Map(made.triggers.map(([, script, context]) => [script, context] as const));
        out = translator.run(
            roots,
            final ? translator.keptRoots(scriptPort.TRIGGER_SCRIPTS, triggerContexts, options.writtenElsewhere) : [],
        );
        if (final) break;
        const waypoints = new Set<number>();
        for (const n of madeKept) {
            const name = nameOf(n);
            if (made.ids.has(n) && name !== null && nodes.classOf(n, names) === "waypoint") waypoints.add(name);
        }
        // (round C4CASHLVL: the nodes a waypoint's spawn params name - Carnival's coaster track waypoints hand their
        // car script `SpeedChangeTimer = TRG_BigCoaster_SpeedChangeSyncer01`, which it asks `IsAlive` about: a node left
        // out as never created made that ask about a node THUG2's IsAlive doesn't find - it dereferences nothing and
        // the level crashed as it loaded. Never created is the answer the script wants, from a node that is there)
        const handed = new Set<number>();
        for (const n of madeKept) {
            const params = made.ids.has(n) ? n.get("params") : undefined;
            if (params instanceof Struct) namesIn(params, handed);
        }
        never = new Set();
        for (const [k, [, atStart]] of made.objects) {
            if (
                !atStart &&
                !handed.has(k) &&
                !isGameCreated(gameCreated, k, names.get(k) ?? "") && // (round CAREERSHOP / CAREERSHOP2: a THPS4 script of any file creates it)
                !made.gameModeObjects.has(k) &&
                !made.emitters.has(k) && // (round REACH-T4NODES)
                !made.goalObjects.has(k) && // (TP-73: THUGPRO's goals create them - its pros, letters)
                !translator.created.has(k) &&
                !translator.referenced.has(k) &&
                !waypoints.has(k) &&
                ![...translator.createdPrefixes].some((p) => (names.get(k) ?? "").toLowerCase().startsWith(p))
            ) {
                never.add(k);
            }
        }
        made.counts.set("not created (left out)", never.size);
        // (round REACH-T4NODES) No waypoint is left out: THPS4's node array holds every one, and its objects and scripts
        // reach them through Links and names THPS4's engine follows at run time (a goal's or minigame's node handed on as a
        // parameter, a path a script starts an object on). Left out were the ones no kept object's path and no brought
        // script named (PC-THPS4-6's second half, a guard for College's node array, which had come out null with every
        // made object in it - the objects nothing creates stay out): 127 waypoints of 7 levels THPS4 creates at the start -
        // the Junkyard's forklift path, College's ped skater's and elevator doors' nodes, the minigames' navigation nodes.
        final = true;
    }
    const translator = tr!;
    made.counts.set(
        "waypoint scripts kept (SpawnObjScript)",
        spawnPlans.reduce((n, p) => n + p.kept, 0),
    );
    made.counts.set(
        "waypoint scripts nothing can run (taken off)",
        spawnPlans.reduce((n, p) => n + pathSpawns.dropSpawns(p), 0),
    );

    const available = (script: number): boolean =>
        out.has(script) || port.thug2.scripts.has(script) || provided.has(script);

    // (a restart's trigger script with nothing left in it - THPS4's menu restart: FreezeSkater, its camera - goes, and
    // the empty script with it when nothing else runs it)
    const emptyRestartScripts = new Set<number>();
    for (const node of options.emptyRestartScripts ? converted : []) {
        const script = node.get("TriggerScript");
        const code = script instanceof Name ? out.get(script.value) : undefined;
        if (code !== undefined && nodes.classOf(node, names) === "restart" && isEmptyScript(code)) {
            node.remove("TriggerScript");
            emptyRestartScripts.add((script as Name).value);
        }
    }
    for (const s of emptyRestartScripts) {
        const used = converted.some((n) => {
            const t = n.get("TriggerScript");
            return t instanceof Name && t.value === s;
        });
        if (!used && !starts.includes(s)) out.delete(s);
    }
    let dropped = 0;
    for (const node of converted) {
        const script = node.get("TriggerScript");
        if (script instanceof Name && !available(script.value)) {
            node.remove("TriggerScript");
            dropped += 1;
        }
    }
    // (a CollideScript nothing brought is taken off with its params, as the career does)
    for (const node of converted) {
        const script = node.get("CollideScript");
        if (script instanceof Name && !available(script.value)) {
            node.remove("CollideScript");
            node.remove("CallbackParams");
        }
    }
    const byName = new Map<number, Struct>();
    for (const n of converted) if (nameOf(n) !== null) byName.set(nameOf(n)!, n);
    const trigger = checksum("TriggerScript");
    for (const [nodeName, script] of made.triggers) {
        const node = byName.get(nodeName);
        if (node !== undefined && available(script) && node.get("TriggerScript") === undefined) {
            node.entries.push([new Name(trigger), new Name(script)]);
        }
    }
    const run = [...new Set(starts)].filter((s) => out.has(s));
    translator.scopeNodes([...converted, ...moving]); // (round PORTGAP 4: the nodes name THPS4's globals by their declared names)
    let text = translator.globalsNs();
    if (run.length) {
        text += `script ${setupName(level)} {\n${run.map((s) => `    SpawnScript ${qb.nameText(s, names)} \n`).join("")}}\n`;
    }
    // (round NODROP: the drop audit - drop_audit.ts)
    recordDrops(
        "free skate nodes",
        new Map([
            ...made.dropped,
            ["objects nothing creates", made.counts.get("not created (left out)") ?? 0],
            ["trigger scripts not brought", dropped],
            ["ped animation commands", [...animLeftOut.values()].reduce((n, v) => n + v.size, 0)],
        ]),
    );
    const worst = [...translator.leftOut].sort((a, b) => b[1] - a[1]);
    let bytes = 0;
    for (const code of out.values()) bytes += code.length;
    let leftOutCount = 0;
    for (const v of translator.leftOut.values()) leftOutCount += v;
    const report =
        `nodes: ${converted.length} of ${array.length} kept ${valueText(stats)}\n  made ${valueText(made.counts)}\n` +
        `  scripts: ${out.size} brought along (${bytes} bytes), ${run.length} start scripts, ${dropped} trigger ` +
        `scripts not; left out ${leftOutCount} statements: ${worst
            .slice(0, REPORTED)
            .map(([k, v]) => `${k} x${v}`)
            .join(", ")}` +
        (animLeftOut.size
            ? `\n  ped animation commands left out in ${animLeftOut.size} scripts: ${[...animLeftOut]
                  .map(([k, v]) => `${qb.nameText(k, names)} (${[...v].join("; ")})`)
                  .join(", ")}`
            : "") +
        killReport
            .map(
                (l) => `
${l}`,
            )
            .join("");
    // (round CAREERSHOP) the THPS4 models the kept objects draw (ownModels), for the converter to write
    const nodeModels: string[] = [];
    for (const n of converted) {
        const m = n.get("model") ?? n.get("Model");
        if (typeof m === "string") nodeModels.push(m);
    }
    const models = ownModels.files(nodeModels);
    return { converted, kills, scripts: out, text, hasSetup: run.length > 0, report, translator, models };
}

// The names a value holds (a structure's, a list's), added to `out`.
function namesIn(value: qb.QbValue, out: Set<number>): void {
    if (value instanceof Name) out.add(value.value);
    else if (Array.isArray(value)) for (const v of value) namesIn(v, out);
    else if (value instanceof Struct) for (const [, v] of value.entries) namesIn(v, out);
}
