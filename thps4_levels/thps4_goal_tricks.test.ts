import * as assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Local, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import {
    assignableTricks,
    auditRoles,
    auditTricks,
    codeTrickRefs,
    isTrickStructure,
    localGlobalsNs,
    localNs,
    prefixScripts,
    resolvedTrick,
    resolveTrickRefs,
    roleOf,
    sameTrick,
    stateAnims,
    streamNames,
    templateScripts,
    trickNames,
    trickRenames,
    valueTrickRefs,
    withPrefix,
} from "./thps4_goal_tricks.ts";

const n = (text: string): Name => new Name(checksum(text));
const k = (text: string): Name => new Name(checksum(text));
const st = (entries: [string | null, unknown][]): Struct =>
    new Struct(entries.map(([key, v]) => [key === null ? null : k(key), v as never]));

// THPS4's airtricks.qb Trick_MistyFlip and grindlist.qb Trick_DarkSlide / Trick_SprayPaintGrind, as they are
const misty = st([
    ["Scr", n("FlipTrick")],
    [
        "Params",
        st([
            ["Name", new Local("Misty Flip")],
            ["Score", 5000],
            ["Anim", n("MistyFlip")],
            [null, n("IsSpecial")],
        ]),
    ],
]);
const darkslide = st([
    [
        "params",
        st([
            ["Name", new Local("Darkslide")],
            [null, n("IsSpecial")],
        ]),
    ],
    ["Template", n("Template1")],
    ["Prefix", "Trick_Darkslide"],
]);
const spray = st([
    [
        "params",
        st([
            ["Name", new Local("Ghetto Tag Grind")],
            [null, n("IsSpecial")],
        ]),
    ],
    ["Template", n("Template2")],
    ["Prefix", "Trick_SprayPaintGrind2"],
]);
const templates = new Map<number, QbValue>([
    [checksum("Template1"), ["_BS", "_FS", "_BS", "_FS", "_BS_180", "_FS_180"]],
    [checksum("Template2"), ["", "", "_180", "_180"]],
]);

test("isTrickStructure: params with a script or a template", () => {
    assert.equal(isTrickStructure(misty), true);
    assert.equal(isTrickStructure(darkslide), true);
    assert.equal(isTrickStructure(st([["params", st([])]])), false);
    assert.equal(isTrickStructure(n("Trick_Darkslide_BS")), false);
});

test("sameTrick: THUG2's of the same name naming the script and every animation; flags and tuning aside", () => {
    assert.deepEqual(trickNames(misty), [checksum("FlipTrick"), checksum("MistyFlip")]);
    const body = (...t: string[]): Set<number> => new Set(t.map(checksum));
    assert.equal(sameTrick(misty, body("params", "Scr", "FlipTrick", "MistyFlip", "Name")), true);
    // (THUG2's FSShoveIt plays another animation: not the same trick)
    assert.equal(sameTrick(misty, body("params", "Scr", "FlipTrick", "PopShoveIt")), false);
    assert.equal(sameTrick(misty, undefined), false);
    assert.equal(sameTrick(misty, body("FlipTrick", "MistyFlip")), false); // (not a trick structure)
});

test("trickRenames: what THUG2 hasn't as the same trick goes under the prefix", () => {
    const thug2 = {
        globalBodies: new Map([
            [checksum("Trick_The900"), new Set(["params", "Scr", "FlipTrick", "The900"].map(checksum))],
        ]),
    } as unknown as scriptPort.Thug2;
    const the900 = st([
        ["Scr", n("FlipTrick")],
        ["Params", st([["Anim", n("The900")]])],
    ]);
    const names = new Map([
        [checksum("Trick_The900"), "Trick_The900"],
        [checksum("Trick_DarkSlide"), "Trick_DarkSlide"],
    ]);
    const map = trickRenames(
        new Map([
            [checksum("Trick_The900"), the900],
            [checksum("Trick_DarkSlide"), darkslide],
        ]),
        thug2,
        names,
        "thps4_",
        new Set(),
    );
    assert.deepEqual([...map], [[checksum("Trick_DarkSlide"), checksum("thps4_Trick_DarkSlide")]]);
    assert.equal(names.get(checksum("thps4_Trick_DarkSlide")), "thps4_Trick_DarkSlide");
});

