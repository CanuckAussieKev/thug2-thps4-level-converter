// (round BATCH9) A THPS4 pro challenge played with the player's own key map.
//
// THPS4 offered a pro-specific challenge only to the skater whose pro it was (goal_utilities.qb
// GoalManager_InitGoalTrigger: the trigger is made only when the skater's name is the goal's pro_challenge_pro_name), so
// its scripts could assume that pro's key map. The ported career offers every pro challenge to any skater, with the
// skater's own key map (the user's decision, round PROGOALS). Two things in THPS4's data assume the pro's map:
//   - required_tricks (goal_check_for_required_tricks: GetKeyComboBoundToTrick on each - "You do not have all the
//     tricks") lists the tricks of the panel's key-combo lookups, not every trick the challenge checks: Kona's Trick
//     Inventions checks Fingerflip (GetNumberOfTrickOccurrences TrickText="Fingerflip") but requires Impossible;
//   - a panel spells a trick as fixed presses before another trick's binding: "Fingerflip\n\b7 + %c" with %c =
//     GetKeyComboArrayFromTrickArray's Trick_Impossible - Up + Mullen's Up + flip, his Fingerflip (Air_U_U_Square).
// The rule, for every pro challenge (a goal wrapper call passing pro_specific_challenge):
//   - the tricks it checks are the level's scripts' trick names (a string, or a line of a panel string, that is a THPS4
//     trick's Name) in the scripts its registration reaches (proChallengeReach); each joins its required_tricks where it
//     is a trick Edit Tricks binds (THPS4's ConfigurableTricks) and isn't a branch of another trick's ExtraTricks (a
//     branch is a fixed press from its owner: Casper from a manual) - a branch whose only owner is bindable requires
//     that owner (Double Kickflip: Kickflip);
//   - a panel line that puts presses before a binding (a glyph before %x on the line) names its trick on the line above:
//     that trick takes the binding's place in the lookup (GetKeyComboArrayFromTrickArray tricks=[...]) and the presses
//     go - the panel then spells the trick from the player's binding. Presses after a binding are the trick's
//     ExtraTricks (Double Kickflip: Kickflip's + flip) and hold for any map.
// Nothing here is named per level, goal or trick: the counts are in the converter's report.

