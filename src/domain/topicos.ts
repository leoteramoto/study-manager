// Tópicos, teoria e revisões (RN64–RN70). Funções puras. A próxima revisão e o
// percentual visto são sempre calculados, nunca gravados.
import { z } from 'zod'
import { normalizarNome } from './codigo'
import { somarDias } from './tempo'

export const LIMITES_TOPICO = { titulo: 500, codigo: 30 } as const
export const PRIORIDADES = ['alta', 'media', 'baixa'] as const

export const MAXIMO_INTERVALOS = 10
/** Intervalos das revisões, em dias depois da teoria (RN68). */
export const esquemaIntervalos = z
  .array(
    z
      .number()
      .int('Use números inteiros de dias.')
      .min(1, 'O menor intervalo é 1 dia.')
      .max(365, 'O maior intervalo é 365 dias.'),
  )
  .min(1, 'Informe pelo menos um intervalo.')
  .max(MAXIMO_INTERVALOS, `Informe no máximo ${MAXIMO_INTERVALOS} intervalos.`)
  .refine(
    (dias) => dias.every((dia, i) => i === 0 || dia > (dias[i - 1] ?? 0)),
    'Coloque os intervalos em ordem crescente, sem repetir.',
  )

/** "1, 7, 30" → `[1, 7, 30]`; `null` se houver algo que não seja número inteiro. */
export function interpretarIntervalos(texto: string): number[] | null {
  const partes = texto.split(/[,;\s]+/).filter((parte) => parte !== '')
  return partes.every((parte) => /^\d{1,4}$/.test(parte)) ? partes.map(Number) : null
}

const textoOuNulo = (maximo: number, mensagem: string) =>
  z
    .string()
    .transform((texto) => normalizarNome(texto))
    .pipe(z.string().max(maximo, mensagem))
    .transform((texto) => (texto === '' ? null : texto))

export const esquemaTopico = z.object({
  titulo: z
    .string()
    .transform(normalizarNome)
    .pipe(
      z
        .string()
        .min(1, 'Informe o título.')
        .max(
          LIMITES_TOPICO.titulo,
          `O título deve ter no máximo ${LIMITES_TOPICO.titulo} caracteres.`,
        ),
    ),
  codigo: textoOuNulo(
    LIMITES_TOPICO.codigo,
    `O código deve ter no máximo ${LIMITES_TOPICO.codigo} caracteres.`,
  ),
  prioridade: z.enum(PRIORIDADES).nullable(),
})
export type DadosTopico = z.input<typeof esquemaTopico>

/** Compara títulos sem maiúsculas, acentos nem pontuação (RN64). */
export function chaveTitulo(titulo: string): string {
  const chave = titulo
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
  // Título só com símbolos: sem isso, todos eles seriam "iguais".
  return chave === '' ? normalizarNome(titulo) : chave
}

export interface ListaColada {
  novos: string[]
  /** Já existem na matéria ou se repetem na própria lista. */
  repetidos: string[]
  longos: string[]
}

/** Um tópico por linha; ignora linhas vazias e separa os repetidos (RN64). */
export function interpretarLista(texto: string, existentes: readonly string[]): ListaColada {
  const vistos = new Set(existentes.map(chaveTitulo))
  const lista: ListaColada = { novos: [], repetidos: [], longos: [] }
  for (const linha of texto.split(/\r?\n/)) {
    const titulo = normalizarNome(linha)
    if (titulo === '') continue
    const chave = chaveTitulo(titulo)
    if (titulo.length > LIMITES_TOPICO.titulo) lista.longos.push(titulo)
    else if (vistos.has(chave)) lista.repetidos.push(titulo)
    else {
      vistos.add(chave)
      lista.novos.push(titulo)
    }
  }
  return lista
}

export interface MarcacaoParaCalculo {
  topicoId: string
  tipo: 'teoria' | 'revisao'
  data: string
  excluidoEm: string | null
}

export interface SituacaoTopico {
  /** Data da teoria; `null` = ainda não visto. */
  teoriaEm: string | null
  /** Datas das revisões que contam, em ordem. */
  revisoes: string[]
  /** Próxima revisão; `null` sem teoria ou com todas feitas. */
  proximaRevisaoEm: string | null
}

const NAO_VISTO: SituacaoTopico = { teoriaEm: null, revisoes: [], proximaRevisaoEm: null }

/**
 * Situação de um tópico (RN68, RN69). A primeira revisão conta da teoria; as
 * seguintes, da revisão anterior feita, com a diferença entre os intervalos.
 * Duas marcações no mesmo dia (ex.: uma em cada aparelho) contam uma vez.
 */
export function calcularSituacao(
  marcacoes: readonly MarcacaoParaCalculo[],
  intervalos: readonly number[],
): SituacaoTopico {
  const validas = marcacoes.filter((m) => m.excluidoEm === null)
  const teoriaEm = validas
    .filter((m) => m.tipo === 'teoria')
    .map((m) => m.data)
    .sort()[0]
  if (teoriaEm === undefined) return NAO_VISTO
  const revisoes = [
    ...new Set(validas.filter((m) => m.tipo === 'revisao' && m.data > teoriaEm).map((m) => m.data)),
  ].sort()
  const feitas = revisoes.length
  const intervalo = intervalos[feitas]
  if (intervalo === undefined) return { teoriaEm, revisoes, proximaRevisaoEm: null }
  const base = revisoes[feitas - 1] ?? teoriaEm
  const dias = intervalo - (intervalos[feitas - 1] ?? 0)
  return { teoriaEm, revisoes, proximaRevisaoEm: somarDias(base, dias) }
}

/** Situação de cada tópico que tem marcação; os demais não foram vistos. */
export function calcularSituacoes(
  marcacoes: readonly MarcacaoParaCalculo[],
  intervalos: readonly number[],
): Map<string, SituacaoTopico> {
  const porTopico = new Map<string, MarcacaoParaCalculo[]>()
  for (const marcacao of marcacoes) {
    const lista = porTopico.get(marcacao.topicoId)
    if (lista) lista.push(marcacao)
    else porTopico.set(marcacao.topicoId, [marcacao])
  }
  return new Map([...porTopico].map(([id, lista]) => [id, calcularSituacao(lista, intervalos)]))
}

export function situacaoDe(
  situacoes: ReadonlyMap<string, SituacaoTopico>,
  topicoId: string,
): SituacaoTopico {
  return situacoes.get(topicoId) ?? NAO_VISTO
}

/** A revisão vence hoje ou já passou do dia (RN70). */
export function revisaoVencida(situacao: SituacaoTopico, hoje: string): boolean {
  return situacao.proximaRevisaoEm !== null && situacao.proximaRevisaoEm <= hoje
}

/** % de tópicos vistos, para baixo: só mostra 100% com todos vistos (RN66). */
export function percentualVisto(vistos: number, total: number): number | null {
  return total === 0 ? null : Math.floor((vistos * 100) / total)
}
