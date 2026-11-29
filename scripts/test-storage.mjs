import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

const files = new Files({ adapter: neon({ bucket: "uploads" }) });

const key = "test/hello-sanctuary.txt";
const payload =
  "Off My Chest — Neon Object Storage test.\nYou are safe here, and this file was uploaded and read back from the 'uploads' bucket.";

console.log("1. Uploading", key, "...");
await files.upload(key, payload, { contentType: "text/plain; charset=utf-8" });

console.log("2. Listing 'uploads' bucket...");
const listed = await files.list();
console.log("Bucket entries:", JSON.stringify(listed, null, 2));

console.log("3. Reading file back...");
const downloaded = await files.download(key);
const text = await downloaded.text();
console.log("Read-back contents:\n---\n" + text + "\n---");
