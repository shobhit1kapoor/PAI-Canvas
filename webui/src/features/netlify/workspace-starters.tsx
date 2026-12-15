import { useState } from "react"
import { useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { createWorkTemplate, workTemplates } from "./templates"
import { netlifyEnabled } from "./runtime"
import { listCloudBoards, readCloudBoard, type CloudBoard } from "./cloud-api"
import { importWorkspace } from "./workspace-snapshot"


/** Add work-focused entry points without replacing the existing local and synced dashboards. */
export function WorkspaceStarters() {
  const [busy, setBusy] = useState<string | null>(null)
  const [cloud, setCloud] = useState<CloudBoard[] | null>(null)
  const navigate = useNavigate()
  const open = async (job: () => Promise<string>, key: string) => {
    setBusy(key)
    try { const id = await job(); await navigate({ to: "/local/$boardId", params: { boardId: id } }) }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not open workspace.") }
    finally { setBusy(null) }
  }
  const loadCloud = async () => {
    setBusy("cloud")
    try { setCloud(await listCloudBoards()) }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not load cloud workspaces.") }
    finally { setBusy(null) }
  }
  return (
    <section aria-labelledby="work-starters-title" className="space-y-5 border-b border-border pb-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2"><h2 id="work-starters-title" className="text-2xl font-semibold tracking-tight">A workspace that thinks with you.</h2><p className="text-sm leading-relaxed text-muted-foreground">Bring a brief, a question, or a messy set of notes. Build a plan, connect ideas, and create interactive tools on one editable canvas.</p></div>
        {netlifyEnabled() && <Button variant="outline" disabled={busy !== null} onClick={() => void loadCloud()}>{busy === "cloud" ? "Opening cloud…" : "Open cloud backups"}</Button>}
      </div>
      <div className="divide-y divide-border">
        {workTemplates.map(template => <div key={template.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><h3 className="text-sm font-semibold">{template.title}</h3><p className="mt-1 text-sm text-muted-foreground">{template.description}</p></div><Button variant="secondary" disabled={busy !== null} onClick={() => void open(() => createWorkTemplate(template.id), template.id)}>{busy === template.id ? "Creating…" : "Try this workspace"}</Button></div>)}
      </div>
      {cloud && <div className="space-y-3"><h3 className="text-sm font-semibold">Your private cloud backups</h3><p className="text-xs text-muted-foreground">Backups belong to this browser's session. Opening one creates a new local copy, preserving existing edits.</p>{cloud.length === 0 ? <p className="text-sm text-muted-foreground">Save a local board with its Cloud button to see it here.</p> : cloud.map(board => <div key={board.id} className="flex items-center justify-between gap-4 rounded-md border p-3"><div><p className="text-sm font-medium">{board.title}</p><p className="text-xs text-muted-foreground">Revision {board.revision} · {new Date(board.updated_at).toLocaleString()}</p></div><Button variant="outline" disabled={busy !== null} onClick={() => void open(async () => importWorkspace(await readCloudBoard(board.id)), board.id)}>Open a copy</Button></div>)}</div>}
    </section>
  )
}
