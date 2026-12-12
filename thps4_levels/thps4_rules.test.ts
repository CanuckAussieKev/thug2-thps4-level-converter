// NOT ORIGINAL - tests of round C4RULES' rules (no game data): which script files a level's nodes need, links to the
// waypoints peds_cars made again, THPS4's file names cut on the disc, the proximity nodes' watchers.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import type { Source } from "thug2-level-converter-core/level_port/script_port.ts";
import { redirectMadeAgain } from "./thps4_levels.ts";
import { NODE_SCRIPT_KEYS, nodeScriptFiles, PROXIM_OUTSIDE, PROXIM_SCRIPTS, proximWatcher } from "./thps4_scripts.ts";
import { DISC_NAME_LIMIT, findModelFile } from "./vehicle_models.ts";

const { checksum, Name, Struct } = qb;
const node = (name: string, extra: qb.Entry[] = []): qb.Struct =>
    new Struct([[new Name(checksum("Name")), new Name(checksum(name))], ...extra]);
const source = (label: string, scripts: string[]): Source =>
    ({ label, scripts: new Map(scripts.map((s) => [checksum(s), null])) }) as unknown as Source;

test("nodeScriptFiles: the files defining a script a node names, by any of the node script keys", () => {
    assert.deepEqual(NODE_SCRIPT_KEYS, ["TriggerScript", "SpawnObjScript", "CollideScript", "SwitchObjScript"]);
    const array = [
        node("TRG_SS_PedPro02Nav02", [[new Name(checksum("SpawnObjScript")), new Name(checksum("RotateUp"))]]),
        node("Can", [[new Name(checksum("CollideScript")), new Name(checksum("CanHit"))]]),
        node("Plain"),
    ];
    const sources = [source("ai", ["RotateUp", "Other"]), source("cans", ["CanHit"]), source("unused", ["Nothing"])];
    assert.deepEqual([...nodeScriptFiles(sources, array)].sort(), ["ai", "cans"]);
});

test("redirectMadeAgain: a link to a waypoint peds_cars made again goes to the copy", () => {
    // THPS4: Car -> CarNav (index 1); the converted array lost CarNav (made again among the moving nodes)
    const array = [node("Car", [[new Name(checksum("Links")), [1]]]), node("CarNav")];
    const converted = [node("Car"), node("Other")];
    const moving = [node("Ped"), node("CarNav")];
    assert.equal(redirectMadeAgain(converted, moving, array), 1);
    assert.deepEqual(converted[0]!.get("Links"), [3]);
    // (run again: nothing new)
    assert.equal(redirectMadeAgain(converted, moving, array), 0);
    // a waypoint still in the converted array is linked as before, not onto a copy
    const kept = [node("Car"), node("CarNav")];
    assert.equal(redirectMadeAgain(kept, [node("CarNav")], array), 0);
});

test("findModelFile: a name cut to the disc's limit still finds its file; a short prefix does not", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "c4rules-"));
    try {
        const cut = "Ped_Ranger_DriveEasyFromDriveM";
        assert.ok(cut.length >= DISC_NAME_LIMIT);
        fs.writeFileSync(path.join(dir, cut), "");
        fs.writeFileSync(path.join(dir, "Ped_Walk"), "");
        assert.equal(findModelFile(dir, "Ped_Ranger_DriveEasyFromDriveManic.ska"), path.join(dir, cut));
        assert.equal(findModelFile(dir, "Ped_WalkFast.ska"), null);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("the proximity watchers: in on ObjectInRadius, out on ObjectOutofRadius, THPS4's script with and without Inside", () => {
    assert.equal(proximWatcher("TRG_HatterRide_ProximNode"), "thps4_proxim_TRG_HatterRide_ProximNode");
    assert.match(
        PROXIM_SCRIPTS,
        // (round CULL2: the one-player branches before it have braces of their own - within the script: no line of only `}`)
        new RegExp(
            `script ${PROXIM_OUTSIDE} \\{\\n(?:(?!\\}\\n)[^\\n]*\\n)*?    Obj_SetException ex=ObjectInRadius scr=thps4_proxim_inside`,
        ),
    );
    assert.match(PROXIM_SCRIPTS, /script thps4_proxim_inside \{[\s\S]*ex=ObjectOutofRadius[\s\S]*params=\{ Inside \}/);
    assert.match(PROXIM_SCRIPTS, /script thps4_proxim_left \{\s*SpawnScript <proxim_script>\s*\n/);
});
