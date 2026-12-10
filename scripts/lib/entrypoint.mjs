import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

// A package manager or a skills root may invoke a script through a symlink, so
// argv[1] is the link while import.meta.url is the real path. Comparing them
// directly made an installed CLI exit 0 without running anything.
export function isEntrypoint(metaUrl, argv1 = process.argv[1]) {
  if (!argv1) return false;
  try {
    return realpathSync(argv1) === fileURLToPath(metaUrl);
  } catch {
    return false;
  }
}
