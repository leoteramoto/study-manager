import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CalendarIcon,
  CheckIcon,
  EllipsisVerticalIcon,
  PencilIcon,
  Undo2Icon,
} from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  definirTopicoAtivo,
  desfazerRevisao,
  desfazerTeoria,
  moverTopico,
} from '@/db/topicosRepositorio'
import type { Prioridade, Topico } from '@/db/tipos'
import { formatarDataCurta } from '@/domain/tempo'
import { revisaoVencida, type SituacaoTopico } from '@/domain/topicos'
import { useComBackup } from '@/features/nuvem/useComBackup'
import { useMarcacoes } from '@/features/plano/useMarcacoes'
import type { Executar } from '@/lib/useExecutar'
import { cn } from '@/lib/utils'
import { DialogoMarcacao } from './DialogoMarcacao'
import { DialogoTopico } from './DialogoTopico'

interface Props {
  topico: Topico
  situacao: SituacaoTopico
  hoje: string
  primeiro: boolean
  ultimo: boolean
  mostrarArquivados: boolean
  executar: Executar
}

const ROTULO_PRIORIDADE: Record<Prioridade, string> = {
  alta: 'Prioridade alta',
  media: 'Prioridade média',
  baixa: 'Prioridade baixa',
}

function descrever({ teoriaEm, revisoes, proximaRevisaoEm }: SituacaoTopico, hoje: string) {
  if (teoriaEm === null) return 'Ainda não visto'
  const partes = [`Visto em ${formatarDataCurta(teoriaEm)}`]
  if (revisoes.length > 0) {
    partes.push(revisoes.length === 1 ? '1 revisão feita' : `${revisoes.length} revisões feitas`)
  }
  if (proximaRevisaoEm === null) partes.push('revisões concluídas')
  else if (proximaRevisaoEm === hoje) partes.push('revisar hoje')
  else if (proximaRevisaoEm < hoje) {
    partes.push(`revisão atrasada desde ${formatarDataCurta(proximaRevisaoEm)}`)
  } else partes.push(`próxima revisão em ${formatarDataCurta(proximaRevisaoEm)}`)
  return partes.join(' · ')
}

export function LinhaTopico({
  topico,
  situacao,
  hoje,
  primeiro,
  ultimo,
  mostrarArquivados,
  executar,
}: Props) {
  const [dialogo, setDialogo] = useState<'editar' | 'teoria' | 'revisao' | null>(null)
  const comBackup = useComBackup()
  const { marcarVisto, marcarRevisado } = useMarcacoes(executar, hoje)
  const { teoriaEm, revisoes } = situacao
  const vencida = revisaoVencida(situacao, hoje)
  const podeRevisar = teoriaEm !== null && teoriaEm < hoje
  const mover = (direcao: 'subir' | 'descer') => {
    void executar(() => moverTopico(topico.id, direcao, mostrarArquivados))
  }
  const fechar = () => {
    setDialogo(null)
  }

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b py-2 last:border-0">
      <div className={cn('min-w-48 flex-1 wrap-break-word', !topico.ativo && 'opacity-80')}>
        <p>
          {topico.codigo && (
            <span className="mr-1.5 text-xs text-muted-foreground">{topico.codigo}</span>
          )}
          {topico.titulo}
        </p>
        <p className="text-sm text-muted-foreground">{descrever(situacao, hoje)}</p>
        {(topico.prioridade !== null || !topico.ativo) && (
          <p className="mt-1 flex flex-wrap gap-1">
            {topico.prioridade && (
              <Badge variant="secondary">{ROTULO_PRIORIDADE[topico.prioridade]}</Badge>
            )}
            {!topico.ativo && <Badge variant="outline">Arquivado</Badge>}
          </p>
        )}
      </div>
      <div className="ml-auto flex items-center gap-1">
        {topico.ativo && teoriaEm === null && (
          <Button
            size="sm"
            variant="outline"
            aria-label={`Marcar como visto: ${topico.titulo}`}
            onClick={() => void marcarVisto(topico.id)}
          >
            <CheckIcon />
            Marcar como visto
          </Button>
        )}
        {topico.ativo && vencida && (
          <Button
            size="sm"
            variant="outline"
            aria-label={`Revisei hoje: ${topico.titulo}`}
            onClick={() => void marcarRevisado(topico.id)}
          >
            <CheckIcon />
            Revisei hoje
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Mais ações: ${topico.titulo}`}
              title="Mais ações"
            >
              <EllipsisVerticalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {topico.ativo && (
              <>
                <DropdownMenuItem
                  onSelect={() => {
                    setDialogo('teoria')
                  }}
                >
                  <CalendarIcon />
                  {teoriaEm === null ? 'Vi em outra data' : 'Corrigir a data da teoria'}
                </DropdownMenuItem>
                {podeRevisar && (
                  <DropdownMenuItem
                    onSelect={() => {
                      setDialogo('revisao')
                    }}
                  >
                    <CalendarIcon />
                    Registrar revisão
                  </DropdownMenuItem>
                )}
                {revisoes.length > 0 && (
                  <DropdownMenuItem
                    onSelect={() =>
                      void executar(() => comBackup(() => desfazerRevisao(topico.id)))
                    }
                  >
                    <Undo2Icon />
                    Desfazer a última revisão
                  </DropdownMenuItem>
                )}
                {teoriaEm !== null && (
                  <DropdownMenuItem
                    onSelect={() => void executar(() => comBackup(() => desfazerTeoria(topico.id)))}
                  >
                    <Undo2Icon />
                    Voltar para não visto
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem
              onSelect={() => {
                setDialogo('editar')
              }}
            >
              <PencilIcon />
              Editar
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={primeiro}
              onSelect={() => {
                mover('subir')
              }}
            >
              <ArrowUpIcon />
              Mover para cima
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={ultimo}
              onSelect={() => {
                mover('descer')
              }}
            >
              <ArrowDownIcon />
              Mover para baixo
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => void executar(() => definirTopicoAtivo(topico.id, !topico.ativo))}
            >
              {topico.ativo ? <ArchiveIcon /> : <ArchiveRestoreIcon />}
              {topico.ativo ? 'Arquivar' : 'Desarquivar'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {dialogo === 'editar' && <DialogoTopico topico={topico} onFechar={fechar} />}
      {(dialogo === 'teoria' || dialogo === 'revisao') && (
        <DialogoMarcacao
          topico={topico}
          tipo={dialogo}
          dataInicial={dialogo === 'teoria' ? (teoriaEm ?? hoje) : hoje}
          hoje={hoje}
          onFechar={fechar}
        />
      )}
    </li>
  )
}
