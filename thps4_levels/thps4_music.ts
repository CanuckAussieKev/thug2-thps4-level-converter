// NOT ORIGINAL (round C4MUSIC) - THPS4's soundtrack for its ported career: the songs THPS4 plays, from the user's own
// THPS4, and the career's playlist.
//
// THPS4 (PC):
//   - its playlist is skater_sfx.qb's LoadPermSongs: LoadMusicHeader "music\music", then one AddMusicTrack per song -
//     AddMusicTrack "music\acdc" FLAG_PERM TrackTitle="AC/DC: TNT" (38 songs; the script lists them in two branches,
//     the same). THPS4 plays them as THUG2 does (THUG2's music player is THPS4's): shuffled - or in order - each song
//     once a round, its title on screen as "artist: title". The folder's amb_*.smo are the levels' ambient tracks,
//     not songs (not in the playlist; not ported here);
//   - a song is Data\Music\<name>.smo: a Bink audio file ("BIKi", a 4x4 picture, 48 / 44.1 kHz stereo, Bink audio's
//     DCT kind) - the very format of THUG2's own Data\streams\music\<checksum>.bik.
// So a song is copied as it is into <staging>\streams\music\<checksum of "thps4_<name>">.bik (THUG2's own songs have
// names of their own - THUG2's "music\vag\songs\Aesop" would be THPS4's Aesop's file otherwise). make_menu_level
// installs the folder into the data overlay (core ported_levels install: <staging>\streams\...), where the engine finds
// the songs. The career's `music` (careers/thps4.json) lists them - its playlist, played in place of THUG2's while the
// career runs (the decomp's engine/audio/music_player.h use_soundtrack).

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { findCaseless, resolveInstall } from "thug2-level-converter-core/lib/install.ts";

export const PREFIX = "thps4_";

// A song of the career's playlist: its name as THUG2's AddMusicTrack takes it ("music\thps4_acdc" - the file is the
// checksum of the part after the last \), and the artist and title THUG2's screens show.
export interface Song {
    path: string;
    band: string;
    title: string;
}

// A playlist line of THPS4's: the file it names ("acdc") and its title text ("AC/DC: TNT").
export interface Track {
    file: string;
    text: string;
}

const c = qb.checksum;

// The songs LoadPermSongs adds (after a LoadMusicHeader; each once, in the script's order).
export function playlist(skaterSfx: qb.QbFile): Track[] {
    const statements = skaterSfx.scripts.get(c("LoadPermSongs"));
    if (statements === undefined) return [];
    const out: Track[] = [];
    let header = false;
    for (const statement of statements) {
        const name = (i: number): number | null => {
            const token = statement[i];
            return token !== undefined && token[0] === 0x16 ? token[1].readUInt32LE(0) : null;
        };
        const text = (token: [number, Buffer] | undefined): string | null =>
            token !== undefined && token[0] === 0x1b ? token[1].toString("latin1").replace(/\0+$/, "") : null;
        const command = name(0);
        if (command === c("LoadMusicHeader")) header = true;
        if (command !== c("AddMusicTrack") || !header) continue;
        const file = text(statement[1]);
        let title: string | null = null;
        for (let i = 2; i + 2 < statement.length; i++) {
            if (name(i) === c("TrackTitle") && statement[i + 1]![0] === 0x07) title = text(statement[i + 2]);
        }
        if (file === null) continue;
        const base = file.split(/[\\/]/).pop()!;
        if (out.some((t) => t.file.toLowerCase() === base.toLowerCase())) continue;
        out.push({ file: base, text: (title ?? base).trim() });
    }
    return out;
}

// "Artist: Title" as THUG2's playlist_tracks keeps it (band, track_title); no ": " - the whole text is the title.
export function splitTitle(text: string): { band: string; title: string } {
    const at = text.indexOf(": ");
    if (at < 0) return { band: "", title: text.trim() };
    return { band: text.slice(0, at).trim(), title: text.slice(at + 2).trim() };
}

// The music file of a song name (THUG2's: Data\streams\music\<checksum>.bik - "%.8x", lower case).
export const musicFile = (name: string): string => `${c(name).toString(16).padStart(8, "0")}.bik`;

// THPS4's songs copied into <out>\streams\music\ and the career's playlist; report lines added to `report`.
export function writeMusic(thps4Dir: string, out: string, report: string[]): Song[] {
    const data = findCaseless(resolveInstall(thps4Dir, "thps4"), "Data");
    const sfx = data === null ? null : findCaseless(data, "Scripts", "skater_sfx.qb");
    const music = data === null ? null : findCaseless(data, "Music");
    if (sfx === null || music === null) {
        report.push("music: THPS4's skater_sfx.qb or Data\\Music not found - the career keeps THUG2's music");
        return [];
    }
    const folder = path.join(out, "streams", "music");
    fs.mkdirSync(folder, { recursive: true });
    const songs: Song[] = [];
    let bytes = 0;
    for (const track of playlist(new qb.QbFile(fs.readFileSync(sfx), "skater_sfx.qb"))) {
        const source = findCaseless(music, `${track.file}.smo`);
        if (source === null) {
            report.push(`  music: ${track.file}.smo not found - left out`);
            continue;
        }
        const data = fs.readFileSync(source);
        if (data.toString("latin1", 0, 3) !== "BIK") {
            report.push(`  music: ${track.file}.smo isn't a Bink file - left out`);
            continue;
        }
        const name = `${PREFIX}${track.file.toLowerCase()}`;
        fs.writeFileSync(path.join(folder, musicFile(name)), data);
        bytes += data.length;
        songs.push({ path: `music\\${name}`, ...splitTitle(track.text) });
    }
    report.push(
        `music: ${songs.length} songs (streams\\music, ${(bytes / 1e6).toFixed(1)} MB) - the career's playlist`,
    );
    return songs;
}
