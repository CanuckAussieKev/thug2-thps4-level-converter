// NOT ORIGINAL - tests of round BATCH9's pro challenge tricks (thps4_pro_tricks.ts; no game data): every trick a pro
// challenge checks required, a panel's presses before another trick's binding re-spelled from the trick's own.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Local, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { pressedLines, proChallengeTricks, requiredFor, stringOf, trickTexts } from "./thps4_pro_tricks.ts";

const nm = (s: string): Tok => nameTok(checksum(s), 0);
const op = (t: number): Tok => new Tok(t, Buffer.alloc(0), 0);
const str = (text: string): Tok => new Tok(0x1b, Buffer.from(`${text}\0`, "latin1"), 0);
const int = (v: number): Tok => new Tok(0x17, Buffer.from(Int32Array.of(v).buffer), 0);
const eol = (): Tok => op(0x01);
const n = (s: string): Name => new Name(checksum(s));
const trick = (name: string, extra?: string): Struct =>
    new Struct([
        [n("Scr"), n("FlipTrick")],
        [
            n("Params"),
            new Struct([
                [n("Name"), new Local(name)],
                ...(extra ? ([[n("ExtraTricks"), n(extra)]] as [Name, QbValue][]) : []),
            ]),
        ],
    ]);

const TEXT = [
    "Trick_Kickflip",
    "Trick_Impossible",
    "Trick_Fingerflip",
    "Trick_DoubleKickflip",
    "Trick_Manual",
    "Trick_NoseManual",
    "Trick_Casper",
    "Extra_Kickflip",
    "ManualBranches",
    "ExtraTricks",
    "kon_career_goals",
    "Kon_AddGoal_Gaps5",
    "thps4_AddGoal_Gaps5",
    "Kon_Goal_Start",
    "Kon_Checker",
    "a",
    "b",
    "combo_1",
    "combo_2",
];
const names = new Map(TEXT.map((t): [number, string] => [checksum(t), t]));
const text = (v: number): string => names.get(v) ?? "";

function data(): { tricks: Map<number, Struct>; globals: Map<number, QbValue> } {
    const tricks = new Map<number, Struct>([
        [checksum("Trick_Kickflip"), trick("Kickflip", "Extra_Kickflip")],
        [checksum("Trick_Impossible"), trick("Impossible")],
        [checksum("Trick_Fingerflip"), trick("Fingerflip")],
        [checksum("Trick_DoubleKickflip"), trick("Double Kickflip")],
        [checksum("Trick_Manual"), trick("Manual", "ManualBranches")],
        [checksum("Trick_NoseManual"), trick("Nose Manual", "ManualBranches")],
        [checksum("Trick_Casper"), trick("Casper")],
    ]);
    const globals = new Map<number, QbValue>([
        [
            checksum("Extra_Kickflip"),
            [
                new Struct([
                    [n("Trigger"), n("x")],
                    [null, n("Trick_DoubleKickflip")],
                ]),
            ],
        ],
        [
            checksum("ManualBranches"),
            [
                new Struct([
                    [n("Trigger"), n("x")],
                    [null, n("Trick_Casper")],
                ]),
            ],
        ],
        [
            checksum("ConfigurableTricks"),
            ["Trick_Kickflip", "Trick_Impossible", "Trick_Fingerflip", "Trick_Manual", "Trick_Casper"].map(n),
        ],
    ]);
    return { tricks, globals };
}

test("requiredFor: a bindable trick; a branch's owner; never a branch of a branch or of several", () => {
    const { tricks, globals } = data();
    const texts = trickTexts(tricks, globals, text);
    assert.equal(requiredFor("Fingerflip", texts), checksum("Trick_Fingerflip"));
    assert.equal(requiredFor("double kickflip", texts), checksum("Trick_Kickflip"));
    // (Casper: every manual's branch - a fixed press from a manual, whatever the key map)
    assert.equal(requiredFor("Casper", texts), null);
    assert.equal(requiredFor("Not A Trick", texts), null);
});

