// NOT ORIGINAL - tests of the THPS4 converter's level names (THUGPRO compatibility), its restart-script helpers and the
// layout migration (no game data).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import type { Thug2Assets } from "thug2-level-converter-core/level_port/peds_cars.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { BOUNCY, OBJECT, SKATER, Tok, VEHICLE } from "thug2-level-converter-core/level_port/script_port.ts";
import { zfightGates } from "thug2-level-converter-core/level_port/zfight_gate.ts";
import { pack } from "thug2-level-converter-core/lib/struct.ts";
import { hex8 } from "thug2-level-converter-core/lib/text.ts";
import { KEEP, main as migrate, renames } from "./migrate_layouts.ts";
import {
    addNetNodes,
    boned,
    COMPAT,
    collisionFlags,
    createdInPlay,
    levelName,
    loadName,
    PORT,
    pedsCarsWanted,
    portChange,
    setCompat,
    setPortChanges,
    signNumber,
    skyName,
} from "./thps4_levels.ts";
import { GAME_MODE_NAMES, isEmptyScript, Nodes, setupName, skaterGotoRewrite } from "./thps4_scripts.ts";
import { findModelFile, thug2ModelName } from "./vehicle_models.ts";

test("levels take THPS4's own names; the skate shop stays prefixed, its load script the profile's", () => {
    setCompat("thugpro");
    assert.equal(levelName("Alc"), "alc");
    assert.equal(levelName("SF2"), "sf2");
    assert.equal(levelName("SkateShop"), "thps4_skateshop");
    assert.equal(levelName("Zoo", true), "thps4_zoo");
    assert.equal(loadName("Alc"), "alc");
    assert.equal(loadName("SkateShop"), "practice");
    assert.equal(loadName("SkateShop", true), "thps4_skateshop");
    assert.equal(skyName("Alc_Sky", "Alc"), "alc_sky");
    assert.equal(skyName("Skateshop_Sky", "SkateShop"), "thps4_skateshop_sky");
    assert.equal(setupName("alc"), "alc_ported_setup");
    setCompat("none");
    assert.equal(COMPAT.loadNames.size, 0);
    assert.equal(loadName("SkateShop"), "thps4_skateshop");
    setCompat("thugpro");
});

test("only THUG2's game-mode flag names are kept", () => {
    for (const ok of ["TRG_CTF_Red", "TRG_CTF_Yellow_Base", "TRG_Flag_Blue", "trg_flag_green"]) {
        assert.ok(GAME_MODE_NAMES.test(ok), ok);
    }
    for (const no of ["TRG_Flag_Restart", "TRG_CTF_Restart_Red", "TRG_CTF_Red_Base2", "Flag_Red"]) {
        assert.ok(!GAME_MODE_NAMES.test(no), no);
    }
});

const name = (text: string): Tok => new Tok(0x16, pack("<I", qb.checksum(text)), 0);

test("MakeSkaterGoto: kept (the state THUG2's or brought - round LEFTOUT34B), a holding state not in a restart's script (round C4RULES2)", () => {
    const c = qb.checksum;
    let current: number | null = c("TRG_Restart01Script");
    const goto = skaterGotoRewrite(new Set([c("FreezeSkater")]), new Set([c("TRG_Restart01Script")]), () => current);
    const dropIn = [name("MakeSkaterGoto"), name("DropIn")];
    assert.equal(goto(dropIn), dropIn);
    assert.equal(goto([name("MakeSkaterGoto"), name("FreezeSkater")]), null);
    const own = [name("MakeSkaterGoto"), name("Spasmodic")];
    assert.equal(goto(own), own);
    current = c("TRG_ElevatorScript");
    const freeze = [name("MakeSkaterGoto"), name("FreezeSkater")];
    assert.equal(goto(freeze), freeze);
    const params = [name("MakeSkaterGoto"), name("DropIn"), name("x")];
    assert.equal(goto(params), params);
});

