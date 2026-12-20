// NOT ORIGINAL - THPS4's vehicle models (Game\data\models\<path>mdl.dat / tex.dat / col.dat / .qb) as THUG2's model
// files, for the THPS4 Vehicle nodes the port keeps as THUG2 Vehicles (thps4_scripts.ts, round VEH).
//
// A THUG2 Vehicle (spawn_automobile 0x00578170 -> THUG2's car_add_components, scripts\game\ped.qb) draws
// models\<model> (a model path is used as it is - make_model_file_name 0x00487A70), collides with that model's
// collision (collision component, CollisionMode=Geometry: the model asset's collision - ContactShapeModule::
// set_up_hit_shape 0x0041C890), and loads models\<model> with .qb for its node array (nodearray component 0x00427F20:
// the array named <file>_NodeArray), whose RailNodes its rail manager moves with it and whose ObjectHooks its skitch
// component hangs the skater on. THUG2's own models of THPS4's vehicles are THPS4's files in THUG2's form, measured on
// Veh_BusUK (THPS4's Game\data\models\Veh\Veh_BusUK against THUG2's Data\models\veh\Veh_BusUK):
//   - .mdl.xbx: the same sectors (checksums, bones, flags, boxes) in THUG2's scene layout, the vertex colours' rgb
//     halved (THPS4's 200 -> THUG2's 100: 255 = full -> 128 = full, as the converted levels'), and THPS4's hierarchy
//     (the 6 objects after the sectors: checksum, parent, index, 4x4 matrix) byte for byte;
//   - .qb: THPS4's node array as it is - the legacy Position key, the rails, object hooks and level geometry entries;
//   - car skeleton: THPS4's car.ske and THUG2's car.ske.xbx have the same 6 bones (names, parents) - the sectors' bone
//     numbers mean the same in both (the shadow, the body, four wheels), so a car keeps its skeletonName=car and THUG2's
//     car physics component spins its wheels (AutomobileDynamicsModule, car_physics.h).
// Written to <staging>\models\thps4\<THPS4's path> - never a path of THUG2's own (THUG2 ships veh\veh_busuk,
// veh\veh_taxiuk... of its own, which the overlay would replace for every level) - and copied into the overlay's
// models folder by make_menu_level (thug2-level-converter-core level_port/ported_levels.ts).

import * as fs from "node:fs";
import * as path from "node:path";
import * as common from "thug2-level-converter-core/level_port/common.ts";
import { recordDrop } from "thug2-level-converter-core/level_port/drop_audit.ts";
import * as geometry from "thug2-level-converter-core/level_port/geometry.ts";
import * as nodes from "thug2-level-converter-core/level_port/nodes.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import * as tex from "thug2-level-converter-core/level_port/tex.ts";
import * as thug2Col from "thug2-level-converter-core/level_port/thug2_col.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { findPath, resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { hex8 } from "thug2-level-converter-core/lib/text.ts";
import { installPath } from "./install_path.ts";
import * as thps4 from "./thps4.ts";

// The folder under the overlay's models (and the node's model path's first part).
export const MODELS_FOLDER = "thps4";

export interface Model {
    scene: thps4.Scene;
    textures: tex.TexFile;
    col: thps4.ColFile | null;
    nodeArray: qb.QbFile | null; // the model's .qb (its node array: rails, object hooks...)
    qbData?: Buffer; // that file's bytes (its scripts: modelScripts)
    boned: boolean; // sectors on bones (THPS4's cars and trams: the car skeleton's shadow, body and wheels)
}

