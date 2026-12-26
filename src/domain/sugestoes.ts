// "O que estudar agora" (RN78–RN80) e "Revisões de hoje" (RN70). Funções puras.
import type { LinhaPlanejamento } from './calculos'
import { type CotaMateria, ordenarPorRitmo, type Ritmo } from './semana'
import { revisaoVencida, situacaoDe, type SituacaoTopico } from './topicos'

export interface TopicoParaSugestao {
  id: string
  materiaId: string
  titulo: string
  ordem: number
  ativo: boolean
}

export interface RevisaoPendente<T extends TopicoParaSugestao = TopicoParaSugestao> {
  topico: T
  venceEm: string
  /** Quantas já foram feitas: a pendente é a seguinte. */
  feitas: number
}

/** Revisões que vencem hoje e atrasadas, da mais antiga para a mais nova. */
export function listarRevisoes<T extends TopicoParaSugestao>(
  topicos: readonly T[],
  situacoes: ReadonlyMap<string, SituacaoTopico>,
  hoje: string,
): RevisaoPendente<T>[] {
  return topicos
    .flatMap((topico): RevisaoPendente<T>[] => {
      const situacao = situacaoDe(situacoes, topico.id)
      if (!topico.ativo || !revisaoVencida(situacao, hoje)) return []
      return [
        { topico, venceEm: situacao.proximaRevisaoEm ?? hoje, feitas: situacao.revisoes.length },
      ]
    })
    .sort((a, b) =>
      a.venceEm === b.venceEm ? a.topico.ordem - b.topico.ordem : a.venceEm < b.venceEm ? -1 : 1,
    )
}

/** Tópicos ainda não vistos da matéria, na ordem de estudo. */
export function topicosNaoVistos<T extends TopicoParaSugestao>(
  topicos: readonly T[],
  materiaId: string,
  situacoes: ReadonlyMap<string, SituacaoTopico>,
): T[] {
  return topicos
    .filter(
      (t) => t.ativo && t.materiaId === materiaId && situacaoDe(situacoes, t.id).teoriaEm === null,
    )
    .sort((a, b) => a.ordem - b.ordem)
}

export interface Sugestao<T extends TopicoParaSugestao = TopicoParaSugestao> {
  linha: LinhaPlanejamento
  motivo: 'revisao' | 'cota' | 'adiantar'
  /** A revisar ou o próximo não visto; `null` = matéria sem tópicos, ou todos vistos. */
  topico: T | null
  /** Só em `revisao`. */
  venceEm: string | null
}

export interface EntradaSugestoes<T extends TopicoParaSugestao> {
  /** Matérias do planejamento, na ordem da tabela. */
  linhas: readonly LinhaPlanejamento[]
  cotas: readonly CotaMateria[]
  ritmo: Ritmo
  ultimoEstudo: ReadonlyMap<string, string>
  topicos: readonly T[]
  situacoes: ReadonlyMap<string, SituacaoTopico>
  hoje: string
}

/** Primeiro as revisões vencidas, depois a ordem do ritmo; cada matéria uma vez. */
export function sugerirEstudos<T extends TopicoParaSugestao>({
  linhas,
  cotas,
  ritmo,
  ultimoEstudo,
  topicos,
  situacoes,
  hoje,
}: EntradaSugestoes<T>): Sugestao<T>[] {
  const primeiras = new Map<string, RevisaoPendente<T>>()
  for (const revisao of listarRevisoes(topicos, situacoes, hoje)) {
    const { materiaId } = revisao.topico
    if (!primeiras.has(materiaId)) primeiras.set(materiaId, revisao)
  }
  const revisoes = linhas
    .flatMap((linha, posicao) => {
      const revisao = primeiras.get(linha.materiaId)
      return revisao ? [{ linha, posicao, revisao }] : []
    })
    .sort((a, b) => {
      const [vence, outra] = [a.revisao.venceEm, b.revisao.venceEm]
      if (vence !== outra) return vence < outra ? -1 : 1
      return b.linha.peso - a.linha.peso || a.posicao - b.posicao
    })
    .map(({ linha, revisao: { topico, venceEm } }): Sugestao<T> => {
      return { linha, motivo: 'revisao', topico, venceEm }
    })

  const { itens, adiantando } = ordenarPorRitmo(cotas, ritmo, ultimoEstudo)
  const doRitmo = itens
    .filter(({ linha }) => !primeiras.has(linha.materiaId))
    .map(({ linha }): Sugestao<T> => {
      return {
        linha,
        motivo: adiantando ? 'adiantar' : 'cota',
        topico: topicosNaoVistos(topicos, linha.materiaId, situacoes)[0] ?? null,
        venceEm: null,
      }
    })
  return [...revisoes, ...doRitmo]
}
