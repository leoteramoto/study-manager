// O que o edital diz da prova (RN112): questões por matéria, peso, data e
// desconto por erro. Funções puras.
import { dataValida } from '../tempo'
import type { MateriaEdital } from './leitura'
import type { LinhaEdital } from './linhas'
import { citaNome, comecaCom, contemNome, SEMELHANCA_MINIMA, semelhancaNomes } from './nomes'

export type Bloco = 'geral' | 'complementar' | 'especifico'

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
  /** Partes inteiras citadas no próprio quadro: "Conhecimentos Específicos⇥30". */
  partes?: Partial<Record<Bloco, TotalBloco>>
  /** Lista de questões sem o cabeçalho de quadro: só vale se combinar bem. */
  semCabecalho?: boolean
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
  /** Questões da prova objetiva inteira; `null` quando o edital não diz ou varia. */
  total: number | null
  /** Página em que o edital fala das questões, para o usuário conferir. */
  pagina: number | null
}

const CABECALHO = /disciplina|[áa]rea\s+de\s+conhecimento|mat[ée]ria/i
const QUANTIDADE = /quest[õo]es|itens/i
const PARTE_JUNTO = /^Conhecimentos\s+(?:B[áa]sicos|Gerais|Espec[íi]ficos)\s+(?=\p{Lu}\p{Ll})/u
const QUANTIDADE_JUNTO = /(\p{L}) (\d{1,3})\t(?=\d)/u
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
  if (/complementar/i.test(texto)) return 'complementar'
  return /b[áa]sic|gera(?:l|is)|comuns?\b/i.test(texto) ? 'geral' : null
}

function numero(texto: string | undefined): number | null {
  return texto && /^\d+(?:,\d+)?$/.test(texto) ? Number(texto.replace(',', '.')) : null
}

/** "Português⇥15⇥22,5" → nome, questões e pontos por questão. */
function lerLinhaQuadro(texto: string): LinhaQuadro | null {
  const colunas = texto
    // "Língua Portuguesa 10⇥1,2⇥12": a quantidade ficou junto do nome.
    .replace(QUANTIDADE_JUNTO, '$1\t$2\t')
    .split('\t')
    .map((coluna) => coluna.trim())
  const primeira = colunas.findIndex((coluna) => numero(coluna) !== null)
  // "Conhecimentos Gerais Raciocínio Lógico": a coluna da parte veio junto.
  const nome = (colunas[primeira - 1] ?? '')
    .replace(PARTE_JUNTO, '')
    // "Conhecimentos Gerais: Língua Portuguesa": só a matéria interessa.
    .replace(/^conhecimentos\s+\p{L}+:\s*(?=\S)/iu, '')
    // "01. Língua Portuguesa", "- Informática", "Objetiva Legislação".
    .replace(/^(?:\d{1,2}[.)]|[a-z]\)|[-–•])\s*/, '')
    .replace(/^(?:.*\s)?Objetiva\s+(?=\p{Lu})/u, '')
  // "1,0" é o peso de uma célula mesclada, não a quantidade.
  const questoes = /^\d+$/.test(colunas[primeira] ?? '') ? Number(colunas[primeira]) : null
  if (!/\p{L}{2}/u.test(nome) || questoes === null) return null
  if (!Number.isInteger(questoes) || questoes < 1 || questoes > 300) return null
  const pontos = numero(colunas[primeira + 1])
  const maximo = numero(colunas[primeira + 2])
  // A coluna traz os pontos da matéria ou, em alguns editais, os de cada questão.
  let peso = pontos === null ? null : pontos < questoes / 2 ? pontos : pontos / questoes
  // "30⇥18⇥30,00": entre as questões e o máximo de pontos está o mínimo de acertos.
  if (pontos !== null && maximo !== null && pontos * questoes !== maximo) {
    const porQuestao = maximo / questoes
    if (Number.isInteger(porQuestao * 4)) peso = porQuestao
  }
  return { nome, questoes, peso: peso !== null && peso > 0 && peso <= 20 ? peso : null }
}

/** "a) Língua Portuguesa: 10 (dez) questões com valor de 1,5 ponto cada" */
const LINHA_FRASE =
  /^(?:[a-z]\d?\)|[-–•·])?\s*(\p{Lu}[^:;\t]{3,90}):\s*(\d{1,3})\s*(?:\([^)]*\)\s*)?quest[õo]es(?:.{0,25}?valor\s+de\s+(\d+(?:,\d+)?))?/iu

