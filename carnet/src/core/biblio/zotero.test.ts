import { describe, expect, it } from "vitest";
import { doublons } from "./doublons";
import { versBibtex, versRis } from "./exports";
import { readExportable, type ExportableReference } from "./model";
import { fromLatex, parseBibliography, parseBibtex, parseCslJson, parseRis, personName, planImport, newReferenceFiles, type ImportedReference } from "./zotero";
import { parseReference } from "../library";

// As Zotero exports them (BibTeX, RIS, CSL JSON), for the same article.
const ZOTERO_BIB = String.raw`
@comment{exported by Zotero}
@string{rmpd = "Road Materials and Pavement Design"}
@article{olard_general_2003,
	title = {General “{2S2P1D}” model and relation between the linear viscoelastic behaviours of bituminous binders and mixes},
	volume = {4},
	issn = {1468-0629},
	url = {https://www.tandfonline.com/doi/abs/10.1080/14680629.2003.9689946},
	doi = {10.1080/14680629.2003.9689946},
	number = {2},
	journal = rmpd,
	author = {Olard, Fran{\c c}ois and Di~Benedetto, Herv{\'e}},
	month = jan,
	year = {2003},
	pages = {185--224},
}

@phdthesis{pham_these_2015,
	title = "Étude du {comportement} \`a basse temp{\'{e}}rature",
	school = {Université de Lyon},
	author = {Nguyen Hoang Pham},
	year = 2015,
}
`;

const ZOTERO_RIS = [
  "TY  - JOUR",
  "TI  - General “2S2P1D” model and relation between the linear viscoelastic behaviours of bituminous binders and mixes",
  "AU  - Olard, François",
  "AU  - Di Benedetto, Hervé",
  "T2  - Road Materials and Pavement Design",
  "DA  - 2003/01/01/",
  "PY  - 2003",
  "DO  - 10.1080/14680629.2003.9689946",
  "VL  - 4",
  "IS  - 2",
  "SP  - 185",
  "EP  - 224",
  "SN  - 1468-0629",
  "UR  - https://www.tandfonline.com/doi/abs/10.1080/14680629.2003.9689946",
  "ER  - ",
  "",
].join("\r\n");

const ZOTERO_CSL = JSON.stringify([
  {
    id: "http://zotero.org/users/123/items/ABCD1234",
    type: "article-journal",
    title: "General “2S2P1D” model and relation between the linear viscoelastic behaviours of bituminous binders and mixes",
    "container-title": "Road Materials and Pavement Design",
    page: "185-224",
    volume: "4",
    issue: "2",
    DOI: "10.1080/14680629.2003.9689946",
    author: [
      { family: "Olard", given: "François" },
      { family: "Di Benedetto", given: "Hervé" },
    ],
    issued: { "date-parts": [["2003", 1, 1]] },
  },
]);

describe("reading Zotero exports", () => {
  const expected = {
    titre: "General “2S2P1D” model and relation between the linear viscoelastic behaviours of bituminous binders and mixes",
    auteurs: "Olard, F.; Di Benedetto, H.",
    annee: 2003,
    typeRis: "JOUR",
    support: "Road Materials and Pavement Design",
    volume: "4",
    numero: "2",
    pages: "185-224",
    doi: "10.1080/14680629.2003.9689946",
  };

  it("BibTeX: LaTeX accents, @string, month names, theses", () => {
    const [a, b] = parseBibtex(ZOTERO_BIB);
    expect(a).toMatchObject({ ...expected, cle: "olard_general_2003", url: "https://www.tandfonline.com/doi/abs/10.1080/14680629.2003.9689946" });
    expect(b).toMatchObject({ cle: "pham_these_2015", titre: "Étude du comportement à basse température", auteurs: "Pham, N. H.", annee: 2015, typeRis: "THES", editeur: "Université de Lyon" });
  });

  it("RIS and CSL JSON give the same reference", () => {
    expect(parseRis(ZOTERO_RIS)).toEqual([expect.objectContaining({ ...expected, cle: "" })]);
    expect(parseCslJson(ZOTERO_CSL)).toEqual([expect.objectContaining({ ...expected, cle: "" })]);
  });

  it("recognizes the format by content", () => {
    expect(parseBibliography("export.txt", ZOTERO_RIS)).toHaveLength(1);
    expect(parseBibliography("x", `\uFEFF${ZOTERO_CSL}`)).toHaveLength(1);
    expect(parseBibliography("Ma bibliothèque.bib", ZOTERO_BIB)).toHaveLength(2);
    expect(() => parseBibliography("notes.txt", "rien")).toThrow("Format non reconnu");
  });

  it("names and LaTeX", () => {
    expect(personName("Jean-Pierre Martin")).toBe("Martin, J.-P.");
    expect(personName("Hervé Di Benedetto")).toBe("Di Benedetto, H.");
    expect(personName("van Rensburg, Y.")).toBe("van Rensburg, Y.");
    expect(personName("LCPC")).toBe("LCPC");
    expect(fromLatex(String.raw`Mod\`{e}le \{TSRST\} \`a 10\textasciitilde{}°C`)).toBe("Modèle {TSRST} à 10~°C");
    expect(fromLatex(String.raw`{\"O}zt{\"u}rk, M{\o}ller \& S{\o}rensen -- 50\% \c{C}a\u{g}lar`)).toBe("Öztürk, Møller & Sørensen – 50% Çağlar");
  });
});

