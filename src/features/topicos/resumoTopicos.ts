import type { Topico } from '@/db/tipos'
import { percentualVisto, situacaoDe, type SituacaoTopico } from '@/domain/topicos'

/** "12 de 40 tópicos vistos (30%)", só com os tópicos ativos (RN66). */
export function contarVistos(
  topicos: readonly Topico[],
  situacoes: ReadonlyMap<string, SituacaoTopico>,
) {
  const ativos = topicos.filter((t) => t.ativo)
  const vistos = ativos.filter((t) => situacaoDe(situacoes, t.id).teoriaEm !== null).length
  const percentual = percentualVisto(vistos, ativos.length)
  const texto =
    percentual === null
      ? 'Sem tópicos'
      : `${vistos} de ${ativos.length} ${ativos.length === 1 ? 'tópico visto' : 'tópicos vistos'} (${percentual}%)`
  return { texto, percentual }
}
