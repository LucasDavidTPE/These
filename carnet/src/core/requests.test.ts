import { describe, expect, it } from "vitest";
import { DEFAULT_PARAMETERS } from "./library";
import { deadline, followUp, nextRequestId, parseRequest, patchRequest, requestAlert } from "./requests";

const OLD =
  JSON.stringify(
    {
      id: "DEM-002",
      cles: "Dupont2010",
      references: "Dupont (2010)",
      interlocuteur: "Bibliothèque",
      document: "Rapport interne",
      pourquoi: "Chap. 1",
      delaiIndicatif: "2 sem.",
      delaiMaxSemaines: 3,
      moisUsage: 3,
      dateEnvoi: "",
      statut: "À envoyer",
      commentaire: "",
    },
    null,
    2,
  ) + "\n";
const p = DEFAULT_PARAMETERS; // plan from October 2026, follow-up after 21 days

describe("document requests", () => {
  it("reads, patches keeping other fields, numbers", () => {
    const d = parseRequest("DEM-002", OLD);
    expect(d).toMatchObject({ document: "Rapport interne", moisUsage: 3, delaiMaxSemaines: 3, statut: "À envoyer" });
    const o = JSON.parse(patchRequest("DEM-002", OLD, { statut: "Envoyée", dateEnvoi: "2026-11-02" }));
    expect(o).toMatchObject({ statut: "Envoyée", dateEnvoi: "2026-11-02", delaiIndicatif: "2 sem." });
    expect(nextRequestId(["DEM-002", "DEM-010"])).toBe("DEM-011");
  });

  it("computes deadline, follow-up and alert like the old app", () => {
    const d = parseRequest("DEM-002", OLD);
    // Month 3 of the plan = December 2026; 3 weeks before 1 December.
    expect(deadline(d, p)).toBe("2026-11-10");
    expect(requestAlert(d, p, "2026-11-01")).toBe("À envoyer avant la date limite");
    expect(requestAlert(d, p, "2026-11-10")).toBe("ENVOYER MAINTENANT");
    const sent = { ...d, statut: "Envoyée", dateEnvoi: "2026-11-02" };
    expect(followUp(sent, p)).toBe("2026-11-23");
    expect(requestAlert(sent, p, "2026-11-20")).toBe("En attente");
    expect(requestAlert(sent, p, "2026-11-23")).toBe("RELANCER");
    expect(requestAlert({ ...sent, statut: "Reçue" }, p, "2026-12-30")).toBe("");
    expect(deadline({ ...d, moisUsage: null }, p)).toBe("");
  });
});
