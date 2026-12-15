/** Additive Netlify services; the full API and self-hosted deployment remain independent. */
export const netlifyEnabled = (): boolean => import.meta.env.VITE_NETLIFY_ENABLED === "true"


let opening: Promise<void> | null = null


/** Establish one HttpOnly visitor session without changing the account authentication state. */
export function ensureWorkspaceSession(): Promise<void> {
  if (!opening) {
    opening = fetch("/api/workspace/session", { method: "POST", credentials: "same-origin" })
      .then(async response => {
        if (!response.ok) throw new Error("Cloud services could not connect. Your local work remains available.")
      })
      .catch(error => { opening = null; throw error })
  }
  return opening
}


/** Same-origin Netlify requests never carry account refresh tokens or provider keys. */
export async function netlifyFetch(path: string, init: RequestInit = {}): Promise<Response> {
  await ensureWorkspaceSession()
  const response = await fetch(path, { ...init, credentials: "same-origin" })
  if (!response.ok) {
    if (response.status === 401) opening = null
    const body = await response.json().catch(() => ({})) as { error?: string }
    throw new Error(`${response.status}: ${body.error ?? "Cloud request failed. Your local work is safe."}`)
  }
  return response
}
