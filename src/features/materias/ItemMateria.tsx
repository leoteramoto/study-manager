import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronRightIcon,
  EllipsisVerticalIcon,
  ListPlusIcon,
  PencilIcon,
  PlusIcon,
} from 'lucide-react'
import { useId, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import { arquivarMateria, desarquivarMateria, moverMateria } from '@/db/materiasRepositorio'
import { alterarPeso } from '@/db/planejamentoRepositorio'
import type { Materia, Objetivo, Topico } from '@/db/tipos'
import { situacaoDe, type SituacaoTopico } from '@/domain/topicos'
import { DialogoMateria } from '@/features/cadastro/DialogoMateria'
import { CampoDecimal } from '@/features/hoje/CampoDecimal'
import { DialogoLista } from '@/features/topicos/DialogoLista'
import { DialogoTopico } from '@/features/topicos/DialogoTopico'
import { LinhaTopico } from '@/features/topicos/LinhaTopico'
import { contarVistos } from '@/features/topicos/resumoTopicos'
import type { Executar } from '@/lib/useExecutar'
import { cn } from '@/lib/utils'

interface Props {
  materia: Materia
  objetivo: Objetivo
  /** Na ordem de estudo, com os arquivados. */
  topicos: Topico[]
  situacoes: ReadonlyMap<string, SituacaoTopico>
  /** `null` = fora das matérias do mês. */
  peso: number | null
  hoje: string
  primeira: boolean
  ultima: boolean
  mostrarArquivados: boolean
  executar: Executar
}

/** Matéria com o peso e os tópicos dela. Começa fechada: um edital pode ter centenas. */
export function ItemMateria({
  materia,
  objetivo,
  topicos,
  situacoes,
  peso,
  hoje,
  primeira,
  ultima,
  mostrarArquivados,
  executar,
}: Props) {
  const id = useId()
  const [aberto, setAberto] = useState(false)
  const [dialogo, setDialogo] = useState<'editar' | 'topico' | 'lista' | null>(null)
  const { texto, percentual } = contarVistos(topicos, situacoes)
  const visiveis = topicos.filter((t) => mostrarArquivados || t.ativo)
  const fechar = () => {
    setDialogo(null)
  }
  const mover = (direcao: 'subir' | 'descer') => {
    void executar(() => moverMateria(materia.id, direcao, mostrarArquivados))
  }

  return (
    <li>
      <Card className="gap-0 py-0">
        <Collapsible open={aberto} onOpenChange={setAberto}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 pr-2">
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                className="h-auto min-w-0 flex-[1_1_14rem] justify-start gap-x-3 px-4 py-2 text-left whitespace-normal"
              >
                <ChevronRightIcon
                  aria-hidden
                  className={cn('transition-transform', aberto && 'rotate-90')}
                />
                <span
                  aria-hidden
                  className="size-3 shrink-0 rounded-full"
                  style={{ backgroundColor: materia.cor }}
                />
                <span className="grid min-w-0">
                  <span className="text-base wrap-break-word">{materia.nome}</span>
                  {percentual !== null && (
                    <span className="text-sm font-normal text-muted-foreground">{texto}</span>
                  )}
                </span>
              </Button>
            </CollapsibleTrigger>
            <div className="ml-auto flex items-center gap-2">
              {!materia.ativo ? (
                <Badge variant="outline">Arquivada</Badge>
              ) : peso === null ? (
                <span className="text-sm text-muted-foreground">Fora do mês</span>
              ) : (
                <>
                  <Label htmlFor={`${id}-peso`} className="font-normal">
                    Peso<span className="sr-only"> de {materia.codigo}</span>
                  </Label>
                  <CampoDecimal
                    id={`${id}-peso`}
                    rotulo={`Peso de ${materia.codigo}`}
                    valor={peso}
                    className="h-8 w-14 px-2 text-center"
                    onSalvar={(novo) => {
                      void executar(() => alterarPeso(materia.id, novo))
                    }}
                  />
                </>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Mais ações: ${materia.nome}`}
                    title="Mais ações"
                  >
                    <EllipsisVerticalIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() => {
                      setDialogo('editar')
                    }}
                  >
                    <PencilIcon />
                    Editar nome, descrição e cor
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={primeira}
                    onSelect={() => {
                      mover('subir')
                    }}
                  >
                    <ArrowUpIcon />
                    Mover para cima
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={ultima}
                    onSelect={() => {
                      mover('descer')
                    }}
                  >
                    <ArrowDownIcon />
                    Mover para baixo
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() =>
                      void executar(() =>
                        materia.ativo
                          ? arquivarMateria(materia.id)
                          : desarquivarMateria(materia.id),
                      )
                    }
                  >
                    {materia.ativo ? <ArchiveIcon /> : <ArchiveRestoreIcon />}
                    {materia.ativo ? 'Arquivar' : 'Desarquivar'}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <CollapsibleContent>
            <div className="grid gap-3 border-t px-4 py-3">
              {materia.descricao && <p className="text-sm wrap-break-word">{materia.descricao}</p>}
              {materia.bloco && <p className="text-sm text-muted-foreground">{materia.bloco}</p>}
              {visiveis.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum tópico nesta matéria. Eles são opcionais: servem para marcar o que você já
                  viu e lembrar das revisões.
                </p>
              ) : (
                <ol aria-label={`Tópicos de ${materia.nome}`} className="grid">
                  {visiveis.map((topico, indice) => (
                    <LinhaTopico
                      key={topico.id}
                      topico={topico}
                      situacao={situacaoDe(situacoes, topico.id)}
                      hoje={hoje}
                      primeiro={indice === 0}
                      ultimo={indice === visiveis.length - 1}
                      mostrarArquivados={mostrarArquivados}
                      executar={executar}
                    />
                  ))}
                </ol>
              )}
              {materia.ativo && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setDialogo('topico')
                    }}
                  >
                    <PlusIcon />
                    Novo tópico
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setDialogo('lista')
                    }}
                  >
                    <ListPlusIcon />
                    Colar lista
                  </Button>
                </div>
              )}
            </div>
          </CollapsibleContent>
        </Collapsible>
      </Card>
      {dialogo === 'editar' && (
        <DialogoMateria
          objetivo={objetivo}
          materia={materia}
          corInicial={materia.cor}
          onFechar={fechar}
        />
      )}
      {dialogo === 'topico' && <DialogoTopico materia={materia} onFechar={fechar} />}
      {dialogo === 'lista' && (
        <DialogoLista
          materia={materia}
          existentes={topicos.map((t) => t.titulo)}
          onFechar={fechar}
        />
      )}
    </li>
  )
}