function lerLinha(texto: string): LinhaQuadro | null {
  const frase = LINHA_FRASE.exec(texto)
  if (!frase) return lerLinhaQuadro(texto)
  return { nome: (frase[1] ?? '').trim(), questoes: Number(frase[2]), peso: numero(frase[3]) }
}

/** Cabeçalho do quadro; "Questões" pode ter ficado na linha de baixo. */
function ehCabecalho(linhas: readonly LinhaEdital[], i: number): boolean {
  const texto = linhas[i]?.texto ?? ''
  if (!texto.includes('\t') || !CABECALHO.test(texto)) return false
  const abaixo = linhas[i + 1]?.texto ?? ''
  return (
    QUANTIDADE.test(texto) ||
    /^(?:n[ºo°.]*\s*(?:de\s+)?)?quest[õo]es(?:\t|$)/i.test(abaixo) ||
    // "⇥QUESTÃO TOTAL" e, abaixo, "PROVA⇥QUESTÕES".
    (/quest[ãa]o/i.test(texto) && abaixo.length < 60 && /quest[õo]es$/i.test(abaixo))
  )
}

const DIVISAO = /^(?:BLOCO|M[ÓO]DULO)\s+[IVX\d]+\s*:?$/i

/**
 * "Bloco I:" com quatro matérias e um número só: o número é do bloco inteiro.
 * Troca a linha que ficou com ele por uma linha do bloco.
 */
function reunirDivisoes(linhas: readonly { texto: string; linha: LinhaQuadro | null }[]) {
  const quadro: LinhaQuadro[] = []
  let divisao: { nome: string; linhas: LinhaQuadro[]; semNumero: number } | null = null
  const fechar = () => {
    if (!divisao) return
    const [unica] = divisao.linhas
    if (unica && divisao.linhas.length === 1 && divisao.semNumero > 0) {
      quadro.push({ ...unica, nome: divisao.nome })
    } else quadro.push(...divisao.linhas)
    divisao = null
  }
  for (const { texto, linha } of linhas) {
    if (DIVISAO.test(texto)) {
      fechar()
      divisao = { nome: texto.replace(/\s*:$/, ''), linhas: [], semNumero: 0 }
    } else if (divisao) {
      if (linha) divisao.linhas.push(linha)
      else divisao.semNumero++
    } else if (linha) quadro.push(linha)
  }
  fechar()
  return quadro
}

/** Até 5 linhas antes do quadro, sem entrar no quadro anterior. */
function lerContexto(linhas: readonly LinhaEdital[], cabecalho: number): string {
  const contexto: string[] = []
  for (let i = cabecalho - 1; i >= 0 && contexto.length < 5; i--) {
    const texto = linhas[i]?.texto ?? ''
    if (/^total/i.test(texto) || lerLinha(texto)) break
    contexto.unshift(texto)
  }
  return contexto.join(' ')
}

/** Linhas sem dado seguidas que encerram um quadro ou uma lista. */
const FIM_DO_QUADRO = 10
const FIM_DA_LISTA = 4

function lerQuadros(linhas: readonly LinhaEdital[]): QuadroQuestoes[] {
  const quadros: QuadroQuestoes[] = []
  const usadas = new Set<number>()
  for (let i = 0; i < linhas.length; i++) {
    if (!ehCabecalho(linhas, i)) continue
    const quadro: QuadroQuestoes = { contexto: lerContexto(linhas, i), linhas: [], total: null }
    const lidas: { texto: string; linha: LinhaQuadro | null }[] = []
    let semNumero = 0
    for (i++; i < linhas.length && semNumero < FIM_DO_QUADRO; i++) {
      const texto = linhas[i]?.texto ?? ''
      if (/^total.*\d/i.test(texto) || /\ttotal\s+de\s+quest[^\t]*\t\d/i.test(texto)) {
        quadro.total = numero(/\t(\d+)|^total\D*(\d+)/i.exec(texto)?.slice(1).find(Boolean))
        break
      }
      if (/^\d+\.\d+/.test(texto) || ehCabecalho(linhas, i)) break
      if (CABECALHO.test(texto) && QUANTIDADE.test(texto)) break
      const linha = lerLinha(texto)
      lidas.push({ texto, linha })
      usadas.add(i)
      semNumero = linha ? 0 : semNumero + 1
    }
    i--
    quadro.linhas = reunirDivisoes(lidas)
    if (quadro.linhas.length > 0) quadros.push(quadro)
  }
  return [...quadros, ...lerListas(linhas, usadas)]
}

