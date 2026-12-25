import type { Materia, Objetivo, Topico } from '@/db/tipos'
import { contarDias, formatarDataCurta } from '@/domain/tempo'
import type { SituacaoTopico } from '@/domain/topicos'
import type { Executar } from '@/lib/useExecutar'
import { ItemMateria } from './ItemMateria'
import { contarVistos } from './resumoTopicos'

interface Props {
  objetivo: Objetivo
  materias: Materia[]
  topicosPorMateria: ReadonlyMap<string, Topico[]>
  situacoes: ReadonlyMap<string, SituacaoTopico>
  hoje: string
  mostrarArquivados: boolean
  executar: Executar
}

function textoProva(data: string, hoje: string): string {
  const quando = formatarDataCurta(data)
  if (data < hoje) return `Prova em ${quando} (já passou)`
  if (data === hoje) return `Prova hoje, ${quando}`
  const dias = contarDias(hoje, data) - 1
  return `Prova em ${quando} (${dias === 1 ? 'falta 1 dia' : `faltam ${dias} dias`})`
}

export function SecaoObjetivo({
  objetivo,
  materias,
  topicosPorMateria,
  situacoes,
  hoje,
  mostrarArquivados,
  executar,
}: Props) {
  const { texto } = contarVistos(
    materias.flatMap((m) => topicosPorMateria.get(m.id) ?? []),
    situacoes,
  )
  return (
    <section aria-label={objetivo.nome} className="mb-8">
      <h2 className="text-lg font-semibold wrap-break-word">
        {objetivo.nome}{' '}
        <span className="text-sm font-normal text-muted-foreground">{objetivo.sigla}</span>
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        {[texto, objetivo.dataProva && textoProva(objetivo.dataProva, hoje)]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {materias.length === 0 ? (
        <p className="text-sm">Nenhuma matéria ativa. Crie as matérias na tela Cadastro.</p>
      ) : (
        <ul aria-label={`Matérias de ${objetivo.nome}`} className="grid gap-3">
          {materias.map((materia) => (
            <ItemMateria
              key={materia.id}
              materia={materia}
              topicos={topicosPorMateria.get(materia.id) ?? []}
              situacoes={situacoes}
              hoje={hoje}
              mostrarArquivados={mostrarArquivados}
              executar={executar}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