describe("Carnet → Zotero → Carnet", () => {
  // Fields the old app's exports write and the import reads back.
  const sample: ExportableReference[] = [
    readExportable(
      JSON.stringify({
        cle: "debeer2012toward",
        titre: "Toward using tire-road contact stresses in pavement design & analysis_2",
        auteurs: "De Beer, M.; Maina, J. W.; van Rensburg, Y.",
        annee: 2012,
        typeRis: "JOUR",
        support: "Tire Science and Technology",
        volume: "40",
        numero: "4",
        pages: "246-271",
        doi: "10.2346/tire.12.400403",
      }),
    ),
    readExportable(JSON.stringify({ cle: "pham2015", titre: "Étude à basse température {TSRST} 100%", auteurs: "Pham, N. H.", annee: 2015, typeRis: "THES", editeur: "Université de Lyon" })),
    readExportable(
      JSON.stringify({ cle: "nf2019", titre: "Mélanges bitumineux — Méthodes d'essai", auteurs: "AFNOR", annee: 2019, typeRis: "STAND", support: "NF EN 12697-26", url: "https://example.org/a_b" }),
    ),
  ];
  const keep = (r: Omit<ImportedReference, "editeur" | "url">) => ({
    cle: r.cle,
    titre: r.titre,
    auteurs: r.auteurs,
    annee: r.annee,
    typeRis: r.typeRis,
    support: r.support,
    volume: r.volume,
    numero: r.numero,
    pages: r.pages,
    doi: r.doi,
  });

  it("RIS (the old macro's export) round-trips", () => {
    expect(parseRis(versRis(sample, { axes: [] })).map(keep)).toEqual(sample.map(keep));
  });

  it("BibTeX (the old app's export) round-trips", () => {
    // The old BibTeX export writes a standard as @misc: it comes back as a generic reference.
    expect(parseBibtex(versBibtex(sample)).map(keep)).toEqual(sample.map((r) => keep({ ...r, typeRis: r.typeRis === "STAND" ? "GEN" : r.typeRis })));
  });
});

describe("what is already in the library", () => {
  const library = [
    { id: "BIB-001", doi: "https://doi.org/10.1080/14680629.2003.9689946", titre: "x", auteurs: "Olard, F." },
    { id: "BIB-002", doi: "", titre: "Étude du comportement à basse température", auteurs: "Pham, N. H." },
  ];

  it("same DOI, or same title and first author (the old duplicate check's rules)", () => {
    const incoming = [...parseBibtex(ZOTERO_BIB), { ...parseBibtex(ZOTERO_BIB)[1]!, titre: "Étude du comportement à basse température", auteurs: "Autre, A." }];
    const plan = planImport(incoming, library);
    expect(plan.already.map((a) => [a.id, a.reason])).toEqual([
      ["BIB-001", "DOI"],
      ["BIB-002", "titre"],
    ]);
    expect(plan.add.map((r) => r.auteurs)).toEqual(["Autre, A."]);
  });

  it("twice in the file: added once", () => {
    const ris = parseRis(ZOTERO_RIS);
    expect(planImport([...ris, ...ris], []).add).toHaveLength(1);
  });

  it("an imported library has no duplicate for the old check", () => {
    const refs = parseBibtex(ZOTERO_BIB).map((r, i) => ({ id: `BIB-${i}`, valeur: readExportable(JSON.stringify(r)) }));
    expect(doublons(refs)).toEqual([]);
  });
});

describe("adding the new references", () => {
  it("old app's files: next numbers, file keys kept unless taken, marked as in Zotero", () => {
    const [olard, pham] = parseBibtex(ZOTERO_BIB);
    const files = newReferenceFiles([olard!, { ...pham!, cle: "Dupont2020" }], [{ id: "BIB-007", cle: "dupont2020" }], "Important");
    expect(files.map((f) => f.path)).toEqual(["bibliotheque/references/BIB-008.json", "bibliotheque/references/BIB-009.json"]);
    const a = JSON.parse(files[0]!.content) as Record<string, unknown>;
    expect(a).toMatchObject({ id: "BIB-008", cle: "olard_general_2003", typeRis: "JOUR", volume: "4", statut: "À lire", priorite: "Important", dansZotero: true });
    expect(a).not.toHaveProperty("editeur");
    const b = parseReference("BIB-009", files[1]!.content);
    expect([b.cle, b.titre, b.annee]).toEqual(["Pham2015", "Étude du comportement à basse température", 2015]);
  });
});
