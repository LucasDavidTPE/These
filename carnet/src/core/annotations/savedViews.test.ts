import { describe, expect, it } from "vitest";
import { dropView, keepView, notesQuery, parseSavedViews, savedViewsJson, type NotesState } from "./savedViews";

const plain: NotesState = { text: "", colors: [], tags: [], untagged: false, axis: null, refs: [], withNote: false, by: "reference", view: "liste", matrixBy: "etiquette", excerpts: false };

describe("saved views of the notes", () => {
  it("writes only what differs from the plain page, as the query the page reads", () => {
    expect(notesQuery(plain)).toBe("");
    const q = notesQuery({
      ...plain,
      text: " module ",
      colors: ["vert", "rose"],
      tags: ["calage"],
      untagged: true,
      axis: 2,
      refs: ["BIB-001"],
      withNote: true,
      by: "etiquette",
      view: "tableau",
      matrixBy: "couleur",
      excerpts: true,
    });
    expect(q).toBe("q=module&couleur=vert&couleur=rose&etiquette=calage&etiquette=aucune&axe=2&ref=BIB-001&commentaire=1&par=etiquette&vue=tableau&colonnes=couleur&cases=extraits");
    expect(notesQuery({ ...plain, cited: "these" })).toBe("citees=these");
    // The columns and cells of the table only matter in the table.
    expect(notesQuery({ ...plain, matrixBy: "couleur", excerpts: true })).toBe("");
  });

  it("keeps, replaces, drops, and reads back; a damaged file gives no view", () => {
    let v = keepView([], " Chapitre 2 ", "etiquette=calage");
    v = keepView(v, "Limites", "couleur=rose");
    v = keepView(v, "Chapitre 2", "etiquette=calage&axe=2");
    expect(v).toEqual([
      { nom: "Chapitre 2", requete: "etiquette=calage&axe=2" },
      { nom: "Limites", requete: "couleur=rose" },
    ]);
    expect(keepView(v, "  ", "x")).toEqual(v);
    expect(parseSavedViews(savedViewsJson(v))).toEqual(v);
    expect(dropView(v, "Limites")).toEqual([v[0]]);
    expect(parseSavedViews("{")).toEqual([]);
    expect(parseSavedViews('{"vues":[{"nom":"a","requete":"x"},{"nom":"a","requete":"y"},{"nom":"","requete":"z"},3]}')).toEqual([{ nom: "a", requete: "x" }]);
  });
});