/** Três ou mais "matéria e número" próximos, fora dos quadros com cabeçalho. */
function lerListas(linhas: readonly LinhaEdital[], usadas: ReadonlySet<number>): QuadroQuestoes[] {
  const listas: { inicio: number; fim: number; linhas: LinhaQuadro[] }[] = []
  linhas.forEach(({ texto }, i) => {
    const linha = usadas.has(i) || /^tota(?:l|is)\b|^prova\b/i.test(texto) ? null : lerLinha(texto)
    if (!linha) return
    const ultima = listas.at(-1)
    if (ultima && i - ultima.fim <= FIM_DA_LISTA) {
      ultima.fim = i
      ultima.linhas.push(linha)
    } else listas.push({ inicio: i, fim: i, linhas: [linha] })
  })
  return listas
    .filter((lista) => lista.linhas.length >= 3)
    .map(({ inicio, linhas: daLista }) => ({
      contexto: lerContexto(linhas, inicio),
      linhas: daLista,
      total: null,
      semCabecalho: true,
    }))
}

/** "Língua Portuguesa com 15 (quinze) questões; Noções de Direito com 15 …" */
function lerFrases(texto: string): QuadroQuestoes[] {
  const padrao = /(\p{Lu}[\p{L}\s,]{3,60}?)\s+com\s+(\d{1,3})\s*(?:\([^)]*\)\s*)?quest[õo]es/gu
  const quadros: QuadroQuestoes[] = []
  let fim = Number.NEGATIVE_INFINITY
  for (const achado of texto.matchAll(padrao)) {
    const linha = { nome: achado[1] ?? '', questoes: Number(achado[2]), peso: null }
    if (achado.index - fim < 40) quadros.at(-1)?.linhas.push(linha)
    else quadros.push({ contexto: '', linhas: [linha], total: null, semCabecalho: true })
    fim = achado.index + achado[0].length
  }
  // "BLOCO I: Língua Portuguesa (16) questões:"
  const dosBlocos = [
    ...texto.matchAll(
      /BLOCO\s+[IVX\d]+\s*:\s+(\p{Lu}[^.:;()]{3,60}?)\s+\((\d{1,3})\)\s*quest[õo]es/gu,
    ),
  ].map(([, nome = '', questoes]) => ({ nome, questoes: Number(questoes), peso: null }))
  const longas = quadros.filter((quadro) => quadro.linhas.length >= 3)
  return dosBlocos.length > 1
    ? [{ contexto: '', linhas: dosBlocos, total: null }, ...longas]
    : longas
}

function lerBlocos(
  linhas: readonly LinhaEdital[],
  texto: string,
  quadros: readonly QuadroQuestoes[],
): DadosProva['blocos'] {
  const blocos: DadosProva['blocos'] = {
    geral: { questoes: null, peso: null },
    complementar: { questoes: null, peso: null },
    especifico: { questoes: null, peso: null },
  }
  const totais = {
    geral: new Set<number>(),
    complementar: new Set<number>(),
    especifico: new Set<number>(),
  }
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
  linhas.forEach((linha, i) => {
    const achado =
      /(?:^|\t)(conhecimentos\s+[^\t]+)\t(\d{1,3})(?:\t([1-5](?:,\d)?))?(?:\t|$)/i.exec(
        linha.texto.replace(PARTE_JUNTO, '').replace(QUANTIDADE_JUNTO, '$1\t$2\t'),
      )
    if (achado) guardar(achado[1] ?? '', Number(achado[2]), numero(achado[3]))
    // "Conhecimentos" / "(P2)⇥40" / "complementares": a célula ocupou três linhas.
    const numeroNoMeio = /^[^\t]*\t(\d{1,3})(?:\t|$)/.exec(linhas[i + 1]?.texto ?? '')?.[1]
    const resto = linhas[i + 2]?.texto ?? ''
    if (/^conhecimentos(?:\t|$)/i.test(linha.texto) && numeroNoMeio && /^\p{Ll}/u.test(resto)) {
      guardar(resto.split('\t')[0] ?? '', Number(numeroNoMeio), null)
    }
  })
  const padrao =
    /(\d{1,3})\s+(?:\([^)]{3,40}\)\s+)?(?:quest[õo]es|itens)\s+de\s+(conhecimentos\s+\p{L}+)(?:,?\s+com\s+peso\s+(\d+(?:,\d+)?))?/giu
  for (const [, questoes, nome = '', peso] of texto.matchAll(padrao)) {
    guardar(nome, Number(questoes), numero(peso))
  }
  // "prova objetiva de Conhecimentos Gerais, …, com 20 (vinte) questões"
  const comTotal =
    /(?<!\se\s+(?:de\s+)?)(conhecimentos\s+(?:gerais|b[áa]sicos|espec[íi]ficos))\b(?:(?!conhecimentos)[^.;:]){0,80}\bcom\s+(\d{1,3})\s*(?:\([^)]*\)\s*)?quest[õo]es/giu
  for (const [, nome = '', questoes] of texto.matchAll(comTotal)) {
    guardar(nome, Number(questoes), null)
  }
  // Cada cargo com um total diferente: não dá para saber qual vale.
  for (const bloco of ['geral', 'complementar', 'especifico'] as const) {
    if (totais[bloco].size > 1) blocos[bloco].questoes = null
  }
  return blocos
}

