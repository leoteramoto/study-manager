import { ChevronRightIcon, ListPlusIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import type { Materia, Topico } from '@/db/tipos'
import { situacaoDe, type SituacaoTopico } from '@/domain/topicos'
import type { Executar } from '@/lib/useExecutar'
import { cn } from '@/lib/utils'
import { DialogoLista } from './DialogoLista'
import { DialogoTopico } from './DialogoTopico'
import { LinhaTopico } from './LinhaTopico'
import { contarVistos } from './resumoTopicos'

interface Props {
  materia: Materia
  /** Na ordem de estudo, com os arquivados. */
  topicos: Topico[]
  situacoes: ReadonlyMap<string, SituacaoTopico>
  hoje: string
  mostrarArquivados: boolean
  executar: Executar
}

/** Matéria com os tópicos dela. Começa fechada: um edital pode ter centenas. */
export function ItemMateria({
  materia,
  topicos,
  situacoes,
  hoje,
  mostrarArquivados,
  executar,
}: Props) {
  const [aberto, setAberto] = useState(false)
  const [dialogo, setDialogo] = useState<'topico' | 'lista' | null>(null)
  const { texto } = contarVistos(topicos, situacoes)
  const visiveis = topicos.filter((t) => mostrarArquivados || t.ativo)
  const fechar = () => {
    setDialogo(null)
  }

  return (
    <li>
      <Card className="gap-0 py-0">
        <Collapsible open={aberto} onOpenChange={setAberto}>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              className="h-auto w-full flex-wrap justify-start gap-x-3 gap-y-1 px-4 py-3 text-left whitespace-normal"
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
              <span className="min-w-0 flex-[1_1_12rem] text-base wrap-break-word">
                {materia.nome}
              </span>
              <span className="text-sm font-normal text-muted-foreground">{texto}</span>
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="grid gap-3 border-t px-4 py-3">
              {materia.bloco && <p className="text-sm text-muted-foreground">{materia.bloco}</p>}
              {visiveis.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum tópico nesta matéria.</p>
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
            </div>
          </CollapsibleContent>
        </Collapsible>
      </Card>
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
