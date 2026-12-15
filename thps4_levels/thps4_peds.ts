// NOT ORIGINAL - THPS4's own people in the THPS4 level port (round THPS4PEDS): the ped and pro models of the peds the
// port places, on THPS4's own skeleton, with THPS4's own animations - free skate and career alike.
//
// - Models: a THPS4 ped is a profile (scripts\profile_ped.qb: CAS parts of scripts\cas_ped_m.qb / cas_ped_f.qb, as
//   THUG1's and THUG2's) or a whole model the node names (Model="peds\ped_photoguy\ped_photoguy.skin" - THPS4's
//   Game\data\models\peds\ped_photoguy\ped_photoguyskin.dat). Each skin is converted (thps4_skin.ts: THUG2's own copy of
//   THPS4's Ped_Photoguy is the same model up to the packing's rounding) to models\THPS4_Peds\<THPS4's path>.skin.xbx,
//   its tex.dat (THUG2's format) and cas.dat as they are, an empty collision. Profiles and parts are added to THUG2's
//   lists under names of their own - THPS4_<profile>, THPS4_<part> - through the overlay
//   (thug2-level-converter-core/level_port/ped_models.ts), the parts no_random (THUG2's own random peds never pick
//   them); a node's whole model becomes a ped_body part and a profile THPS4_<model> of it. THPS4's ped_board parts
//   (skateboard, rifle, racket, balloon...) go in the accessories list. The profiles' body_shape globals (THPS4's
//   scripts\scaling.qb: scales by THPS4's bone names - the skeleton's own) come along as THPS4_<name>.
// - Random people (random_male_profile, randomized_desc_id): THUG2 picks random parts in its engine from every part
//   that isn't no_random, so the port picks them: VARIANTS profiles per THPS4 profile and level
//   (THPS4_random_male_profile_<level>_<n>), the parts of THPS4's random parts for the level (level_specific /
//   exclude_from_levels), the node's variant from its name.
// - Skeleton: THPS4's people, men and women, are skinned to its one human skeleton (skeletons\human.ske = Ped_F.ske:
//   50 bones). THUG2 ships it as Data\skeletons\Ped_F.ske.xbx - the same 50 names, parents and mirror bones (checked at
//   start: SKELETON), its rest pose THPS4's anims\Ped_F\default.ska frame 0 (within 0.04 degrees / 0.05 units) - and
//   never loads it; the level's animation script loads it under THPS4_human (pedRigs.THPS4_MALE / THPS4_FEMALE).
// - Animations: THPS4's .ska are THUG2's format; their standard-key table keys are written out with THPS4's tables
//   (core thug2_skeleton.untableAnim). An animation is found by its name + the object's reference (ReferenceChecksum,
//   else the skeleton's name): THPS4's men's set (allanims.qb animload_human, reference animload_human) loads under
//   THPS4_human, its women's (animload_Ped_F) under THPS4_Ped_F (a node reference). Files: anims\THPS4\<THPS4's path>.
//   THUG2's ped AI drives the people: every animation it names (pedAiAnims - its skating peds' too when a pro skates)
//   is loaded from THPS4's of that name where THPS4 has one, else from a THPS4 animation of the same role (ROLES) - an
//   animation the set hasn't crashes the game (0x00482BA0). A node's Extra_Anims set (animload_ped_photo...) loads
//   under our name (animload_THPS4_<set>) and reference.