// The node's model in THUG2: models\thps4\<THPS4's path, lower case> (".mdl" kept: a path is used as it is).
// (round C4CASHLVL: the file's name under STEM_PREFIX. THPS4's cars and THUG2's own have the same stems - veh_transam,
// veh_minivan - and the engine names a model's node array <stem>_NodeArray, a global whose name is a checksum that
// ignores case: both loaded in one level (Chicago's cars and its THUG2 traffic), the second took the first's symbol and
// the rail manager read an array that was freed - the level crashed as it loaded. A model of THPS4's is a name of its
// own, as every name in the game's one namespace must be)
export const STEM_PREFIX = "thps4_";
export function thug2ModelName(file: string): string {
    const path = file.toLowerCase().replaceAll("/", "\\");
    const slash = path.lastIndexOf("\\");
    return `${MODELS_FOLDER}\\${path.slice(0, slash + 1)}${STEM_PREFIX}${path.slice(slash + 1)}`;
}

// os.path.splitext(p)[0]
function withoutExtension(p: string): string {
    const slash = Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/"));
    const dot = p.lastIndexOf(".");
    return dot <= slash ? p : p.slice(0, dot);
}

// A file of `dir` named `name` (case ignored), or else the one whose name `name` begins with, the longest: THPS4's
// install has some long names cut short (Levels\Cnv\Veh_CnvBigCoaster_Body2\Veh_CnvBigCoaster_Body2mdl.da, ...Head2
// and Levels\Lon\Veh_ElephantTruck_Wheel - 29 characters of 30), the files the game names in full.
// (round C4RULES: cut anywhere past the install's limit - DISC_NAME_LIMIT characters -, not only the extension's last two:
// anims\Ped_Ranger\Ped_Ranger_DriveEasyFromDriveM is Ped_Ranger_DriveEasyFromDriveManicska.dat, the tram drivers'
// (Alcatraz's alc_TramDriver, Zoo's Zoo_TramDriver) Obj_CycleAnim of it was left out, the animation not found)
export const DISC_NAME_LIMIT = 29;
export function findModelFile(dir: string, name: string): string | null {
    const wanted = name.toLowerCase();
    let best: string | null = null;
    for (const e of fs.readdirSync(dir)) {
        const have = e.toLowerCase();
        if (have === wanted) return path.join(dir, e);
        if (
            wanted.startsWith(have) &&
            (have.length >= wanted.length - 2 || have.length >= DISC_NAME_LIMIT) &&
            (best === null || e.length > best.length)
        )
            best = e;
    }
    return best === null ? null : path.join(dir, best);
}

export class VehicleModels {
    // THPS4's vehicle models, read once each.
    readonly modelsDir: string;
    private readonly cache = new Map<string, Model | null>();

    // (round FLOATGOAL) The model's scripts its nodes hand the skater (modelScripts) - a new Source each time: a
    // translation edits its sources (thps4_run_on_object.ts, the career's renames); null: none.
    scripts(file: string, fix: (data: Buffer) => Buffer): ModelScripts | null {
        const model = this.model(file);
        return model === null ? null : modelScripts(model, file, fix);
    }

    constructor(thps4Dir: string) {
        this.modelsDir = installPath(resolveInstall(thps4Dir, "thps4"), "data", "models");
    }

    model(file: string): Model | null {
        const k = file.toLowerCase();
        if (!this.cache.has(k)) {
            const parts = withoutExtension(file).split(/[\\/]/);
            const stem = parts.at(-1)!;
            const dir = findPath(this.modelsDir, ...parts.slice(0, -1));
            let found: Model | null = null;
            const mdl = dir === null ? null : findModelFile(dir, `${stem}mdl.dat`);
            const texFile = dir === null ? null : findModelFile(dir, `${stem}tex.dat`);
            if (dir !== null && mdl !== null && texFile !== null) {
                const scene = thps4.readScene(fs.readFileSync(mdl), mdl);
                const colFile = findModelFile(dir, `${stem}col.dat`);
                const qbFile = findModelFile(dir, `${stem}.qb`);
                const qbData = qbFile === null ? undefined : fs.readFileSync(qbFile);
                found = {
                    scene,
                    textures: tex.readTex(fs.readFileSync(texFile), texFile),
                    col: colFile === null ? null : thps4.readCol(fs.readFileSync(colFile), colFile),
                    nodeArray: qbFile === null ? null : new qb.QbFile(qbData!, qbFile),
                    ...(qbData === undefined ? {} : { qbData }),
                    boned: scene.sectors.some((s) => s.bone >= 0),
                };
            }
            this.cache.set(k, found);
        }
        return this.cache.get(k)!;
    }

