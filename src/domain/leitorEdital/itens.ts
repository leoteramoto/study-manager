// Separa o conteúdo de uma matéria em itens (RN109) e os agrupa em tópicos
// (RN110). Funções puras.
import { normalizarNome } from '../codigo'
import { chaveTitulo, LIMITES_TOPICO } from '../topicos'

export interface ItemEdital {
  /** Numeração do edital ("1.2"); `null` quando ele não numera. */
  codigo: string | null
  /** 1 = item principal. */
  nivel: number
  titulo: string
}

export interface ItensLidos {
  itens: ItemEdital[]
  /** Texto antes do item 1, por exemplo o nome da lei. */
  introducao: string | null
  /** Observação no fim da matéria, que não é um tópico. */
  observacao: string | null
  /** Onde a numeração do edital pula ou volta: "5 → 1.6". */
  saltos: string[]
}

type Numero = readonly number[]
type Relacao = 'sequencia' | 'salto' | null

/** O número `b` pode vir logo depois do `a`? */
function relacao(a: Numero | null, b: Numero, principal: number): Relacao {
  const [primeiro = 0] = b
  if (!a) return b.length === 1 && primeiro === 1 ? 'sequencia' : null
  const base = b.slice(0, -1)
  const ultimo = b[b.length - 1] ?? 0
  if (base.every((parte, i) => parte === a[i])) {
    if (b.length === a.length + 1 && ultimo === 1) return 'sequencia'
    if (b.length <= a.length && ultimo === (a[b.length - 1] ?? 0) + 1) return 'sequencia'
  }
  if (b.length === 1) {
    return primeiro === principal + 1 || primeiro === principal + 2 ? 'salto' : null
  }
  // Subitem fora de ordem: erro de numeração do edital, comum e inofensivo.
  return primeiro >= 1 && primeiro <= principal + 1 ? 'salto' : null
}

