import { create } from "zustand"


/** Own the active browser turn so a slow provider can always be stopped. */
export const useAgentRunControl = create<{
  boardId: string | null
  controller: AbortController | null
  begin: (boardId: string, controller?: AbortController) => AbortController
  stop: () => void
  finish: (controller: AbortController) => void
}>((set, get) => ({
  boardId: null,
  controller: null,
  begin: (boardId, supplied) => {
    if (get().controller) throw new Error("Another request is still running. Stop it before starting a new one.")
    const controller = supplied ?? new AbortController()
    set({ boardId, controller })
    return controller
  },
  stop: () => get().controller?.abort(),
  finish: controller => { if (get().controller === controller) set({ boardId: null, controller: null }) },
}))
