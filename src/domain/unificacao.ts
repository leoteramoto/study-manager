// Cadastros repetidos em dois aparelhos viram um só (RN57, RN98). A mesma regra
// vale para objetivos, matérias e tópicos: primeiro os ids equivalentes, que
// guardam as uniões já feitas; depois a chave (sigla, código ou título).

/** O que a unificação precisa saber de uma linha. */
export interface LinhaUnificavel {
  id: string
  /** Outros ids da mesma linha, de uniões anteriores. */
  idsEquivalentes: string[]
  criadoEm: string
}

export interface Unificacao {
  /** Id que sai → id que fica. */
  mapa: Map<string, string>
  /** Grupo que não pode ser unificado com segurança; só com `recusar`. */
  conflito: string[] | null
}

/**
 * Linhas com a mesma chave quando um dos aparelhos já conhece as duas:
 * `unificar` (a chave é imutável), `recusar` (são cadastros diferentes e a chave
 * é única) ou `manter` as duas (a chave pode repetir).
 */
export type SeJaConhecidas = 'unificar' | 'recusar' | 'manter'

export function porCriacao(
  a: { id: string; criadoEm: string },
  b: { id: string; criadoEm: string },
): number {
  const diferenca = Date.parse(a.criadoEm) - Date.parse(b.criadoEm)
  if (diferenca !== 0) return diferenca
  return a.id < b.id ? -1 : 1
}

/**
 * Une os ids equivalentes das duas versões de cada linha. Um id reivindicado
 * por duas linhas diferentes fica com a criada primeiro.
 */
function reunirEquivalentes<T extends LinhaUnificavel>(
  linhas: ReadonlyMap<string, T>,
  lados: readonly (readonly T[])[],
): Map<string, string> {
  const donos = new Map<string, string>()
  for (const { id, idsEquivalentes } of lados.flat()) {
    const linha = linhas.get(id)
    if (!linha) continue
    for (const equivalente of idsEquivalentes) {
      const atual = linhas.get(donos.get(equivalente) ?? '')
      if (!atual || porCriacao(linha, atual) < 0) donos.set(equivalente, id)
    }
  }
  return donos
}

/** Linha que fica, seguindo as ligações. Num ciclo, fica a criada primeiro. */
function seguir(
  id: string,
  donos: ReadonlyMap<string, string>,
  linhas: ReadonlyMap<string, LinhaUnificavel>,
): string {
  const caminho = [id]
  for (;;) {
    const dono = donos.get(caminho[caminho.length - 1] ?? '')
    if (dono === undefined) return caminho[caminho.length - 1] ?? id
    const volta = caminho.indexOf(dono)
    if (volta >= 0) {
      const ciclo = caminho.slice(volta).flatMap((item) => linhas.get(item) ?? [])
      return [...ciclo].sort(porCriacao)[0]?.id ?? id
    }
    caminho.push(dono)
  }
}

/**
 * Linhas repetidas viram uma só: as ligadas por ids equivalentes e as de mesma
 * chave criadas uma em cada aparelho. `linhas` já é a união dos dois lados. Tira
 * as que saem de `linhas` e grava os ids delas na que fica: assim a união vale
 * também depois que uma delas muda de nome.
 */
export function unificar<T extends LinhaUnificavel>(
  linhas: Map<string, T>,
  lados: readonly (readonly T[])[],
  chave: (linha: T) => string,
  seJaConhecidas: SeJaConhecidas,
): Unificacao {
  const donos = reunirEquivalentes(linhas, lados)
  const destino = (id: string) => seguir(id, donos, linhas)

  const conhecidos = lados.map((lado) => new Set(lado.map((linha) => destino(linha.id))))
  const grupos = new Map<string, T[]>()
  for (const linha of linhas.values()) {
    if (destino(linha.id) !== linha.id) continue
    const grupo = grupos.get(chave(linha))
    if (grupo) grupo.push(linha)
    else grupos.set(chave(linha), [linha])
  }
  const porChave = new Map<string, string>()
  for (const grupo of grupos.values()) {
    if (grupo.length === 1) continue
    if (
      seJaConhecidas !== 'unificar' &&
      conhecidos.some((ids) => grupo.filter((linha) => ids.has(linha.id)).length > 1)
    ) {
      if (seJaConhecidas === 'manter') continue
      return { mapa: new Map(), conflito: grupo.map((linha) => linha.id) }
    }
    const [fica, ...saem] = [...grupo].sort(porCriacao)
    for (const sai of saem) if (fica) porChave.set(sai.id, fica.id)
  }

  const final = (id: string) => {
    const ligado = destino(id)
    return porChave.get(ligado) ?? ligado
  }
  const equivalentes = new Map<string, Set<string>>()
  const mapa = new Map<string, string>()
  for (const id of new Set([...linhas.keys(), ...donos.keys()])) {
    const fica = final(id)
    if (fica === id) continue
    const ids = equivalentes.get(fica)
    if (ids) ids.add(id)
    else equivalentes.set(fica, new Set([id]))
    if (linhas.has(id)) mapa.set(id, fica)
  }
  for (const sai of mapa.keys()) linhas.delete(sai)
  for (const [id, linha] of linhas) {
    linhas.set(id, { ...linha, idsEquivalentes: [...(equivalentes.get(id) ?? [])].sort() })
  }
  return { mapa, conflito: null }
}
