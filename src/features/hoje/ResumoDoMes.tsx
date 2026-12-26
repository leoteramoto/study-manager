import { PencilIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { arredondarPercentual, type Painel } from '@/domain/calculos'
import { formatarDiaPorExtenso, formatarHoras, formatarTempoRestante } from '@/domain/tempo'

interface Props {
  hoje: string
  painel: Painel
  metaMensalHoras: number | null
  onMudarMeta: () => void
}

/** O mês em uma linha (RF04, RN13). */
export function ResumoDoMes({ hoje, painel, metaMensalHoras, onMudarMeta }: Props) {
  const { estudadoSeg, percentual, atingida } = painel
  const metaSeg = (metaMensalHoras ?? 0) * 3600
  return (
    <section aria-label="Resumo do mês" className="mb-6 grid gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="font-medium first-letter:uppercase">{formatarDiaPorExtenso(hoje)}</span>
        <span className="tabular-nums">
          <strong>{formatarHoras(estudadoSeg)}</strong>
          {metaMensalHoras === null ? ' neste mês' : ` de ${formatarHoras(metaSeg)} neste mês`}
        </span>
        {percentual !== null && (
          <span className="tabular-nums">{arredondarPercentual(percentual, atingida)}%</span>
        )}
        {atingida ? (
          <Badge variant="secondary">Meta atingida</Badge>
        ) : (
          metaMensalHoras !== null && (
            <span className="tabular-nums">
              faltam {formatarTempoRestante(metaSeg, estudadoSeg, false)}
            </span>
          )
        )}
        <Button size="sm" variant="ghost" onClick={onMudarMeta}>
          <PencilIcon />
          {metaMensalHoras === null ? 'Definir meta' : 'Mudar meta'}
        </Button>
      </div>
      {percentual !== null && (
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-foreground/15">
          <div
            className="h-full rounded-full bg-primary"
            style={{ width: `${String(Math.min(100, percentual))}%` }}
          />
        </div>
      )}
    </section>
  )
}