import { checksum, Local, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { callEnd } from "./thps4_goal_cast.ts";

export const PRO_CHALLENGE = checksum("pro_specific_challenge");
export const REQUIRED_TRICKS = checksum("required_tricks");
export const CONFIGURABLE_TRICKS = checksum("ConfigurableTricks");
const KEY_COMBO_ARRAY = checksum("GetKeyComboArrayFromTrickArray");
const FORMAT_TEXT = checksum("FormatText");
const KEYCOMBOS = checksum("keycombos");
const TRICKS_KEY = checksum("tricks");
const PARAMS = checksum("params");
const NAME = checksum("Name");
const EXTRA = /^extratricks\d*$/i;
const PREFIX_KEY = /prefix$/i;
// a button glyph in THPS4's text (\b<hex>, \m<hex> - thps4_glyphs.ts)
const GLYPH = /\\[bm][0-9a-f]/i;
const LINE = "\\n";

const isString = (t: scriptPort.Tok | undefined): boolean => t !== undefined && (t.t === 0x1b || t.t === 0x1c);
export function stringOf(t: scriptPort.Tok): string {
    const text = t.p.toString("latin1");
    return text.endsWith("\0") ? text.slice(0, -1) : text;
}
export function stringTok(text: string, like: scriptPort.Tok): scriptPort.Tok {
    return new scriptPort.Tok(like.t, Buffer.from(`${text}\0`, "latin1"), like.i);
}

// THPS4's tricks by their Name text (lower case): the trick structures of that Name, and the tricks whose ExtraTricks
// reach a branch of that Name (its owners).
export interface TrickTexts {
    tricks: Map<string, number[]>;
    owners: Map<string, Set<number>>;
    configurable: Set<number>;
    textOf: Map<number, string>; // a trick structure's Name text
}
function trickName(value: QbValue | undefined): string | null {
    if (!(value instanceof Struct)) return null;
    const params = value.get(PARAMS);
    const name = params instanceof Struct ? params.get(NAME) : undefined;
    // (THPS4's trick names are local strings: %"...")
    if (name instanceof Local) return name.text.toLowerCase();
    return typeof name === "string" ? name.toLowerCase() : null;
}
export function trickTexts(
    tricks: ReadonlyMap<number, Struct>,
    globals: ReadonlyMap<number, QbValue>,
    names: (n: number) => string,
): TrickTexts {
    const out: TrickTexts = { tricks: new Map(), owners: new Map(), configurable: new Set(), textOf: new Map() };
    const list = globals.get(CONFIGURABLE_TRICKS);
    if (Array.isArray(list)) for (const v of list) if (v instanceof Name) out.configurable.add(v.value);
    for (const [name, value] of tricks) {
        const text = trickName(value);
        if (text === null) continue;
        out.tricks.set(text, [...(out.tricks.get(text) ?? []), name]);
        out.textOf.set(name, text);
    }
    for (const [owner, value] of tricks) {
        const seen = new Set<QbValue>();
        const branches = (v: QbValue | undefined): void => {
            if (v === undefined || seen.has(v)) return;
            if (v instanceof Name) {
                const target = tricks.get(v.value) ?? globals.get(v.value);
                if (target !== undefined && target !== value) {
                    seen.add(v);
                    const text = trickName(target);
                    if (text !== null && tricks.has(v.value)) add(text);
                    else branches(target);
                }
                return;
            }
            seen.add(v);
            if (Array.isArray(v)) for (const e of v) branches(e);
            else if (v instanceof Struct) {
                const text = trickName(v);
                if (text !== null) add(text);
                for (const [k, e] of v.entries) if (k === null || EXTRA.test(names(k.value))) branches(e);
                const params = v.get(PARAMS);
                if (params instanceof Struct)
                    for (const [k, e] of params.entries) if (k !== null && EXTRA.test(names(k.value))) branches(e);
            }
        };
        const add = (text: string): void => {
            out.owners.set(text, (out.owners.get(text) ?? new Set()).add(owner));
        };
        const params = value.get(PARAMS);
        if (params instanceof Struct)
            for (const [k, e] of params.entries) if (k !== null && EXTRA.test(names(k.value))) branches(e);
    }
    return out;
}

// The trick a checked Name text requires bound: the bindable trick of that Name that is no other trick's branch; a
// branch's single owner's own requirement (Double Kickflip: Kickflip); else none - a branch of several tricks (a
// manual's FlatLandBranches: Casper) or of a branch (Casper Flip, Casper's), or a trick no key binds.
export function requiredFor(text: string, texts: TrickTexts, depth = 0): number | null {
    const key = text.toLowerCase();
    const owners = texts.owners.get(key);
    if (owners === undefined) {
        const own = (texts.tricks.get(key) ?? []).filter((t) => texts.configurable.has(t));
        return own.length === 1 ? own[0]! : null;
    }
    const [owner] = owners;
    const ownerText = owner === undefined ? undefined : texts.textOf.get(owner);
    if (owners.size !== 1 || ownerText === undefined || ownerText === key || depth > 8) return null;
    return requiredFor(ownerText, texts, depth + 1);
}

// A pro challenge's registration: the wrapper call (its body, the call's first argument token, its end).
export interface ProCall {
    body: scriptPort.Tok[];
    at: number;
    end: number;
}
function bareFlags(toks: readonly scriptPort.Tok[], from: number, end: number): number[] {
    const out: number[] = [];
    let depth = 0;
    for (let k = from; k < end; k++) {
        const t = toks[k]!;
        if (t.t === 0x03 || t.t === 0x05) depth += 1;
        else if (t.t === 0x04 || t.t === 0x06) depth -= 1;
        else if (t.t === 0x16 && depth <= 1 && toks[k + 1]?.t !== 0x07 && toks[k - 1]?.t !== 0x07) out.push(t.name()!);
    }
    return out;
}
export function proCalls(
    root: number,
    bodies: ReadonlyMap<number, scriptPort.Tok[]>,
    wrappers: ReadonlySet<number>,
): ProCall[] {
    const out: ProCall[] = [];
    const walked = new Set<number>();
    const walk = (script: number): void => {
        if (walked.has(script)) return;
        walked.add(script);
        const body = bodies.get(script);
        if (body === undefined) return;
        for (let k = 0; k < body.length; k++) {
            const n = body[k]!.name();
            if (n === null) continue;
            if (!wrappers.has(n)) {
                walk(n);
                continue;
            }
            const end = callEnd(body, k + 1);
            if (bareFlags(body, k + 1, end).includes(PRO_CHALLENGE)) out.push({ body, at: k + 1, end });
        }
    };
    walk(root);
    return out;
}

export interface ReachInput {
    levelBodies: ReadonlyMap<number, scriptPort.Tok[]>; // the level's own scripts
    levelGlobals: ReadonlyMap<number, QbValue>; // the level's own globals
    nodeTriggers: ReadonlyMap<number, number>; // node -> its TriggerScript
    nodeTexts: ReadonlyMap<number, string>; // node -> its name's text (for `...prefix` strings)
}
// The level scripts and globals a registration's arguments reach: the scripts and globals they name, the trigger
// scripts of the nodes they name or a `...prefix` string names (Create prefix=...: THPS4 makes a goal's objects by
// prefix), to a fixed point.
export function proChallengeReach(
    args: readonly scriptPort.Tok[],
    input: ReachInput,
    names: (n: number) => string,
): { scripts: number[]; globals: number[] } {
    const scripts: number[] = [];
    const globals: number[] = [];
    const seen = new Set<number>();
    const todo: number[] = [];
    const nodesOf = (prefix: string): number[] => {
        const lower = prefix.toLowerCase();
        return lower ? [...input.nodeTexts].filter(([, t]) => t.toLowerCase().startsWith(lower)).map(([n]) => n) : [];
    };
    const fromToks = (toks: readonly scriptPort.Tok[]): void => {
        toks.forEach((t, k) => {
            if (t.t === 0x16) todo.push(t.name()!);
            const key = toks[k - 2];
            if (isString(t) && toks[k - 1]?.t === 0x07 && key?.t === 0x16 && PREFIX_KEY.test(names(key.name()!)))
                todo.push(...nodesOf(stringOf(t)));
        });
    };
    const fromValue = (v: QbValue, key = ""): void => {
        if (v instanceof Name) todo.push(v.value);
        else if (typeof v === "string" && PREFIX_KEY.test(key)) todo.push(...nodesOf(v));
        else if (Array.isArray(v)) for (const e of v) fromValue(e, key);
        else if (v instanceof Struct) for (const [k, e] of v.entries) fromValue(e, k ? names(k.value) : key);
    };
    fromToks(args);
    while (todo.length) {
        const n = todo.pop()!;
        if (seen.has(n)) continue;
        seen.add(n);
        const body = input.levelBodies.get(n);
        if (body !== undefined) {
            scripts.push(n);
            fromToks(body);
        }
        const value = input.levelGlobals.get(n);
        if (value !== undefined) {
            globals.push(n);
            fromValue(value);
        }
        const trigger = input.nodeTriggers.get(n);
        if (trigger !== undefined) todo.push(trigger);
    }
    return { scripts, globals };
}

// The trick texts a script names: each string, and each line of a string, that is a THPS4 trick's Name.
export function namedTrickTexts(strings: Iterable<string>, texts: TrickTexts): Set<string> {
    const out = new Set<string>();
    for (const s of strings)
        for (const line of [s, ...s.split(LINE)]) {
            const key = line.trim().toLowerCase();
            if (texts.tricks.has(key) || texts.owners.has(key)) out.add(key);
        }
    return out;
}
function valueStrings(v: QbValue, out: string[] = []): string[] {
    if (typeof v === "string") out.push(v);
    else if (v instanceof Local) out.push(v.text);
    else if (Array.isArray(v)) for (const e of v) valueStrings(e, out);
    else if (v instanceof Struct) for (const [, e] of v.entries) valueStrings(e, out);
    return out;
}

// A panel's key-combo lookup in one script: the GetKeyComboArrayFromTrickArray tricks=[...] array's trick tokens (their
// indices in the body), the locals given each entry's text (`<local> = ... keycombos[<k>]`), and the FormatText
// strings using them (string token index -> placeholder letter -> the entry it spells).
export interface Panel {
    entries: number[];
    strings: { at: number; uses: Map<string, number> }[];
}
function statements(body: readonly scriptPort.Tok[]): [number, number][] {
    const out: [number, number][] = [];
    let start = 0;
    for (let k = 0; k <= body.length; k++)
        if (k === body.length || scriptPort.EOL.includes(body[k]!.t)) {
            if (k > start) out.push([start, k]);
            start = k + 1;
        }
    return out;
}
export function panels(body: readonly scriptPort.Tok[], names: (n: number) => string): Panel[] {
    const out: Panel[] = [];
    let panel: Panel | null = null;
    const locals = new Map<number, number>();
    for (const [from, to] of statements(body)) {
        const line = body.slice(from, to);
        const k = line.findIndex((t) => t.name() === KEY_COMBO_ARRAY);
        if (k >= 0) {
            const entries: number[] = [];
            let depth = 0;
            let inTricks = false;
            for (let j = k + 1; j < line.length; j++) {
                const t = line[j]!;
                if (t.t === 0x05) {
                    depth += 1;
                    if (depth === 1) inTricks = line[j - 1]?.t === 0x07 && line[j - 2]?.name() === TRICKS_KEY;
                } else if (t.t === 0x06) depth -= 1;
                else if (inTricks && depth === 1 && t.t === 0x16) entries.push(from + j);
            }
            panel = { entries, strings: [] };
            out.push(panel);
            locals.clear();
            continue;
        }
        if (panel === null) continue;
        // `<local> = (... keycombos[<k>])`
        const first = line[0]?.t === 0x2d ? 1 : 0;
        if (line[first]?.t === 0x16 && line[first + 1]?.t === 0x07) {
            const at = line.findIndex((t) => t.name() === KEYCOMBOS);
            const index = at >= 0 ? line.slice(at).find((t) => t.t === 0x17) : undefined;
            if (index !== undefined) locals.set(line[first]!.name()!, index.p.readInt32LE(0));
            continue;
        }
        if (!line.some((t) => t.name() === FORMAT_TEXT)) continue;
        const uses = new Map<string, number>();
        for (let j = 0; j + 2 < line.length; j++) {
            const key = line[j]!;
            if (key.t !== 0x16 || line[j + 1]!.t !== 0x07) continue;
            const value = line[j + 2]!.t === 0x2d ? line[j + 3] : line[j + 2];
            const entry = value?.t === 0x16 ? locals.get(value.name()!) : undefined;
            const letter = names(key.name()!);
            if (entry !== undefined && /^[a-z]$/i.test(letter)) uses.set(letter.toLowerCase(), entry);
        }
        for (let j = 0; j < line.length; j++)
            if (isString(line[j]) && stringOf(line[j]!).includes("%")) panel.strings.push({ at: from + j, uses });
    }
    return out;
}

// A panel line with presses before a binding: the line, its placeholder, the trick text on the line above.
export interface PressedLine {
    line: number;
    letter: string;
    trick: string;
}
export function pressedLines(text: string): PressedLine[] {
    const lines = text.split(LINE);
    const out: PressedLine[] = [];
    lines.forEach((line, j) => {
        const m = /%([a-z])/i.exec(line);
        if (m === null || !GLYPH.test(line.slice(0, m.index)) || j === 0) return;
        out.push({ line: j, letter: m[1]!.toLowerCase(), trick: lines[j - 1]!.trim().toLowerCase() });
    });
    return out;
}

export interface ProTricksReport {
    challenges: number;
    // challenges whose checked (bindable) tricks were not all in required_tricks, before / after
    unrequiredBefore: number;
    unrequiredAfter: number;
    added: string[]; // `<challenge's call script>: <trick>` lines
    pressedBefore: number; // panel lines with presses before a binding
    pressedAfter: number;
    respelled: string[];
    changed: number[]; // the level scripts changed (the career translates its own copies)
}

export interface ProTricksInput extends ReachInput {
    root: number;
    bodies: ReadonlyMap<number, scriptPort.Tok[]>;
    globals: ReadonlyMap<number, QbValue>; // every global the career may bring (a call's parameter structures)
    wrappers: ReadonlySet<number>;
    texts: TrickTexts;
}

// A call's required_tricks: the list in its own arguments (and where it ends in the body), else the one of a global
// structure it passes (its tricks are kept when the call is given its own list: a call's own parameter wins).
function requiredOf(
    call: ProCall,
    globals: ReadonlyMap<number, QbValue>,
): { tricks: Set<number>; close: number | null } {
    const args = call.body.slice(call.at, call.end);
    const key = args.findIndex((t, k) => t.name() === REQUIRED_TRICKS && args[k + 1]?.t === 0x07);
    const tricks = new Set<number>();
    if (key >= 0 && args[key + 2]?.t === 0x05) {
        let k = key + 3;
        for (; k < args.length && args[k]!.t !== 0x06; k++) if (args[k]!.t === 0x16) tricks.add(args[k]!.name()!);
        return { tricks, close: call.at + k };
    }
    for (const t of args) {
        const value = t.t === 0x16 ? globals.get(t.name()!) : undefined;
        const list = value instanceof Struct ? value.get(REQUIRED_TRICKS) : undefined;
        if (Array.isArray(list)) for (const v of list) if (v instanceof Name) tricks.add(v.value);
    }
    return { tricks, close: null };
}

// The tricks a challenge wants bound: its panels' lookups and the bindable tricks its scripts name.
function wantedTricks(call: ProCall, input: ProTricksInput, text: (n: number) => string): Set<number> {
    const reach = proChallengeReach(call.body.slice(call.at, call.end), input, text);
    const wanted = new Set<number>();
    const strings: string[] = [];
    for (const script of reach.scripts) {
        const body = input.levelBodies.get(script)!;
        for (const panel of panels(body, text)) for (const e of panel.entries) wanted.add(body[e]!.name()!);
        for (const t of body) if (isString(t)) strings.push(stringOf(t));
    }
    for (const g of reach.globals) valueStrings(input.levelGlobals.get(g)!, strings);
    for (const t of namedTrickTexts(strings, input.texts)) {
        const trick = requiredFor(t, input.texts);
        if (trick !== null) wanted.add(trick);
    }
    return wanted;
}

// A panel line's presses before a binding re-spelled from the line's trick's own binding (in place); the lines changed.
function respell(
    body: scriptPort.Tok[],
    texts: TrickTexts,
    text: (n: number) => string,
    report: ProTricksReport,
): boolean {
    let any = false;
    for (const panel of panels(body, text))
        for (const s of panel.strings) {
            const lines = stringOf(body[s.at]!).split(LINE);
            let changed = false;
            for (const p of pressedLines(lines.join(LINE))) {
                report.pressedBefore += 1;
                const entry = s.uses.get(p.letter);
                const trick = requiredFor(p.trick, texts);
                const shared = [...s.uses.values()].filter((e) => e === entry).length;
                const tok = entry === undefined ? undefined : panel.entries[entry];
                if (
                    tok === undefined ||
                    trick === null ||
                    !(texts.tricks.get(p.trick) ?? []).includes(trick) ||
                    shared !== 1
                ) {
                    report.pressedAfter += 1;
                    continue;
                }
                const before = text(body[tok]!.name()!);
                body[tok] = scriptPort.nameTok(trick, body[tok]!.i);
                const line = lines[p.line]!;
                lines[p.line] = line.slice(line.toLowerCase().indexOf(`%${p.letter}`));
                changed = true;
                report.respelled.push(
                    `${text(trick)} spelled from its own binding, was ${JSON.stringify(line)} (${before}'s)`,
                );
            }
            if (changed) body[s.at] = stringTok(lines.join(LINE), body[s.at]!);
            any ||= changed;
        }
    return any;
}

// The rule above, applied to the bodies in place.
export function proChallengeTricks(input: ProTricksInput, names: Map<number, string>): ProTricksReport {
    const text = (n: number): string => names.get(n) ?? `#${n.toString(16)}`;
    const report: ProTricksReport = {
        challenges: 0,
        unrequiredBefore: 0,
        unrequiredAfter: 0,
        added: [],
        pressedBefore: 0,
        pressedAfter: 0,
        respelled: [],
        changed: [],
    };
    const owner = new Map<scriptPort.Tok[], number>();
    for (const [n, b] of input.bodies) owner.set(b, n);
    const missingOf = (call: ProCall): number[] => {
        const required = requiredOf(call, input.globals).tricks;
        return [...wantedTricks(call, input, text)]
            .filter((t) => !required.has(t))
            .sort((a, b) => text(a).localeCompare(text(b)));
    };
    for (const call of proCalls(input.root, input.bodies, input.wrappers))
        if (missingOf(call).length) report.unrequiredBefore += 1;
    const respelled = new Set<scriptPort.Tok[]>();
    // (last first: a list given to a call moves the calls after it in the same script)
    for (const call of proCalls(input.root, input.bodies, input.wrappers).reverse()) {
        report.challenges += 1;
        for (const script of proChallengeReach(call.body.slice(call.at, call.end), input, text).scripts) {
            const body = input.levelBodies.get(script)!;
            if (respelled.has(body)) continue;
            respelled.add(body);
            if (respell(body, input.texts, text, report)) report.changed.push(script);
        }
        const missing = missingOf(call);
        if (!missing.length) continue;
        const { tricks, close } = requiredOf(call, input.globals);
        const i = call.body[call.at]!.i;
        const tok = (t: number): scriptPort.Tok => new scriptPort.Tok(t, Buffer.alloc(0), i);
        const added = missing.map((t) => scriptPort.nameTok(t, i));
        if (close !== null) call.body.splice(close, 0, ...added);
        else
            call.body.splice(
                call.end,
                0,
                tok(0x03),
                scriptPort.nameTok(REQUIRED_TRICKS, i),
                tok(0x07),
                tok(0x05),
                ...[...tricks].map((t) => scriptPort.nameTok(t, i)),
                ...added,
                tok(0x06),
                tok(0x04),
            );
        names.set(REQUIRED_TRICKS, "required_tricks");
        const where = text(owner.get(call.body) ?? 0);
        if (owner.has(call.body) && input.levelBodies.has(owner.get(call.body)!))
            report.changed.push(owner.get(call.body)!);
        for (const t of missing) report.added.push(`${where}: ${text(t)}`);
    }
    for (const call of proCalls(input.root, input.bodies, input.wrappers))
        if (missingOf(call).length) report.unrequiredAfter += 1;
    return report;
}
