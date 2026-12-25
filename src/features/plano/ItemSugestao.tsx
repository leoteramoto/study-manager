import { CheckIcon, PlayIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { CotaMateria } from '@/domain/semana'
import type { Sugestao } from '@/domain/sugestoes'
import { formatarHoras, formatarTempoRestante } from '@/domain/tempo'
import { textoVencimento } from './textosPlano'

interface Props {
  sugestao: Sugestao
  cota: CotaMateria | undefined
  hoje: string
  podeIniciar: boolean
  onEstudar: (materiaId: string) => void
  onVisto: (topicoId: string) => void
  onRevisado: (topicoId: string) => void
}

function motivo({ motivo, venceEm }: Sugestao, cota: CotaMateria | undefined, hoje: string) {
  if (motivo === 'revisao') return `Revisão ${textoVencimento(venceEm ?? hoje, hoje)}`
  if (!cota) return ''
  if (motivo === 'adiantar')
    return `Para adiantar: faltam ${formatarHoras(cota.restanteMesSeg)} no mês`
  return `Faltam ${formatarTempoRestante(cota.cotaSeg, cota.feitoSeg, false)} nesta semana`
}

/** Uma matéria de "O que estudar agora", com o motivo e o tópico (RN78, RN79). */
export function ItemSugestao({
  sugestao,
  cota,
  hoje,
  podeIniciar,
  onEstudar,
  onVisto,
  onRevisado,
}: Props) {
  const { linha, topico } = sugestao
  const revisao = sugestao.motivo === 'revisao'
  return (
    <li className="grid gap-2 border-b py-3 first:pt-0 last:border-0 last:pb-0">
      <div className="flex items-start gap-2">
        <span
          aria-hidden
          className="mt-1.5 size-3 shrink-0 rounded-full"
          style={{ backgroundColor: linha.cor }}
        />
        <div className="min-w-0 wrap-break-word">
          <p>
            <span className="font-medium">{linha.nome}</span>{' '}
            <span className="text-xs text-muted-foreground">{linha.sigla}</span>
          </p>
          <p className="text-sm text-muted-foreground">{motivo(sugestao, cota, hoje)}</p>
          {topico && (
            <p className="text-sm">
              {revisao ? 'Revisar: ' : 'Próximo tópico: '}
              {topico.titulo}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 pl-5">
        <Button
          size="sm"
          disabled={!podeIniciar}
          aria-label={`Estudar esta: ${linha.codigo}`}
          title="Iniciar o cronômetro nesta matéria"
          onClick={() => {
            onEstudar(linha.materiaId)
          }}
        >
          <PlayIcon />
          Estudar esta
        </Button>
        {topico && (
          <Button
            size="sm"
            variant="outline"
            aria-label={`${revisao ? 'Revisei hoje' : 'Marcar como visto'}: ${topico.titulo}`}
            onClick={() => {
              if (revisao) onRevisado(topico.id)
              else onVisto(topico.id)
            }}
          >
            <CheckIcon />
            {revisao ? 'Revisei hoje' : 'Marcar como visto'}
          </Button>
        )}
      </div>
    </li>
  )
}
