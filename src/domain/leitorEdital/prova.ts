// O que o edital diz da prova (RN112): questões por matéria, peso, data e
// desconto por erro. Funções puras.
import { dataValida } from '../tempo'
import type { MateriaEdital } from './leitura'
import type { LinhaEdital } from './linhas'
import { SEMELHANCA_MINIMA, semelhancaNomes } from './nomes'

export type Bloco = 'geral' | 'especifico'

export interface LinhaQuadro {
  nome: string
  questoes: number
  /** Pontos de cada questão; `null` quando o quadro não traz a pontuação. */
  peso: number | null
}

export interface QuadroQuestoes {
  /** Texto logo antes do quadro, que diz de qual cargo ele é. */
  contexto: string
  linhas: LinhaQuadro[]
  total: number | null
}

export interface TotalBloco {
  questoes: number | null
  peso: number | null
}

export interface DadosProva {
  dataProva: string | null
  descontoPorErro: number | null
  quadros: QuadroQuestoes[]
  /** Só o total de cada parte da prova, quando não há número por matéria. */
  blocos: Record<Bloco, TotalBloco>
}

const CABECALHO = /disciplina|[áa]rea\s+de\s+conhecimento|mat[ée]ria/i
const QUANTIDADE = /quest[õo]es|itens/i
const PARTE_JUNTO = /^Conhecimentos\s+(?:B[áa]sicos|Gerais|Espec[íi]ficos)\s+(?=\p{Lu}\p{Ll})/u
const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** Parte da prova a que um nome de bloco se refere. */
export function blocoDe(texto: string): Bloco | null {
  if (/espec[íi]fic/i.test(texto)) return 'especifico'
  return /b[áa]sic|gera(?:l|is)|comuns?\b/i.test(texto) ? 'geral' : null
}

function numero(texto: string | undefined): number | null {
  return texto && /^\d+(?:,\d+)?$/.test(texto) ? Number(texto.replace(',', '.')) : null
}

/** "Português⇥15⇥22,5" → nome, questões e pontos por questão. */
function lerLinhaQuadro(texto: string): LinhaQuadro | null {
  const colunas = texto.split('\t').map((coluna) => coluna.trim())
  const primeira = colunas.findIndex((coluna) => numero(coluna) !== null)
  // "Conhecimentos Gerais Raciocínio Lógico": a coluna da parte veio junto.
  const nome = (colunas[primeira - 1] ?? '').replace(PARTE_JUNTO, '')
  // "1,0" é o peso de uma célula mesclada, não a quantidade.
  const questoes = /^\d+$/.test(colunas[primeira] ?? '') ? Number(colunas[primeira]) : null
  if (!/\p{L}{2}/u.test(nome) || questoes === null) return null
  if (!Number.isInteger(questoes) || questoes < 1 || questoes > 300) return null
  const pontos = numero(colunas[primeira + 1])
  // A coluna traz os pontos da matéria ou, em alguns editais, os de cada questão.
  const peso = pontos === null ? null : pontos < questoes / 2 ? pontos : pontos / questoes
  return { nome, questoes, peso: peso !== null && peso > 0 && peso <= 20 ? peso : null }
}

/** Cabeçalho do quadro; "Questões" pode ter ficado na linha de baixo. */
function ehCabecalho(linhas: readonly LinhaEdital[], i: number): boolean {
  const texto = linhas[i]?.texto ?? ''
  if (!texto.includes('\t') || !CABECALHO.test(texto)) return false
  return (
    QUANTIDADE.test(texto) ||
    /^(?:n[ºo°.]*\s*(?:de\s+)?)?quest[õo]es(?:\t|$)/i.test(linhas[i + 1]?.texto ?? '')
  )
}

/** Até 5 linhas antes do quadro, sem entrar no quadro anterior. */
function lerContexto(linhas: readonly LinhaEdital[], cabecalho: number): string {
  const contexto: string[] = []
  for (let i = cabecalho - 1; i >= 0 && contexto.length < 5; i--) {
    const texto = linhas[i]?.texto ?? ''
    if (/^total/i.test(texto) || lerLinhaQuadro(texto)) break
    contexto.unshift(texto)
  }
  return contexto.join(' ')
}