test("prefixScripts: THPS4's grind scripts under the prefix, also where THUG2 has scripts of their names (round THPS4GOALS3)", () => {
    assert.deepEqual(templateScripts(darkslide, templates), [
        "Trick_Darkslide_BS",
        "Trick_Darkslide_FS",
        "Trick_Darkslide_BS_180",
        "Trick_Darkslide_FS_180",
    ]);
    // (THUG2 has Trick_Darkslide_BS ... too - grind taps; THPS4's are its special grind's)
    const bodies = new Map([
        [checksum("Trick_SprayPaintGrind2"), 1],
        [checksum("Trick_SprayPaintGrind2_180"), 1],
        ...["Trick_Darkslide_BS", "Trick_Darkslide_FS", "Trick_Darkslide_BS_180", "Trick_Darkslide_FS_180"].map(
            (n): [number, number] => [checksum(n), 1],
        ),
    ]);
    const names = new Map<number, string>();
    const out = prefixScripts(
        new Map([
            [checksum("thps4_Trick_DarkSlide"), darkslide],
            [checksum("thps4_Trick_SprayPaintGrind"), spray],
        ]),
        templates,
        bodies,
        "thps4_",
        names,
    );
    assert.deepEqual(
        [...out.scripts],
        [
            ...["Trick_Darkslide_BS", "Trick_Darkslide_FS", "Trick_Darkslide_BS_180", "Trick_Darkslide_FS_180"].map(
                (n): [number, number] => [checksum(n), checksum(`thps4_${n}`)],
            ),
            [checksum("Trick_SprayPaintGrind2"), checksum("thps4_Trick_SprayPaintGrind2")],
            [checksum("Trick_SprayPaintGrind2_180"), checksum("thps4_Trick_SprayPaintGrind2_180")],
        ],
    );
    assert.equal(out.prefixes.get(checksum("thps4_Trick_DarkSlide")), "thps4_Trick_Darkslide");
    assert.equal(out.prefixes.get(checksum("thps4_Trick_SprayPaintGrind")), "thps4_Trick_SprayPaintGrind2");
    assert.equal(withPrefix(spray, "thps4_Trick_SprayPaintGrind2").get("Prefix"), "thps4_Trick_SprayPaintGrind2");
});

test("streamNames: a trick's Stream", () => {
    const grind = st([["Params", st([["Stream", n("GhettoTagGrind")]])]]);
    assert.deepEqual(streamNames(grind), [checksum("GhettoTagGrind")]);
});

