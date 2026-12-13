import assert from "node:assert/strict";
import { test } from "node:test";
import { nodeModelFile, OwnModels } from "./thps4_career_models.ts";
import type * as vehicleModels from "./vehicle_models.ts";

test("nodeModelFile: a path as it is, a bare name <name>/<name>.mdl", () => {
    assert.equal(
        nodeModelFile("gameobjects\\levels\\alc\\icon_key\\icon_key.mdl"),
        "gameobjects\\levels\\alc\\icon_key\\icon_key.mdl",
    );
    assert.equal(nodeModelFile("goalarrow\0"), "goalarrow/goalarrow.mdl");
});

test("OwnModels: THPS4's file named by its THUG2 path, none where THPS4 hasn't it; files only the nodes name", () => {
    const has = new Set(["gameobjects\\levels\\alc\\icon_key\\icon_key.mdl", "goalarrow/goalarrow.mdl"]);
    const models = {
        model: (file: string) => (has.has(file) ? ({} as vehicleModels.Model) : null),
    } as unknown as vehicleModels.VehicleModels;
    const own = new OwnModels(models);
    const key = own.path("gameobjects\\levels\\alc\\icon_key\\icon_key.mdl");
    assert.equal(key, "thps4\\gameobjects\\levels\\alc\\icon_key\\thps4_icon_key.mdl");
    assert.equal(own.path("goalarrow"), "thps4\\goalarrow\\thps4_goalarrow.mdl");
    assert.equal(own.path("gameobjects\\levels\\x\\gone\\gone.mdl"), null);
    assert.equal(own.path("none"), null);
    assert.deepEqual(own.files([key!.toUpperCase(), "none"]), ["gameobjects\\levels\\alc\\icon_key\\icon_key.mdl"]);
});
