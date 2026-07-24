import type { CoachGameId } from './types'

export type AiActionRequest<TAction> = {
  gameId: CoachGameId
  rulesBrief: string
  styleSummary: string
  persona: { id: string; name: string; prompt?: string }
  seatId: string
  heuristic: () => TAction
  describeState?: () => string
  onChooseAiAction?: (req: AiActionRequest<TAction>) => Promise<TAction | null>
  isLegal?: (action: TAction) => boolean
  timeoutMs?: number
}

export async function resolveAiAction<TAction>(
  req: AiActionRequest<TAction>,
): Promise<TAction> {
  const timeoutMs = req.timeoutMs ?? 3000
  const fallback = () => req.heuristic()
  if (!req.onChooseAiAction) return fallback()

  const hook = req.onChooseAiAction
  try {
    const result = await Promise.race([
      hook(req),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ])
    if (result == null) return fallback()
    if (req.isLegal && !req.isLegal(result)) return fallback()
    return result
  } catch {
    return fallback()
  }
}