    plan(
        array: readonly qb.QbValue[],
        names: ReadonlyMap<number, string>,
        movingNames: ReadonlySet<number>,
    ): Map<number, string> {
        // {node name: THPS4 model path} for the Vehicle nodes whose model THPS4 has (not peds_cars.ts's cars).
        const out = new Map<number, string>();
        for (const node of array) {
            if (!(node instanceof Struct) || nodes.classOf(node, names) !== "vehicle") continue;
            const name = node.get("Name");
            const file = node.get("model");
            if (name instanceof Name && !movingNames.has(name.value) && typeof file === "string" && this.model(file)) {
                out.set(name.value, file);
            }
        }
        return out;
    }

    // (round C4SCHCRASH) peds_cars.ts's cars - THUG2's Car_Generic01 driving a THPS4 car node's path - wear THPS4's
    // model too, under its own name (thug2ModelName), wherever THPS4 has it on the car skeleton they drive with: they
    // set the model only to THUG2's file of the same path (or THUG2's sedan), and the engine loads a Vehicle's model
    // with its <stem>.qb as a node array - THUG2's Veh_SUV.qb defines no Veh_SUV_NodeArray (its array is
    // Veh_SUV_MUSK's), so College's TRG_Car_Random_South02 on veh\veh_suv\veh_suv.mdl crashed the level's
    // PreloadModels once THPS4's own veh_suv array no longer stood in under the same name (round C4CASHLVL).
    // `moving`'s cars get the model; returned: {node name: THPS4 model path} for the converter to write the files.
    useOwnModels(
        moving: readonly Struct[],
        array: readonly qb.QbValue[],
        names: ReadonlyMap<number, string>,
    ): Map<number, string> {
        const thps4Model = new Map<number, string>();
        for (const node of array) {
            if (!(node instanceof Struct) || nodes.classOf(node, names) !== "vehicle") continue;
            const name = node.get("Name");
            const file = node.get("model");
            if (name instanceof Name && typeof file === "string") thps4Model.set(name.value, file);
        }
        const out = new Map<number, string>();
        for (const node of moving) {
            const name = node.get("Name");
            if (!(name instanceof Name) || nodes.classOf(node, names) !== "vehicle") continue;
            const file = thps4Model.get(name.value);
            if (file === undefined || this.model(file)?.boned !== true) continue;
            node.set("model", thug2ModelName(file));
            out.set(name.value, file);
        }
        return out;
    }
}

// THPS4's scene of a model in THUG2's form: every sector (convertScene's, which leaves sectors on bones out of a level,
// given them with their bone kept), the vertex colours halved, and THPS4's hierarchy after the sectors as it is.
export function modelScene(scene: thps4.Scene, warnings: string[]): thug2Scene.Scene {
    const unboned = scene.sectors.map((s) => ({ ...s, bone: -1 }));
    const out = geometry.convertScene({ sectors: unboned }, warnings, scene.materials.map(thps4.toThug2Material), true);
    if (out.sectors.length !== scene.sectors.length) throw new Error("convertScene left a model's sector out");
    out.sectors.forEach((s, i) => {
        s.bone = scene.sectors[i]!.bone;
    });
    if (scene.tail.length < 4) throw new Error("a THPS4 model without its hierarchy count");
    out.hierarchyCount = scene.tail.readInt32LE(0);
    out.tail = Buffer.from(scene.tail.subarray(4));
    return out;
}

