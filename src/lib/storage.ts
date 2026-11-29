import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

export function getUploadsBucket() {
  return new Files({ adapter: neon({ bucket: "uploads" }) });
}
