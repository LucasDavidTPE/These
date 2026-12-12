/**
 * Passages that the check of 0.84 did not find (« 9 passages introuvables dans le texte du PDF » on
 * an old technical report): one fixture per cause, as pdf.js gives the text of a page, and the
 * places that must NOT be taken (a similar sentence, a paraphrase, another text).
 */
import { describe, expect, it } from "vitest";
import { anchorSummary, checkAnchors, readingLetters, findQuote, matchKey, pageLetters, reasonText, wordsOf, type PageText } from "./anchors";
import { align, approximate, docText, fold, lcs, quotePieces } from "./match";
import type { Annotation, AnnotationDoc, Box } from "./model";

const view = [0, 0, 600, 800];
/** A piece of text at (x, y), its letters all as wide (6 units each). */
const item = (str: string, x: number, y: number, size = 10) => ({ str, transform: [size, 0, 0, size, x, y], width: str.length * 0.6 * size, height: size });
/** Lines of text from the top of the page, 14 units apart. */
const lines = (...ls: string[]): PageText => ({ items: ls.map((s, i) => item(s, 60, 720 - 14 * i)) });
const note = (id: string, page: number, quote: string, boxes: Box[] = []): Annotation => ({ id, kind: "surlignage", page, color: "jaune", quote, note: "", tags: [], boxes, created: "t", modified: "t" });
const docOf = (...annotations: Annotation[]): AnnotationDoc => ({ reference: "BIB-030", pdf: null, annotations });
const pdfOf = (...pages: PageText[]) => ({ numPages: pages.length, getPage: async (n: number) => ({ view, getTextContent: async () => pages[n - 1]! }) });
const filler = (n: number): PageText =>
  lines(
    `Page ${n}. The section deals with matters that have nothing in common with the passages sought here.`,
    "Readers will find tables of loads, of aircraft types and of the traffic counted on each runway.",
    "These counts were made by hand over several seasons by the staff of the airfield authority.",
  );
const run = async (pages: PageText[], ...notes: Annotation[]) => checkAnchors(pdfOf(...pages), docOf(...notes));
const placed = (out: Awaited<ReturnType<typeof run>>, id: string) => out.moved.find((m) => m.id === id)?.to;
const reason = (out: Awaited<ReturnType<typeof run>>, id: string) => out.unfound.find((u) => u.id === id)?.reason;

const report = lines(
  "The stiffness of the asphalt layer decreases strongly when the temperature rises above thirty",
  "degrees, and the rutting of the surface follows the same trend under the heaviest aircraft.",
  "Only two specimens were tested for each material in this campaign, which limits the analysis.",
  "The deflection basins were measured with a heavy weight deflectometer on the main runway.",
);

describe("the comparison", () => {
  it("opens more ligatures and exponents; folds the letters an OCR mixes up", () => {
    expect(matchKey("ﬅudy manœuvre Æther straße x²")).toBe("studymanoeuvreaetherstrassex2");
    expect(fold("l1i0o")).toBe("llloo");
    expect(lcs("abcde", "axbxcxdxe")).toBe(5);
    // The whole of « abc » aligned inside a longer text, its ends free.
    expect(align("modulus", "themodulusofthe")).toEqual([3, 9]);
    expect(quotePieces("The model combines two springs … and one dashpot", matchKey)).toEqual(["themodelcomblnestwosprlngs", "andonedashpot"]);
    expect(quotePieces("it [the binder] ages [...] near the surface", matchKey)).toEqual(["ages", "nearthesurface"]);
  });

  it("gives back the words of the PDF as written, a word cut at a line end joined again", () => {
    const p = pageLetters(lines("The complex Pois-", "son's ratio is not constant."), view);
    const q = matchKey("complex Poisson's ratio is not");
    const from = p.text.indexOf(q);
    expect(wordsOf(p, from, from + q.length - 1)).toBe("complex Poisson's ratio is not");
  });
});