// The keys and flags of the model's rails and object hooks THUG2 reads (CRailManager's AddNode; the hooks' Position) -
// as THUG2's own Veh_BusUK.qb keeps them (THPS4's legacy Position: the game reads it as the levels' nodes).
const RAIL_KEYS: ReadonlySet<number> = new Set(
    ["Position", "Pos", "Angles", "Name", "Class", "Type", "TerrainType"].map(checksum),
);
const RAIL_FLAGS: ReadonlySet<number> = new Set(["CreatedAtStart", "LipOverride", "DefaultLine"].map(checksum));
const NAME_KEY = checksum("Name");
const TRIGGER_KEY = checksum("TriggerScript");
const KEPT_CLASSES: ReadonlySet<string> = new Set(["railnode", "objecthook"]);

// (round FLOATGOAL) The scripts a model's nodes hand the skater, the way THUG2's engine runs them for an object of the
// model - both through the model's own node array (the nodearray component, node_components.cpp):
//   - a rail's TriggerScript, when the skater grinds it (core_grind.cpp trigger_rail_node: the rail node found by its
//     name - the model's rails are named under the model's stem, modelNodes);
//   - a collision object's, when the skater lands on or passes one of its trigger faces (flag 0x40): the trigger
//     component (trigger_component.cpp probe_touches_zone 0x00434BF0) looks the face's collision object name up in the
//     hit object's node array - the node of that name, whatever its class (THPS4's LevelGeometry / LevelObject
//     entries), its TriggerScript run on the skater.
// THPS4 runs them the same way: College's parade floats start and end their gaps there (Veh_Float_Sea's
// Veh_Float_SeaScript -> Sch_Float_Even: EndGap / StartGap). The port left every model's TriggerScripts out, so a gap
// on a moving object never started or ended. Such a node keeps its script, renamed under the model's stem as the
// rails are (two THPS4 models define the same script names: Jnk's cranes' TRG_Rl_Dck_Crne_B_RL_01Script), and the
// scripts are translated with the level's (their calls are the level's scripts: thps4_scripts.ts convert's / the
// career's roots) and written into the model's own .qb, where THPS4 has them (writeModel).
export const MODEL_SCRIPTS = "model"; // (the label of a model's scripts as a script_port.Source)

// The script `script` of the model `stem` under its THUG2 name.
export function modelScriptName(stem: string, script: string): string {
    return `${stem}_${script}`;
}

// Whether the model's node `node` hands its TriggerScript to the skater in THUG2 (above): a rail, or a node named as
// one of the model's collision objects.
function runsTrigger(node: Struct, names: ReadonlyMap<number, string>, collision: ReadonlySet<number>): boolean {
    if (!(node.get(TRIGGER_KEY) instanceof Name)) return false;
    if (nodes.classOf(node, names) === "railnode") return true;
    const name = node.get("Name");
    return name instanceof Name && collision.has(name.value);
}

// The model's collision objects' names.
function collisionNames(model: Model): Set<number> {
    return new Set((model.col?.objects ?? []).map((o) => o.checksum));
}

// The model's node array (its includes expanded) and its names, null without one.
function modelArray(model: Model, stem: string): [Struct[], Map<number, string>] | null {
    const q = model.nodeArray;
    const raw = q?.get(`${stem.startsWith(STEM_PREFIX) ? stem.slice(STEM_PREFIX.length) : stem}_NodeArray`);
    if (!Array.isArray(raw)) return null;
    const array = nodes.expandIncludes(raw, new Map(q!.globals.map(([k, v]) => [k.value, v])));
    return [array.filter((n): n is Struct => n instanceof Struct), new Map(q!.names)];
}

