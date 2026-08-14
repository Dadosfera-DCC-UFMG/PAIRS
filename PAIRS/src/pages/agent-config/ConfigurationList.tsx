import { Badge, Button, Card, Field, Input, ListItem, Skeleton, Textarea } from '../../components/ui'
import type { AgentConfiguration } from '../../api/types'

interface ConfigurationListProps {
  configurations: AgentConfiguration[]
  selectedId: string | null
  loading: boolean
  error: boolean
  onRetry: () => void
  onSelect: (configurationId: string) => void
  creating: boolean
  name: string
  description: string
  onNameChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  onSubmit: (event: React.FormEvent) => void
  submitting: boolean
}

export function ConfigurationList({
  configurations,
  selectedId,
  loading,
  error,
  onRetry,
  onSelect,
  creating,
  name,
  description,
  onNameChange,
  onDescriptionChange,
  onSubmit,
  submitting,
}: ConfigurationListProps) {
  return (
    <>
      {/* Kept mounted-on-demand rather than animated: the form takes focus on
          open, and a height transition would fight the autofocus scroll. */}
      {creating && (
        <Card padding="sm" className="mb-5 motion-safe:animate-pop-in">
          <form onSubmit={onSubmit} className="space-y-3">
            <Field label="Nome" htmlFor="configuration-name" required>
              <Input
                id="configuration-name"
                autoFocus
                maxLength={120}
                value={name}
                onChange={(event) => onNameChange(event.target.value)}
              />
            </Field>
            <Field label="Descrição" htmlFor="configuration-description">
              <Textarea
                id="configuration-description"
                rows={3}
                maxLength={500}
                value={description}
                onChange={(event) => onDescriptionChange(event.target.value)}
              />
            </Field>
            <Button type="submit" variant="primary" disabled={!name.trim()} loading={submitting}>
              Criar a partir da padrão
            </Button>
          </form>
        </Card>
      )}

      <nav aria-label="Configurações disponíveis" className="space-y-1">
        {error ? (
          <Card padding="sm" className="border-[var(--danger)]/30 bg-[var(--danger-soft)]">
            <p className="text-sm">Não foi possível carregar as configurações.</p>
            <Button className="mt-3" size="sm" onClick={onRetry}>
              Tentar novamente
            </Button>
          </Card>
        ) : loading ? (
          <div className="space-y-1.5">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-[52px] w-full rounded-md" />
            ))}
          </div>
        ) : (
          configurations.map((configuration) => (
            <ListItem
              key={configuration.id}
              selected={selectedId === configuration.id}
              onClick={() => onSelect(configuration.id)}
              title={configuration.name}
              subtitle={configuration.description ?? undefined}
              trailing={
                configuration.is_default ? (
                  <Badge tone="info">padrão</Badge>
                ) : undefined
              }
            />
          ))
        )}
      </nav>
    </>
  )
}