describe("passages the exact search missed, now found", () => {
  it("an AI changed a word near the start or the end", async () => {
    const out = await run(
      [report],
      note("start", 1, "The rigidity of the asphalt layer decreases strongly when the temperature rises above thirty degrees"),
      note("end", 1, "Only two specimens were tested for each material in this campaign, which restricts the analysis"),
    );
    expect(placed(out, "start")?.page).toBe(1);
    expect(placed(out, "end")?.boxes[0]![1]).toBeCloseTo((800 - 720 + 28 - 8.5) / 800, 2);
    expect(out.unfound).toEqual([]);
  });

  it("an old report read by OCR: l for 1, rn for m, 0 for o, words cut", async () => {
    const ocr = lines("The rnodulus of the 1ayer was rneasu red on c0res taken after two winters, at ten degrees.", "Next paragraph of the report on another subject entirely.");
    const out = await run([ocr], note("a", 1, "The modulus of the layer was measured on cores taken after two winters, at ten degrees."));
    expect(placed(out, "a")).toMatchObject({ page: 1 });
    expect(placed(out, "a")!.boxes).toHaveLength(1);
  });

  it("a footnote number or a figure label in the middle of the passage", async () => {
    const page: PageText = {
      items: [
        item("The binder near the surface no longer behaves as the binder of the core", 60, 720),
        item("12", 492, 725, 6),
        item(" of the layer, as the cores taken after ten years of service have shown.", 60, 706),
        item("Figure 3. Master curves", 200, 600),
        item("A second paragraph, about the traffic, follows on this page.", 60, 586),
      ],
    };
    const quote = "The binder near the surface no longer behaves as the binder of the core of the layer";
    const out = await run([page], note("a", 1, quote));
    expect(placed(out, "a")?.boxes).toHaveLength(2);
    // A figure label in the order of the text: still found.
    const label: PageText = { items: [item("The modulus measured on the specimens is lower than", 60, 720), item("Figure 3. Master curves", 200, 500), item("the modulus back-calculated on the runway.", 60, 706)] };
    const out2 = await run([label], note("b", 1, "The modulus measured on the specimens is lower than the modulus back-calculated on the runway"));
    expect(placed(out2, "b")?.page).toBe(1);
  });

  it("a two-column page whose lines come interleaved: read column by column", async () => {
    const left = ["Fatigue lives measured on specimens are much", "shorter than those seen on the runways, and a", "shift factor of ten to several hundred is used", "in design by most of the airport authorities."];
    const right = ["The cooling rate used in the laboratory is ten", "degrees per hour, much faster than in the field", "where the layer cools from its surface during", "the night, with a gradient that keeps changing."];
    const page: PageText = { items: left.flatMap((l, i) => [item(l, 40, 720 - 14 * i), item(right[i]!, 320, 720 - 14 * i)]) };
    const p = pageLetters(page, view);
    const quote = "Fatigue lives measured on specimens are much shorter than those seen on the runways, and a shift factor of ten to several hundred is used";
    // In the order of the PDF, the right column's lines are in between: no place short enough.
    expect(findQuote(p, quote)).toEqual([]);
    expect(readingLetters(page, view)!.text.startsWith(matchKey(left.join(" ")))).toBe(true);
    const out = await run([page], note("a", 1, quote));
    const to = placed(out, "a")!;
    expect(to.boxes).toHaveLength(3);
    expect(to.boxes.every(([x, , w]) => x + w <= 316 / 600 + 0.001)).toBe(true);
  });

  it("a quote over two pages: on the page holding most of it, and said so", async () => {
    const p3 = lines("Some text before the passage on this page of the report.", "The measured rut depth after one thousand passes of the main gear was twelve millimetres,");
    const p4 = lines("well above the value expected.", "The rest of the page is about something else.");
    const out = await run([filler(1), filler(2), p3, p4], note("a", 4, "The measured rut depth after one thousand passes of the main gear was twelve millimetres, well above the value expected."));
    expect(out.moved[0]).toMatchObject({ id: "a", to: { page: 3 }, spans: [3, 4] });
    expect(anchorSummary(out)).toContain("un passage sur deux pages, surligné sur celle qui en a le plus");
  });

  it("pages given as printed numbers: found anywhere, the gap learnt from the passages that agree", async () => {
    const twice = "The same sentence about the bearing capacity is written twice in this report.";
    const pages = [lines("Abstract.", twice), filler(2), lines("Gear loads were taken from the manufacturers documents of each aircraft."), lines("Discussion.", twice), lines("The joints between slabs were sealed again in the spring of that year.")];
    // The AI gives the printed numbers: two more than those of the PDF.
    const out = await run(pages, note("a", 5, "Gear loads were taken from the manufacturers documents of each aircraft"), note("b", 7, "The joints between slabs were sealed again in the spring of that year"), note("c", 6, twice));
    expect([placed(out, "a")?.page, placed(out, "b")?.page, placed(out, "c")?.page]).toEqual([3, 5, 4]);
  });

  it("a quote cut by « … » or « [...] »: its pieces in order", async () => {
    const out = await run(
      [report],
      note("a", 1, "The stiffness of the asphalt layer decreases … and the rutting of the surface follows the same trend"),
      note("b", 1, "Only two specimens were tested [...] which limits the analysis"),
      note("c", 1, "which limits the analysis … The stiffness of the asphalt layer"),
    );
    expect(placed(out, "a")?.boxes).toHaveLength(2);
    expect(placed(out, "b")?.boxes).toHaveLength(1);
    // Its pieces in the wrong order: not the passage.
    expect(placed(out, "c")).toBeUndefined();
  });

  it("ligatures and letters written as two", async () => {
    const page = lines("The eﬀect of the manœuvre of the aircraft on the ﬅructure is small.");
    const out = await run([page], note("a", 1, "The effect of the manoeuvre of the aircraft on the structure"));
    expect(placed(out, "a")?.page).toBe(1);
  });

  it("a short quote: placed when once on its page, never guessed", async () => {
    const page = lines("The mean gap is 3.8 percent on the norm.", "The gap on the phase angle is 0.7 degree, or 0.7 at most.");
    const out = await run([page], note("a", 1, "is 3.8"), note("b", 1, "gap"), note("c", 1, "gap", [[0.5, 0.5, 0.1, 0.01]]));
    expect(placed(out, "a")?.page).toBe(1);
    expect(reason(out, "b")).toEqual({ kind: "courte" });
    // Placed by hand: left where it is.
    expect(out.moved.map((m) => m.id)).toEqual(["a"]);
  });
});