// The model's scripts its nodes hand the skater (runsTrigger) under their THUG2 names, as a script_port.Source labelled
// MODEL_SCRIPTS (the bodies as THPS4's file has them - their glyphs fixed by `fix` as the level's files are -, every
// other script of the file left out), and those names; null when the model hands none.
export interface ModelScripts {
    file: string; // THPS4's model path, lower case (the key writeModel's caller finds them by)
    source: scriptPort.Source;
    triggers: number[];
}
export function modelScripts(model: Model, file: string, fix: (data: Buffer) => Buffer): ModelScripts | null {
    const stem = withoutExtension(thug2ModelName(file)).split("\\").at(-1)!;
    const got = modelArray(model, stem);
    if (got === null || model.qbData === undefined) return null;
    const [array, names] = got;
    const collision = collisionNames(model);
    const wanted = new Set<number>();
    for (const node of array)
        if (runsTrigger(node, names, collision)) wanted.add((node.get(TRIGGER_KEY) as Name).value);
    const source = new scriptPort.Source(fix(model.qbData), MODEL_SCRIPTS);
    const bodies = new Map(source.scripts);
    source.scripts.clear();
    const triggers: number[] = [];
    for (const script of [...wanted].sort((a, b) => a - b)) {
        const body = bodies.get(script);
        if (body === undefined) continue;
        const own = modelScriptName(stem, source.names.get(script) ?? names.get(script) ?? hex8(script));
        source.scripts.set(checksum(own), body);
        source.names.set(checksum(own), own);
        triggers.push(checksum(own));
    }
    return triggers.length ? { file: file.toLowerCase(), source, triggers } : null;
}

// The model scripts of the Vehicles `plan` gives a THPS4 model ({node name: model path}): {node name: its model's}.
export function scriptsOfPlan(
    models: VehicleModels,
    plan: Iterable<readonly [number, string]>,
    fix: (data: Buffer) => Buffer,
): Map<number, ModelScripts> {
    const out = new Map<number, ModelScripts>();
    const byFile = new Map<string, ModelScripts | null>(); // (one Source a model: the nodes on it share it)
    for (const [node, file] of plan) {
        const k = file.toLowerCase();
        if (!byFile.has(k)) byFile.set(k, models.scripts(file, fix));
        const scripts = byFile.get(k)!;
        if (scripts !== null) out.set(node, scripts);
    }
    return out;
}

// The models' scripts a translation brought (`brought`: a level's or a career's scripts), taken out of it - they are
// written into their models' files (writeModel), not the level's: {model path (lower case): {script: its bytes}}.
export function takeModelScripts(
    brought: Map<number, Buffer>,
    models: Iterable<ModelScripts>,
): Map<string, Map<number, Buffer>> {
    const out = new Map<string, Map<number, Buffer>>();
    for (const m of models) {
        for (const script of m.triggers) {
            const body = brought.get(script);
            if (body === undefined) continue;
            brought.delete(script);
            if (!out.has(m.file)) out.set(m.file, new Map());
            out.get(m.file)!.set(script, body);
        }
    }
    return out;
}

export interface ModelNodes {
    arrayName: string;
    kept: Struct[];
    names: Map<number, string>;
    scriptsLeftOut: number; // TriggerScripts of nodes left out, or whose script wasn't brought (`scripts`)
    scriptsKept: number; // TriggerScripts kept (runsTrigger, their scripts brought)
    leftOut: Map<string, number>; // node classes left out (level geometry entries, the trains' sub-objects...)
    // The collision objects whose node keeps a TriggerScript (their names): the trigger component runs a node's script
    // when the skater passes through a trigger face (bit 0x40) of the collision object of its name, so those objects'
    // faces keep the bit (round ROCKET900: Carnival's Rock'n Rock'itz ride starts its 900 gap that way).
    triggerObjects: Set<number>;
}

