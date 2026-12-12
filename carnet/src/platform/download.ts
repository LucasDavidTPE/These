/** Hands a generated file to the user (an .ics opens in Outlook on the PC, in Calendar on iOS). */
export function downloadText(filename: string, mime: string, text: string): void {
  const iOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (iOS) {
    // Safari (and the installed app) open a data URL of a calendar with « Ajouter ».
    window.location.href = `data:${mime};charset=utf-8,${encodeURIComponent(text)}`;
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Hands binary bytes to the user as a file (a .docx, a .zip). */
export function downloadBytes(filename: string, mime: string, bytes: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([bytes as unknown as ArrayBuffer], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Hands a file made of pieces (a large .zip) to the user, without joining the pieces first. */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
