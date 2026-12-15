import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { spawnSync } from "node:child_process"
import "./sync-netlify-catalog.mjs"


// CI starts clean and installs the committed frontend lock. Local builds reuse installed
// dependencies so Windows native modules held by a dev server are not unlinked mid-build.
const root = fileURLToPath(new URL("../", import.meta.url))
const run = (file, args, options = {}) => {
  const result = spawnSync(file, args, { cwd: root, stdio: "inherit", ...options })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
if (!existsSync(new URL("../webui/node_modules/typescript/bin/tsc", import.meta.url))) {
  const npm = process.env.npm_execpath
  if (!npm) throw new Error("Run the build with npm run build.")
  run(process.execPath, [npm, "--prefix", "webui", "ci", "--no-audit", "--no-fund"])
}
run(process.execPath, ["scripts/run.mjs", "build"], { cwd: fileURLToPath(new URL("../webui/", import.meta.url)) })
