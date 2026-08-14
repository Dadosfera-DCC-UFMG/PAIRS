import { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  AgentConfiguration,
  AgentConfigurationContent,
  AgentProfile,
  ModelProfile,
} from '../../api/types'

/**
 * Roles can share a single model profile. Editing the provider of one role
 * would then silently change every other role pointing at the same profile,
 * which is never what the editor's per-role layout implies. Cloning shared
 * profiles up front gives each role its own, so edits stay local.
 */
export function isolatedContent(source: AgentConfigurationContent): AgentConfigurationContent {
  const content = structuredClone(source)
  const assignments = content.routing.static_assignments
  for (const [role, agentName] of Object.entries(assignments)) {
    const agent = content.agents[agentName]
    const users = Object.values(content.agents).filter(
      (candidate) => candidate.model_profile === agent.model_profile,
    )
    if (users.length < 2) continue
    let name = `${role}_model`
    let suffix = 2
    while (content.model_profiles[name]) {
      name = `${role}_model_${suffix}`
      suffix += 1
    }
    content.model_profiles[name] = structuredClone(content.model_profiles[agent.model_profile])
    agent.model_profile = name
  }
  return content
}

export interface ConfigurationDraft {
  draft: AgentConfigurationContent
  dirty: boolean
  reset: () => void
  updateProfile: (role: string, patch: Partial<ModelProfile>) => void
  updateAgent: (role: string, patch: Partial<AgentProfile>) => void
  moveFallback: (role: string, index: number, delta: number) => void
}

/**
 * Owns the editable copy of the configuration's content and the dirty comparison
 * against it. Every mutation goes through a structural clone rather than an
 * in-place edit, so React sees a new object and the JSON comparison below
 * stays honest.
 *
 * `onChange` fires on any edit; the editor uses it to drop a stale validation
 * result, since it no longer describes what is on screen.
 */
export function useConfigurationDraft(
  detail: AgentConfiguration,
  onChange?: () => void,
): ConfigurationDraft {
  const baseline = useMemo(() => isolatedContent(detail.content), [detail.content])
  const [draft, setDraft] = useState<AgentConfigurationContent>(baseline)

  useEffect(() => {
    setDraft(isolatedContent(detail.content))
  }, [detail.id, detail.content, detail.updated_at])

  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline)

  const edit = useCallback(
    (mutate: (content: AgentConfigurationContent) => void) => {
      setDraft((current) => {
        const next = structuredClone(current)
        mutate(next)
        return next
      })
      onChange?.()
    },
    [onChange],
  )

  const updateProfile = useCallback(
    (role: string, patch: Partial<ModelProfile>) => {
      edit((content) => {
        const agentName = content.routing.static_assignments[role]
        const profileName = content.agents[agentName].model_profile
        Object.assign(content.model_profiles[profileName], patch)
      })
    },
    [edit],
  )

  const updateAgent = useCallback(
    (role: string, patch: Partial<AgentProfile>) => {
      edit((content) => {
        const agentName = content.routing.static_assignments[role]
        Object.assign(content.agents[agentName], patch)
      })
    },
    [edit],
  )

  const moveFallback = useCallback(
    (role: string, index: number, delta: number) => {
      edit((content) => {
        const agentName = content.routing.static_assignments[role]
        const fallbacks = content.agents[agentName].fallback_agents
        const target = index + delta
        if (target < 0 || target >= fallbacks.length) return
        ;[fallbacks[index], fallbacks[target]] = [fallbacks[target], fallbacks[index]]
      })
    },
    [edit],
  )

  const reset = useCallback(() => {
    setDraft(isolatedContent(detail.content))
    onChange?.()
  }, [detail.content, onChange])

  return { draft, dirty, reset, updateProfile, updateAgent, moveFallback }
}

/** The model profile a role's agent resolves to, for read-only access. */
export function profileForRole(content: AgentConfigurationContent, role: string) {
  const agentName = content.routing.static_assignments[role]
  const agent = content.agents[agentName]
  return { agentName, agent, profile: content.model_profiles[agent.model_profile] }
}
