// NOT ORIGINAL - every change the career made to THPS4's goal scripts, by kind (round SCRIPTDIFF): each script of a
// level's goals (goal_audit.ts' pairing and its scripts the level runs) lined up with the one the career runs in its
// place, statement by statement (core port_diff.ts), and every change reduced to its pattern. A pattern is reviewed
// once: --expected names each reviewed one with why it is the same as THPS4's (or what differs, and the decision).
//
//   node thps4_levels/port_diff.ts --source <THPS4's data folder> --out <converter's output folder>
//                                  [--expected <file.json>] [--write <file.json>] [--report <file.md>] [<level>...]
//
// A key of --expected starting `re:` is a regular expression: the patterns it matches share its reason (one wrapper's
// call of a kind of goal against another's).
// --report: every pattern with its count and up to four places (the source's statements, the career's). --write: the
// expected file of what there is now, keeping the reasons. Exit code 1 when a pattern is found that isn't in --expected.

import * as fs from "node:fs";
import * as path from "node:path";
import * as portDiff from "thug2-level-converter-core/level_port/port_diff.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { helpFromHeader, isMain, print, runMain } from "thug2-level-converter-core/lib/cli.ts";

import { pairLevel, qbFiles, SAME_NAME } from "./goal_audit.ts";
import { installPath } from "./install_path.ts";

const EXPECTED = "thps4_levels/port_diff_expected.json";
const EXAMPLES = 4;

export interface Found {
    count: number;
    scripts: Set<string>; // <level>:<script>
    examples: { where: string; before: string[]; after: string[] }[];
}

type Expected = Record<string, string>;

// The reason the expected file gives a pattern: its own, else the first `re:` key's that matches it.
export function reason(expected: Expected, p: string): string | undefined {
    if (expected[p] !== undefined) return expected[p];
    for (const [key, why] of Object.entries(expected))
        if (key.startsWith("re:") && new RegExp(key.slice(3)).test(p)) return why;
    return undefined;
}

export function diffLevel(
    level: string,
    shared: readonly scriptPort.Source[],
    own: readonly scriptPort.Source[],
    career: scriptPort.Source,
    free: scriptPort.Source,
    found: Map<string, Found>,
): number {
    const { text, source, live, pairs } = pairLevel(level, shared, own, career, free);
    const word = (n: number): string => text(n).toLowerCase().replace(SAME_NAME, "");
    let looked = 0;
    for (const [k, body] of [...pairs].sort((a, b) => (text(a[0]) < text(b[0]) ? -1 : 1))) {
        if (!live.has(k)) continue;
        looked += 1;
        const where = `${level}:${text(k)}`;
        for (const hunk of portDiff.diff(portDiff.statements(source.get(k)!, word), portDiff.statements(body, word)))
            for (const p of new Set(hunk.patterns)) {
                const f = found.get(p) ?? { count: 0, scripts: new Set(), examples: [] };
                f.count += 1;
                f.scripts.add(where);
                if (f.examples.length < EXAMPLES && !f.examples.some((e) => e.where === where))
                    f.examples.push({ where, before: hunk.before, after: hunk.after });
                found.set(p, f);
            }
    }
    return looked;
}

function report(rows: readonly [string, Found][], expected: Expected): string {
    const out = [
        "# THPS4's career scripts against THPS4's, by kind of change",
        "",
        `${rows.length} patterns; ${rows.filter(([p]) => reason(expected, p) === undefined).length} not reviewed (marked NEW).`,
        "",
    ];
    for (const [p, f] of rows) {
        const why = reason(expected, p);
        out.push(`## ${why === undefined ? "NEW " : ""}\`${p}\` - ${f.count} in ${f.scripts.size} scripts`);
        if (why) out.push("", why);
        out.push("");
        for (const e of f.examples) {
            out.push(`${e.where}:`, "```");
            for (const l of e.before) out.push(`- ${l}`);
            for (const l of e.after) out.push(`+ ${l}`);
            out.push("```");
        }
        if (f.scripts.size > f.examples.length) {
            const rest = [...f.scripts].filter((s) => !f.examples.some((e) => e.where === s));
            out.push(`also: ${rest.slice(0, 30).join(", ")}${rest.length > 30 ? ", ..." : ""}`);
        }
        out.push("");
    }
    return out.join("\n");
}

function main(argv: readonly string[]): number {
    helpFromHeader(import.meta.url, argv);
    const value = (flag: string): string | undefined => {
        const i = argv.indexOf(flag);
        return i < 0 ? undefined : argv[i + 1];
    };
    const source = value("--source");
    const out = value("--out");
    if (source === undefined || out === undefined) {
        print("--source <THPS4's data folder> and --out <converter's output folder> are needed (--help)");
        return 2;
    }
    const only = argv
        .filter((a, i) => !a.startsWith("--") && !argv[i - 1]?.startsWith("--"))
        .map((l) => l.toLowerCase());
    const load = (f: string, ours: boolean): scriptPort.Source =>
        new scriptPort.Source(fs.readFileSync(f), path.basename(f), ours);
    const shared = qbFiles(installPath(source, "scripts")).map((f) => load(f, false));
    const found = new Map<string, Found>();
    let levels = 0;
    let scripts = 0;
    for (const folder of fs.readdirSync(installPath(source, "levels")).sort()) {
        const level = folder.toLowerCase();
        const career = path.join(out, "levels", level, `${level}_career.qb`);
        if (!fs.existsSync(career) || (only.length > 0 && !only.includes(level))) continue;
        levels += 1;
        const own = qbFiles(installPath(source, "levels", folder)).map((f) => load(f, false));
        scripts += diffLevel(
            level,
            shared,
            own,
            load(career, true),
            load(career.replace("_career.qb", ".qb"), true),
            found,
        );
    }
    const file = value("--expected") ?? EXPECTED;
    const expected = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Expected) : {};
    const rows = [...found].sort((a, b) => b[1].count - a[1].count || (a[0] < b[0] ? -1 : 1));
    const write = value("--write");
    if (write !== undefined) {
        const made: Expected = {};
        for (const [key, why] of Object.entries(expected)) if (key.startsWith("re:")) made[key] = why;
        for (const [p] of [...rows].sort((a, b) => (a[0] < b[0] ? -1 : 1)))
            if (expected[p] !== undefined || reason(expected, p) === undefined) made[p] = expected[p] ?? "";
        fs.writeFileSync(write, `${JSON.stringify(made, null, 4)}\n`);
    }
    const md = value("--report");
    if (md !== undefined) fs.writeFileSync(md, `${report(rows, expected)}\n`);
    const fresh = rows.filter(([p]) => reason(expected, p) === undefined);
    for (const [p, f] of fresh.slice(0, 40))
        print(`${p}: ${f.count} in ${f.scripts.size} scripts - ${[...f.scripts].slice(0, 4).join(", ")}`);
    print(`${levels} levels, ${scripts} scripts: ${rows.length} kinds of change, ${fresh.length} not reviewed`);
    return fresh.length > 0 || levels === 0 ? 1 : 0;
}

if (isMain(import.meta.url)) runMain(() => main(process.argv.slice(2)));