function lerQuadros(linhas: readonly LinhaEdital[]): QuadroQuestoes[] {
  const quadros: QuadroQuestoes[] = []
  for (let i = 0; i < linhas.length; i++) {
    if (!ehCabecalho(linhas, i)) continue
    const quadro: QuadroQuestoes = {
      contexto: lerContexto(linhas, i),
      linhas: [],
      total: null,
    }
    let semNumero = 0
    for (i++; i < linhas.length && semNumero < 4; i++) {
      const texto = linhas[i]?.texto ?? ''
      if (/^total.*\d/i.test(texto)) {
        quadro.total = numero(/\d+/.exec(texto)?.[0])
        break
      }
      if (/^\d+\.\d+/.test(texto) || ehCabecalho(linhas, i)) break
      if (CABECALHO.test(texto) && QUANTIDADE.test(texto)) break
      const linha = lerLinhaQuadro(texto)
      if (linha) quadro.linhas.push(linha)
      semNumero = linha ? 0 : semNumero + 1
    }
    i--
    if (quadro.linhas.length > 0) quadros.push(quadro)
  }
  return quadros
}

function lerBlocos(
  linhas: readonly LinhaEdital[],
  texto: string,
  quadros: readonly QuadroQuestoes[],
): DadosProva['blocos'] {
  const blocos: DadosProva['blocos'] = {
    geral: { questoes: null, peso: null },
    especifico: { questoes: null, peso: null },
  }
  const totais = { geral: new Set<number>(), especifico: new Set<number>() }
  const guardar = (nome: string, questoes: number, peso: number | null) => {
    const bloco = blocoDe(nome)
    if (!bloco) return
    totais[bloco].add(questoes)
    blocos[bloco].questoes ??= questoes
    blocos[bloco].peso ??= peso
  }
  for (const { nome, questoes, peso } of quadros.flatMap((quadro) => quadro.linhas)) {
    if (ehBloco(nome)) guardar(nome, questoes, peso)
  }
  // "Prova objetiva (P1) ⇥ Conhecimentos básicos ⇥ 50"
  for (const linha of linhas) {
    const achado = /(?:^|\t)(conhecimentos\s+[^\t]+)\t(\d{1,3})(?:\t|$)/i.exec(
      linha.texto.replace(PARTE_JUNTO, ''),
    )
    if (achado) guardar(achado[1] ?? '', Number(achado[2]), null)
  }
  const padrao =
    /(\d{1,3})\s+(?:\([^)]{3,40}\)\s+)?(?:quest[õo]es|itens)\s+de\s+(conhecimentos\s+\p{L}+)(?:,?\s+com\s+peso\s+(\d+(?:,\d+)?))?/giu
  for (const [, questoes, nome = '', peso] of texto.matchAll(padrao)) {
    guardar(nome, Number(questoes), numero(peso))
  }
  // Cada cargo com um total diferente: não dá para saber qual vale.
  if (totais.geral.size > 1) blocos.geral.questoes = null
  if (totais.especifico.size > 1) blocos.especifico.questoes = null
  return blocos
}

/** Linha do quadro que fala da parte inteira, não de uma matéria. */
function ehBloco(nome: string): boolean {
  return /^(?:conhecimentos?\s+)?(?:b[áa]sicos?|gerais|geral|espec[íi]ficos?)\b/i.test(nome)
}

function montarData(dia: string, mes: number, ano: string): string | null {
  const data = `${ano}-${String(mes).padStart(2, '0')}-${dia.padStart(2, '0')}`
  return dataValida(data) ? data : null
}

const DATA_NUMERICA = /(\d{1,2})\/(\d{1,2})\/(20\d{2})/
const DATA_EXTENSO = /(\d{1,2})º?\s+de\s+(\p{L}+)\s+de\s+(20\d{2})/u

