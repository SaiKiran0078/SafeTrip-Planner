import fs from "node:fs";
import path from "node:path";
import { config } from "../config/index.js";

/** Removes uploaded files whose database rows are gone. A missing file is not an error. */
export function removeUploads(rows) {
  for (const { stored_name } of rows) fs.rm(path.resolve(config.uploadDir, stored_name), { force: true }, () => {});
}
