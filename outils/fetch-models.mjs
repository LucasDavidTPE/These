#!/usr/bin/env node
/**
 * Télécharge les ressources lourdes du détourage (S3), qui ne sont pas versionnées :
 * - le modèle IS-Net « general use » au format ONNX (≈ 178 Mo, Apache-2.0) ;
 * - la bibliothèque ONNX Runtime (MIT) pour la plateforme courante.
 *
 * Sommes SHA-256 vérifiées. Utilisé par la CI avant le build, et une fois en local
 * (`npm run fetch-models`) avant `npm run tauri dev`. Aucune requête réseau à l'exécution
 * de l'appli : tout est embarqué dans l'installeur.
 *
 * ONNX Runtime vient du paquet NuGet officiel de Microsoft (`Microsoft.ML.OnnxRuntime`,
 * nuget.org), qui contient les mêmes bibliothèques natives que les archives des releases
 * GitHub : depuis novembre 2026, ces archives répondent 404 (toutes versions).
 * Version : au moins celle de l'API choisie pour la crate `ort` dans src-tauri/Cargo.toml
 * (`api-27` → ONNX Runtime ≥ 1.27), sinon `ort::init_from` refuse la DLL.
 *
 * Usage : node outils/fetch-models.mjs [--platform win|linux] [--cache <dossier>]
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";

const ORT_VERSION = "1.28.0";
const RESOURCES = resolve(dirname(fileURLToPath(import.meta.url)), "..", "src-tauri", "resources");

const MODEL = {
  url: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx",
  sha256: "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a",
  dest: "models/isnet-general-use.onnx",
};

// Un seul paquet (≈ 139 Mo) pour toutes les plateformes ; seule la bibliothèque utile en
// est extraite. Le SHA-512 de ce paquet correspond à celui du catalogue nuget.org.
const ORT_PACKAGE = {
  url: `https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/${ORT_VERSION}/microsoft.ml.onnxruntime.${ORT_VERSION}.nupkg`,
  sha256: "769d1d3ea8ab6cd69f737c9dd4d4462aa4ad0ccfa106eaf506efc40d7bead5db",
};

const ORT = {
  win: {
    inner: "runtimes/win-x64/native/onnxruntime.dll",
    dest: "onnxruntime/onnxruntime.dll",
  },
  linux: {
    inner: "runtimes/linux-x64/native/libonnxruntime.so",
    dest: "onnxruntime/libonnxruntime.so",
  },
};

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const platform = arg("--platform", process.platform === "win32" ? "win" : "linux");
const cache = resolve(arg("--cache", join(RESOURCES, "..", "..", ".cache", "figurine-downloads")));

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

async function download(url, expected) {
  mkdirSync(cache, { recursive: true });
  const file = join(cache, url.split("/").pop());
  if (existsSync(file) && sha256(file) === expected) return file;
  console.log(`Téléchargement de ${url}`);
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status} pour ${url}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  const got = sha256(file);
  if (got !== expected) {
    rmSync(file);
    throw new Error(`Somme SHA-256 inattendue pour ${url} : ${got}`);
  }
  return file;
}

function place(src, dest) {
  const target = join(RESOURCES, dest);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(src, target);
  console.log(`→ ${target}`);
}

/** Extrait un seul fichier d'une archive .zip (un .nupkg en est une). */
function extractFromZip(archive, inner, dest) {
  const files = unzipSync(readFileSync(archive), { filter: (f) => f.name === inner });
  const data = files[inner];
  if (!data) throw new Error(`${inner} absent de ${archive}`);
  const target = join(RESOURCES, dest);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
  console.log(`→ ${target}`);
}

const ort = ORT[platform];
if (!ort) throw new Error(`Plateforme inconnue : ${platform}`);

const model = await download(MODEL.url, MODEL.sha256);
place(model, MODEL.dest);

const ortPackage = await download(ORT_PACKAGE.url, ORT_PACKAGE.sha256);
extractFromZip(ortPackage, ort.inner, ort.dest);
