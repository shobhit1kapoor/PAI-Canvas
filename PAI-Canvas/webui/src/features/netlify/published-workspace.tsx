import { useEffect, useState } from "react"
import { useNavigate, useParams } from "@tanstack/react-router"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { MarkdownView } from "@/components/markdown/markdown-view"
import { AppletRenderer } from "@/features/applet/render/renderer"
import type { JsonValue } from "@/features/applet/tree"
import { labelText } from "@/features/board/model"
import { importWorkspace, type WorkspaceSnapshot } from "./workspace-snapshot"


/** Read an explicitly published snapshot; editable work always happens in an independent copy. */
export function PublishedWorkspace() {
  const { token } = useParams({ strict: false })
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [limit, setLimit] = useState(30)
  const navigate = useNavigate()
  useEffect(() => {
    const controller = new AbortController()
    setError("")
    setSnapshot(null)
    void fetch(`/api/workspace/shares/${token}`, { signal: controller.signal })
      .then(async response => {
        const payload = await response.json() as { data?: { envelope: WorkspaceSnapshot }; error?: string }
        if (!response.ok || !payload.data) throw new Error(payload.error ?? "This shared workspace could not be opened.")
        if (!controller.signal.aborted) setSnapshot(payload.data.envelope)
      })
      .catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Could not load workspace.") })
    return () => controller.abort()
  }, [token])
  const duplicate = async () => {
    if (!snapshot) return
    setBusy(true)
    try { const id = await importWorkspace(snapshot); await navigate({ to: "/local/$boardId", params: { boardId: id } }) }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not copy this workspace.") }
    finally { setBusy(false) }
  }
  return (
    <main className="mx-auto min-h-full max-w-6xl space-y-8 px-5 py-10">
      <header className="flex flex-wrap items-start justify-between gap-5 border-b pb-6">
        <div className="space-y-2"><a href="/" className="text-sm font-semibold text-muted-foreground hover:text-foreground">PAI Canvas</a><h1 className="text-3xl font-semibold tracking-tight">{snapshot?.board.title ?? "Shared workspace"}</h1><p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">A published snapshot. Copy it to your canvas to explore every layer and edit the notes, tools, and conversations.</p></div>
        <Button disabled={!snapshot || busy} onClick={() => void duplicate()}>{busy ? "Creating your copy…" : "Make this workspace yours"}</Button>
      </header>
      {error && <div role="alert" className="rounded-lg border border-destructive/40 p-5 text-sm">{error}</div>}
      {!snapshot && !error && <p role="status" className="text-sm text-muted-foreground">Opening shared workspace…</p>}
      {snapshot && <>
        <p className="text-sm text-muted-foreground">{snapshot.content.nodes.length} canvas items · {snapshot.chats.length} conversations · {snapshot.documents.length} documents</p>
        <div className="grid gap-5 md:grid-cols-2">
          {snapshot.content.nodes.slice(0, limit).map(node => {
            const source = typeof node.content === "string" ? node.content : ""
            const state = snapshot.appletStates.find(record => record.noteId === node.id)?.state
            return <article key={node.id} className="min-w-0 overflow-hidden rounded-xl border bg-card p-5"><h2 className="mb-4 text-base font-semibold">{labelText(node.data?.label) || node.type}</h2>{node.type === "applet" ? <div inert><AppletRenderer source={source} initialState={state as Record<string, JsonValue> | undefined} /></div> : ["mini-app", "widget", "code-sandbox"].includes(node.type) ? <p className="text-sm text-muted-foreground">An interactive {node.type}. Open a copy on the canvas to run and inspect it.</p> : source ? <MarkdownView content={source} /> : <p className="text-sm text-muted-foreground">{node.type === "folder" ? "Nested workspace — included in your copy." : "Visual canvas content — included in your copy."}</p>}</article>
          })}
        </div>
        {limit < snapshot.content.nodes.length && <Button variant="outline" onClick={() => setLimit(value => value + 30)}>Show more canvas items</Button>}
      </>}
    </main>
  )
}
