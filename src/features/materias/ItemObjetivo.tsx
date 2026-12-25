import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  EllipsisVerticalIcon,
  PencilIcon,
  PlusIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { arquivarObjetivo, desarquivarObjetivo, moverObjetivo } from '@/db/objetivosRepositorio'
import type { Materia, Objetivo, Topico } from '@/db/tipos'
import { contarDias, formatarDataCurta } from '@/domain/tempo'
import type { SituacaoTopico } from '@/domain/topicos'
import { ConfirmarArquivamento } from '@/features/cadastro/ConfirmarArquivamento'
import { DialogoMateria } from '@/features/cadastro/DialogoMateria'
import { DialogoObjetivo } from '@/features/cadastro/DialogoObjetivo'
import { contarVistos } from '@/features/topicos/resumoTopicos'
import type { Executar } from '@/lib/useExecutar'
import { ItemMateria } from './ItemMateria'

interface Props {
  objetivo: Objetivo
  /** Matérias visíveis do objetivo, já ordenadas. */
  materias: Materia[]
  topicosPorMateria: ReadonlyMap<string, Topico[]>
  situacoes: ReadonlyMap<string, SituacaoTopico>
  /** Peso das matérias do mês. */
  pesos: ReadonlyMap<string, number>
  hoje: string
  primeiro: boolean
  ultimo: boolean
  mostrarArquivados: boolean
  /** Cor sugerida para a próxima matéria criada. */
  corNovaMateria: string
  executar: Executar
}

function textoProva(data: string, hoje: string): string {
  const quando = formatarDataCurta(data)
  if (data < hoje) return `Prova em ${quando} (já passou)`
  if (data === hoje) return `Prova hoje, ${quando}`
  const dias = contarDias(hoje, data) - 1
  return `Prova em ${quando} (${dias === 1 ? 'falta 1 dia' : `faltam ${dias} dias`})`
}

/** Um objetivo com as matérias dele. */
export function ItemObjetivo({
  objetivo,
  materias,
  topicosPorMateria,
  situacoes,
  pesos,
  hoje,
  primeiro,
  ultimo,
  mostrarArquivados,
  corNovaMateria,
  executar,
}: Props) {
  const [dialogo, setDialogo] = useState<'editar' | 'arquivar' | 'nova-materia' | null>(null)
  const ativas = materias.filter((m) => m.ativo)
  const topicos = ativas.flatMap((m) => topicosPorMateria.get(m.id) ?? [])
  const fechar = () => {
    setDialogo(null)
  }
  const mover = (direcao: 'subir' | 'descer') => {
    void executar(() => moverObjetivo(objetivo.id, direcao, mostrarArquivados))
  }

  return (
    <li aria-label={objetivo.nome}>
      <div className="mb-3 flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-[1_1_14rem]">
          <h2 className="text-lg font-semibold wrap-break-word">
            {objetivo.nome}{' '}
            <span className="text-sm font-normal text-muted-foreground">{objetivo.sigla}</span>
            {!objetivo.ativo && (
              <Badge variant="outline" className="ml-2">
                Arquivado
              </Badge>
            )}
          </h2>
          <p className="text-sm text-muted-foreground">
            {[
              ativas.length === 1 ? '1 matéria' : `${ativas.length} matérias`,
              topicos.length > 0 && contarVistos(topicos, situacoes).texto,
              objetivo.dataProva && textoProva(objetivo.dataProva, hoje),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {objetivo.ativo && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setDialogo('nova-materia')
              }}
            >
              <PlusIcon />
              Nova matéria
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Mais ações: ${objetivo.nome}`}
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
                Editar nome e data da prova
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
                onSelect={() => {
                  if (objetivo.ativo) setDialogo('arquivar')
                  else void executar(() => desarquivarObjetivo(objetivo.id))
                }}
              >
                {objetivo.ativo ? <ArchiveIcon /> : <ArchiveRestoreIcon />}
                {objetivo.ativo ? 'Arquivar' : 'Desarquivar'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {materias.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma matéria neste objetivo.</p>
      ) : (
        <ul aria-label={`Matérias de ${objetivo.nome}`} className="grid gap-2">
          {materias.map((materia, indice) => (
            <ItemMateria
              key={materia.id}
              materia={materia}
              objetivo={objetivo}
              topicos={topicosPorMateria.get(materia.id) ?? []}
              situacoes={situacoes}
              peso={pesos.get(materia.id) ?? null}
              hoje={hoje}
              primeira={indice === 0}
              ultima={indice === materias.length - 1}
              mostrarArquivados={mostrarArquivados}
              executar={executar}
            />
          ))}
        </ul>
      )}

      {dialogo === 'editar' && <DialogoObjetivo objetivo={objetivo} onFechar={fechar} />}
      {dialogo === 'nova-materia' && (
        <DialogoMateria objetivo={objetivo} corInicial={corNovaMateria} onFechar={fechar} />
      )}
      {dialogo === 'arquivar' && (
        <ConfirmarArquivamento
          nome={objetivo.nome}
          materiasAtivas={ativas.length}
          onFechar={fechar}
          onConfirmar={() => {
            void executar(() => arquivarObjetivo(objetivo.id))
          }}
        />
      )}
    </li>
  )
}