function acharData(texto: string): string | null {
  const numerica = DATA_NUMERICA.exec(texto)
  if (numerica) return montarData(numerica[1] ?? '', Number(numerica[2]), numerica[3] ?? '')
  const extenso = DATA_EXTENSO.exec(texto)
  const mes = MESES.indexOf(extenso?.[2]?.toLowerCase() ?? '') + 1
  return extenso && mes > 0 ? montarData(extenso[1] ?? '', mes, extenso[3] ?? '') : null
}

function lerData(linhas: readonly LinhaEdital[], texto: string): string | null {
  // Cronograma: "Aplicação das provas ⇥ 18/4/2027", às vezes em duas linhas.
  for (const [i, { texto: linha }] of linhas.entries()) {
    if (!/^(?:\d+\s+)?(?:aplica[çc][ãa]o|realiza[çc][ãa]o)\s+d[ae]s?\s+provas?/i.test(linha))
      continue
    const data = [linha, linhas[i + 1]?.texto ?? '', linhas[i - 1]?.texto ?? '']
      .filter((trecho) => trecho.length < 160)
      .map(acharData)
      .find((achada) => achada !== null)
    if (data) return data
  }
  // Texto corrido: "A Prova Objetiva … serão realizadas … na data provável de …".
  const frase =
    /provas?\s+objetivas?[^.]{0,260}?(?:realizad|aplicad)[ao]s?[^.]{0,160}?(?:data\s+prov[áa]vel\s+de|n?o?\s*dia)\s+(\d{1,2}º?\s+de\s+\p{L}+\s+de\s+20\d{2}|\d{1,2}\/\d{1,2}\/20\d{2})/iu.exec(
      texto,
    )
  return frase ? acharData(frase[1] ?? '') : null
}

function lerDesconto(texto: string): number | null {
  // "70 ÷ (70 – np2) ponto negativo" depende das anulações: vale o ponto cheio.
  const achado = /(?:^|\s)(\d(?:,\d{1,2})?)\s+pontos?\s+negativos?/i.exec(texto)
  const valor = numero(achado?.[1])
  if (valor !== null) return valor > 0 && valor <= 1 ? valor : null
  return /÷[^;]{0,30}ponto\s+negativo/i.test(texto) ? 1 : null
}

export function lerProva(linhas: readonly LinhaEdital[]): DadosProva {
  const texto = linhas.map((linha) => linha.texto.replace(/\t/g, ' ')).join(' ')
  const quadros = lerQuadros(linhas)
  return {
    dataProva: lerData(linhas, texto),
    descontoPorErro: lerDesconto(texto),
    quadros: quadros
      .map((quadro) => ({
        ...quadro,
        linhas: quadro.linhas.filter((linha) => !ehBloco(linha.nome)),
      }))
      .filter((quadro) => quadro.linhas.length > 0),
    blocos: lerBlocos(linhas, texto, quadros),
  }
}

export interface QuestoesMateria {
  questoes: number | null
  /** Peso de cada questão. */
  pesoQuestao: number
  /** Parte da matéria no total do bloco, quando o edital só traz o total. */
  estimativa: number | null
}

export interface QuestoesDoCargo {
  materias: QuestoesMateria[]
  /** Nomes do quadro que não estão no conteúdo programático. */
  semMateria: string[]
}

const PALAVRAS_VAZIAS =
  /^(?:cargos?|demais|especialidades?|conhecimentos?|m[óo]dulo|quadro|seguir)$/i

function palavrasDe(texto: string): Set<string> {
  const todas = texto.toLowerCase().match(/\p{L}{5,}/gu) ?? []
  return new Set(todas.filter((palavra) => !PALAVRAS_VAZIAS.test(palavra)))
}

