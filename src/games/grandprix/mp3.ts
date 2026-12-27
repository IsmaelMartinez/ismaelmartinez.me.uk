/** An MP3 taken a few seconds at a time: decoded whole, a song is fifty megabytes of the memory the race has to share. */

/** Kilobits a second, by the four bits a frame says it with, and samples a second, by its two. */
const KILOBITS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const RATES = [44100, 48000, 32000];
/** Samples in a frame. */
const SAMPLES = 1152;
/** Frames in a piece, about eight seconds. */
const SPAN = 300;
/** Frames before it that are only there because the first few lean on what came before them. */
const LEAD = 8;
/** Frames it runs on into the next piece, and how much of that the two are faded over. */
const TAIL = 2;

export interface Reel {
  /** Where every frame begins, and after them where the last one ends. */
  frames: number[];
  /** Seconds to a frame. */
  frame: number;
}

/** Finds the frames, or null if it is not a file of the kind the game's own music is. */
export function reelOf(bytes: Uint8Array): Reel | null {
  let at = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) at = 10 + ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]);
  const frames: number[] = [];
  let rate = 0;
  // MPEG 1, layer III, with or without a checksum.
  while (at + 4 <= bytes.length && bytes[at] === 0xff && (bytes[at + 1] & 0xfe) === 0xfa) {
    const r = RATES[(bytes[at + 2] >> 2) & 3];
    const kilobits = KILOBITS[bytes[at + 2] >> 4];
    if (!r || !kilobits || (rate && r !== rate)) return null;
    rate = r;
    const long = Math.floor((144000 * kilobits) / r) + ((bytes[at + 2] >> 1) & 1);
    if (at + long > bytes.length) break;
    frames.push(at);
    at += long;
  }
  if (frames.length < 2) return null;
  // The first is a note about the file and holds no sound. Left in, the first piece alone would be cut to what it says.
  const note = String.fromCharCode(...bytes.subarray(frames[0], frames[0] + 40));
  if (/Xing|Info/.test(note)) frames.shift();
  frames.push(at);
  return { frames, frame: SAMPLES / rate };
}

export interface Piece {
  /** Bytes of the file that hold it. */
  from: number;
  to: number;
  /** Seconds into the song, and how long it sounds for. */
  at: number;
  long: number;
  /** Seconds from where it starts to sound to the end of what those bytes decode to. */
  back: number;
  /** Seconds over which it comes in, and over which it goes out. */
  rise: number;
  fall: number;
}

/**
 * Piece `k` of it, or null after the last. It is placed by its end (`back`): what a browser makes of the first frames,
 * whose beginnings it was not given, is its own affair, and some leave them out.
 */
export function pieceOf(reel: Reel, k: number): Piece | null {
  const count = reel.frames.length - 1;
  const first = k * SPAN;
  if (first >= count) return null;
  const end = Math.min(count, first + SPAN);
  const last = Math.min(count, end + TAIL);
  return {
    from: reel.frames[Math.max(0, first - LEAD)], to: reel.frames[last],
    at: first * reel.frame, long: Math.min(last - first, SPAN + 1) * reel.frame, back: (last - first) * reel.frame,
    rise: k ? reel.frame : 0, fall: end < count ? reel.frame : 0
  };
}
