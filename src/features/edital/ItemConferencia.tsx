import { ChevronRightIcon, TriangleAlertIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { TAMANHO_MAXIMO_NOME } from '@/domain/cadastro'
import {
  limitarPeso,
  type MateriaConferencia,
  mudarDetalhe,
  mudarQuestoes,
  topicosEmTexto,
} from '@/domain/leitorEdital/conferencia'
import type { Detalhe } from '@/domain/leitorEdital/itens'
import { CampoDecimal } from '@/features/hoje/CampoDecimal'
import { CLASSE_SELECT } from '@/lib/estilos'
import { cn } from '@/lib/utils'

interface Props {
  materia: MateriaConferencia
  problema: string | null
  /** "≈ 5,4 h no mês"; `null` quando não há meta. */
  horas: string | null
  primeira: boolean
  onMudar: (materia: MateriaConferencia) => void
  onTopicos: (texto: string) => void
  onJuntar: () => void
  /** Junta com a outra de mesmo nome; `null` quando o nome não se repete. */
  onJuntarIgual: (() => void) | null
}

/** Uma matéria lida do edital, com tudo editável antes de gravar (RN111). */
export function ItemConferencia({
  materia,
  problema,
  horas,
  primeira,
  onMudar,
  onTopicos,
  onJuntar,
  onJuntarIgual,
}: Props) {
  const id = useId()
  const [aberto, setAberto] = useState(false)
  const [rascunho, setRascunho] = useState<string | null>(null)
  const { nome, incluir, topicos, avisos, pagina, original } = materia
  const quantidade = `${String(topicos.length)} ${topicos.length === 1 ? 'tópico' : 'tópicos'}`
  return (
    <li>
      <Card className={cn('gap-0 py-3', !incluir && 'opacity-60')}>
        <Collapsible open={aberto} onOpenChange={setAberto}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4">
            <div className="flex min-w-0 flex-[1_1_16rem] items-start gap-3">
              <Checkbox
                id={`${id}-incluir`}
                className="mt-0.5"
                checked={incluir}
                onCheckedChange={(valor) => {
                  onMudar({ ...materia, incluir: valor === true })
                }}
              />
              <div className="grid min-w-0 gap-0.5">
                <Label htmlFor={`${id}-incluir`} className="leading-normal wrap-break-word">
                  {nome || 'Sem nome'}
                </Label>
                <p className="text-sm text-muted-foreground">
                  {[quantidade, pagina === null ? null : `página ${String(pagina)}`, horas]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-2">
                <Label htmlFor={`${id}-questoes`}>Questões</Label>
                <CampoDecimal
                  id={`${id}-questoes`}
                  rotulo="Questões"
                  className="w-16"
                  valor={materia.questoes}
                  placeholder="—"
                  onSalvar={(valor) => {
                    const questoes = Math.min(1000, Math.max(1, Math.round(valor)))
                    onMudar(mudarQuestoes(materia, questoes))
                  }}
                />
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor={`${id}-peso`}>Peso</Label>
                <CampoDecimal
                  id={`${id}-peso`}
                  rotulo="Peso"
                  className="w-16"
                  valor={materia.peso}
                  placeholder="1"
                  onSalvar={(valor) => {
                    onMudar({ ...materia, peso: limitarPeso(valor) })
                  }}
                />
              </div>
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="sm" aria-label={`Conferir tópicos de ${nome}`}>
                  <ChevronRightIcon className={cn('transition-transform', aberto && 'rotate-90')} />
                  Conferir
                </Button>
              </CollapsibleTrigger>
            </div>
          </div>
          {incluir && (problema !== null || avisos.length > 0) && (
            <ul className="grid gap-1 px-4 pt-2 text-sm">
              {problema !== null && (
                <li role="alert" className="text-destructive">
                  {problema}
                </li>
              )}
              {onJuntarIgual && (
                <li className="py-1">
                  <Button variant="outline" size="sm" onClick={onJuntarIgual}>
                    Juntar as duas
                  </Button>
                </li>
              )}
              {avisos.map((aviso) => (
                <li key={aviso} className="flex gap-2 text-muted-foreground">
                  <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <span className="min-w-0 wrap-break-word">{aviso}</span>
                </li>
              ))}
            </ul>
          )}
          <CollapsibleContent>
            <div className="mt-3 grid gap-4 border-t px-4 pt-4">
              <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
                <div className="grid content-start gap-2">
                  <Label htmlFor={`${id}-nome`}>Nome da matéria</Label>
                  <Input
                    id={`${id}-nome`}
                    autoComplete="off"
                    value={nome}
                    maxLength={TAMANHO_MAXIMO_NOME}
                    aria-invalid={problema !== null || undefined}
                    onChange={(evento) => {
                      onMudar({ ...materia, nome: evento.target.value })
                    }}
                  />
                </div>
                {materia.itens && (
                  <div className="grid content-start gap-2">
                    <Label htmlFor={`${id}-detalhe`}>Divisão dos tópicos</Label>
                    <select
                      id={`${id}-detalhe`}
                      className={CLASSE_SELECT}
                      value={materia.detalhe}
                      onChange={(evento) => {
                        setRascunho(null)
                        onMudar(mudarDetalhe(materia, Number(evento.target.value) as Detalhe))
                      }}
                    >
                      <option value={1}>Só os principais</option>
                      <option value={2}>Até o 2º nível</option>
                      <option value={3}>Todos os itens</option>
                    </select>
                  </div>
                )}
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-topicos`}>Tópicos, um por linha</Label>
                <Textarea
                  id={`${id}-topicos`}
                  className="max-h-96"
                  aria-describedby={`${id}-dica`}
                  value={rascunho ?? topicosEmTexto(topicos)}
                  onChange={(evento) => {
                    setRascunho(evento.target.value)
                  }}
                  onBlur={() => {
                    if (rascunho !== null && rascunho !== topicosEmTexto(topicos)) {
                      onTopicos(rascunho)
                    }
                    setRascunho(null)
                  }}
                />
                <p id={`${id}-dica`} className="text-sm text-muted-foreground">
                  Duas matérias vieram juntas? Antes da segunda, escreva uma linha com # e o nome
                  dela.
                </p>
              </div>
              {!primeira && (
                <div>
                  <Button variant="outline" size="sm" onClick={onJuntar}>
                    Juntar com a matéria de cima
                  </Button>
                </div>
              )}
              {original && (
                <details className="text-sm">
                  <summary className="cursor-pointer font-medium">Ver o texto do edital</summary>
                  <p className="mt-2 max-h-96 overflow-y-auto whitespace-pre-line text-muted-foreground">
                    {original}
                  </p>
                </details>
              )}
            </div>
          </CollapsibleContent>
        </Collapsible>
      </Card>
    </li>
  )
}
