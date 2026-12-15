import { asNodeId, createCanvasStore } from "@canvas-harness/core"
import { StoreMutator } from "@/features/agent/engine/board-mutator"
import { newLocalBoard } from "@/features/board/persist/local/board-registry"
import { readContent } from "@/features/board/persist/local/codec"
import { getLocalStores } from "@/features/local-stores"
import { saveViewport, viewportScopeKey } from "@/features/board/harness/canvas/viewport-storage"


export const workTemplates = [
  { id: "launch", title: "Plan a product launch", description: "A brief, constraints, decisions, and a live task tracker.", prompt: "Read the existing project brief and constraints. Add a practical two-week launch plan as editable notes, link dependencies, identify open decisions, and update the task-tracker applet to match. Keep the original brief." },
  { id: "meeting", title: "Turn a meeting into action", description: "Keep decisions, owners, and open questions together.", prompt: "Read the meeting notes. Create separate editable notes for decisions, action items, and unanswered questions. Link each action to its decision. Mark missing owners as unassigned, and create an interactive action checklist applet." },
  { id: "decision", title: "Make a decision with context", description: "Compare options and record the reasons behind your choice.", prompt: "Read the decision brief. Build a comparison of the options using only the stated evidence, create an interactive scoring applet, and add editable recommendation and unknowns notes. Clearly separate assumptions from facts." },
] as const


export const TASK_TRACKER_SOURCE = `<Widget state={{ tasks: [{ id: "brief", text: "Agree on the launch brief", done: true }, { id: "pilot", text: "Invite five pilot teams", done: false }, { id: "docs", text: "Publish onboarding guide", done: false }], draft: "" }} persist>
  <Card><CardHeader><CardTitle>Launch checklist</CardTitle></CardHeader><CardContent className="space-y-4">
    <p className="text-sm text-muted-foreground">{tasks.filter(task => task.done).length} of {tasks.length} complete</p>
    <div className="space-y-3">{tasks.map(task => <label key={task.id} className="flex items-center gap-3 text-sm"><input type="checkbox" checked={task.done} onChange={set("tasks", tasks.map(item => item.id === task.id ? { ...item, done: !item.done } : item))} /><span className={cn(task.done && "line-through text-muted-foreground")}>{task.text}</span></label>)}</div>
    <input aria-label="New task" placeholder="Add a task…" value={draft} onChange={set("draft", $event.value)} className="w-full rounded border px-3 py-2 text-sm" />
    <Button disabled={draft.trim().length === 0} onClick={batch(append("tasks", { id: "task-" + tasks.length, text: draft.trim(), done: false }), set("draft", ""))}>Add task</Button>
  </CardContent></Card>
</Widget>`


const briefs: Record<string, { title: string; body: string; constraints: string }> = {
  launch: {
    title: "Northstar · launch workspace",
    body: "Northstar is a fictional shared inbox for small design studios. Launch a pilot in two weeks. Goal: five teams complete onboarding and resolve their first client request. The team has one designer, two engineers, and a part-time founder. Deliverables: landing page, invite flow, onboarding guide, and an end-to-end pilot checklist.",
    constraints: "Budget: $500. No paid advertising. Engineering capacity: 12 person-days. Pilot users must be invited before the final week. Accessibility and a working password-reset flow are release requirements. Open question: who owns pilot support?",
  },
  meeting: {
    title: "Studio sync · decisions to action",
    body: "Fictional meeting notes: Maya will revise the onboarding guide by Thursday. The team agreed to run a five-customer pilot before opening public signup. Arun will prepare invite links. Support ownership is unresolved. The launch date depends on the security review. A decision on pricing was postponed until pilot feedback is available.",
    constraints: "Preserve the distinction between agreed decisions and suggestions. Do not invent dates, owners, or customer feedback. Surface blockers and make the next meeting's agenda clear.",
  },
  decision: {
    title: "Build or buy · decision workspace",
    body: "Fictional decision brief: choose a support workflow for a six-person studio. Option A: adapt the existing shared inbox, no subscription increase, two engineering days, limited reporting. Option B: buy a helpdesk, $120/month, half a day of setup, better reporting. Option C: build a custom app, eight engineering days, full control, ongoing maintenance. Must launch a pilot within two weeks.",
    constraints: "Evaluation criteria: speed to pilot, monthly cost, reporting, and maintenance burden. Unknowns: expected ticket volume and integration requirements. The final decision should identify what evidence could change the recommendation.",
  },
}


/** Create an independent, editable example using the same node construction as the agent. */
export async function createWorkTemplate(id: string): Promise<string> {
  const brief = briefs[id]
  if (!brief) throw new Error("Unknown workspace template.")
  const { engine } = await getLocalStores()
  const board = newLocalBoard(brief.title, Date.now())
  const store = createCanvasStore({ idGenerator: () => crypto.randomUUID() })
  const author = new StoreMutator(store, null)
  const intro = await author.createNote({ type: "sheet", label: "Project brief", content: `# ${brief.title}\n\n${brief.body}`, x: 0, y: 0 })
  const constraints = await author.createNote({ type: "sheet", label: "Constraints & open questions", content: `# Constraints & open questions\n\n${brief.constraints}`, x: 500, y: 0 })
  if (id === "launch") {
    const tracker = await author.createNote({ type: "applet", label: "Interactive launch checklist", content: TASK_TRACKER_SOURCE, x: 1000, y: 0 })
    store.updateNode(asNodeId(tracker.id), { w: 420, h: 460 })
  }
  store.addEdge({
    id: crypto.randomUUID() as Parameters<typeof store.addEdge>[0]["id"],
    source: { nodeId: asNodeId(intro.id), localOffset: { x: 1, y: 0.5 } },
    target: { nodeId: asNodeId(constraints.id), localOffset: { x: 0, y: 0.5 } },
    pathStyle: "bezier", groups: [],
  })
  await engine.tx(["boards", "snapshots", "views"], async transaction => {
    await transaction.put("boards", board)
    await transaction.put("snapshots", { content: readContent(store), seq: 0 }, board.id)
    const zoom = id === "launch" ? 0.58 : 0.85
    await transaction.put("views", { camera: { x: -70, y: -145, z: zoom }, selection: [] }, board.id)
  })
  saveViewport(viewportScopeKey(board.id), { x: -70, y: -145, z: id === "launch" ? 0.58 : 0.85 })
  return board.id
}
