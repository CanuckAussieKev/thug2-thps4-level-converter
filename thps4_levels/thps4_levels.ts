// NOT ORIGINAL - converts Tony Hawk's Pro Skater 4 (PC) levels to THUG2's formats so that THUG2 can load and play
// them (see README.md). Nothing of either game is stored in the repo: the files are made from the user's own copies.
//
//   node thps4_levels/thps4_levels.ts selfcheck [--thug2 C:\Games\THUG2] [--thps4 C:\Games\THPS4]
//   node thps4_levels/thps4_levels.ts convert [levels...] [--thug2 ...] [--thps4 ...] [--out <folder>]
//        [--compat thugpro|free-skate|identity|none] [--no-thugpro-new] [--no-port-changes]
//   then: node tools/pipeline/menu_level/make_menu_level.ts   (installs them into the data overlay, with level select signs)
//
// convert writes <thug2>\thug2-decomp-thps4\ (not read by the game): levels\thps4_<lvl>\thps4_<lvl>.scn.xbx /
// .tex.xbx / .col.xbx / .qb (the node array), the skies the same way, and levels.json (what make_menu_level.ts adds to
// Levels.qb and the level select: thug2-level-converter-core/level_port/ported_levels.ts). make_menu_level.ts copies the levels folder into
// the overlay (<thug2>\thug2-decomp-data), which the game serves in place of the game's files.
//
// The THUG2 formats, the geometry conversion, the node arrays and the installing are shared with thug2-thug1-level-converter/thug1_levels
// (thug2-level-converter-core/level_port); this folder has THPS4's own formats (thps4.ts) and its levels.

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as careerSave from "thug2-level-converter-core/level_port/career_save.ts";
import * as careerSource from "thug2-level-converter-core/level_port/career_source.ts";
import * as common from "thug2-level-converter-core/level_port/common.ts";
import { setDropScope } from "thug2-level-converter-core/level_port/drop_audit.ts";
import * as geometry from "thug2-level-converter-core/level_port/geometry.ts";
import * as localCollision from "thug2-level-converter-core/level_port/local_collision.ts";
import * as modeLayers from "thug2-level-converter-core/level_port/mode_layers.ts";
import * as nodes from "thug2-level-converter-core/level_port/nodes.ts";
import * as overlayBias from "thug2-level-converter-core/level_port/overlay_bias.ts";
import * as pathSpawns from "thug2-level-converter-core/level_port/path_spawns.ts";
import * as pedModels from "thug2-level-converter-core/level_port/ped_models.ts";
import * as pedRigs from "thug2-level-converter-core/level_port/ped_rigs.ts";
import * as pedsCars from "thug2-level-converter-core/level_port/peds_cars.ts";
import * as portedLevels from "thug2-level-converter-core/level_port/ported_levels.ts";
import * as proximHide from "thug2-level-converter-core/level_port/proxim_hide.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, Struct, Vector } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptEffects from "thug2-level-converter-core/level_port/script_effects.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import * as careerTricks from "thug2-level-converter-core/level_port/skater_profile.ts";
import * as staging from "thug2-level-converter-core/level_port/staging.ts";
import * as streamPack from "thug2-level-converter-core/level_port/stream_pack.ts";
import * as tex from "thug2-level-converter-core/level_port/tex.ts";
import * as thug2Col from "thug2-level-converter-core/level_port/thug2_col.ts";
import { exitWith, isMain, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { parseConverterArgs } from "thug2-level-converter-core/lib/converter_args.ts";
import { findCaseless, resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { requireNs } from "thug2-level-converter-core/lib/neverscript.ts";
import { search, sub } from "thug2-level-converter-core/lib/re.ts";
import { valueText } from "thug2-level-converter-core/lib/text.ts";
import * as handEdits from "thug2-thugpro-compat/hand_edits.ts";
import * as compat from "thug2-thugpro-compat/profile.ts";
import * as thugproGoals from "thug2-thugpro-compat/thugpro_goals.ts";
import * as thugproKills from "thug2-thugpro-compat/thugpro_kills.ts";
import { nodeArray } from "thug2-thugpro-compat/thugpro_nodes.ts";
import { installPath } from "./install_path.ts";
import * as soundClash from "./sound_clash.ts";
import * as thps4 from "./thps4.ts";
import { Thps4Animals } from "./thps4_animals.ts";
import { collisionBoxes } from "./thps4_bouncy.ts";
import * as thps4Cameras from "./thps4_cameras.ts";
import * as thps4Career from "./thps4_career.ts";
import { fixGlyphs } from "./thps4_glyphs.ts";
import * as thps4Music from "./thps4_music.ts";
import * as thps4ParticleTextures from "./thps4_particle_textures.ts";
import * as thps4Peds from "./thps4_peds.ts";
import * as thps4Prefixes from "./thps4_prefixes.ts";
import * as thps4Rides from "./thps4_rides.ts";
import * as thps4Save from "./thps4_save.ts";
import * as thps4Scripts from "./thps4_scripts.ts";
import * as thps4Shop from "./thps4_shop.ts";
import * as thps4Sounds from "./thps4_sounds.ts";
import * as thps4Stats from "./thps4_stats.ts";
import * as thps4Voice from "./thps4_voice.ts";
import * as thugproEdits from "./thugpro_edits.ts";
import * as thugproNew from "./thugpro_new.ts";
import * as vehicleModels_ from "./vehicle_models.ts";

export const STAGING = "thug2-decomp-thps4";

// The THPS4 levels converted by default (folder under Game\data\levels): everything with a scene except the park
// editor's sets. Foo has only a node array (no scene).
export const LEVELS = ["Alc", "Cnv", "Hof", "Jnk", "Kon", "Lon", "SF2", "Sch", "Zoo", "SkateShop", "Motox"];
// The level select's numbers for the signs (each sign needs its own; none of them has career records - the info
// panel skips them, as make_menu_level.ts's SKATE SHOP / TEST LEVEL at 18 / 21).
export const SIGN_NUMBERS = [19, 20, 22, 23, 24, 25, 26, 27, 28, 29, 31];
// A level's sign number: by its place in LEVELS, so a partial convert numbers a level as a full one does (round
// LEFTOUT34B: `convert zoo` numbered Zoo 19, Alcatraz's); a level outside LEVELS takes the numbers after them.
export const signNumber = (folderName: string, wanted: readonly string[]): number => {
    const known = LEVELS.findIndex((l) => l.toLowerCase() === folderName.toLowerCase());
    const extra = wanted
        .filter((l) => !LEVELS.some((k) => k.toLowerCase() === l.toLowerCase()))
        .findIndex((l) => l.toLowerCase() === folderName.toLowerCase());
    const index = known >= 0 ? known : LEVELS.length + Math.max(extra, 0);
    return SIGN_NUMBERS[index % SIGN_NUMBERS.length]!;
};
// Every level's cars are brought over (thug2-level-converter-core/level_port/peds_cars.ts): the cars on the road (also the
// front end's: make_menu_level.ts copies them); every level's Car_Generic01 cars - but where a port change (rule
// peds_cars) leaves them out (none since PC-THPS4-4, College's, was retired in round C4PEDS). Its people are THPS4's
// own, running their own scripts (thps4_scripts.ts Nodes; round T4PEDS: THPS4's generic ped - thps4_ped_scripts.ts).
export const pedsCarsWanted = (base: string): boolean => !portChanges("peds_cars", base).length;
// For the level select: where each level is, and a THUG2 sign that suits it.
export const INFO: Readonly<Record<string, readonly [string, string]>> = {
    alc: ["San Francisco Bay, USA", "sign_skatopia"],
    cnv: ["Carnival", "sign_neworleans"],
    hof: ["Chicago, USA", "sign_philly"],
    jnk: ["Shipyard", "sign_airport"],
    kon: ["Kona, Hawaii, USA", "sign_australia"],
    lon: ["London, England", "sign_berlin"],
    sf2: ["San Francisco, USA", "sign_la"],
    sch: ["College", "sign_school"],
    zoo: ["Zoo", "sign_australia"],
    skateshop: ["Skate shop", "sign_training"],
    motox: ["Motocross track", "sign_jam"],
};

// The levels' names in THUG2 (THUGPRO compatibility). A network game's change-level
// message (0x46) and start info (0x33) carry only the load script's checksum and the other side runs the script of
// that checksum, so both sides have to name a level alike. THPS4's own names are its levels' folders, as its
// Levels.qb loads them (Load_Alc, level="Alc"...); checksums ignore case, so the level is Load_alc / Level_alc,
// levels\alc\alc.*, alc_NodeArray - what THUGPRO's THPS4 ports use too. None of them is a THUG2 level's name.
// Kept prefixed (thps4_<lvl>): the names THUG2 itself uses - the skate shop (THUG2's own levels\skateshop, and its
// CheckForInvalidLevels turns Load_SkateShop into the main menu); it also stays thps4_skateshop on disk because the
// front end's backdrop loads its scene and sky by those names (src/game/front/menu_backdrop.h, make_menu_level.ts).
// A load script name that is THUGPRO's choice, not THPS4's (the skate shop's Load_practice), comes from the
// compatibility profile thug2-thugpro-compat/thugpro/thps4_levels.json (README.md there: TP-20...; --compat none leaves it out).
export const THUG2_NAMES: ReadonlySet<string> = new Set(["skateshop"]);
// The network-game nodes a level gets from the profile (TP-21: THUGPRO's King of the Hill crown and multiplayer
// spawns in the skate shop, which THPS4 - single player there - has none of): places only (world frame, THUG2's Pos
// axes, and Angles), extracted from THUGPRO's install by thugpro_compare.ts --extract-thugpro; the nodes are made
// here in our own form. `multiplayer`: THPS4's own restarts that become multiplayer spawns too.
export interface Placement {
    pos: number[];
    angles: number[];
}
export interface NetNodes {
    crowns: Placement[];
    restarts: Placement[];
    multiplayer: string[];
}
// THUGPRO's hand edits to its ports (TP-22 ... TP-28: thugpro_edits.ts), by section and level (lower case), and
// whether TP-29 (the skate shop's door walls kept closed, as THUGPRO's) is switched on - off unless the profile says so.
export const COMPAT = {
    loadNames: new Map<string, string>(),
    netNodes: new Map<string, NetNodes>(),
    edits: new Map<thugproEdits.SectionName, Map<string, unknown>>(),
    restartsOnly: false, // (profile "free-skate" - round NETSCOPE: of the node edits the restarts')
    doorWalls: false,
    thugproNew: [] as thugproNew.NewEntry[],
    newFiles: {} as Record<string, thugproNew.FileRef>,
    goals: { enabled: false, engineOnly: new Set<number>() } as thugproGoals.GoalSettings, // (TP-73)
    killZones: false, // (TP-76: THUGPRO's kill zones - thug2-thugpro-compat/thugpro_kills.ts)
    setupState: new Map<string, Record<string, thugproEdits.FlagEdit>>(), // (TP-76)
    netScripts: { files: {}, levels: {} } as thugproNew.NetScripts, // (TP-75)
};

// THPS4's stream files (Data\streams\Snd<first hex digit>\Snd<checksum>.dee: Bink audio, as THUG2's pcm.wad entries).
export function thps4Stream(thps4Dir: string, stream: number): string | null {
    const hex = stream.toString(16).padStart(8, "0");
    const data = installPath(resolveInstall(thps4Dir, "thps4"), "data");
    const folder = findCaseless(data, "streams", `Snd${hex[0]}`);
    return folder === null ? null : findCaseless(folder, `Snd${hex}.dee`);
}

// The stream pack written (the career's streams, with the pack's earlier ones); its report line. (round T1VOICE, the
// user's decision) A name THUG2's pcm.dat has too is packed as well and only counted: while THPS4's career runs the
// engine looks its own pack up first (its career entry's stream_packs - make_menu_level; src/engine/audio/stream.h
// prefer_stream_packs), so it plays THPS4's recording there - THUG2's own outside it, as before.
// (`renamed`: entries stored under another name than THPS4's stream's - the goals' voice-overs, thps4_voice.ts)
function writeStreams(
    thps4Dir: string,
    thug2Dir: string,
    out: string,
    wanted: ReadonlySet<number>,
    renamed: ReadonlyMap<number, number> = new Map(),
): string {
    const have = streamPack.thug2Streams(thug2Dir);
    const streams = new Map<number, Buffer>();
    const folder = path.join(out, "streams", "thps4");
    const oldIndex = path.join(folder, streamPack.INDEX);
    const oldWad = path.join(folder, streamPack.WAD);
    if (fs.existsSync(oldIndex) && fs.existsSync(oldWad)) {
        const index = fs.readFileSync(oldIndex);
        const wad = fs.readFileSync(oldWad);
        for (let k = 0; k < index.readUInt32LE(0); k++) {
            const [c, at, size] = [0, 4, 8].map((o) => index.readUInt32LE(4 + k * 12 + o)) as [number, number, number];
            streams.set(c, wad.subarray(at, at + size));
        }
    }
    const missing: string[] = [];
    let shared = 0;
    const entries: [number, number][] = [...[...wanted].map((c): [number, number] => [c, c]), ...renamed];
    for (const [c, source] of entries) {
        const file = thps4Stream(thps4Dir, source);
        if (file === null) missing.push(source.toString(16).padStart(8, "0"));
        else {
            streams.set(c, fs.readFileSync(file));
            if (have.has(c)) shared += 1;
        }
    }
    streamPack.writeStreamPack(
        out,
        "thps4",
        [...streams].map(([checksum, data]) => ({ checksum, data })),
    );
    return (
        `career streams: ${streams.size} in streams${path.sep}thps4 (${shared} of their names THUG2's too - THPS4's play in its career)` +
        (missing.length ? `; not in THPS4's files: ${missing.join(", ")}` : "")
    );
}

// The compatibility profile's THPS4 data (thug2-thugpro-compat/profile.ts): "thugpro" (the default) or "none".
export function setCompat(name: string, withNew = true): void {
    const profile = compat.load(name);
    COMPAT.restartsOnly = compat.restartsOnly(profile);
    // (THUGPRO's own content - thugpro_new, thugpro_new.ts: none with --compat none or --no-thugpro-new)
    COMPAT.thugproNew = withNew ? (compat.thugproNew(profile, "thps4_levels") as unknown as thugproNew.NewEntry[]) : [];
    const section = profile.file("thps4_levels").thugpro_new as
        | { files?: Record<string, thugproNew.FileRef> }
        | undefined;
    COMPAT.newFiles = (withNew ? section?.files : undefined) ?? {};
    COMPAT.loadNames = new Map(
        Object.entries(profile.section("thps4_levels", "load_names")).map(([k, v]) => [k.toLowerCase(), String(v)]),
    );
    COMPAT.netNodes = new Map(
        Object.entries(profile.section("thps4_levels", "net_nodes")).map(([k, v]) => [k.toLowerCase(), v as NetNodes]),
    );
    COMPAT.edits = new Map(
        (Object.keys(thugproEdits.SECTIONS) as thugproEdits.SectionName[]).map((s) => [
            s,
            new Map(Object.entries(profile.section("thps4_levels", s)).map(([k, v]) => [k.toLowerCase(), v])),
        ]),
    );
    const format = profile.file("thps4_levels").collision_format as
        | {
              fixed_point?: boolean;
              small_faces?: boolean;
              large_faces?: string[];
              drop?: number;
          }
        | undefined;
    COLLISION.on = format !== undefined;
    COLLISION.format =
        format === undefined
            ? {}
            : { fixedPoint: format.fixed_point !== false, smallFaces: format.small_faces !== false, flagsFinal: true };
    COLLISION.edits = profile.section("thps4_levels", "hand_edits");
    COLLISION.drop = format?.drop ?? 0x2000;
    COLLISION.largeFaces = new Set((format?.large_faces ?? []).map((l) => l.toLowerCase()));
    const posKey = profile.file("thps4_levels").node_position_key as { levels?: string[] } | undefined;
    POS_KEY.clear();
    for (const l of posKey?.levels ?? []) POS_KEY.add(l.toLowerCase());
    const door = profile.file("thps4_levels").door_walls as { enabled?: boolean } | undefined;
    COMPAT.doorWalls = door?.enabled === true;
    COMPAT.goals = thugproGoals.goalSettings(profile.file("thps4_levels"));
    COMPAT.killZones = thugproKills.killSettings(profile.file("thps4_levels")).enabled;
    // (TP-75: THUGPRO's versions of THPS4 scripts in network games - hand-verified, round TPFIX2)
    const net = profile.file("thps4_levels").net_scripts as Partial<thugproNew.NetScripts> | undefined;
    COMPAT.netScripts = { files: net?.files ?? {}, levels: net?.levels ?? {} };
    // (TP-76: what THUGPRO's level setup scripts make / kill at every start, as node flags - hand-verified, round TPFIX)
    COMPAT.setupState = new Map(
        Object.entries(profile.section("thps4_levels", "setup_state")).map(([k, v]) => [
            k.toLowerCase(),
            ((v as { nodes?: Record<string, thugproEdits.FlagEdit> }).nodes ?? {}) as Record<
                string,
                thugproEdits.FlagEdit
            >,
        ]),
    );
}

// This project's own changes to THPS4's levels (`port_changes` in thug2-thugpro-compat/thugpro/thps4_levels.json -
// PC-THPS4-n, README there, "Our own changes"): neither THPS4's data nor THUGPRO's, so applied whatever --compat says;
// --no-port-changes leaves out all but the `required` ones (what a level needs to load or make_menu_level to install
// it: the crash guards). Each entry names the converter step that applies it (`rule`) and the levels (target.level,
// or target.levels: a list or "*").
export const PORT = { changes: [] as compat.Entry[] };

export function setPortChanges(on: boolean): void {
    PORT.changes = compat.portChanges("thps4_levels").filter((e) => on || e.required === true);
}

// The port changes of a rule for a level.
export function portChanges(rule: string, base: string): compat.Entry[] {
    return PORT.changes.filter((e) => {
        if (e.rule !== rule) return false;
        const t = e.target as { level?: string; levels?: string | string[] };
        if (t.levels === "*") return true;
        const list = Array.isArray(t.levels) ? t.levels : t.level !== undefined ? [t.level] : [];
        return list.some((l) => l.toLowerCase() === base.toLowerCase());
    });
}

// Whether a rule's port change applies to a level.
export const portChange = (rule: string, base: string): boolean => portChanges(rule, base).length > 0;

// TP-61: THUGPRO's THPS4 collision file (thugpro/thps4_levels.json `collision_format`, measured on the 9 shared
// levels): exact float vertices (no fixed-point grid), small faces as THUG2's (an object with at most 256 vertices) but
// not in the levels listed in `large_faces` (College's all large), and the face flags as THPS4's own with only the
// camera bit inverted (as faceFlags) and `drop` taken off (THPS4's 0x2000 is on every face): every other bit kept
// (0x1, 0x2, 0x200, 0x800, 0x4000, 0x8000, and the trigger bit on every object). Empty (as before TP-61) with
// --compat none.
export const COLLISION = {
    on: false,
    format: {} as geometry.ColFormat,
    drop: 0x2000,
    largeFaces: new Set<string>(),
    edits: {} as Record<string, unknown>, // TP-37 / 38 / 39: hand_edits by level (hand_edits.levelColEdits)
};

// The collision layout of a level (core geometry.ColFormat), and its faces' flags in THUG2's meaning.
export function collisionFormat(base: string): geometry.ColFormat {
    if (!COLLISION.on) return {};
    return { ...COLLISION.format, ...(COLLISION.largeFaces.has(base.toLowerCase()) ? { smallFaces: false } : {}) };
}

// The camera bit is inverted in every level, the skate shop too: THUGPRO's skate shop keeps THPS4's bit as it is
// (TP-61 `camera_as_is`, recorded in the profile but not followed), which turns its camera inside out - THPS4's camera
// collides only with faces that carry 0x80 (0x004DAD30 push 0x80 / 0x004DAD35 push 0 to the probe's set-ignore
// 0x00505BA0: require 0x80), THUG2's passes through them (skater_camera_update.cpp: ignore 0x90). The bit touches only
// the camera (no physics, nothing sent in a network game), so the original's meaning is kept in every mode (round FIX B1).
export function collisionFlags(flags: number): number {
    if (!COLLISION.on) return thps4.faceFlags(flags);
    return (flags ^ thps4.FACE_CAMERA) & ~COLLISION.drop & 0xffff;
}

// TP-62: the levels whose nodes THUGPRO writes with THUG2's `Pos` where THPS4's own files (and the other levels) have
// the legacy `Position` (z negated in the game: Pos = Position with z negated) - Lon, SF2, Zoo
// (thugpro/thps4_levels.json `node_position_key`).
export const POS_KEY = new Set<string>();

export function positionAsPos(array: readonly Struct[], names: Map<number, string>, base: string): number {
    if (!POS_KEY.has(base.toLowerCase())) return 0;
    const pos = qb.checksum("Pos");
    const position = qb.checksum("Position");
    if (!names.has(pos)) names.set(pos, "Pos");
    let changed = 0;
    for (const node of array) {
        node.entries = node.entries.map((entry) => {
            const [k, v] = entry;
            if (k === null || k.value !== position || !(v instanceof Vector) || v.values.length !== 3) return entry;
            changed += 1;
            return [new Name(pos), new Vector(v.kind, [v.values[0]!, v.values[1]!, -v.values[2]!])];
        });
    }
    return changed;
}

// TP-73: THUGPRO's goal nodes (thugproGoals.goalNodes: the nodes its taken goal scripts name, and THUG2's defaults
// they take) that the converted level hasn't - THPS4's level lacks them: THUGPRO's node added, by reference (read from
// the user's THUGPRO install, in our node form - thugproNew.ourNode). Hall of Fame's TRG_G_PS_Pro: AddGoal_ProScore's
// trigger ped (THUG2's Goal_ProScore_genericParams default), which THUGPRO's Hof adds and THPS4's Hof hasn't - without
// it Goal Attack's Pro Score goal had no pro (round NETPEDS). Returns the names added.
export function addThugproGoalNodes(
    thugpro: thugproGoals.ThugproScripts,
    key: string,
    wanted: ReadonlySet<number>,
    converted: Struct[],
    names: Map<number, string>,
): string[] {
    const at = new Map<number, number>();
    converted.forEach((n, i) => {
        const v = n.get("Name");
        if (v instanceof Name && !at.has(v.value)) at.set(v.value, i);
    });
    const missing = [...wanted].filter((v) => !at.has(v));
    if (!missing.length) return [];
    const added: string[] = [];
    for (const [file, data] of thugpro.levelFiles(key) ?? []) {
        let array: qb.QbValue[];
        let arrayNames: Map<number, string>;
        try {
            [array, arrayNames] = nodeArray(data, file);
        } catch {
            continue; // (not a node array file)
        }
        for (const n of array) {
            const v = n instanceof Struct ? n.get("Name") : undefined;
            if (!(v instanceof Name) || !missing.includes(v.value) || at.has(v.value)) continue;
            for (const [k, t] of arrayNames) if (!names.has(k)) names.set(k, t);
            const made = thugproNew.ourNode(n as Struct, array, at, names);
            const text = qb.nameText(v.value, names);
            if (typeof made === "string") throw new FormatError(`${key}: TP-73 goal node ${text} ${made}`);
            at.set(v.value, converted.length);
            converted.push(made);
            added.push(text);
        }
    }
    return added;
}

// (round C4RULES) The links of the converted nodes (`converted`: Links as indices of the final array) to the waypoints
// peds_cars made again after them (`moving`, its Links already offset by converted.length): THPS4's node
// (`array`, by Name) links a node no longer in `converted` - left out there, made again in `moving` -, so the link goes to
// the copy. One waypoint line THPS4's cars and walkers shared was made again for the walker, and nodes.convertNodes then
// dropped every other node's link to it: Hoffman's cars TRG_Car01-08 (whose script waits before calling
// Car_Generic01, so peds_cars doesn't make them) and College's TRG_Car_Random_South01/03/04/05 (created later by the car
// generator) stood without a path. Returns how many links were added.
export function redirectMadeAgain(
    converted: readonly Struct[],
    moving: readonly Struct[],
    array: readonly qb.QbValue[],
): number {
    const nameOf = (n: qb.QbValue | undefined): number | null => {
        const v = n instanceof Struct ? n.get("Name") : undefined;
        return v instanceof Name ? v.value : null;
    };
    const there = new Set<number>();
    for (const n of converted) if (nameOf(n) !== null) there.add(nameOf(n)!);
    const copies = new Map<number, number>();
    moving.forEach((n, i) => {
        const v = nameOf(n);
        if (v !== null && !there.has(v) && !copies.has(v)) copies.set(v, converted.length + i);
    });
    const sources = new Map<number, Struct>();
    for (const n of array) if (nameOf(n) !== null && !sources.has(nameOf(n)!)) sources.set(nameOf(n)!, n as Struct);
    const linksKey = qb.checksum("Links");
    let added = 0;
    for (const node of converted) {
        const name = nameOf(node);
        const source = name === null ? undefined : sources.get(name);
        const links = source?.get("Links");
        if (!Array.isArray(links)) continue;
        const wanted = links.flatMap((i) => {
            const target = typeof i === "number" ? nameOf(array[i]) : null;
            const copy = target === null ? undefined : copies.get(target);
            return copy === undefined ? [] : [copy];
        });
        if (!wanted.length) continue;
        const at = node.entries.findIndex(([k]) => k !== null && k.value === linksKey);
        const have = at >= 0 && Array.isArray(node.entries[at]![1]) ? (node.entries[at]![1] as qb.QbValue[]) : [];
        const fresh = wanted.filter((w) => !have.includes(w));
        if (!fresh.length) continue;
        if (at >= 0) node.entries[at] = [node.entries[at]![0], [...have, ...fresh]];
        else node.entries.push([new Name(linksKey), fresh]);
        added += fresh.length;
    }
    return added;
}

// (rounds C4ANIMALS, C4RULES2) The animations a THPS4 node's object can play, for the ped animation commands kept by the
// career's rule (thps4_career.ts animRewrites) in free skate and the career alike: an animal's, its THPS4 set's
// (thps4_animals.ts); a person's, his reference's in THPS4's allanims (thps4_peds.ts nodeAnims); null for any other
// object, or for people when THPS4's own people aren't usable; undefined for a node with no skeleton (round GOALOUTRO:
// no SkeletonName / AnimName - College's stat-point ghosts, a model with no bones: THPS4 plays no animation on it, nor
// do we, so it doesn't decide a script's ped animation commands for the people that run the script too - animRewrites
// takes it as one that runs nothing; before, College's minigame ghost running the pros' shared scripts left out every
// Obj_PlayAnim / Obj_WaitAnimFinished of them for every pro of every level: the goal givers stood frozen). personAnim:
// whether an animation is one of THPS4's people's (kept for scripts whose runners aren't known - animRewrites), null
// without THPS4's people.
export interface NodeAnims {
    anims: (source: Struct) => ReadonlySet<number> | null | undefined;
    personAnim: ((anim: number) => boolean) | null;
}
export function nodeAnims(animals: Thps4Animals, peds: thps4Peds.Thps4Peds | null, level: string): NodeAnims {
    const people = peds !== null && peds.unusable === null ? peds : null;
    return {
        anims: (source) => {
            const animal = animals.animal(source);
            if (animal !== null) return animals.anims(animal);
            if (!boned(source)) return undefined;
            return people === null ? null : thps4Peds.nodeAnims(people, source, level);
        },
        personAnim:
            people === null
                ? null
                : (anim) => people.catalogueOf(false).has(anim) || people.catalogueOf(true).has(anim),
    };
}

// Whether THPS4's node has an animated model: a skeleton (SkeletonName) or an animation set (AnimName) - THPS4 binds
// both when it creates the object; a node with neither (a GameObject's plain model) has nothing to play an animation on.
export function boned(source: Struct): boolean {
    return source.get("SkeletonName") instanceof Name || source.get("AnimName") instanceof Name;
}

// The names the brought scripts name (THUG2 code): for the animations the level loads (animScripts' `more`).
export function levelAnimNames(
    scripts: ReadonlyMap<number, Uint8Array>,
    thug2: Pick<scriptPort.Thug2, "calledScripts"> | null = null,
): number[] {
    const out = new Set<number>();
    const bodies: scriptPort.AnimToken[][] = [];
    for (const code of scripts.values()) bodies.push([...scriptPort.plainTokens(code)].map(([t, p]) => ({ t, p })));
    // (round ANIMAUDIT: THUG2's scripts they call too - the shared ones it kept)
    for (const body of [...bodies, ...(thug2?.calledScripts(bodies, (n) => scripts.has(n)).values() ?? [])])
        for (const { t, p } of body) if (t === 0x16) out.add(scriptPort.u32(p));
    return [...out].sort((a, b) => a - b);
}

// The animation sets (load_level_anims' scripts, `sets`, in their order) a network game needs for the level's peds: those
// the peds a network game may make name (AnimName, Extra_Anims) - every ped is THPS4's own person, network games
// included (the user's decision, round NETPEDS). THUG2 loads none of a level's sets in a network game: load_level runs
// load_level_anims only `if ! InNetGame` (Levels.qb), because its levels have no peds there (skutils.qb
// do_load_unloadable `if inNetGame { load_peds = 0 }`; core nodes.absentInNetGames keeps CreatedAtStart peds out, as
// THUGPRO's levels do). But a ped a script makes is made in one - THUGPRO's goal pros (TP-73: its multiplayer goals make
// them in Goal Attack), and on THPS4's rig without its set it crashed on its first animation ("no animation Default in
// the set THPS4_human", 0x00482BA0 - Kona's TRG_G_PROLINE_Pro in a LAN Goal Attack, round THPS4INTRO: ped.qb's
// network branch names animload_thps6_human, but the animblender takes its set from the ped's skeletonName). THUG2's
// own level structure has the place for such sets: extranetanimsscript, which load_level runs only `if InNetGame`
// (after the particle textures, before the startup_script and ParseNodeArray). The skater's set THPS6_human is always
// loaded, so animload_THPS6_human isn't repeated. A ped THUG2's Create skips in a network game (AbsentInNetGames:
// node_command 0x005A4DA0 -> Skate::should_be_absent 0x00565BB0) needs nothing. markNetRigs then puts the peds whose
// sets these are on their own rig and model there (core ped_models.NET_OWN_RIG).
export function netAnimSets(levelNodes: readonly Struct[], sets: readonly string[]): string[] {
    const named = new Set<number>();
    for (const n of netGamePeds(levelNodes)) for (const a of pedSets(n)) named.add(a);
    return [...new Set(sets)].filter((a) => a !== pedRigs.MALE.anims && named.has(qb.checksum(a)));
}

// The peds a network game may make (Pedestrian nodes without CreatedAtStart / AbsentInNetGames) and the sets one names.
function netGamePeds(levelNodes: readonly Struct[]): Struct[] {
    return levelNodes.filter((n) => {
        const cls = n.get("Class");
        if (!(cls instanceof Name) || cls.value !== qb.checksum("Pedestrian")) return false;
        return !n.hasFlag("CreatedAtStart") && !n.hasFlag("AbsentInNetGames");
    });
}
function pedSets(ped: Struct): number[] {
    return ["AnimName", "Extra_Anims"].flatMap((k) => {
        const v = ped.get(k);
        return v instanceof Name ? [v.value] : [];
    });
}

// NET_OWN_RIG (core ped_models: ped.qb's network branch skipped - the ped's own skeleton, animations and profile model in
// a network game) on each ped a network game may make whose sets all are among `netSets` (netAnimSets: the level's
// extranetanimsscript loads them). A ped on the skater's rig (THUGPRO's TRG_G_PS_Pro by reference: THPS6_human) keeps
// THUG2's network branch, as in THUGPRO. Returns how many.
export function markNetRigs(
    levelNodes: readonly Struct[],
    netSets: readonly string[],
    names: Map<number, string>,
): number {
    const loaded = new Set(netSets.map((a) => qb.checksum(a)));
    const flag = qb.checksum(pedModels.NET_OWN_RIG);
    let marked = 0;
    for (const n of netGamePeds(levelNodes)) {
        const sets = pedSets(n);
        if (!sets.length || !sets.every((a) => loaded.has(a)) || n.hasFlag(pedModels.NET_OWN_RIG)) continue;
        n.entries.push([null, new Name(flag)]);
        marked++;
    }
    if (marked) names.set(flag, pedModels.NET_OWN_RIG);
    return marked;
}

// The profile's THUGPRO edits of a level (empty with --compat none).
// TP-76's setup state joins TP-24's flags (a node in both: both edits).
export function editsOf(base: string): thugproEdits.LevelEdits {
    const edits: thugproEdits.LevelEdits = {
        ...thugproEdits.levelEdits(COMPAT.edits, base),
        restartsOnly: COMPAT.restartsOnly,
    };
    const setup = COMPAT.setupState.get(base.toLowerCase());
    if (!setup) return edits;
    const flags: Record<string, thugproEdits.FlagEdit> = { ...edits.flags };
    for (const [node, e] of Object.entries(setup)) {
        const have = flags[node] ?? {};
        const add = [...(have.add ?? []), ...(e.add ?? [])];
        const remove = [...(have.remove ?? []), ...(e.remove ?? [])];
        flags[node] = { ...(add.length ? { add } : {}), ...(remove.length ? { remove } : {}) };
    }
    return { ...edits, flags };
}

const vector = (values: readonly number[]): Vector => new Vector("vector", [...values]);

// The drop-in every added (or made multiplayer) spawn runs: THPS4's practice run started the skater at
// TRG_SS_SkaterDropIn with MakeSkaterGoto DropIn (start_practice_run_skater); THUG2's skater has DropIn.
export const dropInName = (level: string): string => `${level}_net_dropin`;

// TP-21 (thug2-thugpro-compat/thugpro/thps4_levels.json net_nodes): the profile's crowns and multiplayer spawns added to the
// converted nodes (in place: their order is the order online - a crown is picked by its index), THPS4's restarts it
// names made multiplayer ones. Returns the NeverScript to add (the drop-in script) or "".
// Rounds C4ANIMALS, C4RULES2 - the ped animation commands of the level's scripts (thps4_scripts.ts AnimCommands) kept
// by the career's rule (thps4_career.ts animRewrites): where the objects running the script - its runners
// (scriptRunners: the made nodes' trigger scripts and what they hand on) - have the animations it names (`objects`:
// nodeAnims - THPS4's animals and THPS4's own people, every ped running his own script in every mode); run by objects
// not known, kept when what it names is THPS4's people's animations (the level loads the animations its brought
// scripts name: animScripts' `more`, levelAnimNames). Free skate left them all out (script_port LEFT_OUT) while its
// peds stood as THUG2's ped AI; running their own scripts, they would stand in their idle.
const NODE_ARRAY = qb.checksum("NodeArray");
export function levelAnimCommands(
    array: readonly qb.QbValue[],
    names: ReadonlyMap<number, string>,
    objects: NodeAnims,
    current: () => number | null,
    triggers: readonly (readonly [number, number])[],
    sources: readonly scriptPort.Source[],
    leftOut: Map<number, Set<string>>,
    target: () => number | null = () => null,
): Map<number, (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null> {
    const bodies = new Map<number, scriptPort.Tok[]>();
    const globals = new Map<number, qb.QbValue>();
    for (const s of sources) {
        for (const [k, v] of s.scripts) bodies.set(k, v);
        for (const [k, v] of s.globals) if (k !== NODE_ARRAY) globals.set(k, v);
    }
    const byName = new Map<number, Struct>();
    for (const n of array) {
        const v = n instanceof Struct ? n.get("Name") : undefined;
        if (v instanceof Name && !byName.has(v.value)) byName.set(v.value, n as Struct);
    }
    // (the node array's scripts are run by its nodes: the trigger scripts by their node, a waypoint's SpawnObjScript by
    // the objects walking a path through it - Zoo's penguins waddle by Zoo_Penguin_Waddle so; named in the array as a
    // global it read as run by objects not known)
    const runs = [...triggers, ...pathSpawns.pathRunners(array, names)];
    const runners = thps4Career.scriptRunners(bodies, globals, runs, new Map(), new Set(byName.keys()));
    const anims = (node: number): ReadonlySet<number> | null | undefined => {
        const source = byName.get(node);
        if (source === undefined) return undefined;
        return objects.anims(source);
    };
    const text = (n: number): string => names.get(n) ?? `#${n.toString(16).padStart(8, "0")}`;
    return thps4Career.animRewrites(current, runners, anims, text, leftOut, objects.personAnim, target);
}

export function addNetNodes(
    base: string,
    level: string,
    converted: Struct[],
    names: Map<number, string>,
    report: string[],
): string {
    const net = COMPAT.netNodes.get(base.toLowerCase());
    if (net === undefined) return "";
    const key = (text: string): Name => {
        const value = qb.checksum(text);
        if (!names.has(value)) names.set(value, text);
        return new Name(value);
    };
    const dropIn = key(dropInName(level));
    // (a legacy Position: THPS4's own nodes' form here, z negated from THUG2's Pos)
    const position = (p: readonly number[]): Vector => vector([p[0]!, p[1]!, -p[2]!]);
    for (const wanted of net.multiplayer) {
        const node = converted.find((n) => {
            const nm = n.get("Name");
            return nm instanceof Name && nm.value === qb.checksum(wanted) && nodes.classOf(n, names) === "restart";
        });
        if (node === undefined) throw new FormatError(`${base}: TP-21 names ${wanted}, not a restart of the level`);
        const types = node.get("restart_types");
        const listed = Array.isArray(types) ? [...types] : [];
        for (const t of ["Multiplayer", "Horse"]) {
            if (!listed.some((x) => x instanceof Name && x.value === qb.checksum(t))) listed.push(key(t));
        }
        node.entries = node.entries.filter(([k]) => !(k !== null && k.value === qb.checksum("restart_types")));
        node.entries.push([key("restart_types"), listed]);
        if (node.get("TriggerScript") === undefined) node.entries.push([key("TriggerScript"), dropIn]);
    }
    net.restarts.forEach((r, i) => {
        const n = String(i + 1).padStart(2, "0");
        converted.push(
            new Struct([
                [key("Position"), position(r.pos)],
                [key("Angles"), vector(r.angles)],
                [key("Name"), key(`TRG_Net_Restart${n}`)],
                [key("Class"), key("Restart")],
                [key("Type"), key("Multiplayer")],
                [null, key("CreatedAtStart")],
                [key("RestartName"), `Multi: Restart ${n}`],
                [key("restart_types"), [key("Multiplayer"), key("Horse")]],
                [key("TriggerScript"), dropIn],
            ]),
        );
    });
    // (a crown is King of the Hill's, in network games: free skate gets the restarts only)
    const crowns = COMPAT.restartsOnly ? [] : net.crowns;
    crowns.forEach((c, i) => {
        converted.push(
            new Struct([
                [key("Position"), position(c.pos)],
                [key("Angles"), vector(c.angles)],
                [key("Name"), key(`TRG_KOTH${String(i + 1).padStart(2, "0")}`)],
                [key("Class"), key("GenericNode")],
                [key("Type"), key("Crown")],
                [null, key("CreatedAtStart")],
            ]),
        );
    });
    report.push(
        `  ${base}: TP-21 - ${net.multiplayer.length} restart(s) made multiplayer, ${net.restarts.length} spawn(s) and ` +
            `${crowns.length} crown(s) added`,
    );
    return `script ${dropInName(level)} {\n    MakeSkaterGoto DropIn \n}\n`;
}

setCompat("thugpro"); // (the default, also for the tools that import this one: thugpro_compare, migrate_layouts)
setPortChanges(true);

// The level's THUG2 name - its folder, files, node array: THPS4's (lower case), or thps4_<lvl> where that is THUG2's
// own or (legacy) as this converter named every level before.
export function levelName(base: string, legacy = false): string {
    const low = base.toLowerCase();
    return legacy || THUG2_NAMES.has(low) ? `thps4_${low}` : low;
}

// The name of its load script and level structure (Load_<name>, Level_<name>): the level's, or the profile's.
export function loadName(base: string, legacy = false): string {
    return (legacy ? undefined : COMPAT.loadNames.get(base.toLowerCase())) ?? levelName(base, legacy);
}

// A sky's THUG2 name: prefixed as its level's is.
export function skyName(sky: string, base: string, legacy = false): string {
    return levelName(base, legacy).startsWith("thps4_") ? `thps4_${sky.toLowerCase()}` : sky.toLowerCase();
}

// The folder's files as Python's glob(join(folder, "*")) lists them: the directory's order, no dot files.
function globAll(folder: string): string[] {
    if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) return [];
    return fs
        .readdirSync(folder)
        .filter((name) => !name.startsWith("."))
        .map((name) => path.join(folder, name));
}

// glob(join(folder, "*<suffix>")) on Windows: case-insensitive.
function globSuffix(folder: string, suffix: string): string[] {
    return globAll(folder).filter((p) => path.win32.basename(p).toLowerCase().endsWith(suffix.toLowerCase()));
}

export type LevelFiles = Partial<Record<"scn" | "col" | "tex" | "qb", string>>;

export function levelFiles(folder: string, base: string): LevelFiles {
    // <base>scn.dat / col.dat / tex.dat / .qb, any case.
    const found: LevelFiles = {};
    for (const file of globAll(folder)) {
        const name = path.win32.basename(file).toLowerCase();
        for (const [kind, suffix] of [
            ["scn", "scn.dat"],
            ["col", "col.dat"],
            ["tex", "tex.dat"],
            ["qb", ".qb"],
        ] as const) {
            if (name === (base + suffix).toLowerCase()) found[kind] = file;
        }
    }
    return found;
}

export function findFolder(levelsDir: string, name: string): string | null {
    for (const entry of fs.readdirSync(levelsDir)) {
        if (entry.toLowerCase() === name.toLowerCase()) return path.join(levelsDir, entry);
    }
    return null;
}

// The names no career rename may take (thps4_career.ts renames' `taken`): the globals THPS4's people make for EVERY
// level of THPS4 (thps4_peds ownNames of each level's node array), not only the converted level's. The people's
// profiles all go into one file loaded at start (peds.json -> the overlay's profile_ped), and a career's .qb is loaded
// with its level only: a career script of a profile's checksum (the checksum ignores case) replaced the profile while
// its level was loaded and took it away when unloaded. Alcatraz's career made pro_anims.qb's Ped_Ollie
// thps4_Ped_Ollie - THPS4_ped_ollie, the profile of College's and Hall of Fame's ollie peds (not Alcatraz's): College
// loaded after Alcatraz crashed creating them (round C4PEDCRASH). Every level of LEVELS, whatever the run converts: a
// partial convert keeps the other levels' people in the shared file.
export function allPeopleNames(peds: Pick<thps4Peds.Thps4Peds, "ownNames">, levelsDir: string): Set<number> {
    const out = new Set<number>();
    for (const level of LEVELS) {
        const folder = findFolder(levelsDir, level);
        const qbPath = folder === null ? undefined : levelFiles(folder, level).qb;
        if (qbPath === undefined) continue;
        const array = new qb.QbFile(fs.readFileSync(qbPath), qbPath).get("NodeArray");
        if (!Array.isArray(array)) continue;
        for (const name of peds.ownNames(array)) out.add(name);
    }
    return out;
}

// THPS4's Levels.qb.
export function levelsQb(thps4Dir: string): qb.QbFile {
    return new qb.QbFile(
        fs.readFileSync(installPath(resolveInstall(thps4Dir, "thps4"), "data", "scripts", "Levels.qb")),
        "Levels.qb",
    );
}

export function levelStructs(thps4Dir: string, q: qb.QbFile = levelsQb(thps4Dir)): Map<string, Struct> {
    // THPS4's Levels.qb: its level structures by their level= name.
    const found = new Map<string, Struct>();
    for (const [, value] of q.globals) {
        if (value instanceof Struct) {
            const level = value.get("level");
            if (typeof level === "string") found.set(level.toLowerCase(), value);
        }
    }
    return found;
}

// Invisible walls opened (port changes, rule open_walls - PC-THPS4-1, PC-THPS4-2): target.collision, a collision object, and
// target.faces - "<axis>-min" / "<axis>-max" (the object's faces lying in its box's plane on that side are left out) or
// "invisible" (its invisible faces: THPS4's face flag 0x1000). THPS4's skate shop was a menu: InvisColl01 boxes in the
// skate park outside the shop (sides, roof, both ends) - its z-min face is the shop's side, across the door too; the
// door itself is also closed by Object10's (the shop's) two invisible faces, x 699-777 at z -1074 (the Occlusion plane
// at z -1082 has the doorway's hole there). The user, 2026-10-19: the door open; InvisColl01's z-max face (the fence's
// gap at the end of the halfpipe) kept.
export const FACE_INVISIBLE = 0x1000;
const AXES: Readonly<Record<string, number>> = { x: 0, y: 1, z: 2 };

// Nodes the playable level has at the start although THPS4's node array doesn't create them: its game scripts did
// when play started (port changes, rule created_in_play - PC-THPS4-3: target.node, set.CreatedAtStart). The skate shop: the
// menu kills SSO_Fence05 (create_ss_menu) and the practice run creates it again (start_practice_run_skater) - the
// fence piece at the end of the halfpipe (the user, 2026-10-19: a gap there).
// The level starts in that state whole (round ZFSHOP): the THPS4 script that creates the node in play
// (`gameScripts`: THPS4's own script files) - every node it creates is created at the start, every node it kills
// isn't. THPS4's practice run made SSO_Fence05 and killed SSO_Fence02 - the menu's piece of the same fence, in the
// same place (the menu shows Fence02 and kills Fence05): with Fence05 alone made at the start, the playable shop drew
// both, z-fighting, a state THPS4 never shows.
const reEscape = (text: string): string => text.replace(/[^A-Za-z0-9_]/g, "\\$&");
const NAME_KEY = qb.checksum("name");
const CREATE = qb.checksum("Create");
const KILL = qb.checksum("Kill");

// The nodes (checksums) THPS4's scripts that create `node` by name (`Create name=<node>`) create and kill by name -
// its play state (createdInPlay).
export function playState(
    gameScripts: readonly { data: Uint8Array; label: string }[],
    node: string,
): { create: Set<number>; kill: Set<number> } {
    const create = new Set<number>();
    const kill = new Set<number>();
    const wanted = qb.checksum(node);
    for (const f of gameScripts) {
        let q: qb.QbFile;
        try {
            q = new qb.QbFile(f.data, f.label);
        } catch {
            continue;
        }
        const named = (line: qb.Statement): [number, number] | null => {
            const verb = line[0]?.[0] === 0x16 && line[0][1].length === 4 ? line[0][1].readUInt32LE(0) : -1;
            if (verb !== CREATE && verb !== KILL) return null;
            for (let k = 2; k < line.length; k++) {
                const [t, payload] = line[k]!;
                const key = line[k - 2]!;
                if (t === 0x16 && line[k - 1]![0] === 0x07 && key[0] === 0x16 && key[1].readUInt32LE(0) === NAME_KEY)
                    return [verb, payload.readUInt32LE(0)];
            }
            return null;
        };
        for (const lines of q.scripts.values()) {
            const statements = lines.map(named).filter((x) => x !== null);
            if (!statements.some(([verb, c]) => verb === CREATE && c === wanted)) continue;
            for (const [verb, c] of statements) (verb === CREATE ? create : kill).add(c);
        }
    }
    return { create, kill };
}

export function createdInPlay(
    textIn: string,
    base: string,
    report: string[],
    gameScripts: readonly { data: Uint8Array; label: string }[] = [],
): string {
    let text = textIn;
    const nodeOf = (name: string) => search(new RegExp(`\\{[^{}]*\\bName=${reEscape(name)}\\b[^{}]*\\}`), text);
    for (const change of portChanges("created_in_play", base)) {
        const name = String((change.target as { node: string }).node);
        // (a "set" on a node the level hasn't is an error, never an add)
        if (!nodeOf(name)) throw new FormatError(`${base}: ${change.id} sets ${name}, which the node array hasn't`);
        const state = playState(gameScripts, name);
        state.create.add(qb.checksum(name));
        // (the level's node names, by checksum: the scripts name them by checksum)
        const names = new Map<number, string>();
        for (const m of text.matchAll(/\bName=([A-Za-z0-9_]+)/g)) names.set(qb.checksum(m[1]!), m[1]!);
        const nodesIn = (set: Set<number>) =>
            [...set]
                .map((c) => names.get(c))
                .filter((x) => x !== undefined)
                .sort();
        for (const made of nodesIn(state.create)) {
            const node = nodeOf(made);
            if (!node || search(/\bCreatedAtStart\b/, node.group(0)!)) continue;
            const fixed = sub(
                new RegExp(`\\bName=${reEscape(made)}\\b`),
                () => `Name=${made} CreatedAtStart`,
                node.group(0)!,
                1,
            );
            text = text.slice(0, node.start()) + fixed + text.slice(node.end());
            report.push(`  ${base}: ${made} created at the start (THPS4's practice run created it)`);
        }
        for (const killed of nodesIn(state.kill)) {
            const node = nodeOf(killed);
            if (!node || !search(/\bCreatedAtStart\b/, node.group(0)!)) continue;
            const fixed = sub(/\s*\bCreatedAtStart\b(?!\s*=)/, () => "", node.group(0)!, 1);
            text = text.slice(0, node.start()) + fixed + text.slice(node.end());
            report.push(`  ${base}: ${killed} not created at the start (THPS4's practice run killed it)`);
        }
    }
    return text;
}

export function openWalls(col4: thps4.ColFile, base: string, report: string[]): void {
    if (COMPAT.doorWalls && base.toLowerCase() === "skateshop") {
        // (TP-29, off by default: THUGPRO keeps THPS4's invisible door walls - against the user's request above)
        report.push(`  ${base}: TP-29 - the door walls kept closed (THUGPRO's)`);
        return;
    }
    for (const change of portChanges("open_walls", base)) {
        const { collision: name, faces } = change.target as { collision: string; faces: string };
        const wanted = qb.checksum(name);
        const side = /^([xyz])-(min|max)$/.exec(faces);
        if (faces !== "invisible" && !side) throw new FormatError(`${change.id}: faces ${faces}: not handled`);
        let found = false;
        for (const o of col4.objects) {
            if (o.checksum !== wanted || !o.verts.length) continue;
            let kept: typeof o.faces;
            if (side === null) {
                kept = o.faces.filter((f) => !(f[0] & FACE_INVISIBLE));
            } else {
                const axis = AXES[side[1]!]!;
                const values = o.verts.map((v) => v[axis]!);
                let plane = values[0]!;
                for (const v of values) if (side[2] === "max" ? v > plane : v < plane) plane = v;
                kept = o.faces.filter(
                    (f) => ![f[2], f[3], f[4]].every((i) => Math.abs(o.verts[i]![axis]! - plane) < 0.01),
                );
            }
            report.push(`  ${base}: ${o.faces.length - kept.length} face(s) of ${name} left out (an opening)`);
            if (kept.length === o.faces.length) report.push(`  ${base}: ${change.id} - no face of ${name} to remove`);
            o.faces = kept;
            found = true;
        }
        if (!found) report.push(`  ${base}: ${change.id} - no collision object ${name} to remove faces of`);
    }
}

export type Geometry = [thps4.Scene, tex.TexFile, thps4.ColFile];

function requireFiles(
    files: LevelFiles,
    folder: string,
    base: string,
): Required<Pick<LevelFiles, "scn" | "col" | "tex">> {
    for (const kind of ["scn", "col", "tex"] as const) {
        if (files[kind] === undefined) throw new FormatError(`${folder}: no ${kind} file for ${base}`);
    }
    return files as Required<Pick<LevelFiles, "scn" | "col" | "tex">>;
}

export function readGeometry(folder: string, base: string): Geometry {
    // The level's THPS4 scene, its texture dictionary (THUG2's format) and its THPS4 collision.
    const files = requireFiles(levelFiles(folder, base), folder, base);
    return [
        thps4.readScene(fs.readFileSync(files.scn), files.scn),
        tex.readTex(fs.readFileSync(files.tex), files.tex),
        thps4.readCol(fs.readFileSync(files.col), files.col),
    ];
}

export function convertGeometry(
    folder: string,
    base: string,
    outDir: string,
    outName: string,
    report: string[],
    keepTriggers: (checksum: number) => boolean = () => false,
    read: Geometry | null = null,
): LevelFiles {
    // read: readGeometry's [scene, textures, collision], changed (the vehicles' models added), or null.
    const files = levelFiles(folder, base);
    requireFiles(files, folder, base);
    const warnings: string[] = [];
    const [scene4, textures, col4] = read ?? readGeometry(folder, base);
    // THPS4's vertex colours are 255 = full (rgb; alpha 128 = full), levels and skies alike: halved for THUG2.
    const scene = geometry.convertScene(scene4, warnings, scene4.materials.map(thps4.toThug2Material), true);
    const [converted, unswizzled] = tex.toThug2Textures(textures);
    let col = geometry.convertCol(col4, keepTriggers, warnings, collisionFlags, collisionFormat(base));
    // (TP-37 / TP-38 / TP-39: THUGPRO's per-face edits of this level's collision, hand_edits.ts)
    const colEdits = handEdits.levelColEdits(COLLISION.edits, outName);
    if (colEdits !== undefined) {
        const [edited, lines] = handEdits.applyColEdits(col, colEdits, outName);
        col = edited;
        report.push(...lines);
    }
    // (THPS4's materials have no z bias: the layers on other surfaces get one, or they shimmer - level_port/overlay_bias.ts)
    const biased = overlayBias.biasOverlays(scene);
    if (biased) report.push(`  ${biased} layer materials given a z bias over the surfaces under them`);
    common.writeLevel(outDir, outName, scene, textures, col);
    common.reportLevel(report, outName, scene, textures, col, warnings, converted);
    if (unswizzled) report.push(`  ${unswizzled} 32-bit textures unswizzled (tex.toThug2Textures)`);
    return files;
}

interface Args {
    command: string;
    levels: string[];
    thug2: string;
    thps4: string;
    out: string | undefined;
    ns: string;
    audit: string; // (a file the prefix audit's table is written to - round C4GOALS2)
    noScripts: boolean;
    noCareer: boolean;
    thugpro: string; // THUGPRO's install (thugpro_new's files are read from it)
    thugproBanners: boolean;
    legacyNames: boolean;
    extra: string[];
    // (port decision D-144: the career plays the levels as THPS4 had them - careerSource.careerFromSource; the
    // converter's arguments for the second conversion, and whether to make it)
    argv: readonly string[];
    compat: string; // (the profile's name)
    careerSource: boolean;
    // (--one-view: the profile's conversion alone, no network variants - what core level_port/mode_layers.ts compares)
    oneView: boolean;
}

const sceneSectors = (scene4: thps4.Scene): Set<number> =>
    new Set(scene4.sectors.filter((s) => s.bone === -1 && !(s.flags & thps4.SEC_WEIGHTS)).map((s) => s.checksum));

// The scripts a NeverScript text defines.
const scriptNamesNs = (text: string): string[] => [...text.matchAll(/^script (\S+)/gm)].map((m) => m[1]!);

// THUGPRO's files read this run (thugpro_new.loadFiles' cache).
const NEW_FILES = new Map<string, Buffer | string>();

export function cmdConvert(args: Args): void {
    const levelsDir = installPath(resolveInstall(args.thps4, "thps4"), "data", "levels");
    const out = args.out || path.join(args.thug2, STAGING);
    thps4Sounds.brought.reset(new Set()); // (round T3GLASS: the sounds this convert's scripts load)
    args.ns = requireNs(args.ns); // (--ns, NEVERSCRIPT, ... or `npx thug2-neverscript fetch` - lib/neverscript.ts)
    const levelsFile = levelsQb(args.thps4);
    const structs = levelStructs(args.thps4, levelsFile);
    const thug2 = new pedsCars.Thug2Assets(args.thug2);
    const port = args.noScripts ? null : new thps4Scripts.Port(args.thps4, args.thug2);
    // (round GLOBALSFX2: the sounds THUG2 loads at start-up - a sound of THPS4's with such a name is loaded under its own)
    if (port !== null)
        thps4Sounds.brought.reset(soundClash.startupNames((n) => port.thug2.scriptBody(n), thps4Sounds.THUG2_ENTRY));
    // (round NODROP: every script THPS4 defines, in any of its files - a script it defines nowhere is no drop)
    if (port !== null) scriptPort.knowGameScriptsIn(installPath(resolveInstall(args.thps4, "thps4"), "data"), "thps4");
    // THPS4's own people (thps4_peds.ts: its ped and pro models, skeleton and animations), where THPS4's skeleton is
    // THUG2's Ped_F; the peds whose models don't convert, and all without it, keep THUG2's (peds_cars / profile())
    const peds = port === null ? null : new thps4Peds.Thps4Peds(args.thps4, { thug2: args.thug2 });
    // (round C4ANIMALS: THPS4's animals - its peds on skeletons of their own - as themselves: thps4_animals.ts)
    const animals = new Thps4Animals(args.thps4);
    const report0 = peds?.unusable ? [`THPS4's own people left out: ${peds.unusable}`] : [];
    // (the careers' renames keep off every level's people's names - allPeopleNames; round C4PEDCRASH)
    const peopleNames =
        peds !== null && peds.unusable === null && !args.noCareer ? allPeopleNames(peds, levelsDir) : undefined;
    // (TP-73: THUGPRO's goal scripts - read from its install; none there: ours)
    const tpScripts = port !== null && COMPAT.goals.enabled ? thugproGoals.openThugpro(args.thugpro) : null;
    // TP-76: THUGPRO's kill zones, read from its install (none there: ours as they are)
    // (the THUG2 sounds a kill's DeathSound may name - nodes.thug2Sound; round TPRULES)
    nodes.useThug2Sounds(args.thug2);
    // (round GLOBALSFX3: as per the original, a kill plays THPS4's own sound where THPS4 ships the file; THUG2's only
    // for a name THPS4 has no file for)
    const loadable =
        port === null ? new Map<number, thps4Sounds.PermSound>() : thps4Sounds.loadableSounds(port.sources);
    nodes.useSourceSounds(port === null ? null : thps4Sounds.shippedNames(args.thps4, loadable));
    thugproKills.useNs(args.ns); // (TP-76's carried scripts are decompiled with the converter's ns)
    thugproKills.useThug2(port?.thug2 ?? null); // (the scripts THUGPRO's kill-free trigger scripts call that THUG2 has)
    thugproKills.useInstall(COMPAT.killZones ? (tpScripts ?? thugproGoals.openThugpro(args.thugpro)) : null);
    const wanted = args.levels.length ? args.levels : LEVELS;
    // (round STARTNAMES) the names the overlay's start-up Levels.qb defines for THPS4's levels - each one's entry in
    // the level list, Load_<load> / Level_<load> (core Thug2.startUpLevel): a level never brings THPS4's own
    // definition of one
    for (const base of LEVELS)
        port?.thug2.startUpLevel({ level: levelName(base, args.legacyNames), load: loadName(base, args.legacyNames) });
    staging.prepareStaging(out, !args.levels.length);
    fs.mkdirSync(out, { recursive: true });
    const manifest: { levels: Record<string, unknown>[] } = { levels: [] };
    let report: string[] = report0;
    const skiesDone = new Set<string>();
    const modelsWritten = new Set<string>(); // (THPS4's vehicle models written to <out>\models, lower case)
    let careerFiles: ReturnType<typeof thps4Career.goalScriptFiles> | null = null; // (THPS4's scripts, read once)
    // (the game's script files' scripts that run in each level, by its folder's name in lower case - read once)
    let runsIn: Map<string, common.ScriptFile[]> | null = null;
    const careerLevels: thps4Career.ConvertedCareerLevel[] = [];
    const careerStreams = new Set<number>(); // (the streams the careers' scripts play on objects: the stream pack)
    // (round C4GOALS: the goals' voice-overs - the name THUG2 asks for -> THPS4's stream: thps4_voice.ts)
    const voiceStreams = new Map<number, number>();
    let thps4Streams: Set<number> | null = null;
    wanted.forEach((folderName) => {
        const folder = findFolder(levelsDir, folderName);
        if (!folder) {
            report.push(`${folderName}: not found in ${levelsDir}`);
            return;
        }
        const base = folderName;
        setDropScope(`thps4/${base.toLowerCase()}`); // (round NODROP: the drop audit's level)
        const struct = structs.get(base.toLowerCase());
        const name = levelName(base, args.legacyNames);
        const load = loadName(base, args.legacyNames);

        // The node array (first: the collision keeps the trigger faces of the kill zones it keeps).
        const files = levelFiles(folder, base);
        if (files.qb === undefined) throw new TypeError(`${folder}: no ${base}.qb`);
        const q = new qb.QbFile(fs.readFileSync(files.qb), files.qb);
        const array = q.get("NodeArray");
        if (!Array.isArray(array)) throw new FormatError(`${files.qb}: no NodeArray`);
        let levelScripts: qb.QbFile | null = null;
        for (const p of globSuffix(folder, "_scripts.qb")) levelScripts = new qb.QbFile(fs.readFileSync(p), p);
        let kills = nodes.killScripts(q, levelScripts);
        const names = new Map(q.names);
        if (levelScripts) for (const [k, v] of levelScripts.names) if (!names.has(k)) names.set(k, v);
        // (the animations each node's object can play - free skate's and the career's ped animation commands)
        const objectAnims = nodeAnims(animals, peds, base);
        // The peds and cars (THUG2's own ped AI and cars, thug2-level-converter-core/level_port/peds_cars.ts), after the converted nodes.
        let moving: Struct[] = [];
        let movingScripts = new Map<string, string>();
        if (pedsCarsWanted(base)) {
            // (No ped: THPS4's animals walk their paths by their own trigger scripts (thps4_animals.ts, round
            // C4ANIMALS), every other ped runs his own script (round C4RULES2: his walk and his vert runs too -
            // thps4_scripts.ts Nodes), and one handed to THPS4's generic ped runs THPS4's generic ped's scripts (round
            // T4PEDS: thps4_ped_scripts.ts - THUG2's ped AI stood in for it, standing or walking THPS4's path:
            // thps4_walkers.ts). peds_cars made THUG2 walkers of the peds whose script follows a path - the skate
            // shop's passers-by, College's intro photographer - and THUG2 skaters / standing skateboarders of the skate
            // shop's pros, whose THPS4 script (sK4_PedSkaterAI.qb Skateshop_PedProTest) and path spawn scripts then
            // never ran. Its cars stay.)
            const people = array.map((n) =>
                n instanceof Struct && nodes.classOf(n, names) === "pedestrian" ? new Struct([]) : n,
            );
            let movingStats: pedsCars.PedsCarsStats;
            [moving, movingScripts, movingStats] = pedsCars.convert(
                people,
                names,
                [q, ...(levelScripts ? [levelScripts] : [])],
                (n) => thug2.profileExists(n),
                (m) => thug2.modelExists(m),
            );
            report.push(`  peds and cars: ${moving.length} nodes, ${valueText(movingStats)}`);
        }
        const geometryRead = readGeometry(folder, base);
        const [scene4, , col4] = geometryRead;
        const edits = editsOf(base);
        openWalls(col4, base, report);
        // (round ZOOWALLS: a collision-only LevelObject's collision is in the node's space - it goes where the node is)
        for (const p of localCollision.placeLocalCollision(
            col4.objects,
            array.filter((v): v is Struct => v instanceof Struct),
            new Set(scene4.sectors.map((sector) => sector.checksum)),
            names,
        )) {
            report.push(
                `  ${base}: ${p.name}'s collision (${p.faces} faces) moved to its node ${p.at.map((x) => x.toFixed(0)).join(", ")}`,
            );
        }
        thugproEdits.removeDuplicateFaces(col4, edits, base, report); // (TP-28)
        let brought = new Map<number, Buffer>();
        let extraText = "";
        let hasSetup = false;
        let hasGoals = false;
        let goals: thugproGoals.GoalScripts | null = null;
        let stats: Map<string, number> | null = null;
        let converted: Struct[];
        let levelSources: scriptPort.Source[] = [];
        let tpGoalNodes: Set<number> | null = null;
        // (rounds TETRIS, THPS4GOALS3: the free-skate translation's script contexts and the scripts it left a statement
        // out of, for the career's copies of them: thps4_career.ts droppedLevelScripts)
        let freeSkateContexts: ReadonlyMap<number, ReadonlySet<scriptPort.Context>> = new Map();
        // (round TRIGGERONLY: the scripts free skate brought only for the TriggerScripts list - core keptOnly: nothing
        // runs them, the career's world reads the level as if they weren't there and brings its own copy where it runs one)
        let freeSkateKeptOnly: ReadonlySet<number> = new Set();
        let freeSkateDropped: ReadonlySet<number> = new Set();
        // (the Vehicles whose THPS4 model THUG2 can have: the level's and its career's - vehicle_models.ts)
        let vehiclePlan = new Map<number, string>();
        let vehicleModels = new Map<number, thps4Scripts.VehicleModel>();
        // (round FLOATGOAL: the scripts THPS4's models hand the skater - vehicle_models.ts modelScripts - by Vehicle node,
        // and what the level's translation brought of them, by model, for writeModel)
        let modelScripts = new Map<number, vehicleModels_.ModelScripts>();
        const broughtModelScripts = new Map<string, Map<number, Buffer>>();
        const modelScriptsOf = (file: string): { bodies: Map<number, Buffer>; names: Map<number, string> } | null => {
            const bodies = broughtModelScripts.get(file.toLowerCase());
            return bodies === undefined ? null : { bodies, names: modelScriptNames };
        };
        const modelScriptNames = new Map<number, string>();
        // (THPS4's cameras of the level, read before its scripts are: round WINCAM - their script keys start scripts
        // nothing else names, the level's translation brings them)
        const levelCameras = port !== null ? thps4Cameras.levelCameras(q, folder) : [];
        if (port !== null) {
            // The level's scripts, game objects, waypoints, peds and vehicles (thps4_scripts.ts); the vehicles moved
            // by its scripts THUG2 Vehicles of their THPS4 models (vehicle_models.ts, written below for the kept ones).
            const plan = port.vehicles.plan(array, names, thps4Scripts.movingNames(moving));
            vehiclePlan = plan;
            // (round C4SCHCRASH: peds_cars' cars on THPS4's own models too - VehicleModels.useOwnModels)
            const cars = port.vehicles.useOwnModels(moving, array, names);
            if (cars.size) report.push(`  cars on THPS4's models: ${cars.size}`);
            modelScripts = vehicleModels_.scriptsOfPlan(port.vehicles, [...plan, ...cars], fixGlyphs);
            vehicleModels = new Map(
                [...plan].map(([node, file]) => [
                    node,
                    { model: vehicleModels_.thug2ModelName(file), boned: port.vehicles.model(file)!.boned },
                ]),
            );
            levelSources = [files.qb, ...globSuffix(folder, "_scripts.qb")].map(
                (p) => new scriptPort.Source(fixGlyphs(fs.readFileSync(p)), "level"),
            );
            const collides = new Set(col4.objects.filter((o) => o.faces.length).map((o) => o.checksum));
            const leftOut = portChanges("left_out_commands", base).flatMap(
                (c) => (c.target as { script_commands: string[] }).script_commands,
            );
            // (TP-73: the nodes THUGPRO's goal scripts name - the THPS4 nodes kept for them, THUGPRO's added below)
            tpGoalNodes = tpScripts !== null ? thugproGoals.goalNodes(tpScripts, load, port.thug2) : null;
            const result = thps4Scripts.convert(
                port,
                array,
                names,
                levelSources,
                kills,
                sceneSectors(scene4),
                moving,
                struct,
                name,
                vehicleModels,
                collides,
                {
                    leftOut, // (PC-THPS4-8)
                    neverCreated: portChange("never_created", base), // (PC-THPS4-6)
                    emptyRestartScripts: portChange("empty_restart_scripts", base), // (PC-THPS4-9)
                    // (TP-73: the pick-ups THUGPRO's goal scripts name)
                    ...(tpGoalNodes !== null ? { goalObjects: tpGoalNodes } : {}),
                    collisionBoxes: collisionBoxes(col4.objects), // (round THPS4DRIFT: thps4_bouncy.ts)
                    killKey: load, // (TP-76)
                    modelScripts, // (round FLOATGOAL)
                    taken: peopleNames, // (round T4PEDS: THPS4's generic ped's renames - Port.pedScripts)
                    // (round WINCAM: the scripts the level's cameras' script keys start - thps4_cameras.ts scriptKeys)
                    engineRoots: thps4Cameras.cameraScripts(levelCameras),
                    writtenElsewhere: new Set([...movingScripts.keys()].map((s) => qb.checksum(s))), // (round TRIGGERONLY)
                    animals, // (round C4ANIMALS)
                    // (rounds C4ANIMALS, C4RULES2: the animals' and the peds' animation commands, by the career's rule -
                    // thps4_career.ts animRewrites; the peds run their own scripts in free skate too)
                    animCommands: (current, triggers, sources, leftOut, target) =>
                        levelAnimCommands(array, names, objectAnims, current, triggers, sources, leftOut, target),
                },
            );
            ({ converted, kills, scripts: brought, text: extraText, hasSetup } = result);
            // (round TRIGGERONLY: who runs the scripts - not the TriggerScripts list's scripts nothing runs, core runContexts)
            freeSkateContexts = result.translator.runContexts();
            freeSkateKeptOnly = new Set(result.translator.keptOnly);
            // (round FREEANIMS2: not the skater states free skate brought - skaterStates, D-108 / D-118: the career's
            // skater layer holds THPS4's by their own names)
            const skaterStates = result.translator.skaterStates;
            freeSkateDropped = new Set([...result.translator.droppedIn].filter((s) => !skaterStates.has(s)));
            // (round FLOATGOAL: the models' scripts go into the models' files)
            for (const [k, v] of vehicleModels_.takeModelScripts(brought, modelScripts.values()))
                broughtModelScripts.set(k, v);
            for (const s of [...port.sources, ...levelSources])
                for (const [k, v] of s.names) modelScriptNames.set(k, v);
            for (const [k, v] of names) modelScriptNames.set(k, v);
            report.push(`  ${result.report}`);
            // (round FSMENUS, D-189: no pause list of the level's own in free skate - THUG2's pause menu; round FSPAUSE's
            // list is no longer made)
            // (the kept Vehicles' models in THUG2's files: <staging>\models\thps4\..., each once - the goals' trams,
            // cars and cranes the conversion left out bring none)
            const kept = new Set(
                converted
                    .map((n) => n.get("Name"))
                    .filter((v) => v instanceof Name)
                    .map((v) => v.value),
            );
            const files4 = [
                ...new Set(
                    [...[...plan].filter(([node]) => kept.has(node)), ...cars].map(([, file]) => file.toLowerCase()),
                ),
            ];
            for (const file of files4.sort()) {
                if (modelsWritten.has(file)) continue;
                modelsWritten.add(file);
                report.push(
                    `  vehicle model ${vehicleModels_.writeModel(
                        port.vehicles.model(file)!,
                        file,
                        out,
                        args.ns,
                        {
                            faceFlags: collisionFlags,
                            colFormat: collisionFormat(base),
                        },
                        modelScriptsOf(file),
                    )}`,
                );
            }
            // (round CAREERSHOP: the objects' own THPS4 models - thps4_scripts.ts ownModel - each once)
            for (const file of result.models) {
                if (modelsWritten.has(file.toLowerCase())) continue;
                modelsWritten.add(file.toLowerCase());
                report.push(
                    `  object model ${vehicleModels_.writeModel(
                        port.vehicles.model(file)!,
                        file,
                        out,
                        args.ns,
                        { faceFlags: collisionFlags, colFormat: collisionFormat(base) },
                        modelScriptsOf(file),
                    )}`,
                );
            }
            const goalOnly = [...plan.keys()].filter((v) => !kept.has(v));
            if (goalOnly.length) report.push(`  ${goalOnly.length} Vehicle(s) with a model left out with their nodes`);
        } else {
            [converted, stats] = nodes.convertNodes(array, names, kills);
            kills = nodes.addKillRestarts(converted, kills, names);
            kills = thugproKills.killZones(load, kills, converted, names, report); // (TP-76)
        }
        const triggers = nodes.killTriggerNames(converted, kills);
        if (port !== null) {
            // (THUG2's script pools are fixed - 9500 vectors for every script's: College's node array with the
            // objects, waypoints and peds didn't fit and came out null, a crash loading. The rails' and sectors'
            // zero Angles - most of them - aren't needed.)
            if (portChange("zero_angles", base)) thps4Scripts.dropZeroAngles(converted, names); // (PC-THPS4-5)
            // (the sectors whose trigger script runs keep their trigger faces)
            for (const n of converted) {
                const nodeName = n.get("Name");
                if (
                    n.get("TriggerScript") instanceof Name &&
                    nodeName instanceof Name &&
                    nodes.classOf(n, names) === "levelgeometry"
                ) {
                    triggers.add(nodeName.value);
                }
            }
        }
        // (TP-22 ... TP-27: THUGPRO's hand edits - thugpro_edits.ts; added nodes before the peds and cars too)
        // (what an edit changes is judged by the level's collision and scripts - round BATCH10, compat's edit_effects)
        const solid = new Set(col4.objects.filter((o) => o.faces.length).map((o) => o.checksum));
        const visual = scriptEffects.nonPhysicalScripts([q, ...(levelScripts ? [levelScripts] : [])]);
        thugproEdits.applyEdits(
            base,
            edits,
            converted,
            names,
            {
                text: [extraText, pedsCars.scriptsNs(movingScripts), ...kills.values()].join("\n"),
                scripts: brought,
                source: port === null ? undefined : thugproEdits.namesUsed([...port.sources, ...levelSources]),
            },
            report,
            { collides: (n) => solid.has(n), nonPhysicalScript: (n) => visual.has(n) },
        );
        // (TP-21: the profile's network-game nodes - before the peds and cars, which stay the array's last nodes)
        const netScripts = addNetNodes(base, name, converted, names, report);
        // (TP-73: THUGPRO's goal nodes the level hasn't - before the peds and cars too)
        if (tpScripts !== null && tpGoalNodes !== null) {
            const added = addThugproGoalNodes(tpScripts, load, tpGoalNodes, converted, names);
            if (added.length) report.push(`  TP-73 THUGPRO's goal nodes added: ${added.join(", ")}`);
        }
        // (THUGPRO's own content - thugpro_new.ts: its scripts, nodes and the start script making its teleports, level
        // objects, radius triggers and its host options' default state; after the network nodes, before the peds and
        // cars. Needs the scripts: --no-scripts leaves it out)
        if (port !== null) {
            const made = thugproNew.applyNew(
                COMPAT.thugproNew,
                COMPAT.newFiles,
                {
                    base,
                    level: name,
                    converted,
                    names,
                    brought,
                    text: extraText,
                    report,
                    thugpro: args.thugpro,
                    banners: args.thugproBanners,
                    out,
                },
                NEW_FILES,
            );
            if (made.start !== null) {
                [extraText, hasSetup] = thugproNew.hookStart(
                    extraText,
                    thps4Scripts.setupName(name),
                    made.start,
                    hasSetup,
                );
            }
            extraText += made.text;
            // (TP-75: THUGPRO's network-game versions of THPS4 scripts, dispatched by InNetGame - before netGameNodes
            // reads the scripts)
            extraText += thugproNew.applyNetScripts(
                COMPAT.netScripts,
                { base, names, brought, report, thugpro: args.thugpro },
                NEW_FILES,
            );
            // The level's goals_script: THUGPRO's (TP-73: its `<level>_Goals` and the goal scripts it reaches, THUGPRO's
            // own global ones among them - thug2-thugpro-compat/thugpro_goals.ts); without THUGPRO's, ours: a multiplayer
            // game's modes get their goals, THPS4's own single-player goals stay left out (round TPPASS2).
            if (tpScripts !== null) {
                const defined = new Set([...brought.keys(), ...scriptNamesNs(extraText).map(qb.checksum)]);
                const nodeNames = new Set(
                    [...converted, ...moving].flatMap((n) =>
                        n.get("Name") instanceof Name ? [(n.get("Name") as Name).value] : [],
                    ),
                );
                goals = thugproGoals.goalScripts({
                    thugpro: tpScripts,
                    key: load,
                    thug2: port.thug2,
                    ours: { scripts: defined, nodes: nodeNames },
                    engineOnly: COMPAT.goals.engineOnly,
                });
                if (goals !== null) {
                    report.push(...goals.report);
                    extraText += goals.globalsNs;
                    hasGoals = true;
                }
            }
            if (goals === null && !new RegExp(`^script ${name}_goals\\b`, "im").test(extraText)) {
                extraText += `script ${name}_Goals {
    if InMultiplayerGame {
        add_multiplayer_mode_goals
    }
}
`;
                hasGoals = true;
            }
        }
        // Every human ped on the skeleton its THUG2 profile's model is rigged to (a woman's on THPS6_human is twisted),
        // and the level's load_level_anims for the Ped_Female animations (thug2-level-converter-core/level_port/ped_rigs.ts).
        // (THPS4's own people first: their nodes' profiles ours, their rigs THPS4's skeleton - thps4_peds.ts)
        const own =
            peds !== null && peds.unusable === null
                ? thps4Peds.ownPeople(peds, [...converted, ...moving], array, names, base)
                : null;
        if (own?.rigs.size) report.push(`  peds as THPS4's own people: ${own.rigs.size}`);
        // (the career's peds' animation sets too: only the level's load_level_anims loads them)
        if (own !== null && port !== null && !args.noCareer) thps4Peds.arrayNeeds(peds!, array, base, own);
        if (own !== null) thps4Peds.skinnedObjectNeeds(array, own); // (round CAREERSHOP2: the skinned objects' sets)
        const rigs = pedRigs.fixPedRigs(
            [...converted, ...moving],
            names,
            (v) => thug2.femaleRigs.has(v),
            own === null ? undefined : (_, node) => own.rigs.get(node),
        );
        if (rigs.changed.length) report.push(`  peds given their profile's skeleton: ${rigs.changed.join(", ")}`);
        if (/^script load_level_anims\b/im.test(extraText)) throw new FormatError(`${name}: load_level_anims defined`);
        // (and the animals' - THPS4's own sets, thps4_animals.ts: nothing else loads them, pedRigs.otherAnims)
        const animals_ = pedRigs.otherAnims([...converted, ...moving], names);
        // (the career's animals' too - Kona's career pigeons: the career's .qb comes after this one, whose
        // load_level_anims is the only one run - round THPS4PEDS)
        const animalSets = new Map<string, string>(); // set script -> its NeverScript
        for (const n of array) {
            const animal = n instanceof Struct && port !== null ? animals.animal(n) : null;
            if (animal === null) continue;
            animalSets.set(animal.anims.toLowerCase(), animals.script(animal));
            if (!args.noCareer && !animals_.some((a) => a.toLowerCase() === animal.anims.toLowerCase()))
                animals_.push(animal.anims);
        }
        // (round C4RULES2: and every animation the level's scripts name - its peds run their own scripts)
        animals_.sort();
        const animalsText = animals_.map((a) => animalSets.get(a.toLowerCase()) ?? "").join("");
        const [ownText, ownLoads] =
            own === null ? ["", []] : thps4Peds.animScripts(peds!, own, levelAnimNames(brought, port?.thug2 ?? null));
        const animsText =
            rigs.human || animals_.length
                ? ownText + animalsText + pedRigs.loadLevelAnimsNs(rigs.female > 0, [...animals_, ...ownLoads])
                : "";
        // (and the sets the peds a network game may make need there: <level>_net_anims, the level structure's
        // extranetanimsscript - netAnimSets)
        const netSets = netAnimSets(
            [...converted, ...moving],
            [...(rigs.female > 0 ? [pedRigs.FEMALE.anims] : []), ...animals_, ...ownLoads],
        );
        const netAnims = netSets.length ? `${name}_net_anims` : null;
        if (netAnims !== null) report.push(`  animation sets loaded in network games too: ${netSets.join(", ")}`);
        const netRigs = markNetRigs([...converted, ...moving], netSets, names);
        if (netRigs) report.push(`  peds on their own rig in network games too: ${netRigs}`);
        const netAnimsText =
            netAnims === null ? "" : `script ${netAnims} {\n${netSets.map((a) => `    ${a} \n`).join("")}}\n`;
        pedsCars.offsetLinks(moving, converted.length);
        const redirected = redirectMadeAgain(converted, moving, array);
        if (redirected)
            report.push(`  links to waypoints the peds and cars made again moved onto the copy: ${redirected}`);
        const asPos = positionAsPos([...converted, ...moving], names, base); // (TP-62)
        if (asPos) report.push(`  TP-62: ${asPos} nodes' Position written as Pos`);
        let text = nodes.nodeArrayNs(`${name}_NodeArray`, [...converted, ...moving], names, kills, brought.values());
        text += pedsCars.scriptsNs(movingScripts) + extraText + netScripts + animsText + netAnimsText;
        // (TrickObject / Cluster stay on every node, also on skinned sectors convertScene leaves out - as THPS4 and
        // THUGPRO have them; the graffiti code tolerates a missing sector: PC-THPS4-7 retired, round TPPASS2-GEO)
        careerFiles ??= thps4Career.goalScriptFiles(args.thps4);
        text = createdInPlay(text, base, report, careerFiles);
        const levelDir = staging.freshLevelFolder(out, name);
        fs.mkdirSync(levelDir, { recursive: true });
        const qbPath = path.join(levelDir, `${name}.qb`);
        // (round TRIGGERONLY: what the nodes need is what the scripts that run do - not the TriggerScripts list's scripts
        // nothing runs, freeSkateKeptOnly)
        const ran = new Map([...brought].filter(([s]) => !freeSkateKeptOnly.has(s)));
        // (network games: path followers, peds and cars kept out - no path manager or ped animations there -, restarts for the players)
        // (PC-THPS4-11)
        const [netText, marked] = portChange("net_game_nodes", base) ? nodes.netGameNodes(text, ran) : [text, 0];
        text = netText;
        if (marked) report.push(`  ${marked} node(s) changed for network games`);
        // (objects whose scripts set their model's lights - Carnival's rides: Mdl_NoDynLighting - made with them, or
        // the first such command reads through the missing lights: nodes.useModelLights) (PC-THPS4-12)
        const thug2Scripts = port?.thug2.bodies ?? null;
        const [lightText, lit] = portChange("model_lights", base)
            ? nodes.useModelLights(text, ran, thug2Scripts)
            : [text, 0];
        text = lightText;
        if (lit) report.push(`  ${lit} object(s) given model lights (UseModelLights: their scripts set them)`);
        // (round NODROP: the streams free skate's scripts play - their stream commands are kept now - go into the stream
        // pack with the career's: round T3CHEATS4 - read from every staged level .qb once the levels are written, below)
        // (and a stream component where their scripts play streams - the trams' Car_Generic01: nodes.supportStreams)
        // (PC-THPS4-13)
        const [streamText, streams] = portChange("support_streams", base)
            ? nodes.supportStreams(text, ran, thug2Scripts)
            : [text, 0];
        text = streamText;
        if (streams)
            report.push(`  ${streams} object(s) given a stream component (SupportStreams: their scripts play streams)`);

        let sharedReported = false;
        const writeQb = (source: string): void => {
            common.nsCompile(args.ns, source, qbPath);
            if (brought.size) {
                const allNames = new Map<number, string>();
                for (const s of [...port!.sources, ...levelSources]) for (const [k, v] of s.names) allNames.set(k, v);
                for (const [k, v] of names) allNames.set(k, v);
                fs.writeFileSync(qbPath, scriptPort.appendScripts(fs.readFileSync(qbPath), brought, allNames));
            }
            // (PC-THPS4-14, required: every node kind's common fields shared - the last step, after everything that
            // reads the nodes' own fields: the text passes above, groundRestartsAt's rewrite through this -
            // nodes.shareNodeFields)
            if (portChange("shared_fields", base)) {
                const shared = nodes.shareNodeFieldsIn(qbPath, `${name}_NodeArray`, name);
                if (!sharedReported && shared.includes) {
                    report.push(`  node fields shared: ${shared.includes} structures, ${shared.nodes} nodes`);
                }
                sharedReported = true;
            }
            // (TP-73: THUGPRO's goal scripts appended - ours of the same name cut out)
            if (goals !== null) {
                const allNames = new Map([...goals.names, ...names]);
                const scripts = goals.scripts;
                fs.writeFileSync(
                    qbPath,
                    thugproGoals.replaceScripts(fs.readFileSync(qbPath), scripts, (d, m) =>
                        scriptPort.appendScripts(d, m, allNames),
                    ),
                );
            }
        };

        // (THPS4's cameras of the level - its LoadCameras: the goals' start / success cameras, the cut scenes' - made
        // THUG2's, beside the level's files, and loaded by the level's LoadCameras as THPS4's own level loads them in
        // every mode: free skate's scripts play them too - round LEFTOUT34B; the career's .qb loaded them before)
        if (port !== null) {
            text += thps4Cameras.writeCameras(levelCameras, levelDir, name);
            if (levelCameras.length) report.push(`  cameras: ${levelCameras.length}`);
            // (round REACH-T4NODES: THPS4's start-up particle textures, which its particle systems draw with - London's
            // fountains, Hollywood's hydrant spews; round REACH-T4NODES2, D-151: beside the level under THPS4's own
            // names, thps4_<name> - thps4_particle_textures.ts)
            const unknown: string[] = [];
            thps4ParticleTextures.startupTextures(port.sources, unknown);
            const particleTextures = thps4ParticleTextures.writeTextures(
                port.sources,
                installPath(resolveInstall(args.thps4, "thps4"), "data"),
                levelDir,
            );
            text += thps4ParticleTextures.loadScript(name, particleTextures.written);
            report.push(
                `  particle textures (THPS4's start-up, as thps4_<name>): ${particleTextures.written.join(", ") || "none"}${particleTextures.missing.length ? `; not in THPS4's images: ${particleTextures.missing.join(", ")}` : ""}${unknown.length ? `; platform tests not answered: ${unknown.join(", ")}` : ""}`,
            );
            // (round WINCAM: their script keys' scripts - brought, or not THPS4's level / goal scripts to bring)
            const keyed = thps4Cameras.cameraScripts(levelCameras);
            if (keyed.length) {
                const text_ = (k: number): string => names.get(k) ?? `#${k.toString(16).padStart(8, "0")}`;
                const [inQb, missing] = [keyed.filter((k) => brought.has(k)), keyed.filter((k) => !brought.has(k))];
                report.push(
                    `  camera script keys: ${keyed.length}, brought ${inQb.map(text_).join(", ") || "none"}${missing.length ? `; not brought: ${missing.map(text_).join(", ")}` : ""}`,
                );
            }
        }
        writeQb(text);
        convertGeometry(folder, base, levelDir, name, report, (checksum) => triggers.has(checksum), geometryRead);
        // (THUG2 plays the sounds of the terrains a level's LoadTerrain loads: every terrain the written collision's
        // faces have - its hand edits applied - is loaded, as THPS4's own load of all of them: nodes.withLoadTerrain)
        const colFile = thug2Col.readCol(
            fs.readFileSync(path.join(levelDir, `${name}.col.xbx`)),
            name,
            [thug2Col.VERSION],
            {
                tree: false,
            },
        );
        const faceTerrains = nodes.terrainNames(nodes.colTerrains(colFile));
        text = nodes.withLoadTerrain(text, faceTerrains);
        writeQb(text);
        // (restarts over nothing or over a kill zone: no network spawns, no kill targets - nodes.groundRestarts)
        let groundReport: string[];
        // (PC-THPS4-10)
        [text, groundReport] = portChange("ground_restarts", base)
            ? nodes.groundRestartsAt(text, levelDir, name)
            : [text, []];
        if (groundReport.length) {
            writeQb(text);
            report = report.concat(groundReport);
        }
        // (round NOHIDE's rule and the z-fighting: below, once the level's .qb files are written for the last time -
        // round LONSB)
        if (stats !== null) report.push(`  nodes: ${converted.length} of ${array.length} kept ${valueText(stats)}`);
        report.push(`  ${triggers.size} kill zones`);

        let careerBrought: ReadonlyMap<number, Uint8Array> | null = null; // (round GLOBALSFX)
        // THPS4's career of the level (thps4_career.ts): its own .qb beside the level's, loaded only in the ported
        // career - the level's files above are as they were.
        if (port !== null && !args.noCareer) {
            const levelDefined = new scriptPort.Source(fs.readFileSync(qbPath), "level", true); // (THUG2-format)
            careerFiles ??= thps4Career.goalScriptFiles(args.thps4);
            const sourceNodes = new Map<number, Struct>();
            for (const n of array) {
                const v = n instanceof Struct ? n.get("Name") : undefined;
                if (v instanceof Name && !sourceNodes.has(v.value)) sourceNodes.set(v.value, n as Struct);
            }
            const careerModelScripts = vehicleModels_.scriptsOfPlan(port.vehicles, vehiclePlan, fixGlyphs);
            const careerResult = thps4Career.careerLevel({
                thps4: args.thps4,
                port,
                files: careerFiles,
                levelFiles: [files.qb, ...globSuffix(folder, "_scripts.qb")],
                array,
                taken: peopleNames,
                animals, // (round C4ANIMALS: the career's animals as themselves)
                // (round C4PROPTS: the levels of the run by THPS4's load script, for the career's level table)
                levelNames: new Map(wanted.map((w) => [`load_${w.toLowerCase()}`, levelName(w, args.legacyNames)])),
                names: new Map(names),
                sectors: sceneSectors(scene4),
                converted: [...converted, ...moving],
                collisionBoxes: collisionBoxes(col4.objects), // (round THPS4DRIFT: thps4_bouncy.ts)
                vehicleModels, // (round C4COMBO: the goals' cars - College's Viper - made as the level's are)
                // (round FLOATGOAL: their models' scripts - a Source of the career's own)
                modelScripts: careerModelScripts,
                levelScripts: new Set([...levelDefined.scripts.keys()].filter((s) => !freeSkateKeptOnly.has(s))),
                // (round T4MINI2: the level's scripts that are THUGPRO's - TP-73's goal scripts, written over ours or
                // beside them; the career runs THPS4's of those names - thps4_career.ts careerProvided)
                levelThugpro: new Set(goals?.scripts.keys() ?? []),
                // (round NODROP: the objects the level's own scripts create - they run in the career's world too)
                levelCreated: scriptPort.objectsCreated(
                    [...brought].filter(([s]) => !freeSkateKeptOnly.has(s)).map(([, code]) => code),
                ),
                freeSkateContexts, // (round TETRIS)
                freeSkateDropped, // (round THPS4GOALS3)
                // (round WATERKILL: the kill zones' trigger scripts the level wrote - THPS4's own in the career)
                killZones: new Set(
                    converted.flatMap((n) => {
                        const script = n.get("TriggerScript");
                        return script instanceof Name && kills.has(script.value) ? [script.value] : [];
                    }),
                ),
                // (round C4GOALS: the THPS4 scripts the level's scripts name that only the career brings)
                levelNamed: new Set(
                    [...levelDefined.scripts]
                        .filter(([s]) => !freeSkateKeptOnly.has(s)) // (round TRIGGERONLY)
                        .flatMap(([, body]) => body.flatMap((t) => (t.t === 0x16 ? [t.name()!] : []))),
                ),
                struct,
                level: name,
                // (its peds THPS4's own people as the level's - thps4_peds.ts)
                people:
                    peds !== null && peds.unusable === null
                        ? (careerNodes, careerNames) => {
                              const mine = thps4Peds.ownPeople(peds, careerNodes, array, careerNames, base);
                              pedRigs.fixPedRigs(
                                  careerNodes,
                                  careerNames,
                                  (v) => thug2.femaleRigs.has(v),
                                  (_, node) => mine.rigs.get(node),
                              );
                              return mine.rigs.size;
                          }
                        : undefined,
                // (their animations, for the ped animation commands the career keeps - round THPS4INTRO)
                // (round C4ANIMALS: and an animal, its THPS4 set's - thps4_animals.ts)
                // (rounds C4ANIMALS, C4RULES2: the same as the level's - nodeAnims)
                anims: (node) => {
                    const source = sourceNodes.get(node);
                    return source === undefined ? undefined : objectAnims.anims(source);
                },
                personAnim: objectAnims.personAnim ?? undefined,
            });
            if (careerResult !== null) {
                // (round FLOATGOAL: the models' scripts the career brought go into the models' files - a model the
                // level wrote already has the level's)
                for (const [k, v] of vehicleModels_.takeModelScripts(careerResult.scripts, careerModelScripts.values()))
                    if (!broughtModelScripts.has(k)) broughtModelScripts.set(k, v);
                for (const [k, v] of careerResult.names) if (!modelScriptNames.has(k)) modelScriptNames.set(k, v);
                // (round C4ANIM: the level's THPS4 animation sets load the animations the career names too - its pros'
                // lists, its goal peds' scripts: one a set hasn't plays THPS4's `default`, its bind pose - and the
                // level's .qb is written again with them)
                if (own !== null && careerResult.animNames.length) {
                    const [careerOwnText] = thps4Peds.animScripts(peds!, own, [
                        ...levelAnimNames(brought, port?.thug2 ?? null),
                        ...levelAnimNames(careerResult.scripts, port?.thug2 ?? null),
                        ...careerResult.animNames,
                    ]);
                    if (careerOwnText !== ownText) {
                        if (!text.includes(ownText)) throw new FormatError(`${name}: the animation scripts not found`);
                        text = text.replace(ownText, () => careerOwnText);
                        writeQb(text);
                    }
                }
                // (round C4LUGE: a goal's ride - THPS4's luge / slalom / cart - plays THPS4's retargeted animations,
                // loaded by the level's load_level_anims: thps4_rides.ts rideAnims)
                // (round SPECIALTRICK: and the THPS4 skater animations of the tricks its goals give - thps4_goal_tricks.ts)
                if (careerResult.rides || careerResult.skaterAnims.length) {
                    text = thps4Rides.rideAnims(text);
                    writeQb(text);
                    careerResult.report.push("THPS4 skater animations loaded by load_level_anims");
                }
                // (round C4GOALS2: every prefix the scripts pass against the nodes: the table, and the broken ones reported)
                if (args.audit) {
                    fs.appendFileSync(
                        args.audit,
                        `${thps4Prefixes.auditLines(name, careerResult.prefixAudit).join("\n")}\n`,
                    );
                }
                // (round C4LUGE: the career's prefix= texts THUG2's prefix rule misses - thps4_prefixes.ts)
                if (careerResult.stringPrefixes.length) {
                    text += thps4Prefixes.stringPrefixesNs(`${name}_NodeArray`, careerResult.stringPrefixes);
                    writeQb(text);
                    careerResult.report.push(`string prefixes: ${careerResult.stringPrefixes.join(", ")}`);
                }
                careerBrought = careerResult.scripts;
                const careerPath = path.join(levelDir, `${name}_career.qb`);
                // (THPS4's cameras: the level's LoadCameras, above - round LEFTOUT34B)
                // (round C4GOALS: the goals' voice-overs THPS4 has, and the level's win-line script)
                thps4Streams ??= thps4Voice.thps4StreamSet(args.thps4);
                const voice = thps4Voice.voiceNames(careerResult.scripts.values());
                const voices = thps4Voice.goalVoices(careerResult.goals, voice.pros, voice.kinds, thps4Streams);
                for (const [k, v] of voices.streams) voiceStreams.set(k, v);
                careerResult.report.push(voices.report);
                const winText = thps4Voice.winStreamScript(name, voices.randomWin);
                // (round LONDONCRASH: the career's nodes get the components their scripts need as the level's do -
                // PC-THPS4-12 / -13 above. A career node of a level node's name replaces that node in the career
                // (PortedCareer_AddNodes), so the copy must carry them itself: London's garage peds lost the level's
                // UseModelLights and Lon_GarageLighting read through the missing lights as the career loaded London.
                // Their scripts as the career runs them: the career's own in place of the level's of the same name.)
                let careerText = careerResult.text;
                const careerScripts = new Map<number, Uint8Array>([...ran, ...careerResult.scripts]);
                if (portChange("model_lights", base)) {
                    const [litText, careerLit] = nodes.useModelLights(careerText, careerScripts, thug2Scripts);
                    careerText = litText;
                    if (careerLit)
                        careerResult.report.push(
                            `${careerLit} career node(s) given model lights (UseModelLights: their scripts set them)`,
                        );
                }
                if (portChange("support_streams", base)) {
                    const [streamedText, careerStreamed] = nodes.supportStreams(
                        careerText,
                        careerScripts,
                        thug2Scripts,
                    );
                    careerText = streamedText;
                    if (careerStreamed)
                        careerResult.report.push(
                            `${careerStreamed} career node(s) given a stream component (SupportStreams: their scripts play streams)`,
                        );
                }
                // (and THPS4's pause menu items: thps4_pause.ts)
                common.nsCompile(args.ns, careerText + winText + careerResult.pauseText, careerPath);
                for (const c of careerResult.streams) careerStreams.add(c);
                fs.writeFileSync(
                    careerPath,
                    scriptPort.appendScripts(fs.readFileSync(careerPath), careerResult.scripts, careerResult.names),
                );
                for (const line of careerResult.report) report.push(`  ${line}`);
                // (round C4GOALS: THPS4's models the career's scripts name - the goal arrows: thps4_career_models.ts)
                for (const file of careerResult.models) {
                    if (modelsWritten.has(file.toLowerCase())) continue;
                    modelsWritten.add(file.toLowerCase());
                    report.push(
                        `  career model ${vehicleModels_.writeModel(
                            port.vehicles.model(file)!,
                            file,
                            out,
                            args.ns,
                            {
                                faceFlags: collisionFlags,
                                colFormat: collisionFormat(base),
                            },
                            modelScriptsOf(file),
                        )}`,
                    );
                }
                // (round C4COMBO: the career's Vehicles' models - a goal's car the free-skate level left out)
                for (const node of careerResult.vehicles) {
                    const file = vehiclePlan.get(node);
                    if (file === undefined || modelsWritten.has(file.toLowerCase())) continue;
                    modelsWritten.add(file.toLowerCase());
                    report.push(
                        `  vehicle model (career) ${vehicleModels_.writeModel(
                            port.vehicles.model(file)!,
                            file,
                            out,
                            args.ns,
                            {
                                faceFlags: collisionFlags,
                                colFormat: collisionFormat(base),
                            },
                            modelScriptsOf(file),
                        )}`,
                    );
                }
                careerLevels.push({
                    base,
                    name,
                    // (the level's load script in Levels.qb: Load_<load> - core ported_levels.ts levelsQbText)
                    load: `Load_${load}`,
                    display: typeof struct?.get("name") === "string" ? String(struct.get("name")) : base,
                    result: careerResult,
                });
            }
        }

        // (round GLOBALSFX) THPS4's start-up sounds the level's scripts name (the career's too, in the career only),
        // loaded by the level's setup script - thps4_sounds.ts
        if (port !== null) {
            const sfx = port.sources.find((src) => src.label === "skater_sfx.qb");
            const startup = sfx === undefined ? [] : thps4Sounds.permSounds(sfx);
            // (round GLOBALSFX3) the sounds the level's kills play (DeathSound=<name> in its node array text) that are not
            // start-up ones are loaded by the level too: THPS4's LoadSound of them, named by the kill
            const killSounds = [...text.matchAll(/\bDeathSound\s*=\s*(\w+)/g)].map((m) => qb.checksum(m[1]!));
            const known = new Set(startup.map((x) => x.name));
            const extra = [...new Set(killSounds)].flatMap((n) => (known.has(n) ? [] : (loadable.get(n) ?? [])));
            const perm = [...startup, ...extra];
            const killWords: thps4Sounds.Word[] = killSounds.map((n) => {
                const p = Buffer.alloc(4);
                p.writeUInt32LE(n);
                return { t: 0x16, p };
            });
            const free = thps4Sounds.soundsNeeded(perm, [
                ...[...brought.values()].map(thps4Sounds.compiledWords),
                killWords,
            ]);
            const freeNames = new Set(free.map((s) => s.name));
            const careerOnly = careerBrought
                ? thps4Sounds
                      .soundsNeeded(
                          perm,
                          [...brought.values(), ...careerBrought.values()]
                              .map(thps4Sounds.compiledWords)
                              .concat([killWords]),
                      )
                      .filter((s) => !freeNames.has(s.name))
                : [];
            if (free.length || careerOnly.length) {
                const allNames = new Map<number, string>();
                for (const s of port.sources) for (const [k, v] of s.names) allNames.set(k, v);
                const loadsName = `${name}_ported_sounds`;
                let body = thps4Sounds.loadsNs(free, allNames, thps4Sounds.brought);
                if (careerOnly.length)
                    body += `    if GameModeEquals is_ported_career {\n${thps4Sounds.loadsNs(careerOnly, allNames, thps4Sounds.brought)}    }\n`;
                text += `script ${loadsName} {\n${body}}\n`;
                [text, hasSetup] = thugproNew.hookStart(text, thps4Scripts.setupName(name), loadsName, hasSetup);
                writeQb(text);
                report.push(
                    `  global sounds: ${free.length} loaded, ${careerOnly.length} more in the career (THPS4's ${startup.length} start-up sounds)`,
                );
            }
        }

        // (round NOHIDE: no proximity hiding - core proxim_hide.ts on the watchers' scripts) On the level's files as they
        // are finally written (round LONSB: it ran before the career's steps, and each later writeQb compiled the
        // level's scripts again from the text - THPS4's hiding back in every level; the career's copies were never
        // read): the level's files, then the career's copies of its scripts - loaded after them - as the career has
        // them, by the same rule (as THPS3's converter does).
        report.push(`  ${proximHide.noHideFolder(levelDir, name)}`);
        // (careerBrought: the career's .qb was written above)
        if (careerBrought !== null) {
            const overrides = [`${name}_career.qb`];
            report.push(`  career: ${proximHide.noHideFolder(levelDir, `${name}_career`, { overrides })}`);
        }
        // (z-fighting: the scene's coplanar overlaps resolved, once its qb says what is drawn - zfight_resolve.ts)
        // (round SHOPCAM4: with THPS4's own script files - they show and hide the level's sectors too; round ZFSHOP:
        // only the scripts that run in the level - core common.levelGameScripts)
        careerFiles ??= thps4Career.goalScriptFiles(args.thps4);
        runsIn ??= common.levelGameScripts(
            careerFiles.map((f) => ({ file: f.label, data: f.data })),
            common.levelFolderScripts(levelsDir),
        );
        common.resolveZFight(levelDir, name, report, runsIn.get(path.basename(folder).toLowerCase()) ?? []);

        // The sky.
        let sky: string | null = null;
        const skyValue = struct?.get("sky");
        if (typeof skyValue === "string") {
            const skyFolder = findFolder(levelsDir, skyValue);
            if (skyFolder) {
                sky = skyName(skyValue, base, args.legacyNames);
                if (!skiesDone.has(sky)) {
                    convertGeometry(skyFolder, skyValue, path.join(out, "levels", sky), sky, report);
                    skiesDone.add(sky);
                }
            }
        }
        const structName = struct?.get("name");
        const display = typeof structName === "string" ? structName : base;
        const [location, icon] = INFO[base.toLowerCase()] ?? ["", "sign_training"];
        const defaultStats = struct?.get("default_stats");
        const entry: Record<string, unknown> = {
            folder: base,
            level: name,
            sky,
            display: `THPS4 ${display.toUpperCase()}`,
            name: display,
            game: "THPS4",
            location,
            icon,
            level_num: signNumber(folderName, wanted),
            default_stats: typeof defaultStats === "number" ? defaultStats : 6,
            lighting: struct ? common.lighting(struct) : {},
        };
        if (load !== name) entry.load = load; // (TP-20: thug2-thugpro-compat/thugpro/thps4_levels.json)
        if (hasSetup) entry.setup_script = thps4Scripts.setupName(name);
        if (hasGoals) entry.goals_script = goals?.goalsScript ?? `${name}_Goals`;
        if (netAnims !== null) entry.extranetanimsscript = netAnims; // (netAnimSets)
        // (round T3INTRO3) THPS4's career level of the load: its load_level's `CareerStartLevel level=<level_number>` (in
        // every mode - THPS4.exe 0x0051AAF0 -> 0x004DC760, the career module's +0x484), which its CareerLevelIs
        // (0x0051AB20) answers by - the engine's state, set from the level structure (core ported_levels.ts)
        const careerLevel = portedLevels.structureCareerLevel(struct, levelsFile);
        if (careerLevel !== null) entry.source_career_level = careerLevel;
        manifest.levels.push(entry);
    });
    // (round T3CHEATS4) each level's lock in THPS4's own level select (thps4_career.ts levelSelectLocks)
    {
        const files =
            (careerFiles as ReturnType<typeof thps4Career.goalScriptFiles> | null) ??
            thps4Career.goalScriptFiles(args.thps4);
        const locks = thps4Career.levelSelectLocks(
            files,
            new Map(manifest.levels.map((e) => [`load_${String(e.folder).toLowerCase()}`, String(e.level)])),
        );
        for (const e of manifest.levels) {
            const lock = locks.get(String(e.level));
            if (lock !== undefined) e.source_lock = lock;
        }
    }
    // (round PORTGAP 4: the game's state its levels' scripts read and change, once for them all - core takeStateGlobals)
    portedLevels.addStateGlobals(manifest, scriptPort.takeStateGlobals());
    portedLevels.writeManifest(path.join(out, portedLevels.MANIFEST), manifest);
    // (THPS4's people the levels use: models\THPS4_Peds, anims\THPS4, peds.json - thps4_peds.ts)
    if (peds !== null && peds.unusable === null) {
        report.push(peds.write(out));
        for (const [what, why] of peds.failures) report.push(`  THPS4's person left THUG2's: ${what} - ${why}`);
    }
    // (THPS4's animals the levels use: skeletons\THPS4_*, models\THPS4_Peds\animals, anims\THPS4 - thps4_animals.ts)
    if (port !== null) report.push(animals.write(out));
    // THPS4's streams the career plays on its objects (College's intro: photoguy_sch_goal_intro) THUG2's pcm.wad
    // hasn't: <out>/streams/thps4/pcm.wad + pcm.dat (core stream_pack.ts), installed with the levels; the engine adds
    // the pack to the game's stream index. A partial convert keeps the pack's other streams.
    // (round T3CHEATS4) THPS4's streams the levels' scripts play, read from every staged level's finished .qb files - their
    // scripts, node arrays and structures, the career's .qb with them - so a stream named by a random's choices or given
    // to a parameter is in the pack too (core streamsPlayed); a partial convert's other levels kept in the folder count
    // as well. Before, only the scripts each level brought were read.
    for (const c of streamPack.streamsPlayed(stagedLevelCode(out))) careerStreams.add(c);
    // (round SKATERUI) the career's skaters' own voices - THPS4's PlaySkaterStream lines of each skater of its roster
    // (thps4_voice.ts skaterVoiceStreams; the career's entry says how THPS4 names them: skater_voice below)
    if (careerLevels.length) {
        thps4Streams ??= thps4Voice.thps4StreamSet(args.thps4);
        const skaterVoices = thps4Voice.skaterVoiceStreams(
            careerFiles ?? thps4Career.goalScriptFiles(args.thps4),
            thps4Streams,
        );
        for (const c of skaterVoices.streams) careerStreams.add(c);
        report.push(skaterVoices.report);
    }
    if (careerStreams.size || voiceStreams.size)
        report.push(writeStreams(args.thps4, args.thug2, out, careerStreams, voiceStreams));
    // (round T3GLASS) THPS4's sounds the scripts load: .snd files under sounds\thps4 (thps4_sounds.ts)
    if (thps4Sounds.brought.size) thps4Sounds.writeSounds(args.thps4, out, thps4Sounds.brought, report);
    // (round GLOBALSFX2) the scripts' names of a sound that was loaded under a name of its own: the new name
    if (port !== null && thps4Sounds.brought.renamed.size) {
        const done = soundClash.renameOutput(
            manifest.levels.map((l) => path.join(out, "levels", String(l.level))),
            thps4Sounds.brought.renamed,
            [...port.thug2.bodies.keys()].map((k): [number, readonly soundClash.Word[]] => [
                k,
                port.thug2.scriptBody(k) ?? [],
            ]),
        );
        report.push(
            `sounds of THUG2's names (${thps4Sounds.brought.renamed.size}) loaded under their own: ${done.refs} names in ${done.files} files rewritten`,
        );
    }
    // THPS4's career (thps4_career.ts): careers/thps4.json, for make_menu_level - written for a full convert (every
    // level of the career converted)
    if (careerLevels.length && !args.levels.length) {
        const career = thps4Career.careerJson(
            thps4Career.levelInfo(careerFiles ?? []),
            careerLevels,
            thps4Career.levelPrices(careerFiles ?? []),
        );
        // (round CAREERUI: what THPS4's menus showed besides the goals - thps4_shop.ts: each level's cash icons and its
        // level select's PreReq_message, the pro challenge's opening, the secrets shop)
        {
            const messages = thps4Shop.prereqMessages(careerFiles ?? []);
            const byName = new Map(careerLevels.map((l) => [l.name, l]));
            for (const level of career.levels as Record<string, unknown>[]) {
                const converted = byName.get(level.level as string);
                if (converted?.result.cashIcons?.length) level.cash_icons = converted.result.cashIcons;
                const message = messages.get((level.load_script as string).toLowerCase());
                const unlock = level.unlock as { kind: string; of?: { kind: string }[] };
                if (message !== undefined && unlock.of?.some((p) => p.kind === "levels_open"))
                    level.locked_text = message;
            }
            const opening = thps4Shop.proChallengeOpening(careerFiles ?? []);
            const tiers = career.goal_tiers as Record<string, unknown>[];
            const skaterTier = tiers.find((tier) => tier.skater_param !== undefined);
            if (opening !== null && skaterTier !== undefined) Object.assign(skaterTier, opening);
            const levelOf = new Map(
                thps4Career.levelInfo(careerFiles ?? []).flatMap((info) => {
                    const level = careerLevels.find((l) => `load_${l.base.toLowerCase()}` === info.load);
                    return level === undefined ? [] : [[info.flag.toLowerCase(), level.name] as [string, string]];
                }),
            );
            const shop = thps4Shop.secretsShop(
                careerFiles ?? [],
                levelOf,
                career.left_out as { what: string; reason: string; source: string }[],
            );
            if (shop !== null) career.shop = shop;
        }
        // (round SKATERUI) how THPS4 named a skater's voice streams - the engine's PlaySkaterStream follows it
        career.skater_voice = thps4Voice.SKATER_VOICE;
        // (round C4GOALS: the career owns its stats - THPS4's custom skater's: thps4_stats.ts)
        if (careerFiles) {
            const { skaters, ...stats } = thps4Stats.careerStats(careerFiles);
            career.stats = stats;
            // (round PERSKATER: what THPS4 kept per skater - thps4_stats.ts perSkater)
            career.per_skater = thps4Stats.perSkater(skaters);
        }
        // (round CAREERPHYSICS: THPS4's skater physics - its physics.qb, staged beside the career)
        // (careerFiles is set in a callback above: its declared type, not the narrowed null)
        const physics = (careerFiles as ReturnType<typeof thps4Career.goalScriptFiles> | null)?.find(
            (f) => f.label === thps4Stats.PHYSICS_QB,
        );
        if (physics === undefined) exitWith("THPS4's scripts\\physics.qb not found");
        // (round C4MUSIC) THPS4's soundtrack: its songs into streams\music, the career's playlist (thps4_music.ts)
        career.music = thps4Music.writeMusic(args.thps4, out, report);
        fs.mkdirSync(path.join(out, "careers"), { recursive: true });
        fs.writeFileSync(path.join(out, "careers", thps4Stats.PHYSICS_FILE), physics.data);
        // (round TWINTH18: and its skater's exception list - exceptionOrder)
        const exceptions = thps4Stats.exceptionOrder(
            (careerFiles as ReturnType<typeof thps4Career.goalScriptFiles> | null) ?? [],
        );
        career.physics = {
            qb: thps4Stats.PHYSICS_FILE,
            source: "THPS4 data\\scripts\\physics.qb",
            engine: thps4Stats.PHYSICS_ENGINE,
            ...(exceptions.length ? { exceptions } : {}),
        };
        // (round CAREERMOVES) THPS4's scripts beside the career - the pipeline makes its trick set from them - and its
        // skaters' default key bindings, the career profile's (core skater_profile.ts)
        const scriptsDir = installPath(resolveInstall(args.thps4, "thps4"), "data", "scripts");
        const staged = careerTricks.stageScripts(
            scriptsDir,
            path.join(out, "careers", careerTricks.SCRIPTS_FOLDER("thps4")),
        );
        career.trick_set = { scripts: careerTricks.SCRIPTS_FOLDER("thps4"), source: "THPS4 data\\scripts" };
        // (the scripts this reader can't read - cas_skater_*.qb - aren't the skater profiles': named in the report)
        const read = careerTricks.readScripts(
            (careerFiles as ReturnType<typeof thps4Career.goalScriptFiles> | null) ?? [],
        );
        const profile = careerTricks.skaterProfile(
            read.files,
            "THPS4 data\\scripts\\skater_profile.qb master_skater_list (default_trick_mapping, specials)",
        );
        if (profile !== undefined) career.skater_profile = profile;
        // (round SAVEIMPORT) THPS4's own save imported into the career: where its saves are, how they map (thps4_save.ts)
        career.save_import = thps4Save.saveImport(
            new careerSave.SaveConstants(read.files),
            thps4Career.levelInfo(careerFiles ?? []),
            new Map(careerLevels.map((l) => [`load_${l.base.toLowerCase()}`, l.name])),
            careerLevels.flatMap((l) => l.result.tierGoals.flat()),
            path.resolve(resolveInstall(args.thps4, "thps4"), thps4Save.SAVE_FOLDER),
        );
        print(
            `career: THPS4's tricks - ${staged} scripts staged (${read.unread.length ? `not read for the profile: ${read.unread.join(", ")}` : "all read"}); skater profile ${profile === undefined ? "NONE (no custom skater)" : `${Object.keys(profile.trick_mapping).length} keys, ${profile.specials.length} specials, ${Object.keys(profile.skaters).length} pros`}`,
        );
        fs.writeFileSync(path.join(out, "careers", "thps4.json"), `${JSON.stringify(career, null, 2)}\n`);
        print(`career: careers/thps4.json - ${(career.levels as unknown[]).length} levels`);
    }
    // (round NETSCOPE: THUGPRO's edits in network games only - the same levels converted again as every other mode plays
    // them, --compat free-skate, their files the levels' own and those a network game has other its network variants -
    // core level_port/mode_layers.ts)
    if (args.compat === modeLayers.NETWORK_PROFILE && !args.oneView)
        modeLayers.networkLayer(fileURLToPath(import.meta.url), args.argv, out, report);
    // (port decision D-144, the user 2026-12-18: in the career every level exactly as THPS4's - none of the profile's
    // edits, whatever entry made them: the same levels converted again with --compat none and the difference made the
    // career's layer - its nodes, scripts and collision; core level_port/career_source.ts)
    if (args.careerSource && port !== null && !args.noCareer)
        careerSource.careerFromSource(fileURLToPath(import.meta.url), args.argv, out, report);
    print(report.join("\n"));
    print(`wrote ${out} (${manifest.levels.length} levels)`);
    for (const line of staging.finish(out)) print(line);
}

// Every staged level's .qb files (<out>\levels\<level>\*.qb), the levels and their files in name order.
function stagedLevelCode(out: string): Buffer[] {
    const levels = path.join(out, "levels");
    if (!fs.existsSync(levels)) return [];
    const sorted = (names: string[]): string[] => names.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return sorted(
        fs
            .readdirSync(levels, { withFileTypes: true })
            .filter((e) => e.isDirectory())
            .map((e) => e.name),
    ).flatMap((level) => {
        const dir = path.join(levels, level);
        return sorted(
            fs
                .readdirSync(dir, { withFileTypes: true })
                .filter((e) => e.isFile() && !e.name.startsWith(".") && e.name.toLowerCase().endsWith(".qb"))
                .map((e) => e.name),
        ).map((f) => fs.readFileSync(path.join(dir, f)));
    });
}

// (round C4MUSIC) `music`: only the soundtrack - the songs into an existing staging folder's streams\music and its
// careers/thps4.json's playlist (a full convert does the same).
export function cmdMusic(args: Args): number {
    const out = args.out || path.join(args.thug2, STAGING);
    const careerFile = path.join(out, "careers", "thps4.json");
    if (!fs.existsSync(careerFile)) exitWith(`${careerFile} not found: convert the career first`);
    const report: string[] = [];
    const career = JSON.parse(fs.readFileSync(careerFile, "utf-8")) as Record<string, unknown>;
    career.music = thps4Music.writeMusic(args.thps4, out, report);
    fs.writeFileSync(careerFile, `${JSON.stringify(career, null, 2)}\n`);
    print(report.join("\n"));
    return 0;
}

// --- self-check -------------------------------------------------------------------------------------------------

export function cmdSelfcheck(args: Args): number {
    const pre = installPath(args.thug2, "Data", "pre");
    let [checked, failures] = common.thug2RoundTrips(pre, [
        "LAscn.prx",
        "LAcol.prx",
        "TestLevelscn.prx",
        "TestLevelcol.prx",
        ...args.extra,
    ]);
    const levelsDir = installPath(resolveInstall(args.thps4, "thps4"), "data", "levels");
    for (const folder of fs.readdirSync(levelsDir).sort()) {
        for (const file of globAll(path.join(levelsDir, folder)).sort()) {
            const low = file.toLowerCase();
            let what: string;
            try {
                const data = fs.readFileSync(file);
                if (low.endsWith("scn.dat")) {
                    const s = thps4.readScene(data, file);
                    if (!s.tail.equals(Buffer.alloc(4)))
                        throw new FormatError(`${s.tail.length} bytes after the sectors`);
                    what = `${s.materials.length} materials, ${s.sectors.length} sectors`;
                } else if (low.endsWith("col.dat")) {
                    const c = thps4.readCol(data, file);
                    what = `${c.objects.length} objects`;
                } else if (low.endsWith("tex.dat")) {
                    const t = tex.readTex(data, file);
                    if (!tex.writeTex(t).equals(data)) throw new FormatError("not the same written again");
                    what = `${t.textures.length} textures`;
                } else if (low.endsWith(".qb")) {
                    const q = new qb.QbFile(data, file);
                    what = `${q.globals.length} globals`;
                } else {
                    continue;
                }
            } catch (e) {
                // (Python's FormatError, ValueError, IndexError)
                if (!(e instanceof FormatError || e instanceof RangeError)) throw e;
                print(`FAIL ${file}: ${e.message}`);
                failures += 1;
                continue;
            }
            checked += 1;
            print(`ok   ${path.win32.relative(levelsDir, file)}: ${what}`);
        }
    }
    print(`${checked} files checked, ${failures} failures`);
    return failures ? 1 : 0;
}

export function main(argv: readonly string[] = process.argv.slice(2)): number {
    const parsed = parseConverterArgs(
        "thps4_levels.ts",
        ["convert", "selfcheck", "music"],
        {
            thug2: { kind: "string", default: "C:\\Games\\THUG2\\Game" },
            thps4: { kind: "string", default: "C:\\Games\\THPS4" },
            out: { kind: "string" },
            ns: { kind: "string", default: "" },
            audit: { kind: "string", default: "" },
            "no-scripts": { kind: "flag" },
            // no THPS4 career (thps4_career.ts: the levels' career .qb files and careers/thps4.json)
            "no-career": { kind: "flag" },
            // compatibility profile (thug2-level-converter-core/compat): thugpro - the skate shop's load script as THUGPRO's (default),
            // or none
            compat: { kind: "string", default: "thugpro" },
            // the names this converter used before: thps4_<lvl> for every level
            "legacy-names": { kind: "flag" },
            // THPS4's data as it is: none of this project's own changes (port_changes, PC-THPS4-n: the skate shop's
            // open door...) but the required ones (the crash guards)
            "no-port-changes": { kind: "flag" },
            // the THUGPRO profile without THUGPRO's own content (thugpro_new: its teleports, level options...)
            "no-thugpro-new": { kind: "flag" },
            // THUGPRO's install, which thugpro_new's files are read from (missing / different: left out, a warning)
            thugpro: { kind: "string", default: thugproNew.DEFAULT_THUGPRO },
            // also place THUGPRO's banners / posters (thugpro_new models) - THUGPRO itself doesn't show them
            "thugpro-banners": { kind: "flag" },
            // no second conversion for the career (D-144: without it the career gets the profile's edits)
            "no-career-source": { kind: "flag" },
            "one-view": { kind: "flag" },
            extra: { kind: "list" },
        },
        argv,
    );
    const compatName = parsed.strings.get("compat")!;
    if (!(compat.PROFILES as readonly string[]).includes(compatName)) {
        process.stderr.write(
            `thps4_levels.ts: error: argument --compat: invalid choice: '${compatName}' (choose from ${compat.PROFILES.join(", ")})\n`,
        );
        exitWith(2);
    }
    setCompat(compatName, !parsed.flags.get("no-thugpro-new"));
    setPortChanges(!parsed.flags.get("no-port-changes"));
    const args: Args = {
        command: parsed.command,
        levels: parsed.positionals,
        thug2: parsed.strings.get("thug2")!,
        thps4: parsed.strings.get("thps4")!,
        out: parsed.strings.get("out"),
        ns: parsed.strings.get("ns")!,
        audit: parsed.strings.get("audit")!,
        noScripts: parsed.flags.get("no-scripts")!,
        noCareer: parsed.flags.get("no-career")!,
        legacyNames: parsed.flags.get("legacy-names")!,
        thugpro: parsed.strings.get("thugpro")!,
        thugproBanners: parsed.flags.get("thugpro-banners")!,
        extra: parsed.lists.get("extra")!,
        argv: [...argv],
        compat: compatName,
        careerSource: compatName === modeLayers.NETWORK_PROFILE && !parsed.flags.get("no-career-source"),
        oneView: parsed.flags.get("one-view")!,
    };
    // (the install root or the game folder itself: C:\Games\THUG2 -> C:\Games\THUG2\Game - thug2-level-converter-core/lib/install.ts)
    args.thug2 = resolveInstall(args.thug2, "thug2");
    if (args.command === "selfcheck") return cmdSelfcheck(args);
    if (args.command === "music") return cmdMusic(args);
    cmdConvert(args);
    return 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
