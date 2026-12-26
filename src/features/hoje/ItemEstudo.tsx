import { CheckIcon, PlayIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Estudo } from '@/features/plano/estudosDeHoje'

interface Props {
  estudo: Estudo
  /** O primeiro da lista: é o que o app recomenda começar. */
  destaque: boolean
  podeIniciar: boolean
  onComecar: () => void
  onVisto: (topicoId: string) => void
  onRevisado: (topicoId: string) => void
}

/** Uma matéria ou revisão de "Estudo de hoje" (RN79, RN105). */
export function ItemEstudo({
  estudo,
  destaque,
  podeIniciar,
  onComecar,
  onVisto,
  onRevisado,
}: Props) {
  const { linha, revisao, topico, detalhe } = estudo
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3 first:pt-0 last:border-0 last:pb-0">
      <div className="flex min-w-0 flex-[1_1_14rem] items-start gap-2">
        <span
          aria-hidden
          className="mt-1.5 size-3 shrink-0 rounded-full"
          style={{ backgroundColor: linha.cor }}
        />
        <div className="min-w-0 wrap-break-word">
          <p>
            <span className="font-medium">{linha.nome}</span>{' '}
            <span className="text-sm text-muted-foreground">{detalhe}</span>
          </p>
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
          variant={destaque ? 'default' : 'outline'}
          disabled={!podeIniciar}
          aria-label={`Começar: ${linha.codigo}${revisao && topico ? `, revisão de ${topico.titulo}` : ''}`}
          title="Iniciar o cronômetro nesta matéria"
          onClick={onComecar}
        >
          <PlayIcon />
          Começar
        </Button>
        {topico && (
          <Button
            size="sm"
            variant="ghost"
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