test("isEmptyScript: a script with only its name", () => {
    const header = Buffer.concat([Buffer.from([0x23, 0x16]), pack("<I", 1), Buffer.from([0x01])]);
    assert.ok(isEmptyScript(Buffer.concat([header, Buffer.from([0x01, 0x24])])));
    const call = Buffer.concat([Buffer.from([0x16]), pack("<I", 2), Buffer.from([0x01])]);
    assert.ok(!isEmptyScript(Buffer.concat([header, call, Buffer.from([0x24])])));
});

test("migrate_layouts renames a thps4_<lvl> layout to the level's new scene", () => {
    assert.deepEqual(renames(["Alc", "SkateShop"]), [["thps4_alc", "alc"]]);
    const game = fs.mkdtempSync(path.join(os.tmpdir(), "thps4-layouts-"));
    try {
        const folder = path.join(game, "thug2-decomp-layouts");
        fs.mkdirSync(folder);
        const oldScene = qb.checksum("thps4_zoo");
        const newScene = qb.checksum("zoo");
        const oldFile = path.join(folder, `${hex8(oldScene)}.txt`);
        fs.writeFileSync(oldFile, `scene ${hex8(oldScene)}  # thps4_zoo\nobject 3 1.5 2 3\n`);
        const write = process.stdout.write;
        process.stdout.write = () => true;
        try {
            assert.equal(migrate(["--game", game]), 0);
        } finally {
            process.stdout.write = write;
        }
        assert.equal(
            fs.readFileSync(path.join(folder, `${hex8(newScene)}.txt`), "utf-8"),
            `scene ${hex8(newScene)}  # zoo\nobject 3 1.5 2 3\n`,
        );
        assert.ok(fs.existsSync(oldFile + KEEP));
    } finally {
        fs.rmSync(game, { recursive: true });
    }
});

