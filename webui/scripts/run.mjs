import { existsSync } from "node:fs"
import { loadEnvFile } from "node:process"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { spawn } from "node:child_process"


// One cross-platform launcher; deployed environment values take precedence over local files.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const envPath = resolve(root, "..", process.env.npm_config_envfile || ".env")
if (existsSync(envPath)) loadEnvFile(envPath)
const [command = "dev", ...extra] = process.argv.slice(2)

const invoke = (tool, args) => new Promise((resolveRun, reject) => {
  const entry = tool === "vite" ? "node_modules/vite/bin/vite.js" : "node_modules/typescript/bin/tsc"
  const child = spawn(process.execPath, [resolve(root, entry), ...args], { cwd: root, stdio: "inherit", env: process.env })
  const stop = () => child.kill("SIGTERM")
  process.once("SIGTERM", stop)
  process.once("SIGINT", stop)
  child.on("error", reject)
  child.on("exit", code => { process.removeListener("SIGTERM", stop); process.removeListener("SIGINT", stop); code === 0 ? resolveRun() : reject(new Error(`${tool} exited with ${code}`)) })
})

try {
  if (command === "build") {
    await invoke("vite", ["build", "--config", "vite.mini-app.config.ts"])
    await invoke("tsc", ["-b"])
    await invoke("vite", ["build", ...extra])
  } else if (command === "build:mini-app") await invoke("vite", ["build", "--config", "vite.mini-app.config.ts", ...extra])
  else if (command === "dev:mini-app") await invoke("vite", ["--config", "vite.mini-app.config.ts", ...extra])
  else if (command === "preview:mini-app") await invoke("vite", ["preview", "--config", "vite.mini-app.config.ts", ...extra])
  else if (command === "dev:tauri") await invoke("vite", ["--port", "1420", "--strictPort", ...extra])
  else await invoke("vite", extra)
} catch (error) { console.error(error.message); process.exitCode = 1 }