test('localNs / localGlobalsNs: a global with a local string written in NeverScript\'s %"..." form', () => {
    const names = new Map([
        [checksum("thps4_Trick_DarkSlide"), "thps4_Trick_DarkSlide"],
        [checksum("params"), "params"],
        [checksum("Name"), "Name"],
        [checksum("IsSpecial"), "IsSpecial"],
        [checksum("Template"), "Template"],
        [checksum("Template1"), "Template1"],
        [checksum("Prefix"), "Prefix"],
    ]);
    assert.equal(localNs(new Local('a "b"'), names), '%"a \\"b\\""');
    const text = localGlobalsNs(
        [checksum("thps4_Trick_DarkSlide"), checksum("plain")],
        new Map<number, never>([
            [checksum("thps4_Trick_DarkSlide"), darkslide as never],
            [checksum("plain"), st([["Prefix", "x"]]) as never],
        ]),
        names,
    );
    assert.match(text, /^thps4_Trick_DarkSlide = \{/);
    assert.match(text, /Name=%"Darkslide"/);
    assert.match(text, /Prefix="Trick_Darkslide"/);
    assert.doesNotMatch(text, /plain/); // (no local string: core's globalsNs writes it)
});

test("auditTricks: every trick named is THUG2's, brought or missing", () => {
    const a = checksum("Trick_The900");
    const b = checksum("Trick_DarkSlide");
    const bRenamed = checksum("thps4_Trick_DarkSlide");
    const c = checksum("Trick_Nowhere");
    const audit = auditTricks(
        [a, b, c, checksum("Trick_Unused")],
        new Map([
            [b, bRenamed],
            [c, checksum("thps4_Trick_Nowhere")],
        ]),
        [a, bRenamed, checksum("thps4_Trick_Nowhere")],
        new Map([[bRenamed, darkslide]]),
        new Set([a]),
    );
    assert.deepEqual(audit, { thug2: [a], brought: [bRenamed], missing: [checksum("thps4_Trick_Nowhere")] });
});

// (round GOALTRICKS) Script code as tokens: a name, = (0x07), [ (0x05), ] (0x06), { (0x03), } (0x04), a line (0x01).
const code = (...parts: (string | number)[]): scriptPort.Tok[] =>
    parts.map((p, i) =>
        typeof p === "string" ? scriptPort.nameTok(checksum(p), i) : new scriptPort.Tok(p, Buffer.alloc(0), i),
    );

test("codeTrickRefs: each trick reference with the key it is passed under", () => {
    const tricks = new Set(["Trick_FSShoveIt", "Trick_Kickflip", "Trick_Darkslide"].map(checksum));
    // AddGoal_Race2 { trick_name=Trick_Darkslide required_tricks=[Trick_FSShoveIt Trick_Kickflip] }
    // GetKeyComboArrayFromTrickArray tricks=[Trick_FSShoveIt]   Trick_Kickflip=1 (a key: not a reference)
    const body = code(
        "AddGoal_Race2",
        0x03,
        "trick_name",
        0x07,
        "Trick_Darkslide",
        "required_tricks",
        0x07,
        0x05,
        0x01,
        "Trick_FSShoveIt",
        0x01,
        "Trick_Kickflip",
        0x06,
        0x04,
        0x01,
        "GetKeyComboArrayFromTrickArray",
        "tricks",
        0x07,
        0x05,
        "Trick_FSShoveIt",
        0x06,
        "Trick_Kickflip",
        0x07,
        "one",
    );
    const refs = codeTrickRefs(body, tricks).map((r) => [r.index, r.trick, r.key]);
    assert.deepEqual(refs, [
        [4, checksum("Trick_Darkslide"), checksum("trick_name")],
        [9, checksum("Trick_FSShoveIt"), checksum("required_tricks")],
        [11, checksum("Trick_Kickflip"), checksum("required_tricks")],
        [19, checksum("Trick_FSShoveIt"), checksum("tricks")],
    ]);
    assert.equal(roleOf(checksum("Trick_Name")), "award"); // (checksums ignore case)
    assert.equal(roleOf(checksum("required_tricks")), "keymap");
    assert.equal(roleOf(null), "keymap");
});

test("resolvedTrick: a given trick under its career name, a looked-up one THUG2's where THUG2 has one", () => {
    const shove = checksum("Trick_FSShoveIt"); // (THUG2 has another FS Shove-It)
    const dark = checksum("Trick_Darkslide"); // (THUG2 has none)
    const map = new Map([
        [shove, checksum("thps4_Trick_FSShoveIt")],
        [dark, checksum("thps4_Trick_Darkslide")],
    ]);
    const thug2 = new Set([shove]);
    assert.equal(resolvedTrick(shove, "keymap", map, thug2), shove);
    assert.equal(resolvedTrick(shove, "award", map, thug2), checksum("thps4_Trick_FSShoveIt"));
    assert.equal(resolvedTrick(dark, "award", map, thug2), checksum("thps4_Trick_Darkslide"));
    assert.equal(resolvedTrick(dark, "keymap", map, thug2), checksum("thps4_Trick_Darkslide")); // (unmappable)
    assert.equal(resolvedTrick(checksum("Trick_Kickflip"), "keymap", map, thug2), checksum("Trick_Kickflip"));
});

test("resolveTrickRefs: scripts and globals by role; trick structures under their career names, whole", () => {
    const shove = checksum("Trick_FSShoveIt");
    const nollie = checksum("NollieFSShoveIt");
    const map = new Map([
        [shove, checksum("thps4_Trick_FSShoveIt")],
        [nollie, checksum("thps4_NollieFSShoveIt")],
    ]);
    const source = {
        scripts: new Map([
            [
                checksum("goals"),
                code(
                    "AddGoal_Special",
                    "trick_name",
                    0x07,
                    "Trick_FSShoveIt",
                    "required_tricks",
                    0x07,
                    0x05,
                    "Trick_FSShoveIt",
                    0x06,
                ),
            ],
        ]),
        globals: new Map<number, QbValue>([
            [
                shove,
                st([
                    ["Scr", n("FlipTrick")],
                    ["Params", st([["Nollie", n("NollieFSShoveIt")]])],
                ]),
            ],
            [
                checksum("goal_params"),
                st([
                    ["required_tricks", [n("Trick_FSShoveIt")]],
                    ["trick_name", n("Trick_FSShoveIt")],
                ]),
            ],
        ]),
    } as unknown as scriptPort.Source;
    resolveTrickRefs(source, new Set([shove, nollie]), map, new Set([shove, nollie]));
    const body = source.scripts.get(checksum("goals"))!;
    assert.equal(body[3]!.name(), checksum("thps4_Trick_FSShoveIt")); // (given)
    assert.equal(body[7]!.name(), shove); // (looked up: THUG2's)
    assert.equal(source.globals.has(shove), false);
    const brought = source.globals.get(checksum("thps4_Trick_FSShoveIt")) as Struct;
    assert.deepEqual(valueTrickRefs(brought, new Set([checksum("thps4_NollieFSShoveIt")])).length, 1);
    const params = source.globals.get(checksum("goal_params")) as Struct;
    assert.deepEqual(
        valueTrickRefs(params, new Set([shove, checksum("thps4_Trick_FSShoveIt")])).map((r) => [r.trick, r.key]),
        [
            [shove, checksum("required_tricks")],
            [checksum("thps4_Trick_FSShoveIt"), checksum("trick_name")],
        ],
    );
});

test("auditRoles: given / looked up, THUG2's, brought or unmappable", () => {
    const shove = checksum("Trick_FSShoveIt");
    const rowley = checksum("Trick_RowleyDarkSlide");
    const audit = auditRoles(
        [
            { trick: shove, role: "keymap", name: shove },
            { trick: shove, role: "keymap", name: checksum("thps4_Trick_FSShoveIt") },
            { trick: shove, role: "award", name: checksum("thps4_Trick_FSShoveIt") },
            { trick: rowley, role: "keymap", name: checksum("thps4_Trick_RowleyDarkSlide") },
        ],
        new Set([shove]),
    );
    assert.deepEqual(audit, {
        awardThug2: 0,
        awardBrought: 1,
        keymapThug2: 1,
        keymapBrought: 1,
        keymapUnmappable: new Set([rowley]),
        unmappable: 1,
    });
});

test("assignableTricks: the brought tricks a goal looks up that THUG2 has no trick of, once each (round GOALTRICKS 2)", () => {
    const shove = checksum("Trick_FSShoveIt");
    const rowley = checksum("Trick_RowleyDarkSlide");
    const misty = checksum("Trick_MistyFlip");
    const brought = checksum("thps4_Trick_RowleyDarkSlide");
    assert.deepEqual(
        assignableTricks(
            [
                { trick: shove, role: "keymap", name: shove },
                { trick: rowley, role: "keymap", name: brought },
                { trick: rowley, role: "keymap", name: brought },
                { trick: misty, role: "award", name: checksum("thps4_Trick_MistyFlip") },
            ],
            new Set([shove]),
        ),
        [brought],
    );
});

test("stateAnims: the clips of THUG2's skater states the scripts send the skater into that THUG2 hasn't (round WATERKILL)", () => {
    const name = (n: string): Buffer => {
        const b = Buffer.alloc(5);
        b[0] = 0x16;
        b.writeUInt32LE(checksum(n), 1);
        return b;
    };
    // (alc_LongFall: `MakeSkaterGoto FlailingFall`; THUG2's FlailingFall plays StretchtoFlailingFall / FlailingFall and
    // calls SwitchOffBoard)
    const code = Buffer.concat([name("MakeSkaterGoto"), name("FlailingFall"), Buffer.from([0x01])]);
    const thug2 = {
        scripts: new Set([checksum("FlailingFall"), checksum("SwitchOffBoard"), checksum("GetUp")]),
        anims: new Set([checksum("Ollie")]),
        bodies: new Map([
            [
                checksum("FlailingFall"),
                new Set(["StretchtoFlailingFall", "FlailingFall", "SwitchOffBoard", "Ollie", "GetUp"].map(checksum)),
            ],
        ]),
    };
    // (GetUp: a goto in THUG2's script, a clip in THPS4's set - taken too: an animation namespace of its own)
    const set = new Set(["StretchtoFlailingFall", "FlailingFall", "Ollie", "GetUp"].map(checksum));
    assert.deepEqual(
        [...stateAnims([code], thug2, set)].sort(),
        [checksum("StretchtoFlailingFall"), checksum("FlailingFall"), checksum("GetUp")].sort(),
    );
});
