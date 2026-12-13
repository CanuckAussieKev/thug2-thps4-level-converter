// NOT ORIGINAL - the models the career's scripts name, THPS4's own (round C4GOALS).
//
// THPS4's goal scripts draw their markers as screen elements of a model by name: the goal giver's arrow over his head
// (goal_utilities.qb goal_add_ped_arrow: Element3D Model="arrow" - "Ped_Pro_Arrow" for a pro goal, "Super_Pro_Arrow"
// for a pro challenge's - hovering, turning), the goal objects' AddGoalArrow ("GoalArrow"), the race's pointer
// (Create3dArrowPointer Model="HUD_arrow"). A model name without a path is models\<name>\<name> in THUG2 too
// (make_model_file_name 0x00487A70) - and THUG2 has an Arrow, a GoalArrow and a HUD_arrow of its own, so the career
// drew THUG2's markers. The rule: a string of the career's scripts that names a model of THPS4's own models folder
// (Data\models\<name>\<name>mdl.dat) is that model, converted as the vehicles' are (vehicle_models.ts writeModel: to
// models\thps4\<name>, never a path of THUG2's) and named by its THUG2 path ("thps4\arrow\arrow.mdl": a path is used
// as it is). A source edit before the translation (as callLocalCommands): the translator encodes the new strings.

import * as fs from "node:fs";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { decodeLatin1, encodeLatin1 } from "thug2-level-converter-core/lib/text.ts";
import * as vehicleModels from "./vehicle_models.ts";

// The model file of a bare model name (vehicle_models' form: <folder>/<stem>.mdl).
export function modelFile(name: string): string {
    return `${name}/${name}.mdl`;
}

// The names of THPS4's models folder's model folders (lower case): those a string may name.
export function modelFolders(models: vehicleModels.VehicleModels): Set<string> {
    const out = new Set<string>();
    if (!fs.existsSync(models.modelsDir)) return out;
    for (const e of fs.readdirSync(models.modelsDir, { withFileTypes: true })) {
        if (e.isDirectory()) out.add(e.name.toLowerCase());
    }
    return out;
}

// Each string of the bodies that names one of THPS4's models made its THUG2 path; the model files named (their
// vehicle_models form), sorted.
export function careerModelStrings(
    bodies: Iterable<scriptPort.Tok[]>,
    models: vehicleModels.VehicleModels,
    folders: ReadonlySet<string> = modelFolders(models),
): string[] {
    const used = new Map<string, string>(); // lower case -> the model file
    for (const body of bodies) {
        body.forEach((t, k) => {
            if (t.t !== 0x1b && t.t !== 0x1c) return;
            const text = decodeLatin1(qb.rstripNul(t.p));
            const key = text.toLowerCase();
            if (!/^\w+$/.test(text) || !folders.has(key)) return;
            const file = modelFile(text);
            if (models.model(file) === null) return;
            if (!used.has(key)) used.set(key, file);
            const to = vehicleModels.thug2ModelName(used.get(key)!);
            body[k] = new scriptPort.Tok(t.t, Buffer.from(encodeLatin1(`${to}\0`)), t.i);
        });
    }
    return [...used.values()].sort();
}

// --- the career's goal objects' own models (round GOALITEMS) ----------------------------------------------------------
//
// THPS4's goal pick-ups are GameObjects with a model of THPS4's (Alcatraz's TRG_G_Counter_Key01..16: Type Icon_Key,
// model "gameobjects\levels\alc\icon_key\icon_key.mdl" - Alc.qb; the cash icons' gameobjects\goal_money\goal_money.mdl;
// College's race arrows' bare "goalarrow"). The rule: a career GameObject draws THPS4's model wherever THPS4's install
// has the file, converted as the vehicles' (vehicle_models.ts writeModel) and named by its THUG2 path; a bare name is
// <name>\<name> (THPS4's and THUG2's make_model_file_name alike). The models a level's career names are written once.

// The model file (vehicle_models' form) of a node's model value: a path as it is, a bare name <name>/<name>.mdl.
export function nodeModelFile(model: string): string {
    const text = model.replace(/\0+$/, "");
    return /[\\/]/.test(text) ? text : modelFile(text);
}

export class OwnModels {
    readonly models: vehicleModels.VehicleModels;
    readonly used = new Map<string, string>(); // THUG2 path (lower case) -> the model file
    constructor(models: vehicleModels.VehicleModels) {
        this.models = models;
    }

    // THUG2's path of the node model's THPS4 file, or null when THPS4 hasn't it.
    path(model: string): string | null {
        const file = nodeModelFile(model);
        if (model.toLowerCase() === "none" || this.models.model(file) === null) return null;
        const to = vehicleModels.thug2ModelName(file);
        if (!this.used.has(to.toLowerCase())) this.used.set(to.toLowerCase(), file);
        return to;
    }

    // The model files the written nodes name (their model strings, any case), sorted.
    files(nodeModels: Iterable<string>): string[] {
        const out = new Set<string>();
        for (const m of nodeModels) {
            const f = this.used.get(m.toLowerCase());
            if (f !== undefined) out.add(f);
        }
        return [...out].sort();
    }
}