// The model's node array for THUG2: its rails and object hooks (Links renumbered among them), and the nodes of its
// collision objects that hand the skater a script (runsTrigger) with their TriggerScripts - renamed under the model's
// stem, kept where `scripts` holds the script (its THUG2 name); the rest - level geometry entries without a script,
// which a Vehicle doesn't read, and sub-objects - left out. A collision object's node keeps its name: the trigger
// component looks the face's collision object name up.
export function modelNodes(model: Model, stem: string, scripts: ReadonlySet<number> = new Set()): ModelNodes {
    // (the engine finds a model's array by its file's stem: <stem>_NodeArray; the source's has THPS4's stem)
    const arrayName = `${stem}_NodeArray`;
    const got = modelArray(model, stem);
    const names = got === null ? new Map(model.nodeArray?.names ?? []) : got[1];
    const out: ModelNodes = {
        arrayName,
        kept: [],
        names,
        scriptsLeftOut: 0,
        scriptsKept: 0,
        leftOut: new Map(),
        triggerObjects: new Set(),
    };
    if (got === null) return out;
    const array = got[0];
    const collision = collisionNames(model);
    const scriptOf = (node: Struct): number | null => {
        if (!runsTrigger(node, names, collision)) return null;
        const script = (node.get(TRIGGER_KEY) as Name).value;
        const text = modelScriptName(stem, names.get(script) ?? hex8(script));
        if (!scripts.has(checksum(text))) return null;
        names.set(checksum(text), text);
        return checksum(text);
    };
    const index = new Map<number, number>();
    array.forEach((node, i) => {
        if (KEPT_CLASSES.has(nodes.classOf(node, names)) || scriptOf(node) !== null) index.set(i, index.size);
    });
    array.forEach((node, i) => {
        if (!index.has(i)) {
            const cls = nodes.classOf(node, names) || "unknown";
            out.leftOut.set(cls, (out.leftOut.get(cls) ?? 0) + 1);
            if (node.get("TriggerScript") !== undefined) out.scriptsLeftOut += 1;
            return;
        }
        const own = scriptOf(node);
        if (own !== null && !KEPT_CLASSES.has(nodes.classOf(node, names))) {
            // (a collision object's node: its name - the collision object's -, position and class, and its script)
            const entries: qb.Entry[] = node.entries.filter(
                ([k]) => k !== null && k.value !== TRIGGER_KEY && RAIL_KEYS.has(k.value),
            );
            entries.push([new Name(TRIGGER_KEY), new Name(own)]);
            out.scriptsKept += 1;
            const objectName = node.get(NAME_KEY);
            if (objectName instanceof Name) out.triggerObjects.add(objectName.value);
            out.kept.push(new Struct(entries));
            return;
        }
        // (round C4CASHLVL: a node's name is looked up in the game's one registry of node names, the level's and every
        // model's: THPS4's Carnival coasters' rails are all TRG_Rail01.., TRG_02.. in each of their models - the rail
        // manager's link lookup found the level's or another model's node of the name, whose links it has no slot for,
        // and the level crashed as it loaded. A model's nodes are named under the model's own stem, as THUG2's vehicles
        // (Veh_Bus_HI: TRG_Bus_HI_Rail01) have always been)
        const entries: qb.Entry[] = node.entries
            .filter(([k, v]) => (k === null ? v instanceof Name && RAIL_FLAGS.has(v.value) : RAIL_KEYS.has(k.value)))
            .map(([k, v]): qb.Entry => {
                if (k === null || k.value !== NAME_KEY || !(v instanceof Name)) return [k, v];
                const own = `${stem}_${names.get(v.value) ?? v.value.toString(16)}`;
                names.set(checksum(own), own);
                return [k, new Name(checksum(own))];
            });
        const links = node.get("Links");
        if (Array.isArray(links)) {
            const to = links
                .filter((l): l is number => typeof l === "number" && index.has(l))
                .map((l) => index.get(l)!);
            if (to.length) entries.push([new Name(checksum("Links")), to]);
        }
        // (round FLOATGOAL: a rail's TriggerScript kept where its script is brought - runsTrigger)
        if (own !== null) {
            entries.push([new Name(TRIGGER_KEY), new Name(own)]);
            out.scriptsKept += 1;
        } else if (node.get("TriggerScript") !== undefined) out.scriptsLeftOut += 1;
        out.kept.push(new Struct(entries));
    });
    return out;
}

export interface WriteOptions {
    faceFlags: (flags: number) => number; // THPS4's face flags in THUG2's meaning (the levels' collisionFlags)
    colFormat: geometry.ColFormat; // the level's collision format (the levels' collisionFormat)
}