/** Linha do quadro que fala da parte inteira, não de uma matéria. */
function ehBloco(nome: string): boolean {
  return /^(?:conhe\p{L}+\s+)?(?:b[áa]sicos?|gerais|geral|complementares|espec[íi]ficos?)\b/iu.test(
    nome,
  )
}

function partesDoQuadro(quadro: QuadroQuestoes): NonNullable<QuadroQuestoes['partes']> {
  const partes: NonNullable<QuadroQuestoes['partes']> = {}
  for (const { nome, questoes, peso } of quadro.linhas) {
    const bloco = ehBloco(nome) ? blocoDe(nome) : null
    if (bloco) partes[bloco] ??= { questoes, peso }
  }
  return partes
}

function montarData(dia: string, mes: number, ano: string): string | null {
  const data = `${ano}-${String(mes).padStart(2, '0')}-${dia.padStart(2, '0')}`
  return dataValida(data) ? data : null
}

const DATA_NUMERICA = /(\d{1,2})[/.](\d{1,2})[/.](20\d{2})/
const DATA_EXTENSO = /(\d{1,2})º?\s+de\s+(\p{L}+)\s+de\s+(20\d{2})/u

function acharData(texto: string): string | null {
  const numerica = DATA_NUMERICA.exec(texto)
  if (numerica) return montarData(numerica[1] ?? '', Number(numerica[2]), numerica[3] ?? '')
  const extenso = DATA_EXTENSO.exec(texto)
  const mes = MESES.indexOf(extenso?.[2]?.toLowerCase() ?? '') + 1
  return extenso && mes > 0 ? montarData(extenso[1] ?? '', mes, extenso[3] ?? '') : null
}

const CRONOGRAMA_PROVA =
  /^(?:\d+\s+|[.·•-]\s*)?(?:aplica[çc][ãa]o|realiza[çc][ãa]o)\s+d[aeo]s?\s+(?:provas?|exame\s+(?:de\s+capacita|intelectual|objetivo))/i

function lerData(linhas: readonly LinhaEdital[], texto: string): string | null {
  // Cronograma: "Aplicação das provas ⇥ 18/4/2027", às vezes em duas linhas.
  for (const [i, { texto: linha }] of linhas.entries()) {
    if (!CRONOGRAMA_PROVA.test(linha)) continue
    const data = [linha, linhas[i + 1]?.texto ?? '', linhas[i - 1]?.texto ?? '']
      .filter((trecho) => trecho.length < 160)
      .map(acharData)
      .find((achada) => achada !== null)
    if (data) return data
  }
  // Texto corrido: "A Prova Objetiva … serão realizadas … na data provável de …".
  const frase =
    /provas?\s+objetivas?[^.]{0,600}?(?:realizad|aplicad)[ao]s?[^.]{0,160}?(?:data\s+prov[áa]vel\s+de|n?o?\s*dia)\s+(\d{1,2}º?\s+de\s+\p{L}+\s+de\s+20\d{2}|\d{1,2}\/\d{1,2}\/20\d{2})/iu.exec(
      texto,
    )
  if (frase) return acharData(frase[1] ?? '')
  const prevista =
    /provas?\s+objetivas?\s+tem\s+data\s+prevista[^.]{0,80}?(\d{1,2}[/.]\d{1,2}[/.]20\d{2})/i.exec(
      texto,
    )
  return prevista ? acharData(prevista[1] ?? '') : null
}

