// NOT ORIGINAL - THPS4's button glyph code `\d<digit>` in text, as THUG2's `\b<digit>`.
//
// THPS4's text drawer (THPS4.exe, the escape switch of its font code) knows `\b<d>` and `\d<d>`: both take the button
// glyph of the font's table at hex digit d (the same lookup, the same call that draws it); `\d` then also picks a
// per-digit variant of the text's drawing state (a tinted glyph). THPS4's own texts use them alike - the same button
// numbers in the trick lists (`\b0` wallride, `\b3` wallie, `\be + \bf` spine transfer) and in the goals' dialogs
// (goal_descriptions.qb: `\d0`, `\d3`, `\de + \df`, `\d7\d4` manual, `\d6` / `\d5` left / right). THUG2's drawer has
// `\b<d>` / `\m<d>` and no `\d`: it printed the letters "d7". One rule for every THPS4 string: `\d<hex digit>` becomes
// `\b<hex digit>` (the same length, so the string tokens keep their sizes). THPS3's text has none (its `\d` are paths).
//
// A path has backslashes too ("anims\anl_dog\default.ska", "movies\day"): a string is text only with a space in it, and a
// code ends where a letter / digit / "_" would make it the start of a word.

import * as qb from "thug2-level-converter-core/level_port/qb.ts";

const CODE = /\\d([0-9a-fA-F])(?![A-Za-z0-9_])/g;

// A text with its `\d` codes as `\b`.
export function glyphText(text: string): string {
    return text.includes(" ") ? text.replace(CODE, "\\b$1") : text;
}

// A QB file's bytes with every string token's text changed by glyphText (a copy; the input is left as it was).
export function fixGlyphs(data: Uint8Array): Buffer {
    const out = Buffer.from(data);
    for (const [, t, payload] of qb.tokens(out)) {
        if (t !== 0x1b || payload.length === 0) continue; // (0x1b: a string, its bytes end with a 0)
        const text = payload.toString("latin1");
        const fixed = glyphText(text);
        if (fixed !== text) payload.write(fixed, "latin1");
    }
    return out;
}