test("pressedLines: presses before a binding name the trick on the line above; presses after it are its extras", () => {
    assert.deepEqual(pressedLines("Double Kickflip\\n%a + \\b1\\nFingerflip\\n\\b7 + %c\\nCasper\\n\\b1 + \\b0"), [
        { line: 3, letter: "c", trick: "fingerflip" },
    ]);
});

test("proChallengeTricks: the checked trick required, the panel spelling it from its own binding", () => {
    const { tricks, globals } = data();
    const panel = "Double Kickflip\\n%a + \\b1\\nFingerflip\\n\\b7 + %b";
    const checker = [
        nm("GetKeyComboArrayFromTrickArray"),
        nm("tricks"),
        op(0x07),
        op(0x05),
        nm("Trick_Kickflip"),
        nm("Trick_Impossible"),
        op(0x06),
        eol(),
        op(0x2d),
        nm("combo_1"),
        op(0x07),
        nm("keycombos"),
        op(0x05),
        int(0),
        op(0x06),
        eol(),
        op(0x2d),
        nm("combo_2"),
        op(0x07),
        nm("keycombos"),
        op(0x05),
        int(1),
        op(0x06),
        eol(),
        nm("FormatText"),
        str(panel),
        nm("a"),
        op(0x07),
        op(0x2d),
        nm("combo_1"),
        nm("b"),
        op(0x07),
        op(0x2d),
        nm("combo_2"),
        eol(),
        nm("CheckTrick"),
        nm("TrickText"),
        op(0x07),
        str("Fingerflip"),
        eol(),
    ];
    const call = [
        nm("thps4_AddGoal_Gaps5"),
        op(0x03),
        nm("pro_specific_challenge"),
        nm("Goal_Start_Script"),
        op(0x07),
        nm("Kon_Goal_Start"),
        nm("required_tricks"),
        op(0x07),
        op(0x05),
        nm("Trick_Kickflip"),
        nm("Trick_Impossible"),
        op(0x06),
        op(0x04),
        eol(),
    ];
    const start = [nm("Kon_Checker"), eol()];
    const levelBodies = new Map<number, Tok[]>([
        [checksum("Kon_AddGoal_Gaps5"), call],
        [checksum("Kon_Goal_Start"), start],
        [checksum("Kon_Checker"), checker],
    ]);
    const bodies = new Map<number, Tok[]>([
        [checksum("kon_career_goals"), [nm("Kon_AddGoal_Gaps5"), eol()]],
        [checksum("thps4_AddGoal_Gaps5"), [eol()]],
        ...levelBodies,
    ]);
    const report = proChallengeTricks(
        {
            root: checksum("kon_career_goals"),
            bodies,
            globals,
            wrappers: new Set([checksum("thps4_AddGoal_Gaps5")]),
            texts: trickTexts(tricks, globals, text),
            levelBodies,
            levelGlobals: new Map(),
            nodeTriggers: new Map(),
            nodeTexts: new Map(),
        },
        names,
    );
    assert.equal(report.challenges, 1);
    assert.equal(report.unrequiredBefore, 1);
    assert.equal(report.unrequiredAfter, 0);
    assert.equal(report.pressedBefore, 1);
    assert.equal(report.pressedAfter, 0);
    // the lookup's Impossible is the Fingerflip line's own trick now, and its presses are gone
    assert.equal(checker[5]!.name(), checksum("Trick_Fingerflip"));
    assert.equal(stringOf(checker[25]!), "Double Kickflip\\n%a + \\b1\\nFingerflip\\n%b");
    // required_tricks gains Fingerflip (Impossible stays: THPS4's own list)
    const required = call
        .slice(
            9,
            call.findIndex((t, k) => k > 8 && t.t === 0x06),
        )
        .map((t) => text(t.name()!));
    assert.deepEqual(required, ["Trick_Kickflip", "Trick_Impossible", "Trick_Fingerflip"]);
    assert.deepEqual(report.changed.sort(), [checksum("Kon_AddGoal_Gaps5"), checksum("Kon_Checker")].sort());
});