/** Total da prova objetiva, quando o edital inteiro só cita um. */
function lerTotal(texto: string): number | null {
  const padrao =
    /provas?\s+objetivas?[^.]{0,120}?(?:compost|constitu[íi]d|constar|conter|ter[áa]|totalizando)[^.]{0,40}?(\d{2,3})\s*(?:\([^)]*\)\s*)?(?:quest[õo]es|itens)(?!\s+de\s+conhecimentos)/giu
  // "as provas objetivas (70 questões de múltipla escolha)"
  const entreParenteses = /provas?\s+objetivas?\s*\((\d{2,3})\s+(?:quest[õo]es|itens)/giu
  const totais = new Set(
    [...texto.matchAll(padrao), ...texto.matchAll(entreParenteses)].map(([, n]) => Number(n)),
  )
  return totais.size === 1 ? ([...totais][0] ?? null) : null
}

function lerPagina(linhas: readonly LinhaEdital[]): number | null {
  const daProva = linhas.find(
    ({ texto }, i) =>
      (/\d/.test(texto) && /quest[õo]es/i.test(texto) && /objetiva/i.test(texto)) ||
      ehCabecalho(linhas, i),
  )
  return daProva?.pagina ?? null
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
  const quadros = [...lerQuadros(linhas), ...lerFrases(texto)]
  return {
    dataProva: lerData(linhas, texto),
    descontoPorErro: lerDesconto(texto),
    quadros: quadros
      .map((quadro) => ({
        ...quadro,
        partes: partesDoQuadro(quadro),
        linhas: quadro.linhas.filter((linha) => !ehBloco(linha.nome)),
      }))
      .filter((quadro) => quadro.linhas.length > 0),
    blocos: lerBlocos(
      linhas,
      texto,
      quadros.filter((quadro) => !quadro.semCabecalho),
    ),
    total: lerTotal(texto),
    pagina: lerPagina(linhas),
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
  /** Questões da prova deste cargo, para conferir a soma; `null` = não se sabe. */
  total: number | null
  /** Nomes do quadro que não estão no conteúdo programático. */
  semMateria: string[]
}

const PALAVRAS_VAZIAS =
  /^(?:cargos?|demais|especialidades?|conhecimentos?|m[óo]dulo|quadro|seguir)$/i

function palavrasDe(texto: string): Set<string> {
  const todas = texto.toLowerCase().match(/\p{L}{5,}/gu) ?? []
  return new Set(todas.filter((palavra) => !PALAVRAS_VAZIAS.test(palavra)))
}

interface Casamento {
  /** A linha e as matérias dela: mais de uma quando o número é do grupo todo. */
  achados: { linha: LinhaQuadro; indices: number[] }[]
  sobras: LinhaQuadro[]
}

/** "Direito Constitucional e Direito Civil" quando os dois são matérias separadas. */
function reuneMaterias(linha: LinhaQuadro, materias: readonly MateriaEdital[]): number[] {
  if (!/\se\s/i.test(linha.nome)) return []
  if (materias.some(({ nome }) => citaNome(nome, linha.nome))) return []
  const citadas = materias.flatMap(({ nome }, i) => (contemNome(linha.nome, nome) ? [i] : []))
  // "Legislação" não conta quando a linha fala de "Legislação Especial".
  const dentro = citadas.filter((i) => {
    const nome = materias[i]?.nome ?? ''
    return !citadas.some((j) => {
      const outro = materias[j]?.nome ?? ''
      return comecaCom(outro, nome) && !comecaCom(nome, outro)
    })
  })
  const seguidas = dentro.every((i, j) => j === 0 || dentro[j - 1] === i - 1)
  return dentro.length > 1 && seguidas ? dentro : []
}

/** "Legislação" no quadro e "Legislação do Serviço Público" no conteúdo, se só houver uma. */
function materiaAbreviada(linha: LinhaQuadro, materias: readonly MateriaEdital[]): number | null {
  const possiveis = materias.flatMap(({ nome }, i) => (comecaCom(nome, linha.nome) ? [i] : []))
  return possiveis.length === 1 ? (possiveis[0] ?? null) : null
}

/** Liga cada linha do quadro à matéria, ao grupo de matérias ou ao bloco. */
function casar(quadro: QuadroQuestoes, materias: readonly MateriaEdital[]): Casamento {
  const pares = quadro.linhas
    .flatMap((linha) => {
      const reunidas = reuneMaterias(linha, materias)
      const abreviada = materiaAbreviada(linha, materias)
      return materias.flatMap((materia, i) => [
        { linha, i, doGrupo: true, nota: reunidas.includes(i) ? 1.1 : 0 },
        { linha, i, doGrupo: false, nota: abreviada === i ? SEMELHANCA_MINIMA : 0 },
        { linha, i, doGrupo: false, nota: semelhancaNomes(linha.nome, materia.nome) },
        // Só o nome igual vale para o grupo: "Direito Penal e Processual Penal".
        ...[materia.grupo, DIVISAO.test(linha.nome) ? materia.bloco : null].map((grupo) => ({
          linha,
          i,
          doGrupo: true,
          nota: grupo !== null && semelhancaNomes(linha.nome, grupo) === 1 ? 0.95 : 0,
        })),
      ])
    })
    .filter(({ nota }) => nota >= SEMELHANCA_MINIMA)
    .sort((a, b) => b.nota - a.nota || a.i - b.i)
  const daLinha = new Map<LinhaQuadro, number[]>()
  const ocupadas = new Set<number>()
  for (const { linha, i, doGrupo } of pares) {
    const indices = daLinha.get(linha)
    if (ocupadas.has(i) || (indices && !doGrupo)) continue
    // O grupo acaba na primeira matéria que tem a própria linha.
    if (indices && indices.at(-1) !== i - 1) continue
    ocupadas.add(i)
    if (indices) indices.push(i)
    else daLinha.set(linha, [i])
  }
  return {
    achados: [...daLinha].map(([linha, indices]) => ({ linha, indices })),
    sobras: quadro.linhas.filter((linha) => !daLinha.has(linha)),
  }
}

function niveisDe(texto: string): string[] {
  const niveis = texto.toLowerCase().match(/m[ée]dio-t[ée]cnico|m[ée]dio|superior|fundamental/g)
  return /n[íi]ve(?:l|is)/i.test(texto) ? (niveis ?? []) : []
}

/** O quadro fala de nível superior, por exemplo, e o cargo é de nível médio. */
function deOutroNivel(quadro: QuadroQuestoes, cargo: readonly string[] | null): boolean {
  const doQuadro = niveisDe(quadro.contexto)
  const doCargo = niveisDe((cargo ?? []).join(' '))
  const comum = doCargo.some((nivel) => doQuadro.includes(nivel))
  return doQuadro.length > 0 && doCargo.length > 0 && !comum
}

/** Questões e peso das matérias de um cargo (RN112). */
export function questoesDoCargo(
  prova: DadosProva,
  materias: readonly MateriaEdital[],
  cargo: readonly string[] | null,
): QuestoesDoCargo {
  const doCargo = palavrasDe((cargo ?? []).join(' '))
  const nomesDoCargo = (cargo ?? []).map((nome) => nome.replace(/^(?:cargo|emprego)[^:]*:\s*/i, ''))
  const candidatos = prova.quadros
    .map((quadro) => {
      const contexto = palavrasDe(quadro.contexto.replace(/^.*?(?=\p{Lu}{4})/u, ''))
      const comuns = [...contexto].filter((palavra) => doCargo.has(palavra)).length
      return {
        ...casar(quadro, materias),
        quadro,
        outroNivel: deOutroNivel(quadro, cargo),
        citado: nomesDoCargo.some((nome) => citaNome(quadro.contexto, nome)),
        proximidade: comuns - (contexto.size - comuns) / 10,
      }
    })
    // Metade das linhas sem par só passa se o quadro disser que é deste cargo.
    .filter(({ achados, sobras, proximidade, quadro, citado }) =>
      quadro.semCabecalho
        ? achados.length + Object.keys(quadro.partes ?? {}).length >= 3 &&
          achados.length > sobras.length
        : achados.length > sobras.length ||
          (achados.length === sobras.length && (citado || proximidade > 0)),
    )
    .sort(
      (a, b) =>
        Number(a.quadro.semCabecalho ?? false) - Number(b.quadro.semCabecalho ?? false) ||
        Number(a.outroNivel) - Number(b.outroNivel) ||
        a.sobras.length - b.sobras.length ||
        Number(b.citado) - Number(a.citado) ||
        Number(b.quadro.semCabecalho && b.achados.length) -
          Number(a.quadro.semCabecalho && a.achados.length) ||
        b.proximidade - a.proximidade,
    )
  const achadas = new Map<number, { linha: LinhaQuadro; divisor: number }>()
  const semMateria: string[] = []
  const aceitos: QuadroQuestoes[] = []
  const blocos = { ...prova.blocos }
  for (const { achados, sobras, quadro } of candidatos) {
    // Quadro de outro cargo com matérias em comum: só completa se for todo novo.
    if (achados.some(({ indices }) => indices.some((i) => achadas.has(i)))) continue
    // A lista sem cabeçalho pode ser de vagas: não completa um quadro de verdade.
    if (quadro.semCabecalho && aceitos.some((outro) => !outro.semCabecalho)) continue
    if (achadas.size === 0) Object.assign(blocos, quadro.partes)
    for (const { linha, indices } of achados) {
      for (const i of indices) achadas.set(i, { linha, divisor: indices.length })
    }
    const usadas = [...achadas.values()].map(({ linha }) => linha.nome)
    semMateria.push(
      ...sobras
        .map((linha) => linha.nome)
        .filter((nome) => ![...usadas, ...semMateria].some((n) => semelhancaNomes(n, nome) === 1)),
    )
    aceitos.push(quadro)
  }

  const totais = aceitos.map((quadro) => quadro.total)
  // Manhã e tarde em quadros separados: a prova é a soma dos dois.
  const totalDosQuadros =
    totais.length === 0 || totais.includes(null)
      ? null
      : totais.reduce<number>((soma, total) => soma + (total ?? 0), 0)

  const temEspecificas = materias.some(({ bloco }) => blocoDe(bloco ?? '') === 'especifico')
  const blocoDaMateria = ({ bloco, cargo: doItem }: MateriaEdital): Bloco => {
    const doTitulo = bloco === null ? null : blocoDe(bloco)
    // Sem um total próprio, as complementares dividem o das gerais.
    if (doTitulo === 'complementar' && blocos.complementar.questoes === null) return 'geral'
    return doTitulo ?? (doItem.length === 0 || temEspecificas ? 'geral' : 'especifico')
  }
  // Só entram na divisão do bloco as matérias sem número próprio.
  const paraDividir = materias.filter(
    (materia, i) => !achadas.has(i) && !/somente.*discursiva/i.test(materia.nome),
  )
  const { geral, complementar, especifico } = blocos
  // Sem o total das partes, não há limite para conferir.
  const totalDaProva =
    geral.questoes === null || especifico.questoes === null
      ? null
      : geral.questoes + (complementar.questoes ?? 0) + especifico.questoes
  const parte = (i: number) => {
    const achada = achadas.get(i)
    return achada ? achada.linha.questoes / achada.divisor : 0
  }
  const totalAchado = materias.reduce((soma, _, i) => soma + parte(i), 0)
  return {
    semMateria: [...new Set(semMateria)],
    total: totalDosQuadros ?? prova.total ?? totalDaProva,
    materias: materias.map((materia, i) => {
      const bloco = blocoDaMateria(materia)
      const { questoes: total, peso } = blocos[bloco]
      const achada = achadas.get(i)
      if (achada) {
        const { linha, divisor } = achada
        return {
          questoes: divisor === 1 ? linha.questoes : null,
          pesoQuestao: linha.peso ?? peso ?? 1,
          estimativa: divisor === 1 ? null : linha.questoes / divisor,
        }
      }
      const doBloco = paraDividir.filter((outra) => blocoDaMateria(outra) === bloco)
      const usadas = materias.reduce(
        (soma, outra, j) => (blocoDaMateria(outra) === bloco ? soma + parte(j) : soma),
        0,
      )
      const sobra =
        total === null
          ? 0
          : Math.min(total - usadas, (totalDaProva ?? Number.POSITIVE_INFINITY) - totalAchado)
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
