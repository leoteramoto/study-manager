import { CheckIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { formatarDiaPorExtenso } from '@/domain/tempo'
import { cn } from '@/lib/utils'
import { DIAS_DA_SEMANA } from './semanaDigitada'
import { descreverDia, duracaoCurta, ehFolga, somarPartes } from './textosCalendario'
import type { DiaDoCalendario, ParteDoDia } from './useDiasDoCalendario'

interface Props {
  dia: DiaDoCalendario
  /** 0 = segunda. */
  posicao: number
  visao: 'semana' | 'mes'
  /** No mês: dia de outro mês, em tom mais fraco. */
  foraDoMes?: boolean
  onAbrir: () => void
}

function Parte({
  parte,
  feito,
  compacta,
}: {
  parte: ParteDoDia
  feito: boolean
  compacta: boolean
}) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span
        className="size-2.5 shrink-0 translate-y-px rounded-full"
        style={{ backgroundColor: parte.cor }}
      />
      <span
        className={cn('min-w-0 flex-1', compacta ? 'hidden truncate md:inline' : 'wrap-break-word')}
      >
        {parte.nome}
      </span>
      <span className={cn('tabular-nums', compacta && 'hidden md:inline')}>
        {duracaoCurta(parte.segundos)}
      </span>
      {feito && <CheckIcon className={cn('size-3 self-center', compacta && 'hidden md:inline')} />}
    </span>
  )
}

/** Um dia do calendário: toque para ver os detalhes e ajustar as horas (RN104). */
export function CelulaDia({ dia, posicao, visao, foraDoMes = false, onAbrir }: Props) {
  const mes = visao === 'mes'
  const total = somarPartes(dia.estudado) + somarPartes(dia.previsto)
  return (
    <button
      type="button"
      aria-current={dia.quando === 'hoje' ? 'date' : undefined}
      onClick={onAbrir}
      className={cn(
        'relative flex w-full cursor-pointer flex-col rounded-lg border bg-card p-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        mes
          ? 'min-h-16 text-xs md:min-h-28'
          : 'min-h-20 p-3 lg:min-h-56 lg:p-2 lg:text-xs 2xl:text-sm',
        dia.quando === 'hoje' && 'border-primary ring-1 ring-primary',
        foraDoMes && 'bg-transparent text-muted-foreground',
      )}
    >
      {/* Lido no lugar do desenho: abaixo há só abreviações e cores. */}
      <span className="sr-only">
        {formatarDiaPorExtenso(dia.data)}. {descreverDia(dia)}
      </span>
      <span aria-hidden className="flex w-full flex-col gap-1.5">
        <span className="flex w-full flex-wrap items-baseline justify-between gap-x-2">
          <span className="font-medium">
            {!mes && `${DIAS_DA_SEMANA[posicao] ?? ''} `}
            {Number(dia.data.slice(8))}
          </span>
          {total > 0 && <span className="tabular-nums">{duracaoCurta(total)}</span>}
        </span>
        {dia.provas.map((sigla) => (
          <Badge key={sigla} className="max-w-full">
            Prova {sigla}
          </Badge>
        ))}
        <span
          className={cn(
            'w-full',
            mes
              ? 'flex flex-wrap gap-1 md:grid md:grid-cols-[minmax(0,1fr)]'
              : 'grid grid-cols-[minmax(0,1fr)] gap-1',
          )}
        >
          {dia.estudado.map((p) => (
            <Parte key={`feito-${p.materiaId}`} parte={p} feito compacta={mes} />
          ))}
          {dia.previsto.map((p) => (
            <Parte key={p.materiaId} parte={p} feito={false} compacta={mes} />
          ))}
        </span>
        {ehFolga(dia) && !mes && dia.estudado.length === 0 && (
          <span className="text-muted-foreground">{dia.ajustado ? 'Folga' : 'Sem estudo'}</span>
        )}
        {dia.ajustado && dia.disponivelMin !== 0 && dia.disponivelMin !== null && !mes && (
          <span className="text-muted-foreground">Horas ajustadas</span>
        )}
      </span>
    </button>
  )
}
