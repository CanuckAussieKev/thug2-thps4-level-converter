// NOT ORIGINAL - tests of round C4RULES' rules (no game data): links to the
// waypoints peds_cars made again, THPS4's file names cut on the disc.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { redirectMadeAgain } from "./thps4_levels.ts";
import { DISC_NAME_LIMIT, findModelFile } from "./vehicle_models.ts";

const { checksum, Name, Struct } = qb;
const node = (name: string, extra: qb.Entry[] = []): qb.Struct =>
    new Struct([[new Name(checksum("Name")), new Name(checksum(name))], ...extra]);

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
