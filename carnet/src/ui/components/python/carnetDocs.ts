/** The documentation of carnet.py, read from the file itself (bundled with the Python page). */
import carnetPy from "../../../../python/carnet.py?raw";
import lanceurPy from "../../../../python/carnet_lanceur.py?raw";
import { parseCarnetDocs } from "../../../core/pythonDocs";

export const CARNET_DOCS = parseCarnetDocs(carnetPy, lanceurPy);
export const CARNET_NAMES: ReadonlySet<string> = new Set(CARNET_DOCS.functions.map((f) => f.name));
export const carnetDoc = (name: string) => CARNET_DOCS.functions.find((f) => f.name === name) ?? null;
