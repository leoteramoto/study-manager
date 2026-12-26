// Junção dos tópicos, marcações e questões de dois aparelhos (Fase 10, RN98).
// Segue as regras da junção de cadastros e registros (RN55–RN57).
import type { DadosBackup } from './backup'
import { chaveTitulo } from './topicos'

type Topico = DadosBackup['topicos'][number]

function porCriacao(a: Topico, b: Topico): number {
  const diferenca = Date.parse(a.criadoEm) - Date.parse(b.criadoEm)
  if (diferenca !== 0) return diferenca
  return a.id < b.id ? -1 : 1
}

/**
 * Une os ids equivalentes das duas versões de cada tópico. Um id reivindicado
 * por dois tópicos diferentes fica com o criado primeiro.
 */
function reunirEquivalentes(
  topicos: ReadonlyMap<string, Topico>,
  lados: readonly (readonly Topico[])[],
): Map<string, string> {
  const donos = new Map<string, string>()
  for (const { id, idsEquivalentes } of lados.flat()) {
    const topico = topicos.get(id)
    if (!topico) continue
    for (const equivalente of idsEquivalentes) {
      const atual = topicos.get(donos.get(equivalente) ?? '')
      if (!atual || porCriacao(topico, atual) < 0) donos.set(equivalente, id)
    }
  }
  return donos
}

/** Tópico que fica, seguindo as ligações. Num ciclo, fica o criado primeiro. */
function seguir(
  id: string,
  donos: ReadonlyMap<string, string>,
  topicos: ReadonlyMap<string, Topico>,
): string {
  const caminho = [id]
  for (;;) {
    const dono = donos.get(caminho[caminho.length - 1] ?? '')
    if (dono === undefined) return caminho[caminho.length - 1] ?? id
    const volta = caminho.indexOf(dono)
    if (volta >= 0) {
      const ciclo = caminho.slice(volta).flatMap((item) => topicos.get(item) ?? [])
      return [...ciclo].sort(porCriacao)[0]?.id ?? id
    }
    caminho.push(dono)
  }
}

/**
 * Tópicos repetidos viram um só: os ligados por ids equivalentes e os de mesmo
 * título criados um em cada aparelho, na mesma matéria. `topicos` já é a união
 * dos dois lados. Tira os que saem de `topicos` e devolve id que sai → id que fica.
 */
export function unificarTopicos(
  topicos: Map<string, Topico>,
  lados: readonly (readonly Topico[])[],
): Map<string, string> {
  const donos = reunirEquivalentes(topicos, lados)
  const destino = (id: string) => seguir(id, donos, topicos)

  // Títulos iguais: só quando cada lado conhece no máximo um dos tópicos.
  const conhecidos = lados.map((lado) => new Set(lado.map((t) => destino(t.id))))
  const grupos = new Map<string, Topico[]>()
  for (const topico of topicos.values()) {
    if (destino(topico.id) !== topico.id) continue
    const chave = `${topico.materiaId}|${chaveTitulo(topico.titulo)}`
    const grupo = grupos.get(chave)
    if (grupo) grupo.push(topico)
    else grupos.set(chave, [topico])
  }
  const porTitulo = new Map<string, string>()
  for (const grupo of grupos.values()) {
    if (grupo.length === 1) continue
    if (conhecidos.some((ids) => grupo.filter((t) => ids.has(t.id)).length > 1)) continue
    const [fica, ...saem] = [...grupo].sort(porCriacao)
    for (const sai of saem) if (fica) porTitulo.set(sai.id, fica.id)
  }

  const final = (id: string) => {
    const ligado = destino(id)
    return porTitulo.get(ligado) ?? ligado
  }
  const equivalentes = new Map<string, Set<string>>()
  const mapa = new Map<string, string>()
  for (const id of new Set([...topicos.keys(), ...donos.keys()])) {
    const fica = final(id)
    if (fica === id) continue
    const ids = equivalentes.get(fica)
    if (ids) ids.add(id)
    else equivalentes.set(fica, new Set([id]))
    if (topicos.has(id)) mapa.set(id, fica)
  }
  for (const sai of mapa.keys()) topicos.delete(sai)
  for (const [id, topico] of topicos) {
    topicos.set(id, { ...topico, idsEquivalentes: [...(equivalentes.get(id) ?? [])].sort() })
  }
  return mapa
}
