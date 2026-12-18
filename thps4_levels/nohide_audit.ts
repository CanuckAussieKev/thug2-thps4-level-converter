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
// The proximity nodes are the node array's ProximNodes (THPS4's kept as THUG2's since round PROXIMFIRE). A level converted
// with the rule applied to its final files counts 0 hiding statements left on both rows; London's South Bank was the
// case where a later recompile of the level's .qb, and the career's copies, kept THPS4's hiding (round LONSB).

import * as fs from "node:fs";
import * as path from "node:path";
import * as proximHide from "thug2-level-converter-core/level_port/proxim_hide.ts";
import { helpFromHeader, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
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
    const freeAudit = proximHide.audit(proximHide.readLevel(free, { scene }));
    const career = all.find((f) => f.name.toLowerCase() === careerName);
    const careerAudit =
        career === undefined ? null : proximHide.audit(proximHide.readLevel(all, { scene, overrides: [career.name] }));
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