describe("places that must not be taken", () => {
  it("a passage not in the article stays unfound, without a guess", async () => {
    const out = await run([report, filler(2)], note("a", 1, "Clay soils swell when they take water and shrink again during the dry season."));
    expect(reason(out, "a")).toEqual({ kind: "absente" });
  });

  it("a similar sentence elsewhere is not taken when the right one is in the PDF", async () => {
    const pages = [report, filler(2), lines("Only three specimens were tested for each mixture in that campaign, which limits the study.")];
    const out = await run(pages, note("a", 3, "Only two specimens were tested for each material in this campaign, which limits the analysis."));
    expect(placed(out, "a")?.page).toBe(1);
  });

  it("a paraphrase is a guess (« mots proches »), not a place", async () => {
    const out = await run([filler(1), report], note("a", 1, "The modulus of the asphalt layer drops a lot as soon as the temperature goes over thirty degrees"));
    const r = reason(out, "a");
    expect(r).toMatchObject({ kind: "proche", page: 2 });
    if (r?.kind !== "proche") throw new Error();
    expect(r.score).toBeGreaterThanOrEqual(0.6);
    expect(r.score).toBeLessThan(0.85);
    expect(r.words).toContain("The stiffness of the asphalt layer decreases strongly");
    expect(reasonText(r)).toMatch(/^mots proches trouvés p\. 2 \(\d\d %\)$/);
    expect(out.moved).toEqual([]);
  });

  it("the same common words in another order are not the passage", async () => {
    const page = lines("In most studies the modulus of the layer and the modulus of the specimen agree within the scatter.");
    const out = await run([page], note("a", 1, "The modulus of the specimen agrees with the modulus of the layer in most studies"));
    expect(out.moved).toEqual([]);
    expect(reason(out, "a")?.kind).not.toBeUndefined();
  });
});