// The model's THUG2 files in <out>\models\thps4\<path>: <stem>.mdl.xbx, .tex.xbx, .col.xbx (when THPS4's has one) and
// .qb (its rails and object hooks), each read back by THUG2's readers. Returns the report line.
// (round FLOATGOAL) `scripts`: the model's scripts its nodes hand the skater (modelScripts' names) as the level's
// translation brought them, with the names they use: written into the .qb after its node array - the nodes whose
// script isn't there lose their TriggerScript.
export function writeModel(
    model: Model,
    file: string,
    out: string,
    ns: string,
    options: WriteOptions,
    scripts: { bodies: ReadonlyMap<number, Uint8Array>; names: ReadonlyMap<number, string> } | null = null,
): string {
    const parts = withoutExtension(thug2ModelName(file)).split("\\");
    const stem = parts.at(-1)!;
    const dir = path.join(out, "models", ...parts.slice(0, -1));
    fs.mkdirSync(dir, { recursive: true });
    const warnings: string[] = [];
    const scene = modelScene(model.scene, warnings);
    let data = thug2Scene.writeScene(scene);
    thug2Scene.readScene(data, stem);
    fs.writeFileSync(path.join(dir, `${stem}.mdl.xbx`), data);
    tex.toThug2Textures(model.textures);
    tex.checkLoadable(model.textures, stem);
    data = tex.writeTex(model.textures);
    tex.readTex(data, stem);
    fs.writeFileSync(path.join(dir, `${stem}.tex.xbx`), data);
    let faces = 0;
    const m = modelNodes(model, stem, new Set(scripts?.bodies.keys() ?? []));
    if (model.col !== null) {
        // (the objects whose node runs a script keep their trigger faces - what runs it - as the levels' sectors do)
        const col = geometry.convertCol(
            model.col,
            (checksum) => m.triggerObjects.has(checksum),
            warnings,
            options.faceFlags,
            options.colFormat,
        );
        faces = col.objects.reduce((a, o) => a + o.faces.length, 0);
        data = thug2Col.writeCol(col);
        thug2Col.readCol(data, stem);
        fs.writeFileSync(path.join(dir, `${stem}.col.xbx`), data);
    }
    nodes.fixTerrains(m.kept, m.names);
    const text = `${m.arrayName} = [\n${m.kept.map((r) => `    ${qb.toNs(r, m.names, 1)}`).join("\n")}\n]\n`;
    const qbPath = path.join(dir, `${stem}.qb`);
    common.nsCompile(ns, text, qbPath);
    if (scripts?.bodies.size) {
        const allNames = new Map([...scripts.names, ...m.names]);
        fs.writeFileSync(qbPath, scriptPort.appendScripts(fs.readFileSync(qbPath), scripts.bodies, allNames));
    }
    const left = [...m.leftOut].map(([k, v]) => `${v} ${k}`).join(", ");
    // (round NODROP: the drop audit - a model's TriggerScripts and its nodes of other classes than the geometry the
    // model itself is: LevelGeometry entries carry nothing else)
    if (m.scriptsLeftOut) recordDrop("models", "model TriggerScript", m.scriptsLeftOut);
    for (const [cls, n] of m.leftOut) if (cls !== "levelgeometry") recordDrop("models", `model node: ${cls}`, n);
    return (
        `${thug2ModelName(file)}: ${scene.sectors.length} sector(s)${model.boned ? " on the car skeleton's bones" : ""}, ` +
        `${model.textures.textures.length} texture(s), ${model.col === null ? "no collision" : `${faces} collision face(s)`}, ` +
        `${m.kept.length} rail / hook / trigger node(s)` +
        (m.scriptsKept ? `, ${m.scriptsKept} with their TriggerScript (${scripts?.bodies.size ?? 0} script(s))` : "") +
        (left ? `; left out: ${left}` : "") +
        (m.scriptsLeftOut ? `, ${m.scriptsLeftOut} TriggerScript(s)` : "") +
        (warnings.length ? `; ${warnings.join("; ")}` : "")
    );
}
