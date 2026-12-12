import { describe, expect, it } from "vitest";
import { citationsOfFields, plainTitle, titleWords } from "./citations";
import { analyseDocument, readManuscript } from "./manuscriptFile";
import { BERNARD, MARTIN, NS, UNKNOWN, docx, field, p, t, zotero } from "./tests/citationFixtures";

describe("citations of a Word file", () => {
  it("Zotero citations cut into many runs, in the order of the document, each work once", () => {
    const bytes = docx(
      [
        p(t("Chapitre 1"), "Titre1"),
        p(`${t("Le modèle ")}${field(zotero([BERNARD]), "(Bernard & Moreau, 2017)", 23)}${t(" et ")}${field(zotero([MARTIN, BERNARD]), "(Martin, 2019; Bernard & Moreau, 2017)", 50, false)}`),
        p(field(zotero([UNKNOWN]), "(Nobody, 2005)", 7)),
      ].join(""),
    );
    const { stats, citations: c } = readManuscript(bytes, "These.docx", 0);
    expect(stats.citations).toBe(3);
    expect(c.tool).toBe("zotero");
    expect(c.fields).toBe(3);
    expect(c.unreadable).toBe(0);
    expect(c.works.map((w) => [w.titre, w.n])).toEqual([
      ["A unified model for the linear behaviour of a family of materials", 2],
      ["From small samples to full-scale structures: a review", 1],
      ["A study not in the library", 1],
    ]);
    expect(c.works[0]).toMatchObject({ auteurs: "Bernard, C.; Moreau, L.", annee: 2017, doi: "10.1234/JMS.2017.001", support: "Journal of Materials Studies", uri: BERNARD.uri, cle: "" });
    // The text of the document is unchanged by the fields' instructions.
    expect(analyseDocument(bytes, "These.docx", 0).mots).toBe(stats.mots);
  });

  it("citations in footnotes and endnotes are read too", () => {
    const foot = `<w:footnotes ${NS}><w:footnote w:id="1"><w:p>${field(zotero([MARTIN]), "Martin 2019")}</w:p></w:footnote></w:footnotes>`;
    const end = `<w:endnotes ${NS}><w:endnote w:id="1"><w:p>${field(zotero([UNKNOWN]), "Nobody")}</w:p></w:endnote></w:endnotes>`;
    const { citations } = readManuscript(docx(p(field(zotero([BERNARD]), "B")), { "word/footnotes.xml": foot, "word/endnotes.xml": end }), "x.docx", 0);
    expect(citations.works.map((w) => w.uri)).toEqual([BERNARD.uri, MARTIN.uri, UNKNOWN.uri]);
  });

  it("a field whose JSON is cut or wrong is counted, never thrown", () => {
    const c = citationsOfFields(['ADDIN ZOTERO_ITEM CSL_CITATION {"citationItems":[{"itemData":{"title":"Cut', "ADDIN ZOTERO_ITEM CSL_CITATION not json at all", 'ADDIN ZOTERO_ITEM CSL_CITATION {"citationItems":"no"}', zotero([BERNARD])]);
    expect(c.fields).toBe(4);
    expect(c.unreadable).toBe(3);
    expect(c.works).toHaveLength(1);
    const bad = docx(p(field('ADDIN ZOTERO_ITEM CSL_CITATION {"citationItems":[{"itemData":', "?")));
    expect(() => readManuscript(bad, "x.docx", 0)).not.toThrow();
    expect(readManuscript(bad, "x.docx", 0).citations.unreadable).toBe(1);
  });

  it("other fields (TOC, REF, PAGE) are left alone", () => {
    const c = citationsOfFields(["TOC \\o \"1-3\" \\h", "REF _Ref123 \\h", "PAGE", "HYPERLINK \"https://x\""]);
    expect(c).toMatchObject({ fields: 0, unreadable: 0, works: [], tool: "" });
  });

  it("an old Zotero field (no itemData): kept by its address, filled by a later citation of the same item", () => {
    const c = citationsOfFields([zotero([{ uri: BERNARD.uri }]), zotero([BERNARD])]);
    expect(c.works).toHaveLength(1);
    expect(c.works[0]).toMatchObject({ n: 2, titre: BERNARD.data.title, doi: "10.1234/JMS.2017.001" });
  });

  it("the same work from two libraries (other address) is one work, by DOI or title", () => {
    const other = { uri: "http://zotero.org/groups/9/items/ZZZ", data: { ...BERNARD.data, title: "A Unified Model for the Linear Behaviour of a Family of Materials" } };
    const noDoi = { uri: "http://zotero.org/groups/9/items/YYY", data: { ...MARTIN.data, title: "From small samples to full-scale structures: a review" } };
    const c = citationsOfFields([zotero([BERNARD, MARTIN]), zotero([other, noDoi])]);
    expect(c.works.map((w) => w.n)).toEqual([2, 2]);
  });

  it("a Better BibTeX citation key is kept; Zotero's numbers and Mendeley's ITEM-1 are not keys", () => {
    const c = citationsOfFields([zotero([{ uri: "u1", data: { title: "T one long enough", "citation-key": "bernard2017unified" } }]), zotero([{ uri: "u2", data: { title: "T two long enough" } }])]);
    expect(c.works.map((w) => w.cle)).toEqual(["bernard2017unified", ""]);
  });

  it("Mendeley citations (ADDIN CSL_CITATION), with spaces around the JSON", () => {
    const instr = `ADDIN CSL_CITATION { "citationItems" : [ { "id" : "ITEM-1", "itemData" : { "DOI" : "10.1/abc", "author" : [ { "family" : "Dubois", "given" : "M." } ], "id" : "ITEM-1", "issued" : { "date-parts" : [ [ "2021" ] ] }, "title" : "Restrained specimen tests at low temperature", "type" : "article-journal" }, "uris" : [ "http://www.mendeley.com/documents/?uuid=1234" ] } ], "mendeley" : { "formattedCitation" : "(Dubois 2021)" }, "properties" : { "noteIndex" : 0 }, "schema" : "x" } `;
    const c = citationsOfFields([instr, "ADDIN Mendeley Bibliography CSL_BIBLIOGRAPHY "]);
    expect(c.tool).toBe("mendeley");
    expect(c.bibliography).toBe(true);
    expect(c.works[0]).toMatchObject({ titre: "Restrained specimen tests at low temperature", annee: 2021, doi: "10.1/abc", auteurs: "Dubois, M.", cle: "" });
  });

  it("the Zotero bibliography: seen, and its uncited works counted (only their address is there)", () => {
    const bibl = `ADDIN ZOTERO_BIBL {"uncited":[["${BERNARD.uri}"],["http://zotero.org/users/1/items/UNCITED"]],"omitted":[],"custom":[]} CSL_BIBLIOGRAPHY`;
    const c = citationsOfFields([zotero([BERNARD]), bibl]);
    expect(c).toMatchObject({ bibliography: true, uncited: 1, fields: 1 });
    expect(citationsOfFields(["ADDIN ZOTERO_BIBL {broken CSL_BIBLIOGRAPHY"]).bibliography).toBe(true);
  });

  it("EndNote citations with their record in the field; EN.CITE.DATA counted as unreadable", () => {
    const xml =
      '<EndNote><Cite><Author>Garcia</Author><Year>2018</Year><RecNum>12</RecNum><record><contributors><authors><author><style face="normal">Garcia, E.</style></author></authors></contributors><titles><title><style face="normal">Design methods in practice: a survey</style></title><secondary-title>International Journal of Engineering Practice</secondary-title></titles><dates><year>2018</year></dates><electronic-resource-num>10.5555/ijep.2018</electronic-resource-num></record></Cite></EndNote>';
    const c = citationsOfFields([`ADDIN EN.CITE ${xml}`, "ADDIN EN.CITE.DATA "]);
    expect(c.tool).toBe("endnote");
    expect(c.unreadable).toBe(1);
    expect(c.works[0]).toMatchObject({ titre: "Design methods in practice: a survey", auteurs: "Garcia, E.", annee: 2018, doi: "10.5555/ijep.2018", uri: "endnote:12", support: "International Journal of Engineering Practice" });
  });

  it("a DOI given only as a doi.org link is read as a DOI", () => {
    const c = citationsOfFields([zotero([{ uri: "u", data: { title: "Some title long enough", URL: "https://doi.org/10.1/Q" } }])]);
    expect(c.works[0]!.doi).toBe("10.1/Q");
  });

  it("titles: rich text removed, compared on letters and digits", () => {
    expect(plainTitle("The <i>in situ</i> <sub>2</sub> test")).toBe("The in situ 2 test");
    expect(titleWords("Étude : l'œuvre — Partie 2 !")).toBe("etude l oeuvre partie 2");
  });
});

describe("citations of a manuscript in several Word files", () => {
  it("the fields of each part, joined in the order of the plan", async () => {
    const { fieldsOfDocx } = await import("./citations");
    const a = docx(p(field(zotero([BERNARD]), "B")));
    const b = docx(p(field(zotero([MARTIN, BERNARD]), "M")));
    const c = citationsOfFields([...fieldsOfDocx(a), ...fieldsOfDocx(b)]);
    expect(c.works.map((w) => [w.uri, w.n])).toEqual([
      [BERNARD.uri, 2],
      [MARTIN.uri, 1],
    ]);
  });
});
