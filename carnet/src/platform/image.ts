/**
 * Photos of annotated pages: reduced on the device before being saved (1600 px on the long
 * side, JPEG quality 0.8: about 200–400 kB, still readable), so the repository stays light.
 */
const MAX_SIDE = 1600;
const QUALITY = 0.8;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => reject(r.error ?? new Error("Lecture impossible"));
    r.readAsDataURL(blob);
  });
}

export async function photoToJpegBase64(file: File): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`« ${file.name} » ne peut pas être lue par ce navigateur (format HEIC ?). Prends la photo depuis le Carnet sur le téléphone.`);
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Dessin impossible dans ce navigateur.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
  if (!blob) throw new Error("Compression de la photo impossible.");
  return blobToBase64(blob);
}

export function dataUrl(path: string, base64: string): string {
  const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  return `data:${mime};base64,${base64}`;
}

/** An SVG drawn into a PNG (for « garder en image »), through a canvas. */
export async function svgToPng(svg: string, width: number, height: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise<void>((ok, ko) => {
      img.onload = () => ok();
      img.onerror = () => ko(new Error("Image illisible"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob>((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error("Image non créée"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The app's own fonts as data URLs, for an SVG drawn outside the page (an image does not load fonts). */
export async function embeddedFontCss(): Promise<string> {
  const faces: [string, string, string][] = [
    ["Fraunces", "100 900", "./fonts/fraunces-latin-wght-normal.woff2"],
    ["Manrope", "200 800", "./fonts/manrope-latin-wght-normal.woff2"],
  ];
  const parts = await Promise.all(
    faces.map(async ([family, weight, url]) => {
      try {
        const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
        let bin = "";
        for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        return `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/woff2;base64,${btoa(bin)}) format("woff2");}`;
      } catch {
        return "";
      }
    }),
  );
  return parts.join("");
}

/** Saves a blob as a file. */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
