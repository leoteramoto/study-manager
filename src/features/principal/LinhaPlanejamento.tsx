import { PlayIcon, XIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { CodigoMateria } from '@/components/CodigoMateria'
import { Button } from '@/components/ui/button'
import type { LinhaPlanejamento as Linha } from '@/domain/calculos'
import { arredondarPercentual } from '@/domain/calculos'
import { formatarHoras, formatarTempoRestante } from '@/domain/tempo'
import type { EstadoSessao } from '@/domain/cronometro'
import { cn } from '@/lib/utils'
import { CampoDecimal } from './CampoDecimal'

interface Props {
  linha: Linha
  /** Estado da sessão, quando é desta matéria. */
  sessao: EstadoSessao | null
  podeIniciar: boolean
  onIniciar: (materiaId: string) => void
  onSalvarPeso: (materiaId: string, peso: number) => void
  onRemover: (materiaId: string) => void
}

const ROTULO_SESSAO: Record<EstadoSessao, string> = {
  em_andamento: 'Estudando',
  pausado: 'Pausado',
  aguardando_confirmacao: 'A confirmar',
}

export function LinhaPlanejamento({
  linha,
  sessao,
  podeIniciar,
  onIniciar,
  onSalvarPeso,
  onRemover,
}: Props) {
  return (
    <tr
      className={cn('border-b last:border-0', sessao && 'bg-accent text-accent-foreground')}
      aria-current={sessao ? 'true' : undefined}
      data-atingida={linha.atingida || undefined}
    >
      <td className="px-3 py-2 font-medium tabular-nums">
        {linha.percentual === null
          ? '—'
          : `${arredondarPercentual(linha.percentual, linha.atingida)}%`}
      </td>
      <td className="px-3 py-2">
        <CampoDecimal
          rotulo={`Peso de ${linha.codigo}`}
          valor={linha.peso}
          className="h-8 w-14 px-2 text-center"
          onSalvar={(peso) => {
            onSalvarPeso(linha.materiaId, peso)
          }}
        />
      </td>
      <td className="px-3 py-2 whitespace-nowrap">
        <div className="flex items-center">
          <Button
            variant="ghost"
            size="icon-sm"
            className="mr-1 text-primary"
            aria-label={`Estudar ${linha.codigo} agora`}
            title="Iniciar o cronômetro nesta matéria"
            disabled={!podeIniciar}
            onClick={() => {
              onIniciar(linha.materiaId)
            }}
          >
            <PlayIcon />
          </Button>
          <CodigoMateria codigo={linha.codigo} cor={linha.cor} />
          {sessao && <Badge className="ml-2">{ROTULO_SESSAO[sessao]}</Badge>}
        </div>
      </td>
      <td className="px-3 py-2">{linha.nome}</td>
      <td className="px-3 py-2 text-right tabular-nums">{formatarHoras(linha.estudadoSeg)}</td>
      <td className="px-3 py-2 text-right tabular-nums">
        {linha.metaSeg === null ? '—' : formatarHoras(linha.metaSeg)}
      </td>
      <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
        {linha.metaSeg === null
          ? '—'
          : formatarTempoRestante(linha.metaSeg, linha.estudadoSeg, linha.atingida)}
        {linha.atingida && (
          <Badge variant="secondary" className="ml-2">
            Meta atingida
          </Badge>
        )}
      </td>
      <td className="px-3 py-2 text-right">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Remover ${linha.codigo} do planejamento`}
          onClick={() => {
            onRemover(linha.materiaId)
          }}
        >
          <XIcon />
        </Button>
      </td>
    </tr>
  )
}
