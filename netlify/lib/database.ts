import { getDatabase } from "@netlify/database"


let database: ReturnType<typeof getDatabase> | undefined


/** Use Netlify's deploy-specific database; explicit DSNs support local development. */
export function db(): ReturnType<typeof getDatabase> {
  database ??= getDatabase(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : undefined)
  return database
}
