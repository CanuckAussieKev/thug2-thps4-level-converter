// NOT ORIGINAL - the audit of THPS4's model TriggerScripts (round FLOATGOAL): for every model of THPS4's data\models with
// a node array, its nodes with a TriggerScript, those that hand the skater their script in THUG2 (a rail, or a node
// named as one of the model's collision objects - vehicle_models.ts runsTrigger: what the converter brings), and -
// with --converted <folder> (a conversion's output or an overlay: the folder holding models\thps4\...) - how many of
// those the converted model's .qb keeps with its script defined in the same file (what the game can run).
//
//   node thps4_levels/model_triggers.ts --thps4 C:\Games\THPS4 [--converted <folder>]
//
// A model the conversion didn't write (no kept Vehicle uses it) shows "-" for converted.

import * as fs from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { exitWith, helpFromHeader, isMain, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { MODELS_FOLDER, modelNodes, modelScripts, thug2ModelName, VehicleModels } from "./vehicle_models.ts";

export interface ModelTriggers {
    file: string; // THPS4's model path under data\models
    withScript: number; // nodes with a TriggerScript
    handed: number; // of them, the nodes THUG2 runs the script of (rails, collision objects' nodes) whose script the model defines
    converted: number | null; // nodes of the converted .qb with a TriggerScript the file defines; null: not converted
}

// The model paths (under data\models) of every THPS4 model .qb.
function modelFiles(modelsDir: string): string[] {
    const out: string[] = [];
    const walk = (dir: string, rel: string[]): void => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
            if (e.isDirectory()) walk(path.join(dir, e.name), [...rel, e.name]);
            else if (/\.qb$/i.test(e.name)) out.push([...rel, `${e.name.slice(0, -3)}.mdl`].join("\\"));
        }
    };
    walk(modelsDir, []);
    return out;
}

// The nodes of a converted model .qb with a TriggerScript its own scripts define.
export function convertedTriggers(data: Buffer, file: string): number {
    const q = new qb.QbFile(data, file);
    let count = 0;
    for (const [, v] of q.globals) {
        if (!Array.isArray(v)) continue;
        for (const node of v) {
            const script = node instanceof qb.Struct ? node.get("TriggerScript") : undefined;
            if (script instanceof qb.Name && q.scripts.has(script.value)) count += 1;
        }
    }
    return count;
}

export function audit(thps4: string, converted: string | null): ModelTriggers[] {
    const models = new VehicleModels(thps4);
    const out: ModelTriggers[] = [];
    for (const file of modelFiles(models.modelsDir)) {
        const model = models.model(file);
        if (model === null || model.nodeArray === null) continue;
        const stem = thug2ModelName(file)
            .split("\\")
            .at(-1)!
            .replace(/\.mdl$/i, "");
        const all = modelNodes(model, stem);
        const withScript = all.scriptsLeftOut; // (no script brought: every TriggerScript is counted left out)
        if (withScript === 0) continue;
        const handed = modelNodes(model, stem, new Set(modelScripts(model, file, (d) => d)?.triggers)).scriptsKept;
        let convertedCount: number | null = null;
        if (converted !== null) {
            const qbFile = path.join(
                converted,
                "models",
                ...thug2ModelName(file)
                    .replace(/\.mdl$/i, ".qb")
                    .split("\\"),
            );
            if (fs.existsSync(qbFile)) convertedCount = convertedTriggers(fs.readFileSync(qbFile), qbFile);
        }
        out.push({ file, withScript, handed, converted: convertedCount });
    }
    return out;
}

const USAGE = "usage: model_triggers.ts [-h] --thps4 THPS4 [--converted FOLDER]";

const OPTIONS = {
    thps4: { type: "string" },
    converted: { type: "string" },
} as const;

export function main(argv: readonly string[] = process.argv.slice(2)): number {
    let parsed: ReturnType<typeof parseArgs<{ options: typeof OPTIONS }>>;
    try {
        parsed = parseArgs({ args: [...argv], options: OPTIONS, strict: true });
    } catch (e) {
        return exitWith(`${USAGE}\nmodel_triggers.ts: error: ${(e as Error).message}`);
    }
    const { thps4, converted } = parsed.values;
    if (thps4 === undefined) return exitWith(`${USAGE}\nmodel_triggers.ts: error: --thps4 is required`);
    const rows = audit(thps4, converted ?? null);
    print(
        `model (data\\models)\tTriggerScript nodes\thanded to the skater\tconverted (${MODELS_FOLDER}, scripts defined)`,
    );
    let [w, h, c] = [0, 0, 0];
    for (const r of rows) {
        print(`${r.file}\t${r.withScript}\t${r.handed}\t${r.converted ?? "-"}`);
        w += r.withScript;
        h += r.handed;
        c += r.converted ?? 0;
    }
    print(`all ${rows.length} models\t${w}\t${h}\t${converted === undefined ? "-" : c}`);
    return 0;
}

if (isMain(import.meta.url)) helpFromHeader(import.meta.url);
if (isMain(import.meta.url)) await runMain(() => main());
