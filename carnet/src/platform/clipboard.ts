/** Text to the clipboard, with a formatted version (italics…) for Word when the browser allows it. */
export async function copyRich(text: string, html?: string): Promise<boolean> {
  try {
    if (html && "ClipboardItem" in globalThis && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
    } else await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
}
