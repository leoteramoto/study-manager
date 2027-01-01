// Linhas do edital (RN108): junta os pedaços de texto do PDF em linhas, tira
// cabeçalhos e rodapés e marca onde cada parágrafo acaba. Funções puras.

/** Pedaço de texto como o PDF o guarda: posição em pontos, `y` cresce para cima. */
export interface PedacoTexto {
  texto: string
  x: number
  y: number
  largura: number
}

export interface LinhaEdital {
  /** `null` quando o texto foi colado. */
  pagina: number | null
  /** Colunas de uma tabela ficam separadas por tabulação. */
  texto: string
  /** A linha acaba antes da margem ou tem um espaço depois: fim de parágrafo. */
  fimParagrafo: boolean
}

/** Distância, em pontos, a partir da qual dois pedaços são colunas diferentes. */
const DISTANCIA_COLUNA = 25
const DISTANCIA_ESPACO = 1.5
const MESMA_LINHA = 3

interface LinhaPosicionada {
  texto: string
  y: number
  inicio: number
  fim: number
}

function limparEspacos(texto: string): string {
  return texto
    .normalize('NFC')
    .replace(/\u00ad/g, '')
    .replace(/[^\S\t]+/g, ' ')
    .replace(/ *\t[\t ]*/g, '\t')
    .trim()
}

function montarPagina(pedacos: readonly PedacoTexto[]): LinhaPosicionada[] {
  const grupos: { y: number; pedacos: PedacoTexto[] }[] = []
  for (const pedaco of pedacos) {
    if (pedaco.texto === '') continue
    const grupo = grupos.find((g) => Math.abs(g.y - pedaco.y) < MESMA_LINHA)
    if (grupo) grupo.pedacos.push(pedaco)
    else grupos.push({ y: pedaco.y, pedacos: [pedaco] })
  }
  return grupos
    .sort((a, b) => b.y - a.y)
    .flatMap(({ y, pedacos: daLinha }) => {
      daLinha.sort((a, b) => a.x - b.x)
      let texto = ''
      let fim: number | null = null
      for (const pedaco of daLinha) {
        if (fim !== null) {
          const vao = pedaco.x - fim
          if (vao > DISTANCIA_COLUNA) texto += '\t'
          else if (vao > DISTANCIA_ESPACO) texto += ' '
        }
        texto += pedaco.texto
        if (pedaco.texto.trim() !== '' || fim === null) fim = pedaco.x + pedaco.largura
      }
      const limpo = limparEspacos(texto)
      const inicio = daLinha[0]?.x ?? 0
      return limpo === '' ? [] : [{ texto: limpo, y, inicio, fim: fim ?? inicio }]
    })
}

function mediana(valores: readonly number[]): number {
  return [...valores].sort((a, b) => a - b)[Math.floor(valores.length / 2)] ?? 0
}

function percentil95(valores: readonly number[]): number {
  return [...valores].sort((a, b) => a - b)[Math.floor(valores.length * 0.95)] ?? 0
}

/** Largura que a primeira palavra da linha seguinte ocuparia no fim desta. */
function primeiraPalavra(texto: string): number {
  return (/^\S+/.exec(texto)?.[0].length ?? 0) + 1
}

/** O texto de uma linha sem os números: cabeçalho e rodapé só mudam neles. */
const semNumeros = (texto: string) => texto.replace(/\d+/g, '#')

/** Texto que se repete em boa parte das páginas (cabeçalho, rodapé, assinatura). */
function repetidas(paginas: readonly LinhaPosicionada[][]): ReadonlySet<string> {
  if (paginas.length < 4) return new Set()
  const vezes = new Map<string, number>()
  for (const pagina of paginas) {
    for (const texto of new Set(pagina.map((linha) => semNumeros(linha.texto)))) {
      vezes.set(texto, (vezes.get(texto) ?? 0) + 1)
    }
  }
  return new Set([...vezes].flatMap(([texto, n]) => (n >= paginas.length * 0.4 ? [texto] : [])))
}

/** Linhas de um PDF, na ordem de leitura, sem cabeçalho, rodapé nem número de página. */
export function montarLinhas(paginasPdf: readonly (readonly PedacoTexto[])[]): LinhaEdital[] {
  const paginas = paginasPdf.map(montarPagina)
  const fora = repetidas(paginas)
  return paginas.flatMap((todas, indice) => {
    const linhas = todas.filter(
      ({ texto }) =>
        !fora.has(semNumeros(texto)) &&
        !/^\d{1,3}$/.test(texto) &&
        // Rodapé de um anexo, traço de separação e "º" solto acima da linha.
        !/P[áa]gina\s+\d+\s+de\s+\d+$/.test(texto) &&
        !/^(?:_{5,}|[oaºª°](?:\s+[oaºª°])*)$/.test(texto),
    )
    const margem = percentil95(linhas.map((linha) => linha.fim))
    const vaos = linhas.slice(1).map((linha, i) => (linhas[i]?.y ?? 0) - linha.y)
    const vaoComum = mediana(vaos)
    return linhas.map((linha, i) => {
      const seguinte = linhas[i + 1]
      const porLetra = (linha.fim - linha.inicio) / linha.texto.length
      const palavra = seguinte ? primeiraPalavra(seguinte.texto) * porLetra : porLetra * 12
      return {
        pagina: indice + 1,
        texto: linha.texto,
        fimParagrafo:
          linha.fim + palavra < margem || (vaoComum > 0 && (vaos[i] ?? 0) > vaoComum * 1.6),
      }
    })
  })
}

/** Linhas de um texto colado. */
export function linhasDeTexto(texto: string): LinhaEdital[] {
  const brutas = texto.split(/\r?\n/).map(limparEspacos)
  const largura = percentil95(brutas.filter(Boolean).map((linha) => linha.length))
  return brutas.flatMap((linha, i) => {
    if (linha === '' || /^\d{1,3}$/.test(linha)) return []
    const seguinte = brutas[i + 1] ?? ''
    return [
      {
        pagina: null,
        texto: linha,
        fimParagrafo: seguinte === '' || linha.length + primeiraPalavra(seguinte) < largura * 0.95,
      },
    ]
  })
}
