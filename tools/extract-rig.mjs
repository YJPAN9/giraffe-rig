// Liest die joint(...)-Aufrufe aus source/giraffe_rig.bd und schreibt sie als JSON
// fuer die Website (models/giraffe_rig.json). So bleibt die .bd-Datei die einzige
// Quelle fuer Gelenke, Achsen und Grenzwinkel.
import { readFileSync, writeFileSync } from "node:fs";

const [src, out] = process.argv.slice(2);
const text = readFileSync(src, "utf8");

const num = "(-?[\\d.]+)";
const vec = `\\(\\s*${num}\\s*,\\s*${num}\\s*,\\s*${num}\\s*\\)`;
const re = new RegExp(
  `joint\\("(\\w+)",\\s*parent="(\\w+)",\\s*child="(\\w+)",\\s*type="(\\w+)",\\s*` +
  `anchor=${vec},\\s*axis=${vec},\\s*range=\\(\\s*${num}\\s*,\\s*${num}\\s*\\)`,
  "g"
);

const joints = [...text.matchAll(re)].map((m) => ({
  name: m[1],
  parent: m[2],
  child: m[3],
  type: m[4],
  anchor: [+m[5], +m[6], +m[7]], // Z-up wie in Sculta/BoneDry
  axis: [+m[8], +m[9], +m[10]],
  range: [+m[11], +m[12]],
}));

const root = text.match(/rig_from_parts\(root="(\w+)"/)?.[1] ?? "body";
const clips = [...text.matchAll(/animate\(name="(\w+)"/g)].map((m) => m[1]);

if (joints.length === 0) throw new Error("Keine joint(...)-Aufrufe gefunden");
writeFileSync(out, JSON.stringify({ up: "z", root, joints, clips }, null, 2) + "\n");
console.log(`rig: ${joints.length} Gelenke, Clips: ${clips.join(", ")} -> ${out}`);