import * as fs from "node:fs";
import * as path from "node:path";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import { pedAiAnims, Thug2Globals } from "thug2-level-converter-core/level_port/ped_ai.ts";
import * as pedModels from "thug2-level-converter-core/level_port/ped_models.ts";
import * as pedRigs from "thug2-level-converter-core/level_port/ped_rigs.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as tex from "thug2-level-converter-core/level_port/tex.ts";
import * as thug2Col from "thug2-level-converter-core/level_port/thug2_col.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { untableAnim } from "thug2-level-converter-core/level_port/thug2_skeleton.ts";
import { findCaseless, resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { decodeLatin1, hex8 } from "thug2-level-converter-core/lib/text.ts";
import { installPath } from "./install_path.ts";
import * as thps4 from "./thps4.ts";
import { BONES, toThug2Skin } from "./thps4_skin.ts";
import { findModelFile } from "./vehicle_models.ts";

export const MODELS = "THPS4_Peds"; // models\THPS4_Peds\...
export const ANIMS = "THPS4"; // anims\THPS4\...
export const PREFIX = "THPS4_";
export const VARIANTS = 6; // profiles made per random THPS4 profile and level
// THPS4's animation references (its allanims.qb SetReferenceChecksum) -> our rigs.
export const MALE_REF = "animload_human";
export const FEMALE_REF = "animload_Ped_F";
// THUG2's file of THPS4's skeleton, and the name the level loads it under (pedRigs.THPS4_MALE.skeleton).
export const SKELETON = "Ped_F";

// THPS4's part lists -> THUG2's (ped_board: the accessories of the profile's sex).
const LIST_OF: Readonly<Record<string, string>> = {
    ped_m_head: "ped_m_head",
    ped_m_torso: "ped_m_torso",
    ped_m_legs: "ped_m_legs",
    ped_body: "ped_body",
    ped_f_head: "ped_f_head",
    ped_f_torso: "ped_f_torso",
    ped_f_legs: "ped_f_legs",
};

// An animation THUG2's ped AI may play that THPS4's set (of that sex) hasn't: one of THPS4's of the same role.
// [pattern, the man's, the woman's]; the first that matches; else the idle. (THPS4's anims\Ped_M / Ped_F files.)
export const ROLES: readonly (readonly [RegExp, string, string])[] = [
    [/falldown|knockdown|fall/i, "Ped_M_FalldownA", "Ped_F_FallDownA"],
    [/layidle|lyingidle/i, "Ped_M_LayIdleA", "Ped_F_LayIdleA"],
    [/getup/i, "Ped_M_GetUpA", "Ped_F_GetupA"],
    [/jump/i, "Ped_M_JumpBack", "Ped_F_JumpBack"],
    [/push|punch|slap|attack/i, "Ped_M_Push", "Ped_F_Push"],
    [/wave|cheer|clap|thumb/i, "Ped_M_Wave", "Ped_F_Wave"],
    [/disgust|angry|fist|pissed/i, "Ped_M_Disgust", "Ped_F_Angry"],
    [/talk/i, "Ped_M_Talk1", "Ped_F_Talk1"],
    [/rotate|turn/i, "Ped_M_RotateLFromIdle1", "Ped_F_RotateLFromIdle1"],
    [/toidle|tostand/i, "Ped_M_Walk1ToIdle", "Ped_F_WalkToIdle1"],
    [/fromidle|towalk/i, "Ped_M_Walk1FromIdle", "Ped_F_WalkFromIdle1"],
    [/run/i, "Ped_M_Run", "Ped_F_Run"],
    [/walk/i, "Ped_M_Walk1", "Ped_F_Walk"],
];
export const IDLE = ["Ped_M_Idle1", "Ped_F_Idle1"] as const;

// The speed (feet a second) `script` of `file` gives its object's path: its `Obj_SetPathVelocity <n> fps` statement.
export function pathVelocity(file: qb.QbFile, script: number): number {
    for (const [called, line] of file.calls(script)) {
        if (called !== checksum("Obj_SetPathVelocity")) continue;
        const [t, p] = line[1] ?? [0, Buffer.alloc(0)];
        const unit = line[2];
        const fps = unit !== undefined && unit[0] === 0x16 && unit[1].readUInt32LE(0) === checksum("fps");
        if ((t === 0x17 || t === 0x18) && fps) return p.readInt32LE(0);
        if (t === 0x1a && fps) return p.readFloatLE(0);
    }
    throw new FormatError(`THPS4's ${file.name}: no Obj_SetPathVelocity <n> fps in its ped_initialize_movement`);
}

// --- THPS4's skinned models and animations, for its people and its animals (thps4_animals.ts) ------------------------

export interface ModelFiles {
    skin: string;
    tex: string;
    cas: string | null;
}

// THPS4's file of a model path (under data\models: "models/ped_m/head01.skin" or "peds\ped_x\ped_x.skin"), its
// <stem>skin.dat / tex.dat / cas.dat - THPS4's install cuts some long names short (vehicle_models.findModelFile).
// `data`: THPS4's Game\data.
export function modelFilesIn(data: string, rel: string): ModelFiles | null {
    const parts = rel
        .replace(/\.skin$/i, "")
        .split(/[\\/]/)
        .filter((p) => p);
    const stem = parts.at(-1)!;
    // (a bare name - San Francisco's model="testped" - is its own folder's: models\testped\testpedskin.dat; round
    // C4TPOSE: the husbands and the seal watcher were left THUG2's people, none of their THPS4 animations played)
    if (parts.length === 1) parts.unshift(stem);
    const dir = findCaseless(data, "models", ...parts.slice(0, -1));
    if (dir === null) return null;
    const skin = findModelFile(dir, `${stem}skin.dat`);
    const texture = findModelFile(dir, `${stem}tex.dat`);
    if (skin === null || texture === null) return null;
    return { skin, tex: texture, cas: findModelFile(dir, `${stem}cas.dat`) };
}

export interface ConvertedModel {
    skin: Buffer;
    tex: Buffer;
    cas: Buffer | null;
}

// A THPS4 skin's files in THUG2's form (thps4_skin.ts; its textures THUG2's, checked loadable). `bones`: its skeleton's
// bone count. Throws FormatError when it doesn't convert.
export function convertModel(files: ModelFiles, mesh: string, bones = BONES): ConvertedModel {
    const scene = thps4.readScene(fs.readFileSync(files.skin), files.skin);
    const skin = thug2Scene.writeScene(toThug2Skin(scene, mesh, bones));
    thug2Scene.readScene(skin, mesh);
    const textures = tex.readTex(fs.readFileSync(files.tex), files.tex);
    thps4.toThug2Textures(textures);
    tex.checkLoadable(textures, mesh);
    return { skin, tex: tex.writeTex(textures), cas: files.cas === null ? null : fs.readFileSync(files.cas) };
}

// A converted model into the staging folder under its mesh name ("models/.../x.skin": its files x.skin.xbx,
// x.tex.xbx, an empty x.col.xbx, x.cas.xbx). Returns the bytes written.
export function writeModel(staging: string, mesh: string, files: ConvertedModel): number {
    const base = path.join(staging, ...mesh.replace(/\.skin$/i, "").split("/"));
    fs.mkdirSync(path.dirname(base), { recursive: true });
    const col = thug2Col.writeCol({ objects: [], pad: 0 });
    let bytes = 0;
    for (const [ext, data] of [
        [".skin.xbx", files.skin],
        [".tex.xbx", files.tex],
        [".col.xbx", col],
        [".cas.xbx", files.cas ?? Buffer.from([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])],
    ] as const) {
        fs.writeFileSync(`${base}${ext}`, data);
        bytes += data.length;
    }
    return bytes;
}

// THPS4's file of an animation it loads as "anims\\Ped_M\\x.ska": anims\Ped_M\xska.dat (cut short in places) - or,
// for 19 long names, anims\Ped_M\x.ska as it is (THPS4's install: anims\Ped_BP\Ped_BP_DribbleJukeFromIdle.ska,
// the same format - College's basketball players' and jocks' animations; round C4GOALS).
export function animFileIn(data: string, name: string): string | null {
    const parts = name.replaceAll("/", "\\").split("\\");
    const stem = parts.at(-1)!.replace(/\.ska$/i, "");
    const dir = findCaseless(data, ...parts.slice(0, -1));
    return dir === null ? null : (findModelFile(dir, `${stem}ska.dat`) ?? findCaseless(dir, `${stem}.ska`));
}

// THPS4's standard key tables (anims\standardkeyQ.bin / standardkeyT.bin) of `data`.
export function keyTablesIn(data: string): { q: Buffer; t: Buffer } {
    const q = findCaseless(data, "anims", "standardkeyQ.bin");
    const t = findCaseless(data, "anims", "standardkeyT.bin");
    if (q === null || t === null) throw new FormatError("THPS4's standard key tables not found");
    return { q: fs.readFileSync(q), t: fs.readFileSync(t) };
}

export interface AnimSet {
    name: string;
    ref: number; // THPS4's SetReferenceChecksum
    anims: [number, string][]; // [descChecksum, file name as THPS4 loads it ("anims\\Ped_M\\x.ska")]
}

// The animload scripts of THPS4's allanims.qb: name -> set (each LoadAnim name= descChecksum= statement, in order).
export function animSets(file: qb.QbFile): Map<number, AnimSet> {
    const desc = checksum("descChecksum");
    const nameKey = checksum("name");
    const setRef = checksum("SetReferenceChecksum");
    const out = new Map<number, AnimSet>();
    for (const [script, lines] of file.scripts) {
        let ref = 0;
        const anims: [number, string][] = [];
        for (const line of lines) {
            for (let i = 0; i + 1 < line.length; i++) {
                const [t, p] = line[i]!;
                if (t === 0x16 && p.readUInt32LE(0) === setRef && line[i + 1]![0] === 0x16 && !ref) {
                    ref = line[i + 1]![1].readUInt32LE(0);
                }
            }
            let d = 0;
            let name = "";
            for (let i = 0; i + 2 < line.length; i++) {
                const [t, p] = line[i]!;
                if (t !== 0x16 || line[i + 1]![0] !== 0x07) continue;
                const [vt, vp] = line[i + 2]!;
                if (p.readUInt32LE(0) === desc && vt === 0x16) d = vp.readUInt32LE(0);
                if (p.readUInt32LE(0) === nameKey && vt === 0x1b) name = decodeLatin1(qb.rstripNul(vp));
            }
            if (d && name) anims.push([d, name]);
        }
        if (anims.length) out.set(script, { name: file.names.get(script) ?? `#${hex8(script)}`, ref, anims });
    }
    return out;
}

interface Part {
    list: string; // THPS4's part list (lower case)
    desc: number;
    mesh: string; // as THPS4's entry has it ("models/ped_m/head01.skin")
    random: boolean; // (not no_random)
    only: Set<number> | null; // level_specific: the levels' load scripts it's picked in
    exclude: Set<number>; // exclude_from_levels
}

function nameSet(value: qb.QbValue | undefined): Set<number> {
    const out = new Set<number>();
    if (value instanceof Struct)
        for (const [k, v] of value.entries) if (k === null && v instanceof Name) out.add(v.value);
    return out;
}

export interface OwnPed {
    profile: string;
    rig: pedRigs.Rig;
    skater: boolean; // (a profile with a skateboard: THUG2's skating ped AI's animations needed)
}

export interface Thps4PedsOptions {
    thug2: string; // THUG2's game folder (its Ped_F skeleton)
    thug2Anims: ReadonlySet<number>; // every animation THUG2 loads (script_port.Thug2.anims)
}

// THUG2's skeleton file of THPS4's human skeleton: the same bone names, parents and mirror bones as THPS4's
// skeletons\human.ske (u32 version, u32 count, the names, parents, mirrors - no rest pose) - or why not.
export function skeletonMismatch(thps4Ske: Buffer, thug2Ske: Buffer): string | null {
    const count = thps4Ske.readUInt32LE(4);
    if (count !== BONES || thps4Ske.length !== 8 + 12 * count) return `THPS4's human.ske: ${count} bones`;
    if (thug2Ske.readUInt32LE(0) !== 2 || thug2Ske.readUInt32LE(8) !== count) return "THUG2's Ped_F.ske: not 50 bones";
    if (!thps4Ske.subarray(8, 8 + 12 * count).equals(thug2Ske.subarray(12, 12 + 12 * count)))
        return "THUG2's Ped_F.ske: other bones than THPS4's human.ske";
    return null;
}

export class Thps4Peds {
    readonly data: string; // THPS4's Game\data
    readonly names = new Map<number, string>();
    private readonly profiles = new Map<number, Struct>();
    private readonly shapes = new Map<number, qb.QbValue>(); // scaling.qb's globals
    private readonly parts = new Map<string, Part[]>(); // THPS4 list -> its entries
    readonly sets: Map<number, AnimSet>;
    // THPS4's people's animations by role (Sk4_PedAnim.qb default_male_anim_assets / default_female_anim_assets) and
    // the speed its walkers walk their paths at (ped_initialize_movement's Obj_SetPathVelocity, feet a second)
    private readonly animAssets = new Map<boolean, Struct>(); // (female?) -> THPS4's assets
    readonly walkSpeed: number;
    private readonly options: Thps4PedsOptions;
    readonly pedAi: Set<number>;
    readonly skaterAi: Set<number>;
    // why THPS4's own people can't be brought (THUG2's skeleton file missing or other): null when they can
    readonly unusable: string | null;
    // what the levels converted so far use
    readonly outProfiles = new Map<string, string>(); // our profile / global -> NeverScript global
    readonly outParts = new Map<string, Map<string, string>>(); // THUG2 list -> our desc name -> NeverScript entry
    private readonly models = new Map<string, string | null>(); // THPS4 mesh (lower) -> our mesh, null when unusable
    private readonly pending = new Map<string, ConvertedModel>();
    readonly animFiles = new Map<string, string>(); // our file (lower) -> THPS4's file name
    readonly failures = new Map<string, string>(); // what isn't converted -> why
    private readonly resolved = new Map<string, OwnPed | null>();
    private readonly male: Map<number, string>;
    private readonly female: Map<number, string>;

    constructor(thps4Dir: string, options: Thps4PedsOptions) {
        this.data = installPath(resolveInstall(thps4Dir, "thps4"), "data");
        this.options = options;
        const read = (name: string): qb.QbFile => {
            const file = findCaseless(this.data, "scripts", name);
            if (file === null) throw new FormatError(`THPS4's scripts\\${name} not found`);
            const q = new qb.QbFile(fs.readFileSync(file), name);
            for (const [k, v] of q.names) if (!this.names.has(k)) this.names.set(k, v);
            return q;
        };
        for (const [k, v] of read("profile_ped.qb").globals) if (v instanceof Struct) this.profiles.set(k.value, v);
        for (const [k, v] of read("scaling.qb").globals) this.shapes.set(k.value, v);
        for (const file of ["cas_ped_m.qb", "cas_ped_f.qb"]) {
            for (const [k, v] of read(file).globals) {
                if (!Array.isArray(v)) continue;
                const list = (this.names.get(k.value) ?? "").toLowerCase();
                const entries: Part[] = [];
                for (const e of v) {
                    if (!(e instanceof Struct)) continue;
                    const desc = e.get("desc_id");
                    const mesh = e.get("mesh");
                    if (!(desc instanceof Name) || typeof mesh !== "string") continue;
                    const only = e.get("level_specific");
                    entries.push({
                        list,
                        desc: desc.value,
                        mesh,
                        random: !e.hasFlag("no_random"),
                        only: only === undefined ? null : nameSet(only),
                        exclude: nameSet(e.get("exclude_from_levels")),
                    });
                }
                this.parts.set(list, entries);
            }
        }
        this.sets = animSets(read("allanims.qb"));
        const pedAnim = read("Sk4_PedAnim.qb");
        for (const [k, v] of pedAnim.globals) {
            if (!(v instanceof Struct)) continue;
            if (k.value === checksum("default_male_anim_assets")) this.animAssets.set(false, v);
            if (k.value === checksum("default_female_anim_assets")) this.animAssets.set(true, v);
        }
        this.walkSpeed = pathVelocity(pedAnim, checksum("ped_initialize_movement"));
        const qbScripts = installPath(options.thug2, "Data", "pre", "qb_scripts.prx");
        const ai = pedAiAnims(new Thug2Globals(qbScripts), options.thug2Anims);
        this.pedAi = ai.walker;
        this.skaterAi = ai.skater;
        this.male = this.catalogue(MALE_REF);
        this.female = this.catalogue(FEMALE_REF);
        this.unusable = this.checkSkeleton();
    }

    // THUG2's Ped_F.ske.xbx against THPS4's human.ske (null: the same skeleton).
    private checkSkeleton(): string | null {
        const theirs = findCaseless(this.data, "skeletons", "human.ske");
        if (theirs === null) return "THPS4's skeletons\\human.ske not found";
        let ours: Buffer | null = null;
        const loose = findCaseless(this.options.thug2, "Data", "skeletons", `${SKELETON}.ske.xbx`);
        if (loose !== null) ours = fs.readFileSync(loose);
        else {
            const pre = findCaseless(this.options.thug2, "Data", "pre", "skeletons.prx");
            if (pre !== null) ours = prx.find(pre, `skeletons\\${SKELETON}.ske.xbx`);
        }
        if (ours === null) return `THUG2's Data\\skeletons\\${SKELETON}.ske.xbx not found`;
        return skeletonMismatch(fs.readFileSync(theirs), ours);
    }

    text(value: number): string {
        return this.names.get(value) ?? `#${hex8(value)}`;
    }

    // Our name for a THPS4 name (a valid NeverScript name).
    static ours(text: string): string {
        return PREFIX + text.replace(/[^A-Za-z0-9_]/g, "_");
    }

    // The globals this module may make for `array`'s people (ours(<THPS4 name>)): every THPS4 profile's, part's and
    // scaling global's, and THPS4_<model> of the array's ped models. Names nothing else may take: the career renames
    // THPS4's goal files' scripts thps4_<name>, a checksum of the same text - pro_anims.qb's script Ped_Ollie made
    // thps4_Ped_Ollie, College's ollie peds' profile THPS4_ped_ollie (of their model): one global, the script won, the
    // peds' profile wasn't a structure and the game crashed creating them (round C4ANIM). The career takes the names
    // of every level's arrays (thps4_levels allPeopleNames): the profiles are one shared file (round C4PEDCRASH).
    ownNames(array: readonly qb.QbValue[]): Set<number> {
        const out = new Set<number>();
        const add = (text: string): void => {
            out.add(checksum(Thps4Peds.ours(text)));
        };
        for (const k of this.profiles.keys()) add(this.text(k));
        add("default_male_anim_assets");
        add("default_female_anim_assets");
        for (const k of this.shapes.keys()) add(this.text(k));
        for (const list of this.parts.values()) for (const part of list) add(this.text(part.desc));
        for (const n of array) {
            const model = n instanceof Struct ? n.get("model") : undefined;
            if (typeof model === "string" && model !== "")
                add(
                    model
                        .replace(/\.skin$/i, "")
                        .split(/[\\/]/)
                        .at(-1) ?? model,
                );
        }
        return out;
    }

    // Round C4PEDANIM - the global THUG2's ped AI reads a THPS4 person's animations from (THUG2's Anim_Types tag:
    // SK6Ped_Utils.qb Ped_Utils_GetAnimName looks a role up in the ped's Anim_Types first, THUG2's default_M / F
    // tables after): [its name, its NeverScript]. THPS4's own assets of the sex (Sk4_PedAnim.qb - the same roles THUG2's
    // tables grew from), its one `Walk` as THUG2's WalkAnims and its IdleAnims as THUG2's StandAnims. Without it THUG2's
    // ped AI asked for THUG2's names - Ped_M_Walk2..4, the runs, the idles - each loaded as a THPS4 animation of its
    // role, while the path speed came from THUG2's AnimTagTable MovementSpeed of THUG2's name (Ped_M_Walk4: 121.7
    // inches a second): THPS4's one stride slid along at up to twice its pace.
    static animAssetsName(female: boolean): string {
        return Thps4Peds.ours(female ? "default_female_anim_assets" : "default_male_anim_assets");
    }
    animAssetsText(female: boolean): string {
        const theirs = this.animAssets.get(female);
        if (theirs === undefined)
            throw new FormatError(`THPS4's Sk4_PedAnim.qb: no default_${female ? "fe" : ""}male_anim_assets`);
        const key = (text: string): Name => {
            const value = checksum(text);
            if (!this.names.has(value)) this.names.set(value, text);
            return new Name(value);
        };
        const entries = [...theirs.entries];
        const walk = theirs.get("Walk");
        if (walk instanceof Name && theirs.get("WalkAnims") === undefined) entries.push([key("WalkAnims"), [walk]]);
        const idles = theirs.get("IdleAnims");
        if (idles !== undefined && theirs.get("StandAnims") === undefined) entries.push([key("StandAnims"), idles]);
        const types = new Struct([[key("Anim_Types"), new Struct(entries)]]);
        return `${Thps4Peds.animAssetsName(female)} = ${qb.toNs(types, this.names)}\n`;
    }

    // Whether a name is an animation THUG2 or THPS4's people have.
    isAnim(name: number): boolean {
        return this.options.thug2Anims.has(name) || this.male.has(name) || this.female.has(name);
    }

    // --- models -----------------------------------------------------------------------------------------------------

    private modelFiles(rel: string): ModelFiles | null {
        return modelFilesIn(this.data, rel);
    }

    // THPS4's mesh ("models/ped_m/head01.skin" - a part's; or a node's Model, without "models/") converted: our mesh
    // name, or null (the reason in failures).
    model(mesh: string): string | null {
        const rel = mesh
            .replaceAll("\\", "/")
            .replace(/^models\//i, "")
            .toLowerCase();
        if (this.models.has(rel)) return this.models.get(rel)!;
        let out: string | null = null;
        const files = this.modelFiles(rel);
        if (files === null) {
            this.failures.set(mesh, "its files aren't in THPS4's models folder");
        } else {
            try {
                const converted = convertModel(files, mesh);
                // (round C4SCHCRASH: always named with its .skin - the engine picks a file's loader by its extension,
                // and San Francisco's bare model="testped" made "models/THPS4_Peds/testped": no loader, a null asset,
                // the level crashed in PreloadPedestrians. Its files are <mesh without .skin>.skin.xbx either way.)
                out = `models/${MODELS}/${rel.replace(/\.skin$/, "")}.skin`;
                this.pending.set(out, converted);
            } catch (e) {
                if (!(e instanceof Error)) throw e;
                this.failures.set(mesh, e.message);
            }
        }
        this.models.set(rel, out);
        return out;
    }

    // --- profiles ---------------------------------------------------------------------------------------------------

    // A random part as THPS4 picks them: not no_random, for the level (level_specific / exclude_from_levels: its load
    // script).
    private pick(list: string, seed: string, level: number): Part | null {
        const all = (this.parts.get(list) ?? []).filter(
            (p) => p.random && (p.only === null || p.only.has(level)) && !p.exclude.has(level),
        );
        return all.length ? all[checksum(seed) % all.length]! : null;
    }

    // A ped node's own person: its THPS4 profile (by checksum) or its whole Model, our profile and the rig - or null
    // when THPS4 hasn't it or a model can't be converted (the port gives the ped a THUG2 profile then). `female`: the
    // node is THPS4's woman (SkeletonName=Ped_f / AnimName=animload_ped_f); `level`: the level's THPS4 code (Load_<lvl>
    // picks its random parts).
    resolve(
        profileValue: number | null,
        model: string | null,
        nodeName: string,
        female: boolean,
        level: string,
    ): OwnPed | null {
        if (this.unusable !== null) return null;
        const load = checksum(`load_${level}`);
        if (profileValue !== null && this.profiles.has(profileValue)) {
            const profile = this.profiles.get(profileValue)!;
            const profileText = this.text(profileValue);
            const keys = profile.entries
                .filter(([k]) => k !== null)
                .map(([k]) => (this.names.get(k!.value) ?? "").toLowerCase());
            const woman = female || keys.some((k) => k.startsWith("ped_f_"));
            const random = profile.entries.some(
                ([k, v]) => k !== null && v instanceof Struct && v.hasFlag("randomized_desc_id"),
            );
            const variant = random ? (checksum(nodeName) % VARIANTS) + 1 : 0;
            const name = `${Thps4Peds.ours(profileText)}${variant ? `_${level.toLowerCase()}_${variant}` : ""}`;
            return this.cached(`${name}|${woman}`, () => this.make(profileText, profile, name, woman, load));
        }
        if (model !== null && model !== "") {
            const stem =
                model
                    .replace(/\.skin$/i, "")
                    .split(/[\\/]/)
                    .at(-1) ?? model;
            const name = Thps4Peds.ours(stem);
            return this.cached(`${name}|${female}`, () => {
                const mesh = this.model(model);
                if (mesh === null) return null;
                this.addPart("ped_body", name, mesh);
                this.outProfiles.set(name, `${name} = {\n    ped_body={desc_id=${name}}\n}`);
                return { profile: name, rig: female ? pedRigs.THPS4_FEMALE : pedRigs.THPS4_MALE, skater: false };
            });
        }
        return null;
    }

    private cached(key: string, make: () => OwnPed | null): OwnPed | null {
        if (!this.resolved.has(key)) this.resolved.set(key, make());
        return this.resolved.get(key)!;
    }

    private addPart(list: string, desc: string, mesh: string): void {
        if (!this.outParts.has(list)) this.outParts.set(list, new Map());
        this.outParts.get(list)!.set(desc, `{\n    desc_id=${desc}\n    mesh="${mesh}"\n    no_random\n}`);
    }

    private make(profileText: string, profile: Struct, name: string, female: boolean, level: number): OwnPed | null {
        const rest: string[] = []; // scale / body_shape
        const parts: [string, Part][] = [];
        for (const [k, v] of profile.entries) {
            if (k === null) continue;
            const key = (this.names.get(k.value) ?? "").toLowerCase();
            if (key === "scale") {
                rest.push(`    scale=${qb.toNs(v, this.names, 1)}`);
                continue;
            }
            if (key === "body_shape") {
                // (THPS4's scaling.qb global, by THPS4's bone names: brought as THPS4_<name>)
                const shape = v instanceof Name ? this.shapes.get(v.value) : undefined;
                if (shape instanceof Struct) {
                    const global = Thps4Peds.ours(this.text((v as Name).value));
                    this.outProfiles.set(global, `${global} = ${qb.toNs(shape, this.names)}`);
                    rest.push(`    body_shape=${global}`);
                }
                continue;
            }
            if (!(v instanceof Struct)) continue;
            let part: Part | null;
            const desc = v.get("desc_id");
            if (desc instanceof Name) {
                part = (this.parts.get(key) ?? []).find((p) => p.desc === desc.value) ?? null;
                if (part === null) {
                    this.failures.set(`${profileText}: ${key} ${this.text(desc.value)}`, "no such part");
                    return null;
                }
            } else {
                part = this.pick(key, `${name}/${key}`, level);
                if (part === null) {
                    this.failures.set(`${profileText}: ${key}`, "no random parts");
                    return null;
                }
            }
            parts.push([key, part]);
        }
        const lines: string[] = [];
        for (const [key, part] of parts) {
            const list = key === "ped_board" ? (female ? "ped_f_accessories" : "ped_m_accessories") : LIST_OF[key];
            if (list === undefined) {
                this.failures.set(`${profileText}: ${key}`, "a part list THUG2 hasn't");
                return null;
            }
            const mesh = this.model(part.mesh);
            if (mesh === null) return null;
            const desc = Thps4Peds.ours(this.text(part.desc));
            this.addPart(list, desc, mesh);
            lines.push(`    ${list}={desc_id=${desc}}`);
        }
        this.outProfiles.set(name, `${name} = {\n${[...lines, ...rest].join("\n")}\n}`);
        const skater = parts.some(([key, part]) => key === "ped_board" && /skateboard/i.test(part.mesh));
        return { profile: name, rig: female ? pedRigs.THPS4_FEMALE : pedRigs.THPS4_MALE, skater };
    }

    // --- animations -------------------------------------------------------------------------------------------------

    // THPS4's animations under a reference: desc -> file (its base set first, then the rest).
    private catalogue(ref: string): Map<number, string> {
        const want = checksum(ref);
        const base = checksum(ref.toLowerCase() === MALE_REF.toLowerCase() ? "animload_human" : "animload_Ped_F");
        const out = new Map<number, string>();
        const sets = [...this.sets.entries()]
            .filter(([, s]) => s.ref === want)
            .sort(([a], [b]) => (a === base ? 0 : 1) - (b === base ? 0 : 1));
        for (const [, s] of sets) for (const [d, f] of s.anims) if (!out.has(d) && this.animFile(f)) out.set(d, f);
        return out;
    }

    // THPS4's file of an animation it loads (animFileIn).
    animFile(name: string): string | null {
        return animFileIn(this.data, name);
    }

    private ourFile(file: string): string {
        // "anims\\Ped_M\\x.ska" -> "anims\\THPS4\\Ped_M\\x.ska"
        const rel = file.replaceAll("/", "\\").replace(/^anims\\/i, "");
        const ours = `anims\\${ANIMS}\\${rel}`;
        this.animFiles.set(ours.toLowerCase(), file);
        return ours;
    }

    private loads(ref: string, anims: Iterable<[number, string]>): string {
        const lines = [`    SetReferenceChecksum ${ref}`];
        for (const [desc, file] of anims) {
            const name = qb.nameText(desc, this.names);
            lines.push(`    LoadAnim name="${this.ourFile(file).replaceAll("\\", "\\\\")}" descChecksum=${name}`);
        }
        lines.push("    SetReferenceChecksum 0");
        return lines.join("\n");
    }

    // The man's / woman's base set: THPS4's ped animations (its Ped_ folders) of the set, `default`, and every
    // animation THUG2's ped AI names (THPS4's of that name, else one of the same role) - its skating peds' too when
    // `skaters`. `more`: names the level's people need besides. The skeleton loaded first (either set may be alone).
    baseScript(female: boolean, more: Iterable<number> = [], skaters = false): string {
        const rig = female ? pedRigs.THPS4_FEMALE : pedRigs.THPS4_MALE;
        const wanted = this.baseWanted(female, more, skaters);
        const skeleton = `    LoadSkeleton name="skeletons/${SKELETON}.ske" ${rig.skeleton}\n`;
        return `script ${rig.anims} {\n${skeleton}${this.loads(rig.reference ?? rig.skeleton, wanted)}\n}\n`;
    }

    // Every animation THPS4 loads under the man's / woman's reference whose file is there: desc -> file.
    catalogueOf(female: boolean): ReadonlyMap<number, string> {
        return female ? this.female : this.male;
    }

    private baseWanted(female: boolean, more: Iterable<number>, skaters: boolean): Map<number, string> {
        const cat = female ? this.female : this.male;
        const base = this.sets.get(checksum(female ? "animload_Ped_F" : "animload_human"));
        const wanted = new Map<number, string>();
        for (const [d, f] of base?.anims ?? []) {
            const folder = f.replaceAll("/", "\\").split("\\")[1]?.toLowerCase() ?? "";
            if ((folder.startsWith("ped_") || d === checksum("default")) && this.animFile(f)) wanted.set(d, f);
        }
        const idle = checksum(IDLE[female ? 1 : 0]);
        for (const d of [...this.pedAi, ...(skaters ? this.skaterAi : []), ...more]) {
            if (wanted.has(d)) continue;
            const own = cat.get(d);
            if (own !== undefined) {
                wanted.set(d, own);
                continue;
            }
            const text = this.names.get(d) ?? "";
            const role = ROLES.find(([re]) => re.test(text));
            const target = role === undefined ? idle : checksum(role[female ? 2 : 1]);
            const file = cat.get(target) ?? cat.get(idle);
            if (file === undefined) throw new FormatError(`THPS4's ${IDLE[female ? 1 : 0]} not found`);
            wanted.set(d, file);
        }
        return wanted;
    }

    // A THPS4 animation set (animload_ped_photo...) under our name and reference: [our script's name, its
    // NeverScript], or null when it isn't a men's or women's set.
    extraScript(set: number): [string, string] | null {
        const s = this.sets.get(set);
        if (s === undefined) return null;
        const rig =
            s.ref === checksum(MALE_REF)
                ? pedRigs.THPS4_MALE
                : s.ref === checksum(FEMALE_REF)
                  ? pedRigs.THPS4_FEMALE
                  : null;
        if (rig === null) return null;
        const name = `animload_${Thps4Peds.ours(s.name.replace(/^animload_/i, ""))}`;
        const anims = s.anims.filter(([, f]) => this.animFile(f) !== null);
        return [name, `script ${name} {\n${this.loads(rig.reference ?? rig.skeleton, anims)}\n}\n`];
    }

    // THPS4's standard key tables (keyTablesIn).
    keyTables(): { q: Buffer; t: Buffer } {
        return keyTablesIn(this.data);
    }

    // --- output -----------------------------------------------------------------------------------------------------

    // The models and animations used so far into the staging folder, and its peds.json. Returns a report line.
    write(staging: string): string {
        let bytes = 0;
        for (const [mesh, files] of this.pending) bytes += writeModel(staging, mesh, files);
        let anims = 0;
        const tables = this.animFiles.size ? this.keyTables() : null;
        for (const [ours, theirs] of [...this.animFiles].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
            const file = this.animFile(theirs);
            if (file === null) throw new FormatError(`THPS4's ${theirs} not found`);
            const data = untableAnim(fs.readFileSync(file), tables!.q, tables!.t, theirs);
            const target = path.join(staging, ...`${ours}.xbx`.split(/[\\/]/));
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, data);
            bytes += data.length;
            anims += 1;
        }
        const cas: Record<string, string[]> = {};
        for (const [list, entries] of this.outParts) cas[list] = [...entries.values()];
        pedModels.writeAdditions(staging, { cas, profiles: [...this.outProfiles.values()] });
        return (
            `THPS4's people: ${this.outProfiles.size} profiles / shapes, ${this.pending.size} models, ${anims} ` +
            `animations (${(bytes / 1048576).toFixed(1)} MB); not converted: ${this.failures.size}`
        );
    }
}

// What a level's people became (ownPeople): the nodes given THPS4's own person (their rigs, for pedRigs.fixPedRigs),
// the sexes and skating sexes whose base sets the level loads, the Extra_Anims sets made.
export interface OwnPeople {
    rigs: Map<Struct, pedRigs.Rig>;
    sexes: Set<boolean>; // (female?)
    skaters: Set<boolean>;
    extras: Map<string, string>; // our set's name -> its NeverScript
}

const HUMAN_SOURCE = new Set(["human", "ped_f"].map(checksum));

// THPS4's node (Class=Pedestrian on its human skeleton) as THPS4's own person: [the person, its Extra_Anims set made
// (our name, NeverScript) or null] - or null when it isn't a person or its profile / model doesn't convert.
function personOf(peds: Thps4Peds, source: Struct, level: string): [OwnPed, [string, string] | null] | null {
    const cls = source.get("Class");
    if (!(cls instanceof Name && cls.value === checksum("Pedestrian"))) return null;
    const skeleton = source.get("SkeletonName") ?? source.get("skeletonName");
    if (!(skeleton instanceof Name && HUMAN_SOURCE.has(skeleton.value))) return null;
    const anims = source.get("AnimName");
    const female =
        skeleton.value === checksum("ped_f") || (anims instanceof Name && anims.value === checksum("animload_ped_f"));
    const profile = source.get("profile");
    const model = source.get("model");
    const nodeName = source.get("Name");
    const own = peds.resolve(
        profile instanceof Name ? profile.value : null,
        typeof model === "string" ? model : null,
        nodeName instanceof Name ? peds.text(nodeName.value) : "",
        female,
        level,
    );
    if (own === null) return null;
    const extra = source.get("Extra_Anims");
    return [own, extra instanceof Name ? peds.extraScript(extra.value) : null];
}

function need(out: OwnPeople, own: OwnPed, extra: [string, string] | null): void {
    const woman = own.rig === pedRigs.THPS4_FEMALE;
    out.sexes.add(woman);
    if (own.skater) out.skaters.add(woman);
    if (extra !== null) out.extras.set(extra[0], extra[1]);
}

export const noPeople = (): OwnPeople => ({ rigs: new Map(), sexes: new Set(), skaters: new Set(), extras: new Map() });

// The level's human peds (converted: THUG2 nodes, Class=Pedestrian, a profile, named as THPS4's node they come from)
// made THPS4's own people where THPS4's node names a profile or model that converts: the profile ours, the node's
// Extra_Anims our set of it (or none); the others keep their THUG2 profile. `level`: THPS4's level folder (its
// Load_<level> picks the random parts). Added to `out` (default: a new one).
export function ownPeople(
    peds: Thps4Peds,
    converted: readonly Struct[],
    array: readonly qb.QbValue[],
    names: Map<number, string>,
    level: string,
    out: OwnPeople = noPeople(),
): OwnPeople {
    const sources = new Map<number, Struct>();
    for (const n of array) {
        const v = n instanceof Struct ? n.get("Name") : undefined;
        if (v instanceof Name && !sources.has(v.value)) sources.set(v.value, n as Struct);
    }
    const key = (text: string): Name => {
        const value = checksum(text);
        if (!names.has(value)) names.set(value, text);
        return new Name(value);
    };
    const set = (node: Struct, k: string, value: Name): void => {
        const c = checksum(k);
        const at = node.entries.findIndex(([e]) => e !== null && e.value === c);
        if (at >= 0) node.entries[at] = [node.entries[at]![0], value];
        else node.entries.push([key(k), value]);
    };
    for (const node of converted) {
        const cls = node.get("Class");
        const nodeName = node.get("Name");
        if (!(cls instanceof Name && cls.value === checksum("Pedestrian")) || !(node.get("profile") instanceof Name))
            continue;
        const source = nodeName instanceof Name ? sources.get(nodeName.value) : undefined;
        const person = source === undefined ? null : personOf(peds, source, level);
        if (person === null) continue;
        const [own, extra] = person;
        set(node, "profile", key(own.profile));
        out.rigs.set(node, own.rig);
        need(out, own, extra);
        node.remove("Extra_Anims");
        if (extra !== null) node.entries.push([key("Extra_Anims"), key(extra[0])]);
        // (round C4TPOSE: the person rests in its sex's THPS4 idle - THUG2's DefaultAnimName, cycled from its creation
        // until a script plays something - not in the set's `default`, THPS4's bind pose. THPS4's goal pros play
        // nothing until the skater comes within 120 feet (pro_anims.qb GenericProWaiting), and its scripted people
        // nothing before their first Obj_PlayAnim: College's race3 pro and Your Buddy stood in a T-pose across the
        // quad. THUG2's own goal editor peds rest the same way - DefaultAnimName=WStandIdle1.)
        set(node, "DefaultAnimName", key(IDLE[own.rig === pedRigs.THPS4_FEMALE ? 1 : 0]));
    }
    return out;
}

// The animations THPS4's node `source` can have as THPS4's own person (personOf): every animation THPS4 loads under its
// sex's reference (allanims.qb: animload_human's and every set under it - Ped_BP, Ped_Frat, the skater's; THPS4 loaded
// a level's sets under one reference, so its people played each other's) - or null when it isn't one (an animal, a
// profile that doesn't convert: THUG2's sets, not known here). The career keeps a ped animation command only where
// every object running it can have every animation it names (thps4_career.ts animRewrites), and the level loads those
// it names (animScripts' `more`): one a set hasn't plays the set's `default`, THPS4's bind pose (round C4ANIM).
export function nodeAnims(peds: Thps4Peds, source: Struct, level: string): Set<number> | null {
    const person = personOf(peds, source, level);
    if (person === null) return null;
    return new Set(peds.catalogueOf(person[0].rig === pedRigs.THPS4_FEMALE).keys());
}

// The animation sets every person of THPS4's node array needs added to `out` - the career's peds too (thps4_career.ts
// makes them after the level's .qb, whose load_level_anims is the one that loads ped animations).
export function arrayNeeds(peds: Thps4Peds, array: readonly qb.QbValue[], level: string, out: OwnPeople): void {
    for (const n of array) {
        const person = n instanceof Struct ? personOf(peds, n, level) : null;
        if (person !== null) need(out, ...person);
    }
}

// (round CAREERSHOP2) The sets THPS4's skinned objects on its people's skeleton need (thps4_animals.ts Thps4Animals.skinned:
// a GameObject drawn as its skin, its AnimName our set of its sex's) added to `out`: the level loads them as its people's.
export function skinnedObjectNeeds(array: readonly qb.QbValue[], out: OwnPeople): void {
    for (const n of array) {
        if (!(n instanceof Struct)) continue;
        const cls = n.get("Class");
        if (cls instanceof Name && cls.value === checksum("Pedestrian")) continue;
        const skeleton = n.get("SkeletonName") ?? n.get("skeletonName");
        const model = n.get("model") ?? n.get("Model");
        if (!(skeleton instanceof Name && HUMAN_SOURCE.has(skeleton.value))) continue;
        if (typeof model !== "string" || !/\.skin\0*$/i.test(model)) continue;
        const anims = n.get("AnimName");
        out.sexes.add(anims instanceof Name && anims.value === checksum("animload_ped_f"));
    }
}

// The level's animation scripts of its THPS4 people (NeverScript) and the names load_level_anims runs. `more`: names
// whose THPS4 animations the base sets load besides (the career's - thps4_career.ts CareerLevel.animNames; a name that
// isn't one of the sex's animations is skipped).
export function animScripts(peds: Thps4Peds, own: OwnPeople, more: Iterable<number> = []): [string, string[]] {
    const parts: string[] = [];
    const load: string[] = [];
    const wanted = [...more];
    for (const female of [false, true]) {
        if (!own.sexes.has(female)) continue;
        const cat = peds.catalogueOf(female);
        parts.push(
            peds.baseScript(
                female,
                wanted.filter((d) => cat.has(d)),
                own.skaters.has(female),
            ),
        );
        load.push((female ? pedRigs.THPS4_FEMALE : pedRigs.THPS4_MALE).anims);
    }
    for (const [name, text] of [...own.extras].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
        parts.push(text);
        load.push(name);
    }
    return [parts.join(""), load];
}

// Round C4PEDANIM - THPS4's people THUG2's ped AI drives (a node of `nodes` that `own` made THPS4's person, whose
// TriggerScript is one of `scripts`: peds_cars' / thps4_walkers' `Ped_InitAI [stand]`) given THPS4's animations by role
// (Thps4Peds.animAssetsText - THUG2's Anim_Types, set as a tag by SK4_PedScript's SetTags <...>) and, walking, THPS4's
// path speed (`speed=` - ped_initialize_movement's Obj_SetPathVelocity <speed> fps; THPS4's own walkers' 5 feet a
// second). THUG2's ped AI then sets the speed again from the walk's AnimTagTable MovementSpeed when THUG2 has one for
// that name (Ped_M_Walk1: THPS4's same 1.07 s stride), else keeps THPS4's. Skating peds keep THUG2's skating roles.
// Returns the sexes (female?) whose assets the level must define and how many people were given them.
export function pedAiRoles(
    peds: Thps4Peds,
    own: OwnPeople,
    nodes: readonly Struct[],
    scripts: Map<string, string>,
    names: ReadonlyMap<number, string>,
): { sexes: Set<boolean>; people: number } {
    const sexes = new Set<boolean>();
    const done = new Set<string>();
    for (const node of nodes) {
        const rig = own.rigs.get(node);
        const trigger = node.get("TriggerScript");
        if (rig === undefined || !(trigger instanceof Name)) continue;
        const script = names.get(trigger.value) ?? "";
        const body = scripts.get(script);
        if (body === undefined || done.has(script) || !/^\s*Ped_InitAI\b/.test(body) || /\bskater\b/i.test(body))
            continue;
        const female = rig === pedRigs.THPS4_FEMALE;
        const speed = /\bstand\b/i.test(body) ? "" : ` speed=${peds.walkSpeed}`;
        scripts.set(script, `${body.trimEnd()} ${Thps4Peds.animAssetsName(female)}${speed}`);
        done.add(script);
        sexes.add(female);
    }
    return { sexes, people: done.size };
}
