// Encrypts private/config.json + the photo into docs/secret.json.
// Usage:  TRIP_PASSWORD='the-password' node tools/build.mjs
// The answer and the photo never go into docs/ in plain form.
import { readFile, writeFile } from "node:fs/promises";
import { webcrypto as crypto } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const password = process.env.TRIP_PASSWORD;
if (!password) {
  console.error("Set TRIP_PASSWORD, e.g.  TRIP_PASSWORD='secret' node tools/build.mjs");
  process.exit(1);
}

const config = JSON.parse(await readFile(path.join(root, "private/config.json"), "utf8"));
for (const k of ["placeName", "lat", "lng", "startDate", "endDate", "photo"]) {
  if (config[k] === undefined) throw new Error(`config.json is missing "${k}"`);
}
const iso = /^2027-\d\d-\d\d$/;
if (!iso.test(config.startDate) || !iso.test(config.endDate)) throw new Error("Dates must be YYYY-MM-DD in 2027");
if (config.endDate < config.startDate) throw new Error("endDate is before startDate");

const photoPath = path.join(root, "private", config.photo);
const photo = await readFile(photoPath);
const ext = path.extname(photoPath).toLowerCase();
const mime = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" }[ext];
if (!mime) throw new Error(`Unsupported photo type ${ext}`);

const payload = JSON.stringify({ ...config, photoData: `data:${mime};base64,${photo.toString("base64")}` });

const ITER = 600000;
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const baseKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
const key = await crypto.subtle.deriveKey(
  { name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" },
  baseKey, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(payload)));

const b64 = (u8) => Buffer.from(u8).toString("base64");
await writeFile(path.join(root, "docs/secret.json"),
  JSON.stringify({ v: 1, iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(ct) }));
console.log(`OK: docs/secret.json written (${(ct.length / 1024).toFixed(0)} KB). Answer: ${config.placeName}, ${config.startDate}..${config.endDate}`);