/** Liga cada linha do quadro à matéria de nome mais parecido. */
function casar(quadro: QuadroQuestoes, materias: readonly MateriaEdital[]) {
  const pares = quadro.linhas
    .flatMap((linha) =>
      materias.map((materia, i) => ({ linha, i, nota: semelhancaNomes(linha.nome, materia.nome) })),
    )
    .filter(({ nota }) => nota >= SEMELHANCA_MINIMA)
    .sort((a, b) => b.nota - a.nota)
  const porMateria = new Map<number, LinhaQuadro>()
  const usadas = new Set<LinhaQuadro>()
  for (const { linha, i } of pares) {
    if (usadas.has(linha) || porMateria.has(i)) continue
    usadas.add(linha)
    porMateria.set(i, linha)
  }
  return { porMateria, sobras: quadro.linhas.filter((linha) => !usadas.has(linha)) }
}

/** Questões e peso das matérias de um cargo (RN112). */
export function questoesDoCargo(
  prova: DadosProva,
  materias: readonly MateriaEdital[],
  cargo: readonly string[] | null,
): QuestoesDoCargo {
  const doCargo = palavrasDe((cargo ?? []).join(' '))
  const candidatos = prova.quadros
    .map((quadro) => {
      const contexto = palavrasDe(quadro.contexto.replace(/^.*?(?=\p{Lu}{4})/u, ''))
      const comuns = [...contexto].filter((palavra) => doCargo.has(palavra)).length
      return { ...casar(quadro, materias), proximidade: comuns - (contexto.size - comuns) / 10 }
    })
    // Metade das linhas sem par só passa se o quadro disser que é deste cargo.
    .filter(
      ({ porMateria, sobras, proximidade }) =>
        porMateria.size > sobras.length || (porMateria.size === sobras.length && proximidade > 0),
    )
    .sort((a, b) => a.sobras.length - b.sobras.length || b.proximidade - a.proximidade)
  const achadas = new Map<number, LinhaQuadro>()
  const semMateria: string[] = []
  for (const { porMateria, sobras } of candidatos) {
    const novas = [...porMateria].filter(([i]) => !achadas.has(i))
    // Quadro de outro cargo com matérias em comum: só completa se for todo novo.
    if (novas.length < porMateria.size) continue
    for (const [i, linha] of novas) achadas.set(i, linha)
    semMateria.push(...sobras.map((linha) => linha.nome))
  }

  const blocoDaMateria = ({ bloco, cargo: doItem }: MateriaEdital): Bloco =>
    (bloco === null ? null : blocoDe(bloco)) ?? (doItem.length === 0 ? 'geral' : 'especifico')
  // Só entram na divisão do bloco as matérias sem número próprio.
  const paraDividir = materias.filter(
    (materia, i) => !achadas.has(i) && !/somente.*discursiva/i.test(materia.nome),
  )
  const { geral, especifico } = prova.blocos
  // Sem o total das duas partes, não há limite para conferir.
  const totalDaProva =
    geral.questoes === null || especifico.questoes === null
      ? Number.POSITIVE_INFINITY
      : geral.questoes + especifico.questoes
  const totalAchado = [...achadas.values()].reduce((soma, linha) => soma + linha.questoes, 0)
  return {
    semMateria,
    materias: materias.map((materia, i) => {
      const bloco = blocoDaMateria(materia)
      const { questoes: total, peso } = prova.blocos[bloco]
      const linha = achadas.get(i)
      if (linha) {
        return {
          questoes: linha.questoes,
          pesoQuestao: linha.peso ?? peso ?? 1,
          estimativa: null,
        }
      }
      const doBloco = paraDividir.filter((outra) => blocoDaMateria(outra) === bloco)
      const usadas = materias.reduce(
        (soma, outra, j) =>
          blocoDaMateria(outra) === bloco ? soma + (achadas.get(j)?.questoes ?? 0) : soma,
        0,
      )
      const sobra = total === null ? 0 : Math.min(total - usadas, totalDaProva - totalAchado)
      const participa = paraDividir.includes(materia) && sobra > 0
      // Uma matéria só no bloco: o total é dela, não é estimativa.
      if (participa && doBloco.length === 1) {
        return { questoes: sobra, pesoQuestao: peso ?? 1, estimativa: null }
      }
      return {
        questoes: null,
        pesoQuestao: peso ?? 1,
        estimativa: participa ? sobra / doBloco.length : null,
      }
    }),
  }
}
