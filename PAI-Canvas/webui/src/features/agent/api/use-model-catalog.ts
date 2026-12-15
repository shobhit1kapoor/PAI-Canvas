import { useEffect } from "react"
import { useQuery } from "@tanstack/react-query"
import { apiFetch } from "@/api"
import type { PublicModel } from "../types/model-catalog"
import { useChatStore } from "../store/chat-store"
import { netlifyEnabled } from "@/features/netlify/runtime"


/** Fetch the public model catalog (`GET /ai/models`) — no auth, so it works for
 *  signed-out / BYOK users too. */
const fetchModelCatalog = async (): Promise<PublicModel[]> => {
  if (netlifyEnabled()) {
    const response = await fetch("/api/gateway/models")
    if (!response.ok) throw new Error("Could not load managed models.")
    const { data } = await response.json() as { data: { llm: PublicModel[] } }
    // Full deployments retain their complete BYOK/provider catalog alongside Gateway.
    if (import.meta.env.VITE_API_URL) {
      const original = await apiFetch<{ data: { llm: PublicModel[] } }>({ path: "/ai/models", method: "GET", noAuth: true }).catch(() => null)
      if (original) return [...data.llm, ...original.data.llm.filter(model => !data.llm.some(m => m.id === model.id))]
    }
    return data.llm
  }
  const res = await apiFetch<{ data: { llm: PublicModel[] } }>({
    path: "/ai/models",
    method: "GET",
    noAuth: true,
  })
  return res.data.llm
}


/**
 * Load the model catalog into the chat store so the picker lists real models
 * (grouped by family, with tiers) for everyone — including signed-out BYOK,
 * which the old signed-in-only `/utils/services` fetch left showing just "Auto".
 */
export const useModelCatalog = (): void => {
  const setModelCatalog = useChatStore((s) => s.setModelCatalog)
  const { data } = useQuery({
    queryKey: ["aiModels"],
    queryFn: fetchModelCatalog,
    staleTime: Infinity,
  })
  useEffect(() => {
    if (data) setModelCatalog(data)
  }, [data, setModelCatalog])
}
