import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Check, TriangleAlert, X } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Combobox,
  Disclosure,
  Field,
  Input,
  NumberStepper,
  Select,
  Slider,
  Switch,
  TagInput,
} from '../../components/ui'
import type { AgentCatalog, AgentConfigurationContent, AgentProfile, ModelProfile } from '../../api/types'
import { profileForRole } from './useConfigurationDraft'
import { messageFor, severityFor, type ValidationIndex } from './validationIndex'

interface RoleCardProps {
  role: { id: string; label: string; description: string }
  content: AgentConfigurationContent
  catalog: AgentCatalog
  validation: ValidationIndex
  open: boolean
  onOpenChange: (open: boolean) => void
  onProfileChange: (patch: Partial<ModelProfile>) => void
  onAgentChange: (patch: Partial<AgentProfile>) => void
  onMoveFallback: (index: number, delta: number) => void
}

export function RoleCard({
  role,
  content,
  catalog,
  validation,
  open,
  onOpenChange,
  onProfileChange,
  onAgentChange,
  onMoveFallback,
}: RoleCardProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const { agentName, agent, profile } = profileForRole(content, role.id)
  const profileKey = agent.model_profile
  const path = (field: string) => `model_profiles.${profileKey}.${field}`

  const provider = catalog.providers.find((item) => item.id === profile.provider)
  const credentials = catalog.credentials.filter(
    (item) => item.provider === profile.provider || item.provider === 'custom',
  )
  const effectiveCredentialRef = profile.credential_ref ?? provider?.default_credential_ref
  const credentialStatus = catalog.credentials.find((item) => item.ref === effectiveCredentialRef)

  // Issues on the profile as a whole (e.g. an unused profile) have no field to
  // attach to, so they surface on the card header instead.
  const profileIssues = validation.byPath.get(`model_profiles.${profileKey}`) ?? []
  const fieldIssues = [...validation.byPath.entries()].filter(([key]) =>
    key.startsWith(`model_profiles.${profileKey}.`),
  )
  const hasError =
    profileIssues.some((issue) => issue.severity === 'error') ||
    fieldIssues.some(([, issues]) => issues.some((issue) => issue.severity === 'error'))
  const issueCount = profileIssues.length + fieldIssues.reduce((sum, [, i]) => sum + i.length, 0)
  const advancedIssueCount = fieldIssues
    .filter(([key]) =>
      ['temperature', 'timeout_seconds', 'base_url', 'max_output_tokens'].some((field) =>
        key.endsWith(`.${field}`),
      ),
    )
    .reduce((sum, [, issues]) => sum + issues.length, 0)

  useEffect(() => {
    if (advancedIssueCount > 0) setAdvancedOpen(true)
  }, [advancedIssueCount])

  const fallbackCandidates = Object.entries(content.agents)
    .filter(([name, candidate]) => name !== agentName && candidate.role === agent.role)
    .map(([name]) => name)

  return (
    <Card padding="none" className="overflow-hidden">
      <Disclosure
        open={open}
        onOpenChange={onOpenChange}
        headerClassName="rounded-none px-4 py-4 sm:px-5"
        bodyClassName="px-4 pb-5 sm:px-5"
        title={
          <span className="block min-w-0">
            <span className="block text-base font-semibold">{role.label}</span>
            {/* Collapsed summary: enough to audit every role at a glance
                without expanding each one. */}
            <span className="mt-0.5 block truncate text-sm text-[var(--text-muted)]">
              {provider?.label ?? profile.provider} · {profile.model}
            </span>
          </span>
        }
        trailing={
          <>
            {!agent.enabled && <Badge tone="neutral">Desativado</Badge>}
            {issueCount > 0 && (
              <Badge tone={hasError ? 'danger' : 'warning'} icon={<TriangleAlert className="h-3 w-3" />}>
                {issueCount}
              </Badge>
            )}
            {credentialStatus && (
              <Badge
                tone={credentialStatus.status === 'configured' ? 'success' : 'warning'}
                icon={
                  credentialStatus.status === 'configured' ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <TriangleAlert className="h-3 w-3" />
                  )
                }
              >
                {credentialStatus.status === 'configured' ? 'Credencial ok' : 'Credencial ausente'}
              </Badge>
            )}
          </>
        }
      >
        <p className="mb-5 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
          {role.description}
        </p>

        {profileIssues.length > 0 && (
          <div
            role="status"
            className="mb-5 rounded-md border border-[var(--warning)]/30 bg-[var(--warning-soft)] p-3 text-sm text-[var(--warning)]"
          >
            {profileIssues.map((issue) => (
              <p key={`${issue.code}-${issue.path}`}>{issue.message}</p>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Provedor" htmlFor={`${role.id}-provider`}>
            <Select
              id={`${role.id}-provider`}
              value={profile.provider}
              onChange={(event) =>
                // Credential refs are provider-scoped, so keeping the old one
                // across a provider switch would always be wrong.
                onProfileChange({ provider: event.target.value, credential_ref: null })
              }
            >
              {catalog.providers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Modelo"
            htmlFor={`${role.id}-model`}
            error={messageFor(validation, path('model'))}
            hint="Sugestões do provedor; qualquer identificador é aceito."
          >
            <Combobox
              id={`${role.id}-model`}
              value={profile.model}
              invalid={severityFor(validation, path('model')) === 'error'}
              options={(provider?.models ?? []).map((model) => ({ value: model }))}
              onValueChange={(model) => onProfileChange({ model })}
            />
          </Field>

          <Field
            label="Credencial"
            htmlFor={`${role.id}-credential`}
            error={messageFor(validation, path('credential_ref'))}
            hint={
              effectiveCredentialRef && !profile.credential_ref
                ? `Padrão do provedor: ${effectiveCredentialRef}. Os valores secretos não são exibidos.`
                : 'Somente referências seguras são exibidas; os valores secretos ficam no servidor.'
            }
            className="sm:col-span-2"
          >
            <Select
              id={`${role.id}-credential`}
              value={profile.credential_ref ?? ''}
              invalid={severityFor(validation, path('credential_ref')) === 'error'}
              onChange={(event) =>
                onProfileChange({ credential_ref: event.target.value || null })
              }
            >
              <option value="">Padrão do provedor</option>
              {credentials.map((credential) => (
                <option key={credential.ref} value={credential.ref}>
                  {credential.ref}
                  {credential.status === 'missing' ? ' (ausente no servidor)' : ''}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <Switch
            checked={agent.enabled}
            onChange={(event) => onAgentChange({ enabled: event.target.checked })}
            label="Agente ativo"
            hint="Agentes desativados são ignorados ao resolver esta responsabilidade."
          />
        </div>

        <div className="mt-4 border-t border-[var(--border)] pt-2">
          <Disclosure
            open={advancedOpen}
            onOpenChange={setAdvancedOpen}
            headerClassName="px-0"
            bodyClassName="px-0 pb-0"
            title={
              <span className="block">
                <span className="block text-sm font-medium">Configuração avançada</span>
                <span className="mt-0.5 block text-xs font-normal text-[var(--text-muted)]">
                  Tentativas, limites, endpoint, tags e agentes alternativos
                </span>
              </span>
            }
            trailing={
              advancedIssueCount > 0 ? (
                <Badge tone="warning" icon={<TriangleAlert className="h-3 w-3" />}>
                  {advancedIssueCount}
                </Badge>
              ) : undefined
            }
          >
            <div className="grid grid-cols-1 gap-4 pt-3 sm:grid-cols-2">
          <Field label="Tentativas" htmlFor={`${role.id}-attempts`}>
            <NumberStepper
              id={`${role.id}-attempts`}
              value={agent.max_attempts}
              min={1}
              max={10}
              onValueChange={(max_attempts) => onAgentChange({ max_attempts })}
            />
          </Field>

          {provider?.supports_temperature && (
            <Field
              label="Temperatura"
              htmlFor={`${role.id}-temperature`}
              trailing={
                <Checkbox
                  label="Padrão do provedor"
                  checked={profile.temperature === null}
                  onChange={(event) =>
                    onProfileChange({ temperature: event.target.checked ? null : 0.8 })
                  }
                  className="text-xs"
                />
              }
              error={messageFor(validation, path('temperature'))}
            >
              <Slider
                id={`${role.id}-temperature`}
                value={profile.temperature ?? 0.8}
                min={0}
                max={2}
                step={0.05}
                disabled={profile.temperature === null}
                format={(value) => value.toFixed(2)}
                onValueChange={(temperature) => onProfileChange({ temperature })}
              />
            </Field>
          )}

          <Field label="Timeout" htmlFor={`${role.id}-timeout`}>
            <NumberStepper
              id={`${role.id}-timeout`}
              value={profile.timeout_seconds}
              min={1}
              max={3600}
              step={30}
              suffix="s"
              onValueChange={(timeout_seconds) => onProfileChange({ timeout_seconds })}
            />
          </Field>

          <Field
            label="Tokens máximos de saída"
            htmlFor={`${role.id}-max-tokens`}
            trailing={
              <Checkbox
                label="Sem limite"
                checked={profile.max_output_tokens === null}
                onChange={(event) =>
                  onProfileChange({ max_output_tokens: event.target.checked ? null : 4096 })
                }
                className="text-xs"
              />
            }
          >
            <NumberStepper
              id={`${role.id}-max-tokens`}
              value={profile.max_output_tokens ?? 4096}
              min={1}
              max={200000}
              step={512}
              disabled={profile.max_output_tokens === null}
              onValueChange={(max_output_tokens) => onProfileChange({ max_output_tokens })}
            />
          </Field>

          <Field
            label="Limite de concorrência"
            htmlFor={`${role.id}-concurrency`}
            trailing={
              <Checkbox
                label="Sem limite"
                checked={agent.concurrency_limit === null}
                onChange={(event) =>
                  onAgentChange({ concurrency_limit: event.target.checked ? null : 1 })
                }
                className="text-xs"
              />
            }
          >
            <NumberStepper
              id={`${role.id}-concurrency`}
              value={agent.concurrency_limit ?? 1}
              min={1}
              max={64}
              disabled={agent.concurrency_limit === null}
              onValueChange={(concurrency_limit) => onAgentChange({ concurrency_limit })}
            />
          </Field>

          {provider?.supports_custom_base_url && (
            <Field
              label="Base URL personalizada"
              htmlFor={`${role.id}-base-url`}
              hint="Deixe vazio para usar o endpoint padrão do provedor."
              error={messageFor(validation, path('base_url'))}
              className="sm:col-span-2"
            >
              <Input
                id={`${role.id}-base-url`}
                type="url"
                value={profile.base_url ?? ''}
                invalid={severityFor(validation, path('base_url')) === 'error'}
                placeholder="https://api.example.com/v1"
                onChange={(event) => onProfileChange({ base_url: event.target.value || null })}
              />
            </Field>
          )}

          <Field label="Tags" htmlFor={`${role.id}-tags`} className="sm:col-span-2">
            <TagInput
              id={`${role.id}-tags`}
              value={agent.tags}
              onValueChange={(tags) => onAgentChange({ tags })}
            />
          </Field>
            </div>

            <FallbackList
              selected={agent.fallback_agents}
              candidates={fallbackCandidates}
              onToggle={(name, checked) =>
                onAgentChange({
                  fallback_agents: checked
                    ? [...agent.fallback_agents, name]
                    : agent.fallback_agents.filter((item) => item !== name),
                })
              }
              onMove={onMoveFallback}
            />
          </Disclosure>
        </div>
      </Disclosure>
    </Card>
  )
}

function FallbackList({
  selected,
  candidates,
  onToggle,
  onMove,
}: {
  selected: string[]
  candidates: string[]
  onToggle: (name: string, checked: boolean) => void
  onMove: (index: number, delta: number) => void
}) {
  const unselected = candidates.filter((name) => !selected.includes(name))

  return (
    <div className="mt-5 border-t border-[var(--border)] pt-4">
      <p className="text-sm font-medium">Fallbacks</p>
      {candidates.length === 0 ? (
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Nenhum agente alternativo desta responsabilidade está configurado.
        </p>
      ) : (
        <>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Tentados nesta ordem quando o agente principal falha.
          </p>
          {selected.length > 0 && (
            <ol className="mt-3 space-y-1.5">
              {selected.map((name, index) => (
                <li
                  key={name}
                  className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--editor)] py-1.5 pr-1.5 pl-3"
                >
                  <span className="w-5 shrink-0 font-mono text-xs text-[var(--text-muted)]">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">{name}</span>
                  {/* Reordering by arrows rather than drag: the lists are two
                      or three items long and this stays keyboard-operable. */}
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    aria-label={`Mover ${name} para cima`}
                    disabled={index === 0}
                    onClick={() => onMove(index, -1)}
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    aria-label={`Mover ${name} para baixo`}
                    disabled={index === selected.length - 1}
                    onClick={() => onMove(index, 1)}
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    iconOnly
                    aria-label={`Remover ${name}`}
                    onClick={() => onToggle(name, false)}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </li>
              ))}
            </ol>
          )}
          {unselected.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-3">
              {unselected.map((name) => (
                <Checkbox
                  key={name}
                  checked={false}
                  onChange={(event) => onToggle(name, event.target.checked)}
                  label={<span className="font-mono text-xs">{name}</span>}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