test("TP-21: the profile's crown and spawns added in our form; --compat none adds nothing", () => {
    const names = new Map<number, string>([
        [qb.checksum("Class"), "Class"],
        [qb.checksum("Restart"), "Restart"],
    ]);
    const restart = (): qb.Struct =>
        new qb.Struct([
            [new qb.Name(qb.checksum("Name")), new qb.Name(qb.checksum("TRG_SS_SkaterDropIn"))],
            [new qb.Name(qb.checksum("Class")), new qb.Name(qb.checksum("Restart"))],
            [new qb.Name(qb.checksum("restart_types")), [new qb.Name(qb.checksum("Generic"))]],
        ]);
    setCompat("none");
    const plain = [restart()];
    assert.equal(addNetNodes("SkateShop", "thps4_skateshop", plain, names, []), "");
    assert.equal(plain.length, 1);
    setCompat("thugpro");
    const net = COMPAT.netNodes.get("skateshop")!;
    const converted = [restart()];
    const script = addNetNodes("SkateShop", "thps4_skateshop", converted, names, []);
    assert.match(script, /^script thps4_skateshop_net_dropin \{\n {4}MakeSkaterGoto DropIn/);
    assert.equal(converted.length, 1 + net.restarts.length + net.crowns.length);
    const types = converted[0]!.get("restart_types") as qb.Name[];
    assert.deepEqual(
        types.map((t) => t.value),
        ["Generic", "Multiplayer", "Horse"].map(qb.checksum),
    );
    assert.equal(addNetNodes("Alc", "alc", [], names, []), "");
});

test("collisionFlags: the camera bit inverted in every level, the skate shop too (round FIX B1)", () => {
    // Read by hand: THPS4's Data\levels\SkateShop\SkateShopcol.dat (version 8), object 24 (checksum 0x040e1106),
    // face 0 - bytes `81 a0`: flags 0xA081 (THPS4's camera collides with it: 0x80). THUG2's camera passes 0x80 faces,
    // so the port clears it: 0xA081 ^ 0x80 less 0x2000 = 0x8001 with THUGPRO's collision layout (TP-61 keeps
    // 0x8000), and without it too since round TWINTH16 (thps4.ts FACE_KEEP). Before round FIX the skate shop kept 0x8081 (TP-61 camera_as_is).
    setCompat("thugpro");
    assert.equal(collisionFlags(0xa081), 0x8001);
    assert.equal(collisionFlags(0xa001), 0x8081); // a prop: the camera passes through it in THUG2 as in THPS4
    setCompat("none");
    assert.equal(collisionFlags(0xa081), 0x8001); // (every bit but 0x2000 without the profile too: thps4.ts FACE_KEEP)
    assert.equal(collisionFlags(0x2081), 0x0001); // (THPS4's skatable wall, Prox_W2_Floor05: round TWINTH16)
    assert.equal(collisionFlags(0x2a02), 0x0a82); // (not skatable, 0x200, 0x800 kept; the camera bit inverted)
    setCompat("thugpro");
});

test("port changes: every entry has id / op / target / why, read whatever the profile; --no-port-changes none", () => {
    setCompat("none");
    setPortChanges(true);
    const ids = PORT.changes.map((e) => e.id);
    // (numbers are never reused: a retired change leaves a gap - PC-THPS4-7)
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.match(id, /^PC-THPS4-\d+$/);
    for (const e of PORT.changes) assert.ok(["add", "set", "remove"].includes(e.op) && e.why && e.rule, e.id);
    assert.ok(portChange("open_walls", "SkateShop") && portChange("open_walls", "skateshop"));
    assert.ok(!portChange("open_walls", "Alc"));
    assert.ok(portChange("zero_angles", "Alc")); // (levels "*")
    // (PC-THPS4-4, College's crash guard, retired in round C4PEDS: every level's walkers and cars made)
    assert.ok(pedsCarsWanted("Sch") && pedsCarsWanted("Alc"));
    setPortChanges(false);
    try {
        // (--no-port-changes: only the required ones - the crash guards)
        assert.ok(PORT.changes.length > 0 && PORT.changes.every((e) => e.required === true));
        assert.ok(pedsCarsWanted("Sch"));
        assert.ok(!portChange("open_walls", "SkateShop"));
        const text = "{Name=SSO_Fence05 Class=LevelGeometry}";
        assert.equal(createdInPlay(text, "SkateShop", []), text);
    } finally {
        setPortChanges(true);
        setCompat("thugpro");
    }
    assert.match(createdInPlay("{Name=SSO_Fence05 Class=LevelGeometry}", "SkateShop", []), /CreatedAtStart/);
    // (a "set" on a node the level hasn't: an error, not an add)
    assert.throws(
        () => createdInPlay("{Name=Other Class=LevelGeometry}", "SkateShop", []),
        /PC-THPS4-3 sets SSO_Fence05/,
    );
});

// (round ZFSHOP) The playable skate shop starts in THPS4's practice-run state whole: the script that creates the
// PC-THPS4-3 node in play (skateshop.qb start_practice_run_skater) also kills the menu's piece of the fence - with only
// the created half, the level drew both pieces, z-fighting.
test("created_in_play: the level starts in the state of the script that creates the node", () => {
    const tok = (t: number, value?: number): Buffer => {
        if (value === undefined) return Buffer.from([t]);
        const b = Buffer.alloc(5);
        b[0] = t;
        b.writeUInt32LE(value >>> 0, 1);
        return b;
    };
    const name = (n: string): Buffer => tok(0x16, qb.checksum(n));
    const line = (verb: string, node: string) => [name(verb), name("name"), tok(0x07), name(node), tok(0x01)];
    // script menu: kill Fence05, create Fence02; script practice: create Fence05, kill Fence02
    const skateshop = Buffer.concat([
        ...[tok(0x23), name("menu"), tok(0x01), ...line("kill", "SSO_Fence05"), ...line("create", "SSO_Fence02")],
        ...[tok(0x24), tok(0x01)],
        ...[tok(0x23), name("practice"), tok(0x01), ...line("create", "SSO_Fence05"), ...line("kill", "SSO_Fence02")],
        ...[tok(0x24), tok(0x01), tok(0x00)],
    ]);
    const text =
        "{Name=SSO_Fence02 CreatedAtStart Class=LevelGeometry}\n{Name=SSO_Fence05 Class=LevelGeometry}\n" +
        "{Name=SSO_Fence01 CreatedAtStart Class=LevelGeometry}";
    const report: string[] = [];
    const out = createdInPlay(text, "SkateShop", report, [{ data: skateshop, label: "skateshop.qb" }]);
    assert.equal(
        out,
        "{Name=SSO_Fence02 Class=LevelGeometry}\n{Name=SSO_Fence05 CreatedAtStart Class=LevelGeometry}\n" +
            "{Name=SSO_Fence01 CreatedAtStart Class=LevelGeometry}",
    );
    assert.equal(report.length, 2);
});

// z-fighting gates (thug2-level-converter-core/level_port/zfight_gate.ts): each level as the converter wrote and resolved it, at most
// what it was when the gate was set (2026-10-25, C:\Games\THUG2-4) - skipped
// where there is no such conversion (THUG2_ZFIGHT_GAME: the game folder, default the main install).
zfightGates("thps4", {
    alc: 297, // measured 77
    cnv: 1014, // measured 651
    hof: 445, // measured 196
    jnk: 370, // measured 136
    kon: 342, // measured 113
    lon: 359, // measured 127
    motox: 213, // measured 10
    sch: 860, // measured 528
    sf2: 222, // measured 17
    thps4_skateshop: 265, // measured 52
    zoo: 232, // measured 25
});

test("a THPS4 bouncy LevelObject stays a bouncy object, with its Type (round FIX)", () => {
    // London's TRG_Lon_CopperBikeRace_Lap2_Hurdle01 as THPS4's Lon.qb has it (round AUDIT-C set 2, C6): Class=LevelObject
    // Type=Bouncy_TrashCan Bouncy CreatedAtStart, Bounciness / Gravity / HitSound THUG2 doesn't read.
    const names = new Map<number, string>();
    const k = (n: string) => {
        names.set(qb.checksum(n), n);
        return new qb.Name(qb.checksum(n));
    };
    const node = (name: string, bouncy: boolean) =>
        new qb.Struct([
            [k("Position"), new qb.Vector("vector", [1, 2, 3])],
            [k("Name"), k(name)],
            [k("Class"), k("LevelObject")],
            [k("Type"), k("Bouncy_TrashCan")],
            [null, k("CreatedAtStart")],
            ...(bouncy ? ([[null, k("Bouncy")]] as qb.Entry[]) : []),
            [k("Bounciness"), 1],
            [k("HitSound"), k("HitMetalCan_11")],
        ]);
    const hurdle = node("Hurdle01", true);
    const plain = node("Sign01", false);
    const made = new Nodes(
        [hurdle, plain],
        names,
        new Set([qb.checksum("Hurdle01"), qb.checksum("Sign01")]),
        new Set(),
        new Set(),
        {} as Thug2Assets,
        new Map(),
        new Set([qb.checksum("Hurdle01")]),
    );
    const out = made.convert(hurdle)!;
    assert.equal(out.hasFlag("Bouncy"), true);
    assert.ok(out.get("SourceBouncy") instanceof qb.Struct); // (THPS4DRIFT: THPS4's bouncy object - thps4_bouncy.ts)
    assert.equal(out.hasFlag("CollideScriptAtRestOnly"), false);
    assert.equal(out.hasFlag("CreatedAtStart"), true);
    assert.deepEqual(out.get("Type"), k("Bouncy_TrashCan"));
    assert.deepEqual(out.get("CollisionMode"), k("Geometry"));
    assert.equal(out.get("Bounciness"), undefined);
    assert.equal(out.get("HitSound"), undefined);
    assert.deepEqual(made.objects.get(qb.checksum("Hurdle01")), [BOUNCY, true]);
    const other = made.convert(plain)!;
    assert.equal(other.hasFlag("Bouncy"), false);
    assert.equal(other.get("SourceBouncy"), undefined);
    assert.deepEqual(other.get("Type"), k("Normal"));
});

test("a THPS4 ProximNode stays a THUG2 ProximNode: Type, radius, its script on the skater (round PROXIMFIRE)", () => {
    // London's TRG_Lon_Proxim01 as THPS4's Lon.qb has it: Class=ProximNode Type=Camera CreatedAtStart radius=4500
    // TriggerScript=TRG_Lon_Proxim01Script (which calls Lon_Proxim_SB, where `IF Inside` is asked).
    const names = new Map<number, string>();
    const k = (n: string) => {
        names.set(qb.checksum(n), n);
        return new qb.Name(qb.checksum(n));
    };
    const proxim = new qb.Struct([
        [k("Position"), new qb.Vector("vector", [3712.071, -7.0275, 2361.5933])],
        [k("Angles"), new qb.Vector("vector", [0, 0.349066, 0])],
        [k("Name"), k("TRG_Lon_Proxim01")],
        [k("Class"), k("ProximNode")],
        [k("Type"), k("Camera")],
        [null, k("CreatedAtStart")],
        [k("radius"), 4500],
        [k("TriggerScript"), k("TRG_Lon_Proxim01Script")],
    ]);
    const scriptless = new qb.Struct([
        [k("Position"), new qb.Vector("vector", [0, 0, 0])],
        [k("Name"), k("TRG_NoScript")],
        [k("Class"), k("ProximNode")],
        [k("radius"), 100],
    ]);
    const made = new Nodes([proxim, scriptless], names, new Set(), new Set(), new Set(), {} as Thug2Assets, new Map());
    const out = made.convert(proxim)!;
    assert.deepEqual(out.get("Class"), k("ProximNode"));
    assert.deepEqual(out.get("Type"), k("Camera"));
    assert.equal(out.get("radius"), 4500); // (the level's units, as THUG2's sphere reads it - proximity.cpp)
    assert.equal(out.hasFlag("CreatedAtStart"), true);
    assert.equal(out.get("model"), undefined); // (no ghost object)
    // THPS4's lifecycle (round SCHCRASH): no run as it's made, Kill / Create leave it - the engine's always_live
    assert.equal(out.hasFlag("ProximAlwaysLive"), true);
    // the script is the node's own once it's brought (convert()'s triggers), run on the skater - by the engine only
    assert.deepEqual(made.triggers, [[qb.checksum("TRG_Lon_Proxim01"), qb.checksum("TRG_Lon_Proxim01Script"), SKATER]]);
    assert.deepEqual(made.convert(scriptless)!.get("Class"), k("LeftOut"));
});

test("a THPS4 Vehicle stays a THUG2 Vehicle of its own model, with the car skeleton (round VEH)", () => {
    // Alcatraz's tev_TramB01 as THPS4's Alc.qb has it: SkeletonName=car, model levels\alc\veh_alctram\veh_alctram.mdl,
    // Type=AlcTram, CollisionMode=Geometry, SuspendDistance 100000, lod_dist1 300 / lod_dist2 350, CreatedAtStart
    // AbsentInNetGames, TriggerScript tev_TramB01Script.
    const names = new Map<number, string>();
    const k = (n: string) => {
        names.set(qb.checksum(n), n);
        return new qb.Name(qb.checksum(n));
    };
    const tram = new qb.Struct([
        [k("Position"), new qb.Vector("vector", [1696.5464, -725.5769, 1444.5526])],
        [k("Name"), k("tev_TramB01")],
        [k("Class"), k("Vehicle")],
        [k("Type"), k("AlcTram")],
        [k("SkeletonName"), k("car")],
        [k("model"), "levels\\alc\\veh_alctram\\veh_alctram.mdl"],
        [k("CollisionMode"), k("Geometry")],
        [k("SuspendDistance"), 100000],
        [k("lod_dist1"), 300],
        [k("lod_dist2"), 350],
        [null, k("CreatedAtStart")],
        [null, k("AbsentInNetGames")],
        [k("TriggerScript"), k("tev_TramB01Script")],
        [k("ModelTriggerScriptParams"), new qb.Struct([[null, k("BusWallride_1")]])],
    ]);
    const lost = new qb.Struct([
        [k("Position"), new qb.Vector("vector", [0, 0, 0])],
        [k("Name"), k("tev_NoModel")],
        [k("Class"), k("Vehicle")],
        [k("model"), "levels\\alc\\veh_nothere\\veh_nothere.mdl"],
    ]);
    const made = new Nodes(
        [tram, lost],
        names,
        new Set(),
        new Set(),
        new Set(),
        {} as Thug2Assets,
        new Map([
            [
                qb.checksum("tev_TramB01"),
                { model: thug2ModelName("levels\\alc\\veh_alctram\\veh_alctram.mdl"), boned: true },
            ],
        ]),
    );
    const out = made.convert(tram)!;
    assert.equal(out.get("Class") instanceof qb.Name && (out.get("Class") as qb.Name).value, qb.checksum("Vehicle"));
    assert.equal(out.get("model"), "thps4\\levels\\alc\\veh_alctram\\thps4_veh_alctram.mdl");
    assert.deepEqual(out.get("skeletonName"), k("car"));
    assert.deepEqual(out.get("Type"), k("AlcTram"));
    // (round GOALSWEEP: what it tells its model's trigger scripts)
    assert.equal((out.get("ModelTriggerScriptParams") as qb.Struct).hasFlag("BusWallride_1"), true);
    assert.equal(out.get("SuspendDistance"), 100000);
    assert.equal(out.get("lod_dist1"), 300);
    assert.equal(out.get("lod_dist2"), 350);
    assert.equal(out.hasFlag("CreatedAtStart"), true);
    assert.equal(out.hasFlag("AbsentInNetGames"), true);
    assert.equal(out.hasFlag("NoCollision"), false);
    assert.deepEqual(made.objects.get(qb.checksum("tev_TramB01")), [VEHICLE, true]);
    assert.deepEqual(made.triggers, [[qb.checksum("tev_TramB01"), qb.checksum("tev_TramB01Script"), VEHICLE]]);
    // (no model: left out, a placeholder)
    assert.deepEqual(made.convert(lost)!.get("Class"), k("LeftOut"));
});

test("a GameObject THPS4 creates at the start with a trigger script is a script object; cash icons not (round VEH2)", () => {
    // College's TRG_Car_Generator_North as THPS4's Data\levels\Sch\Sch.qb has it (lines 27036-27049): Class=GameObject
    // type=COMBO_B CreatedAtStart AbsentInNetGames, Model gameobjects\combo\goal_combo_b\goal_combo_b.mdl, lod_dist1 400 /
    // lod_dist2 401, SuspendDistance 100000, TriggerScript TRG_Car_Generator_NorthScript. Alcatraz's TRG_Cash_Icon_04
    // (alc.qb): Class=GameObject Type=Goal_Money CreatedAtStart AbsentInNetGames, TriggerScript TRG_Cash_Icon_04Script -
    // killed outside career by THPS4's initialize_cash_icons (scripts\cash_icons.qb 39-60).
    const names = new Map<number, string>();
    const k = (n: string) => {
        names.set(qb.checksum(n), n);
        return new qb.Name(qb.checksum(n));
    };
    const object = (name: string, type: string, model: string, script: string) =>
        new qb.Struct([
            [k("Position"), new qb.Vector("vector", [-842.7298583984375, -408.76727294921875, -6270.27294921875])],
            [k("Angles"), new qb.Vector("vector", [0, 0, 0])],
            [k("Name"), k(name)],
            [k("Class"), k("GameObject")],
            [k("Type"), k(type)],
            [null, k("CreatedAtStart")],
            [null, k("AbsentInNetGames")],
            [k("Model"), model],
            [k("lod_dist1"), 400],
            [k("lod_dist2"), 401],
            [k("SuspendDistance"), 100000],
            [k("TriggerScript"), k(script)],
        ]);
    const generator = object(
        "TRG_Car_Generator_North",
        "COMBO_B",
        "gameobjects\\combo\\goal_combo_b\\goal_combo_b.mdl",
        "TRG_Car_Generator_NorthScript",
    );
    const cash = object(
        "TRG_Cash_Icon_04",
        "Goal_Money",
        "gameobjects\\goal_money\\goal_money.mdl",
        "TRG_Cash_Icon_04Script",
    );
    const made = new Nodes([generator, cash], names, new Set(), new Set(), new Set(), {
        modelExists: () => true,
    } as unknown as Thug2Assets);
    const out = made.convert(generator)!;
    assert.deepEqual(out.get("Class"), k("GameObject"));
    assert.deepEqual(out.get("Type"), k("Ghost"));
    assert.equal(out.get("model"), "none");
    assert.equal(out.hasFlag("CreatedAtStart"), true);
    assert.equal(out.hasFlag("AbsentInNetGames"), true);
    assert.deepEqual(made.triggers, [
        [qb.checksum("TRG_Car_Generator_North"), qb.checksum("TRG_Car_Generator_NorthScript"), OBJECT],
    ]);
    assert.deepEqual(made.convert(cash)!.get("Class"), k("LeftOut"));
});

test("THPS4's install's cut-short model file names are found (round VEH)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "veh"));
    try {
        fs.writeFileSync(path.join(dir, "Veh_CnvBigCoaster_Body2mdl.da"), "");
        fs.writeFileSync(path.join(dir, "Veh_CnvBigCoaster_Body2.qb"), "");
        assert.equal(
            findModelFile(dir, "veh_cnvbigcoaster_body2mdl.dat"),
            path.join(dir, "Veh_CnvBigCoaster_Body2mdl.da"),
        );
        assert.equal(findModelFile(dir, "veh_cnvbigcoaster_body2.qb"), path.join(dir, "Veh_CnvBigCoaster_Body2.qb"));
        assert.equal(findModelFile(dir, "veh_cnvbigcoaster_body2tex.dat"), null);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("netAnimSets: the sets of the peds a network game may make, in load_level_anims' order (round NETPEDS)", async () => {
    const { netAnimSets } = await import("./thps4_levels.ts");
    const k = (s: string): qb.Name => new qb.Name(qb.checksum(s));
    const ped = (flags: string[], anims: string, extra?: string): qb.Struct =>
        new qb.Struct([
            [k("Class"), k("Pedestrian")],
            ...flags.map((f): qb.Entry => [null, k(f)]),
            [k("AnimName"), k(anims)],
            ...(extra ? [[k("Extra_Anims"), k(extra)] as qb.Entry] : []),
        ]);
    const nodes = [
        ped([], "animload_THPS4_human", "animload_THPS4_Ped_ET"), // (a goal pro: made in a network game)
        ped([], "animload_THPS6_human"), // (THUGPRO's: the skater's set, always loaded)
        ped(["CreatedAtStart", "AbsentInNetGames"], "animload_THPS4_Ped_F"), // (never there)
        ped(["AbsentInNetGames"], "animload_anl_pigeon"), // (Create skips it there)
    ];
    const sets = ["animload_anl_pigeon", "animload_THPS4_human", "animload_THPS4_Ped_F", "animload_THPS4_Ped_ET"];
    assert.deepEqual(netAnimSets(nodes, sets), ["animload_THPS4_human", "animload_THPS4_Ped_ET"]);
    assert.deepEqual(netAnimSets(nodes.slice(1), sets), []);
});

test("boned: a node with a skeleton or an animation set has an animated model; a plain GameObject has none (round GOALOUTRO)", () => {
    const n = (v: string) => new qb.Name(qb.checksum(v));
    const node = (...entries: [string, qb.QbValue][]) =>
        new qb.Struct(entries.map(([k, v]) => [new qb.Name(qb.checksum(k)), v] as [qb.Name, qb.QbValue]));
    assert.equal(boned(node(["Class", n("Pedestrian")], ["SkeletonName", n("human")])), true);
    assert.equal(boned(node(["Class", n("GameObject")], ["AnimName", n("animload_anl_pigeon")])), true);
    assert.equal(boned(node(["Class", n("GameObject")], ["Model", "stat_point"])), false);
});

test("a level's sign number doesn't depend on which levels are converted (round LEFTOUT34B)", () => {
    const all = ["Alc", "Cnv", "Hof", "Jnk", "Kon", "Lon", "SF2", "Sch", "Zoo", "SkateShop", "Motox"];
    const full = all.map((l) => signNumber(l, all));
    assert.equal(new Set(full).size, all.length);
    assert.equal(signNumber("zoo", ["zoo"]), full[8]);
    assert.equal(signNumber("Zoo", ["Sch", "Zoo"]), full[8]);
});
