// App (docs/app §6.6, D-999): Android's share sheet for one finished file. Only from a tap: between the tap and
// `navigator.share` nothing may be waited for, or Chrome refuses. The file is handed to the app the person chooses, by
// Android itself; Offcut sends it nowhere.

/** Chrome's limit for one share. */
export const SHARE_MAX_BYTES = 50 * 1024 * 1024;

/** Whether this browser takes the file, by its kind and its size. */
export function canShareFile(file: File): boolean {
  return file.size <= SHARE_MAX_BYTES && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
}

/** `cancelled`: the person closed Android's sheet, which is no failure. */
export async function shareFile(file: File): Promise<"shared" | "cancelled" | "failed"> {
  try {
    await navigator.share({ files: [file] });
    return "shared";
  } catch (error) {
    return error instanceof DOMException && error.name === "AbortError" ? "cancelled" : "failed";
  }
}
