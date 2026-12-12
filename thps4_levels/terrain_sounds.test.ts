import assert from "node:assert/strict";
import { test } from "node:test";
import { thug2Sounds } from "thug2-level-converter-core/level_port/terrain_audit.ts";
import { readThps4Terrain, terrainRows } from "./terrain_sounds.ts";

const THPS4_TERRAIN = `
TERRAIN_DEFAULT = 0 
TERRAIN_DIRT = 22 
script SetTerrainDirt {
    LoadSound "Terrains\\\\RollDirt" vol=100 
    SetTerrainSfxProperties RollDirt {
        Terrain=TERRAIN_DIRT Table=SK3SFX_TABLE_WHEELROLL maxPitch=100} 
    SetTerrainSfxProperties LandDirt {
        Terrain=TERRAIN_DIRT Table=SK3SFX_TABLE_LAND maxPitch=120} 
}
`;
const THUG2_TERRAIN = `
STANDARD_TERRAIN_DIRT = {
    SoundActions={
        TA_ROLL={sound="Terrains\\\\RollDirt" maxPitch=100}
        TA_LAND={sound="Terrains\\\\LandWater"}
    }
}
`;

test("THPS4's terrain list and sounds are read from its script", () => {
    const t = readThps4Terrain(THPS4_TERRAIN);
    assert.equal(t.values.get(22), "DIRT");
    assert.equal(t.sounds.get("DIRT")!.get("WHEELROLL"), "RollDirt");
});

test("a THPS4 terrain value is THUG2's same-numbered terrain; sound differences are listed", () => {
    const rows = terrainRows(new Map([[22, 5]]), readThps4Terrain(THPS4_TERRAIN), thug2Sounds(THUG2_TERRAIN));
    assert.equal(rows[0]!.thug2, "DIRT");
    assert.equal(rows[0]!.loadedBefore, false); // (the converted levels' fixed LoadTerrain list lacked it)
    assert.equal(rows[0]!.thug2HasSounds, true);
    assert.deepEqual(rows[0]!.soundDifferences, ["LAND: THPS4 LandDirt, THUG2 Terrains\\LandWater"]);
});
