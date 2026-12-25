import { PlayIcon, XIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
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

// No bloco, o rótulo da coluna aparece acima do valor (`data-rotulo`); na tabela,
// quem rotula é o cabeçalho.
const CLASSE_CELULA =
  'before:mb-1 before:block before:text-xs before:opacity-80 before:content-[attr(data-rotulo)] @3xl:px-3 @3xl:py-2 @3xl:before:hidden'
const CLASSE_CELULA_NUMERO = `${CLASSE_CELULA} whitespace-nowrap tabular-nums @3xl:text-right`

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
      role="row"
      className={cn(
        // Espaço pequeno: cada matéria é um bloco. Espaço largo: linha da tabela.
        'grid grid-cols-4 gap-x-2 gap-y-2 border-b px-2 py-3 last:border-0 @3xl:table-row',
        sessao && 'bg-accent text-accent-foreground',
      )}
      aria-current={sessao ? 'true' : undefined}
      data-atingida={linha.atingida || undefined}
    >
      <td role="cell" className="col-span-3 row-start-1 @3xl:px-3 @3xl:py-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-primary"
            aria-label={`Estudar ${linha.codigo} agora`}
            title="Iniciar o cronômetro nesta matéria"
            disabled={!podeIniciar}
            onClick={() => {
              onIniciar(linha.materiaId)
            }}
          >
            <PlayIcon />
          </Button>
          <span
            aria-hidden
            className="size-3 shrink-0 rounded-full"
            style={{ backgroundColor: linha.cor }}
          />
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 wrap-break-word">
              <span className="font-medium">{linha.nome}</span>{' '}
              <span className="text-xs opacity-80">{linha.sigla}</span>
            </span>
            {sessao && <Badge>{ROTULO_SESSAO[sessao]}</Badge>}
            {linha.atingida && <Badge variant="secondary">Meta atingida</Badge>}
          </span>
        </div>
      </td>
      <td role="cell" className="col-span-4 @3xl:min-w-36 @3xl:px-3 @3xl:py-2">
        {linha.percentual === null ? (
          '—'
        ) : (
          <div className="flex items-center gap-2">
            <div
              aria-hidden
              className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-foreground/15"
            >
              <div
                data-testid="barra-progresso"
                className="h-full rounded-full"
                style={{
                  width: `${String(Math.min(100, linha.percentual))}%`,
                  backgroundColor: linha.cor,
                }}
              />
            </div>
            <span className="min-w-10 text-right font-medium tabular-nums">
              {arredondarPercentual(linha.percentual, linha.atingida)}%
            </span>
          </div>
        )}
      </td>
      <td role="cell" data-rotulo="Peso" className={CLASSE_CELULA}>
        <CampoDecimal
          rotulo={`Peso de ${linha.codigo}`}
          valor={linha.peso}
          className="h-8 w-14 px-2 text-center"
          onSalvar={(peso) => {
            onSalvarPeso(linha.materiaId, peso)
          }}
        />
      </td>
      <td role="cell" data-rotulo="Estudado" className={CLASSE_CELULA_NUMERO}>
        {formatarHoras(linha.estudadoSeg)}
      </td>
      <td role="cell" data-rotulo="Meta" className={CLASSE_CELULA_NUMERO}>
        {linha.metaSeg === null ? '—' : formatarHoras(linha.metaSeg)}
      </td>
      <td role="cell" data-rotulo="Restante" className={CLASSE_CELULA_NUMERO}>
        {linha.metaSeg === null
          ? '—'
          : formatarTempoRestante(linha.metaSeg, linha.estudadoSeg, linha.atingida)}
      </td>
      <td
        role="cell"
        className="col-start-4 row-start-1 justify-self-end @3xl:px-3 @3xl:py-2 @3xl:text-right"
      >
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
