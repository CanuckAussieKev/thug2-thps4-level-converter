// NOT ORIGINAL - the proximity-hiding audit of converted levels (round LONSB): what the written .qb files still hide by
// proximity, every level, free skate and the career.
//
//   node thps4_levels/nohide_audit.ts <levels folder> [<level> ...] [--details]
//
// <levels folder>: a conversion's levels\ (one folder per level, its .qb files). The rule is the core's proxim_hide.ts
// (round NOHIDE: what one side of a proximity node takes away and the other shows is held shown). This reads the files
// as they were finally written, as the game loads them:
//   - free skate: the level's own .qb files (not <level>_career.qb);
//   - the career: those and <level>_career.qb after them - its copies replace the level's scripts of the same name.
// The proximity nodes are the node array's ProximNodes (THPS3, THUG1, THAW) and THPS4's watchers (watchersIn: a node
// whose TriggerScript hands thps4_proxim_outside a proxim_script - thps4_scripts.ts PROXIM_SCRIPTS). A level converted
// with the rule applied to its final files counts 0 hiding statements left on both rows; London's South Bank was the
// case where a later recompile of the level's .qb, and the career's copies, kept THPS4's hiding (round LONSB).

import * as fs from "node:fs";
import * as path from "node:path";
import * as proximHide from "thug2-level-converter-core/level_port/proxim_hide.ts";
import { checksum, Name } from "thug2-level-converter-core/level_port/qb.ts";
import { helpFromHeader, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { PROXIM_OUTSIDE } from "./thps4_scripts.ts";

const PROXIM_SCRIPT = checksum("proxim_script");
const OUTSIDE = checksum(PROXIM_OUTSIDE);

// The script a compiled body hands thps4_proxim_outside as proxim_script= (words: 16 <proxim_script> 07 16 <script>).
export function watchedScript(body: Uint8Array): number | null {
    const data = Buffer.from(body);
    let calls = false;
    for (let i = 0; i + 5 <= data.length; i++) {
        if (data[i] !== 0x16) continue;
        const word = data.readUInt32LE(i + 1);
        if (word === OUTSIDE) calls = true;
        else if (
            calls &&
            word === PROXIM_SCRIPT &&
            data[i + 5] === 0x07 &&
            data[i + 6] === 0x16 &&
            i + 11 <= data.length
        )
            return data.readUInt32LE(i + 7);
    }
    return null;
}

// THPS4's watchers in converted files: each node whose TriggerScript hands thps4_proxim_outside a script, as a proximity
// node for proxim_hide.ts (its node, that script, its Links).
export function watchersIn(files: readonly proximHide.LevelFile[]): proximHide.Proxim[] {
    const level = proximHide.readLevel(files);
    const out: proximHide.Proxim[] = [];
    for (const n of level.nodes) {
        const nm = n.get("Name");
        const trigger = n.get("TriggerScript");
        if (!(nm instanceof Name) || !(trigger instanceof Name)) continue;
        const body = level.code.get(trigger.value);
        const script = body === undefined ? null : watchedScript(body);
        if (script === null) continue;
        const links = n.get("Links");
        const linked = Array.isArray(links)
            ? links.flatMap((l) => {
                  const target = typeof l === "number" ? level.nodes[l]?.get("Name") : undefined;
                  return target instanceof Name ? [target.value] : [];
              })
            : [];
        out.push({ node: nm.value, script, links: linked });
    }
    return out;
}

export interface LevelAudit {
    level: string;
    free: proximHide.Audit;
    career: proximHide.Audit | null; // (null: no <level>_career.qb)
}

// One converted level: the hiding its final files leave, free skate and career.
export function auditLevel(folder: string, level: string): LevelAudit {
    const all = proximHide.levelFolderFiles(folder, level);
    const careerName = `${level.toLowerCase()}_career.qb`;
    const free = all.filter((f) => f.name.toLowerCase() !== careerName);
    const scene = proximHide.levelScene(path.join(folder, level));
    const freeAudit = proximHide.audit(proximHide.readLevel(free, { scene, proxims: watchersIn(free) }));
    const career = all.find((f) => f.name.toLowerCase() === careerName);
    const careerAudit =
        career === undefined
            ? null
            : proximHide.audit(
                  proximHide.readLevel(all, { scene, proxims: watchersIn(all), overrides: [career.name] }),
              );
    return { level, free: freeAudit, career: careerAudit };
}

const USAGE = "usage: nohide_audit.ts <levels folder> [<level> ...] [--details]";

export function main(argv: readonly string[] = process.argv.slice(2)): number {
    const { values, positionals } = parseCli(USAGE, {
        args: [...argv],
        options: { details: { type: "boolean", default: false } },
        allowPositionals: true,
    });
    const [folder, ...only] = positionals;
    if (folder === undefined) {
        print(USAGE);
        return 2;
    }
    const levels = only.length
        ? only
        : fs
              .readdirSync(folder)
              .filter((d) => {
                  const dir = path.join(folder, d);
                  return fs.statSync(dir).isDirectory() && fs.readdirSync(dir).some((f) => /\.qb$/i.test(f));
              })
              .sort();
    let left = 0;
    for (const level of levels) {
        const a = auditLevel(folder, level);
        print(proximHide.auditText(`${level} free skate`, a.free, values.details).join("\n"));
        left += a.free.hiding;
        if (a.career !== null) {
            print(proximHide.auditText(`${level} career`, a.career, values.details).join("\n"));
            left += a.career.hiding;
        }
    }
    print(`all: hiding statements left ${left}`);
    return 0;
}

if (isMain(import.meta.url)) {
    helpFromHeader(import.meta.url);
    await runMain(() => main());
}
