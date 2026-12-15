import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { CloudArrowUpIcon } from "@/components/icons"
import { netlifyEnabled } from "./runtime"
import { publishCloudBoard, revokeCloudShares, saveCloudBoard } from "./cloud-api"


/** Add private cloud backup and deliberate publishing alongside existing board features. */
export function CloudControls({ boardId }: { boardId: string }) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("Save to cloud")
  const [url, setUrl] = useState("")
  const [conflict, setConflict] = useState(false)
  if (!netlifyEnabled()) return null
  const save = async (asNew = false) => {
    setBusy(true)
    setStatus("Saving…")
    try {
      await saveCloudBoard(boardId, asNew)
      setStatus("Saved to cloud")
      setConflict(false)
      toast.success("Private cloud backup saved, including documents, chats, and applet state.")
    } catch (error) {
      const message = error instanceof Error ? error.message : "Cloud save failed."
      setConflict(message.startsWith("409"))
      setStatus("Retry cloud save")
      toast.error(message)
    } finally { setBusy(false) }
  }
  const publish = async () => {
    setBusy(true)
    try { setUrl(await publishCloudBoard(boardId)); setStatus("Saved to cloud") }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not publish snapshot.") }
    finally { setBusy(false) }
  }
  const revoke = async () => {
    setBusy(true)
    try { await revokeCloudShares(boardId); setUrl(""); toast.success("Published links revoked.") }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not revoke links.") }
    finally { setBusy(false) }
  }
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="sm" className="gap-2 bg-background/95"><CloudArrowUpIcon className="size-4" />Cloud</Button>} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save and share your workspace</DialogTitle>
          <DialogDescription>Back up this entire board privately to Netlify Database. Local edits stay on this device. Open cloud backups from the home screen in this browser.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void save()}>{status}</Button>
            {conflict && <Button variant="outline" disabled={busy} onClick={() => void save(true)}>Save as a new cloud board</Button>}
          </div>
          <div className="space-y-3 border-t pt-4">
            <p className="text-sm text-muted-foreground">Publishing creates a public snapshot of this board, its conversations, attached document text, and board memories. Anyone with the link can view or copy it. Future edits stay private until you publish again.</p>
            <Button variant="secondary" disabled={busy} onClick={() => void publish()}>Publish a shareable snapshot</Button>
            {url && <div className="space-y-2"><label htmlFor="published-url" className="text-sm font-medium">Published link</label><input id="published-url" readOnly value={url} onFocus={event => event.target.select()} className="w-full rounded-md border bg-background p-2 text-sm" /><Button variant="outline" onClick={() => void navigator.clipboard.writeText(url).then(() => toast.success("Link copied.")).catch(() => toast.error("Select and copy the link above."))}>Copy link</Button></div>}
            <Button variant="ghost" disabled={busy} onClick={() => void revoke()}>Revoke published links</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
