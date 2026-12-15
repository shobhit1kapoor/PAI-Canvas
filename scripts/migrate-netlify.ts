import { readFile, readdir } from "node:fs/promises"
import { db } from "../netlify/lib/database.ts"


/** Apply additive Netlify migrations to an explicitly configured local/test database. */
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for this local migration command.")
const directory = new URL("../netlify/database/migrations/", import.meta.url)
const client = await db().pool.connect()
try {
  await client.query("BEGIN")
  for (const name of (await readdir(directory)).filter(name => name.endsWith(".sql")).sort()) {
    await client.query(await readFile(new URL(name, directory), "utf8"))
    console.log(`Applied ${name}`)
  }
  await client.query("COMMIT")
} catch (error) { await client.query("ROLLBACK"); throw error } finally { client.release(); await db().pool.end() }
