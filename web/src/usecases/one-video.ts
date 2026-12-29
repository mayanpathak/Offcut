// App (docs/app D-1015, D-1016, D-1041, §6.8b): one video, a recording of 90 seconds to 5 minutes that is not cut into shorts.

/** The longest recording that may stay one video (`offcut_types::ONE_VIDEO_MAX`; a test holds this at or below it). */
export const ONE_VIDEO_MAX_MS = 300_000;

/**
 * As read (P513, D-1016): the same on a phone whose Chrome is a 32-bit program, whatever its memory. One page has 4 GB of
 * addresses there, and mixing the sound of 5 minutes would need about 1 GB of them in one piece (TE-79a).
 */
export const ONE_VIDEO_MAX_NARROW_MS = 180_000;
