// Tests of thps4_levels.ts allPeopleNames (round C4PEDCRASH): the names the careers' renames keep off are every
// level's people's, whichever levels a run converts.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { renames, TAKEN_SUFFIX } from "./thps4_career.ts";
import { allPeopleNames } from "./thps4_levels.ts";

// A level .qb: NodeArray = [ { Name = <node> } ... ] (numbers are token bytes, strings names).
function levelQb(...nodes: string[]): Uint8Array {
    const bytes: number[] = [];
    const name = (text: string): void => {
        const value = qb.checksum(text);
        bytes.push(0x16, value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff);
    };
    bytes.push(0x01);
    name("NodeArray");
    bytes.push(0x07, 0x05);
    for (const node of nodes) {
        bytes.push(0x03);
        name("Name");
        bytes.push(0x07);
        name(node);
        bytes.push(0x04);
    }
    bytes.push(0x06, 0x01, 0x00);
    return Uint8Array.from(bytes);
}

test("allPeopleNames: every level's people's names, not only one level's", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "people-names-"));
    try {
        // (THPS4's folders as its install names them: any case)
        fs.mkdirSync(path.join(root, "alc"));
        fs.writeFileSync(path.join(root, "alc", "Alc.qb"), levelQb("alc_ped"));
        fs.mkdirSync(path.join(root, "Sch"));
        fs.writeFileSync(path.join(root, "Sch", "sch.qb"), levelQb("ped_ollie"));
        // (a stand-in for Thps4Peds: THPS4_<the node's name> for each node)
        const peds = {
            ownNames: (array: readonly qb.QbValue[]): Set<number> =>
                new Set(
                    array.flatMap((n) => {
                        const v = n instanceof qb.Struct ? n.get("Name") : undefined;
                        return v instanceof qb.Name ? [v.value] : [];
                    }),
                ),
        };
        const names = allPeopleNames(peds, root);
        assert.ok(names.has(qb.checksum("alc_ped")));
        assert.ok(names.has(qb.checksum("ped_ollie")));
        assert.equal(names.size, 2);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("renames: Alcatraz's Ped_Ollie keeps off College's people's THPS4_ped_ollie", () => {
    // (the career of Alcatraz, whose own people have no ped_ollie: with every level's names taken it is renamed)
    const S = (t: string): number => qb.checksum(t);
    const source = {
        label: "pro_anims.qb",
        scripts: new Map([[S("Ped_Ollie"), []]]),
        globals: new Map(),
        names: new Map([[S("Ped_Ollie"), "Ped_Ollie"]]),
    };
    const names = new Map<number, string>();
    const map = renames(
        [source as unknown as Parameters<typeof renames>[0][number]],
        names,
        S("alc_goals"),
        "alc_career_goals",
        new Set([S("THPS4_ped_ollie")]),
    );
    assert.equal(names.get(map.get(S("Ped_Ollie"))!), `thps4_Ped_Ollie${TAKEN_SUFFIX}`);
});