describe("why a passage is not found", () => {
  it("says it for each: beyond the end, a page without text, too short, not there", async () => {
    const scan: PageText = { items: [] };
    const out = await run([report, scan], note("beyond", 9, "A sentence of a page that does not exist in this PDF"), note("scan", 2, "Words on a scanned page that has no text at all"), note("short", 1, "trend x"), note("none", 1, "A sentence that is nowhere in this report at all"));
    expect(out.unfound.map((u) => [u.id, reasonText(u.reason)])).toEqual([
      ["beyond", "page au-delà de la fin du PDF (il a 2 pages)"],
      ["scan", "page sans texte (scan)"],
      ["short", "citation trop courte pour être vérifiée"],
      ["none", "absent du PDF"],
    ]);
    expect(out.missing).toEqual(["beyond", "scan", "short", "none"]);
    expect(out.scanned).toEqual([2]);
  });

  it("stops when asked, keeping nothing", async () => {
    const out = await checkAnchors(pdfOf(report), docOf(note("a", 1, "The deflection basins were measured")), undefined, { stopped: () => true });
    expect(out.stopped).toBe(true);
  });
});

describe("a 300-page PDF", () => {
  // Words drawn from a small vocabulary (as technical prose repeats itself), the same each run.
  const WORDS =
    "the of and a in to is was for on with by as at layer modulus asphalt runway aircraft load temperature test specimen surface binder stiffness fatigue crack rut depth gear wheel pass pavement slab joint base course subgrade moisture density field laboratory measured computed design value mean deviation strain stress".split(
      " ",
    );
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32);
  const sentence = (n: number) => Array.from({ length: n }, () => WORDS[Math.floor(rnd() * WORDS.length)]!).join(" ");
  const pages: PageText[] = Array.from({ length: 300 }, () => ({ items: Array.from({ length: 48 }, (_, i) => item(sentence(14), 40, 760 - 15 * i)) }));

  it("checks 285 notes, some on the wrong page, changed or absent, in a few seconds", async () => {
    const notes: Annotation[] = [];
    for (let i = 0; i < 285; i++) {
      const page = 1 + ((i * 37) % 300);
      const line = pages[page - 1]!.items[(i * 7) % 47]!.str! + " " + pages[page - 1]!.items[((i * 7) % 47) + 1]!.str!;
      // Most on the right page and well placed; some on another page; some changed; some absent.
      const quote = i % 19 === 0 ? `zebra quartz ${i} jumps over violet foxes near the old mill again` : i % 13 === 0 ? line.replace(/the /, "thy ") : line;
      notes.push(note(`n${i}`, i % 11 === 0 ? ((page + 40) % 300) + 1 : page, quote));
    }
    const t0 = performance.now();
    const out = await run(pages, ...notes);
    const ms = performance.now() - t0;
    console.log(`300 pages, 285 notes: ${Math.round(ms)} ms, ${out.moved.length} placed, ${out.unfound.length} not found`);
    expect(out.unfound.every((u) => notes.find((n) => n.id === u.id)!.quote.startsWith("zebra"))).toBe(true);
    expect(out.unfound.length).toBe(15);
    expect(ms).toBeLessThan(15000);
  });

  it("finds a candidate place without comparing the quote to the whole text", () => {
    const d = docText(pages.map((p, i) => ({ page: i + 1, letters: pageLetters(p, view) })));
    const q = fold(matchKey(pages[150]!.items[3]!.str! + " " + pages[150]!.items[4]!.str!)).replace(/the/, "thy");
    const t0 = performance.now();
    for (let k = 0; k < 50; k++) approximate(d, q);
    const per = (performance.now() - t0) / 50;
    console.log(`approximate search in 300 pages: ${per.toFixed(2)} ms per quote`);
    expect(per).toBeLessThan(50);
  });
});
