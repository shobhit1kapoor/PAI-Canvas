import { readFile, writeFile } from "node:fs/promises"
import { parse } from "yaml"


// Preserve the application's model catalog; Gateway can serve OpenRouter IDs through OpenAI's wire API.
const catalog = parse(await readFile(new URL("../backend/topix/models.yml", import.meta.url), "utf8"))
const models = catalog.llm.filter(model => !model.internal).map(({ id, label, family, tier, vision, routes }) => ({ id, label, family, tier, vision: vision === true, routes }))
await writeFile(new URL("../netlify/lib/model-catalog.json", import.meta.url), JSON.stringify(models, null, 2) + "\n")
console.log(`Synced ${models.length} models from the existing catalog.`)