const INTRODUCAO_LONGA = 200
const NUMERO = /(^|\s)(\d{1,2}(?:\.\d{1,2})*)\.?(?=\s+\S)/g
const ABREVIACAO = /(?:^|[\s(])(?:arts?|n|nº|inc|cap|dr|dra|prof|p|fl|vol|ed)\.$/i
const INICIO_FRASE = /^["“'(]?\p{Lu}/u

function semPontoFinal(texto: string): string {
  return texto
    .trim()
    .replace(/[.;:,]+$/, '')
    .trim()
}

function lerNumerados(texto: string): ItensLidos {
  const lidos: ItensLidos = { itens: [], introducao: null, observacao: null, saltos: [] }
  let atual: Numero | null = null
  let principal = 0
  let inicio = 0
  const fechar = (fim: number) => {
    const trecho = texto.slice(inicio, fim).trim()
    const ultimo = lidos.itens.at(-1)
    if (ultimo) ultimo.titulo = trecho
    else if (trecho !== '') lidos.introducao = trecho
  }
  for (const achado of texto.matchAll(NUMERO)) {
    const [inteiro, espaco = '', codigo = ''] = achado
    const posicao = achado.index + espaco.length
    const antes = texto.slice(0, posicao).trimEnd()
    const depois = texto.slice(achado.index + inteiro.length).trimStart()
    const numero = codigo.split('.').map(Number)
    const tipo = relacao(atual, numero, principal)
    const aposFrase = antes === '' || (/[.;:?!)]$/.test(antes) && !ABREVIACAO.test(antes))
    const maiuscula = INICIO_FRASE.test(depois)
    // Sem pontuação antes, só um subitem em sequência e com maiúscula é aceito.
    const aceito =
      tipo === 'sequencia'
        ? aposFrase || (numero.length > 1 && maiuscula) || /^[-–—]\s+\p{Lu}/u.test(depois)
        : tipo === 'salto' && aposFrase && maiuscula
    if (!aceito) continue
    fechar(posicao)
    if (tipo === 'salto') lidos.saltos.push(`${(atual ?? []).join('.')} → ${codigo}`)
    lidos.itens.push({ codigo, nivel: numero.length, titulo: '' })
    inicio = achado.index + inteiro.length
    atual = numero
    if (numero.length === 1 || tipo === 'sequencia') principal = numero[0] ?? principal
    else if (numero[0] === principal + 1) principal++
  }
  fechar(texto.length)
  return lidos
}

/** Conteúdo em texto corrido: um item por frase ou, se houver poucas, por ";". */
function lerCorrido(texto: string): ItemEdital[] {
  const partes: string[] = []
  let inicio = 0
  for (const achado of texto.matchAll(/[.;]\s+(?=["“(]?[\p{Lu}\d])/gu)) {
    const fim = achado.index + 1
    if (achado[0].startsWith(';') || ABREVIACAO.test(texto.slice(inicio, fim))) continue
    partes.push(texto.slice(inicio, fim))
    inicio = fim
  }
  partes.push(texto.slice(inicio))
  const porPontoVirgula = texto.split(';')
  const escolhidas = partes.length <= 2 && porPontoVirgula.length > 3 ? porPontoVirgula : partes
  return escolhidas.map((parte) => ({ codigo: null, nivel: 1, titulo: parte }))
}

/** Lê o conteúdo de uma matéria, numerado ou em texto corrido. */
export function lerItens(conteudo: string): ItensLidos {
  const observacao = /(?:^|[.;]\s+)(Observa(?:ção|ções):\s.+)$/su.exec(conteudo)
  const texto = observacao
    ? conteudo.slice(0, conteudo.length - (observacao[1]?.length ?? 0)).trim()
    : conteudo.trim()
  let lidos = lerNumerados(texto)
  // Um "1" perdido num texto corrido não faz dele uma lista numerada.
  if (lidos.itens.length === 0 || (lidos.itens.length === 1 && (lidos.introducao ?? '') !== '')) {
    lidos = { itens: lerCorrido(texto), introducao: null, observacao: null, saltos: [] }
  }
  // Um trecho longo antes do item 1 é conteúdo: vira tópico, não só descrição.
  if ((lidos.introducao ?? '').length > INTRODUCAO_LONGA) {
    lidos.itens.unshift(...lerCorrido(lidos.introducao ?? ''))
    lidos.introducao = null
  }
  return {
    ...lidos,
    introducao: lidos.introducao && semPontoFinal(lidos.introducao),
    observacao: observacao?.[1] ?? null,
    itens: lidos.itens
      .map((item) => ({ ...item, titulo: semPontoFinal(item.titulo.replace(/^\s*[-–—]\s+/, '')) }))
      .filter((item) => item.titulo !== ''),
  }
}

export type Detalhe = 1 | 2 | 3
export const DETALHE_PADRAO: Detalhe = 2

export interface TopicoLido {
  codigo: string | null
  titulo: string
}

/** "1.2 Crase" → código e título; `null` para linha vazia. */
export function lerLinhaTopico(linha: string): TopicoLido | null {
  const texto = normalizarNome(linha)
  if (texto === '') return null
  const numerado = /^(\d{1,2}(?:\.\d{1,2})*)\.?\s+(\S.*)$/.exec(texto)
  return { codigo: numerado?.[1] ?? null, titulo: numerado?.[2] ?? texto }
}

/** Tamanho das partes: sobra espaço para o número que separa títulos iguais. */
const TAMANHO_PARTE = LIMITES_TOPICO.titulo - 20

/** Divide um texto longo demais para um título, sem perder nada. */
function dividirTexto(texto: string): string[] {
  const partes: string[] = []
  let resto = texto
  while (resto.length > LIMITES_TOPICO.titulo) {
    const trecho = resto.slice(0, TAMANHO_PARTE)
    const corte = Math.max(trecho.lastIndexOf('; '), trecho.lastIndexOf('. '))
    const fim = corte > 100 ? corte + 1 : Math.max(trecho.lastIndexOf(' '), 100)
    partes.push(semPontoFinal(resto.slice(0, fim)))
    resto = resto.slice(fim).trim()
  }
  return [...partes, resto].filter((parte) => parte !== '')
}

interface No extends ItemEdital {
  filhos: No[]
  pai: No | null
}

function montarArvore(itens: readonly ItemEdital[]): No[] {
  const raizes: No[] = []
  const caminho: No[] = []
  for (const item of itens) {
    while ((caminho.at(-1)?.nivel ?? 0) >= item.nivel) caminho.pop()
    const pai = caminho.at(-1) ?? null
    const no: No = { ...item, filhos: [], pai }
    ;(pai?.filhos ?? raizes).push(no)
    caminho.push(no)
  }
  return raizes
}

function textoCompleto({ titulo, filhos }: No): string {
  return filhos.length === 0 ? titulo : `${titulo}: ${filhos.map(textoCompleto).join('; ')}`
}

function profundidade(no: No): number {
  return no.pai ? profundidade(no.pai) + 1 : 1
}

/**
 * Tópicos até o nível pedido (RN110). O que é mais profundo entra no título do
 * item acima; se não couber, fica separado. Um título repetido na matéria ganha
 * o nome do item acima, para os dois não se confundirem.
 */
export function agruparItens(itens: readonly ItemEdital[], detalhe: Detalhe): TopicoLido[] {
  const escolhidos: { no: No; titulo: string }[] = []
  const visitar = (no: No) => {
    const inteiro = textoCompleto(no)
    const juntar =
      no.filhos.length > 0 && detalhe < 3 && profundidade(no) >= detalhe
        ? inteiro.length <= LIMITES_TOPICO.titulo
        : false
    escolhidos.push({ no, titulo: juntar ? inteiro : no.titulo })
    if (!juntar) no.filhos.forEach(visitar)
  }
  montarArvore(itens).forEach(visitar)

  const vezes = new Map<string, number>()
  for (const { titulo } of escolhidos) {
    const chave = chaveTitulo(titulo)
    vezes.set(chave, (vezes.get(chave) ?? 0) + 1)
  }
  const usados = new Set<string>()
  return escolhidos.flatMap(({ no, titulo }) => {
    const repetido = (vezes.get(chaveTitulo(titulo)) ?? 0) > 1
    const completo = repetido && no.pai ? `${no.pai.titulo}: ${titulo}` : titulo
    return dividirTexto(completo).map((parte) => {
      let unico = parte
      for (let n = 2; usados.has(chaveTitulo(unico)); n++) {
        const sufixo = ` (${no.codigo && n === 2 ? no.codigo : String(n)})`
        unico = parte.slice(0, LIMITES_TOPICO.titulo - sufixo.length) + sufixo
      }
      usados.add(chaveTitulo(unico))
      const { codigo } = no
      return {
        codigo: codigo && codigo.length <= LIMITES_TOPICO.codigo ? codigo : null,
        titulo: unico,
      }
    })
  })
}
