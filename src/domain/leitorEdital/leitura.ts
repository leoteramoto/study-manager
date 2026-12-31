// Acha o conteúdo programático no edital e separa cargos e matérias (RN108,
// RN109). Funções puras: nada aqui grava nem decide pelo usuário.
import { type ItensLidos, lerItens } from './itens'
import type { LinhaEdital } from './linhas'

export interface MateriaEdital extends ItensLidos {
  /** Cargo e função, do geral para o específico; vazio = comum a todos. */
  cargo: string[]
  /** "Conhecimentos básicos" etc.; `null` quando o edital não separa. */
  bloco: string | null
  nome: string
  pagina: number | null
  /** Texto do edital, para a conferência. */
  texto: string
}

export interface ConteudoEdital {
  /** `false`: o título "Conteúdo programático" não foi achado. */
  achado: boolean
  materias: MateriaEdital[]
  /** Texto do trecho que não entrou em nenhuma matéria. */
  soltas: LinhaEdital[]
}

const TITULO_CONTEUDO =
  /^(?:ANEXO\s+[IVXLC\d]+\s*[-–—.:]?\s*)?(?:\d+(?:\.\d+)*\.?\s+)?(?:D[OA]S?\s+)?(?:CONTE[ÚU]DOS?\s+PROGRAM[ÁA]TICOS?|OBJETOS?\s+DE\s+AVALIA[ÇC][ÃA]O|PROGRAMAS?\s+DAS?\s+PROVAS?)/i
const BLOCO =
  /^(?:M[ÓO]DULO\s+[IVX\d]+\s*[-–—:]?\s*)?CONHECIMENTOS?\s+(?:B[ÁA]SICOS?|GERAIS|GERAL|ESPEC[ÍI]FICOS?|COMPLEMENTARES|COMUNS)\b/i
const CARGO =
  /^(?:PARA\s+(?:O|OS)\s+)?(CARGO|EMPREGO|FUN[ÇC][ÃA]O|[ÁA]REA|ESPECIALIDADE|PERFIL)S?(?:\s+(?:DE\s+N[ÍI]VEL\s+\p{L}+|\d+(?:\s+[AE]\s+\d+)?))?\s*[:–—-]\s*\S/u
const DETALHE_CARGO = /^(?:FUN[ÇC][ÃA]O|[ÁA]REA|ESPECIALIDADE|PERFIL)/
const PROFISSAO =
  /^(?:ADMINISTRADOR|ADVOGADO|AGENTE|ANALISTA|ARQUITETO|ASSISTENTE|AUDITOR|AUXILIAR|BIBLIOTEC[ÁA]RI[OA]|CONTADOR|DEFENSOR|DELEGADO|ECONOMISTA|ENFERMEIR[OA]|ENGENHEIR[OA]|ESCRIV[ÃA]O|ESPECIALISTA|FISCAL|INSPETOR|INT[ÉE]RPRETE|INVESTIGADOR|JORNALISTA|JUIZ|M[ÉE]DIC[OA]|MOTORISTA|NUTRICIONISTA|OFICIAL|PEDAGOG[OA]|PERITO|POLICIAL|PROCURADOR|PROFESSOR|PROMOTOR|PSIC[ÓO]LOG[OA]|T[ÉE]CNICO|TRADUTOR)\b/
/** "CARGOS DE NÍVEL SUPERIOR": reúne cargos, que vêm depois. */
const GRUPO = /^CARGOS?\s+DE\s+(?:N[ÍI]VEL\s+)[\p{L}/-]+(?:\s+COMPLETO)?$/iu
/** "2. CARGOS DE NÍVEL SUPERIOR, COM EXCEÇÃO DOS CARGOS DE …" */
const GRUPO_NUMERADO = /^(?:\d+\.?\s+)?(?=CARGOS?\s+DE\s+N[ÍI]VEL\s)/
const EXCECAO_GRUPO = /,?\s+(?:COM\s+EXCE[ÇC][ÃA]O|EXCETO|SALVO)\b.*$/
const NUMERO_CARGO = /^\d+\.\s+(?=\p{Lu})/u
const NUMERACAO_SECAO = /^\d+(?:\.\d+)+\.?\s+/

/** Título em maiúsculas (aceita siglas como "APIs"). */
export function emMaiusculas(texto: string): boolean {
  const letras = texto.match(/\p{L}/gu) ?? []
  const maiusculas = letras.filter((letra) => letra !== letra.toLowerCase())
  return letras.length >= 4 && maiusculas.length >= letras.length * 0.9
}

/** Continuação de um título que não coube na linha. */
function tituloContinua(linha: LinhaEdital): boolean {
  return (
    !linha.fimParagrafo ||
    /(?:[-–—,/(]|\s(?:DE|DA|DO|DAS|DOS|E|EM|PARA|À|A|O|AO))$/.test(linha.texto)
  )
}

interface TituloMateria {
  nome: string
  /** Resto da linha, já no conteúdo. */
  resto: string
}

/** "NOME: 1 …", "Nome. 1. …", "NOME Texto corrido" ou `null`. */
function tituloNaLinha(texto: string): TituloMateria | null {
  // Seguido da numeração.
  const numerada =
    /^(\p{Lu}(?:\([^)]*\)|\((?![^)]*\))|[^:\d(]){2,169}?)\s*([:.–-]?)\s*(?=1\.?(?:\s+\D|$))/u.exec(
      texto,
    )
  if (numerada) {
    const [inteiro, nome = '', separador = ''] = numerada
    const valido = !/[.;]\s/.test(nome) && (emMaiusculas(nome) || /[:.]/.test(separador))
    if (valido) return { nome, resto: texto.slice(inteiro.length) }
  }
  // Seguido do texto: só em maiúsculas, para não confundir com o conteúdo.
  const corrida =
    /^((?:[\p{Lu}\d][\p{Lu}\d]*|[-–—/]|\([\p{Lu}\s,/-]+\))(?:,?\s+(?:\p{Lu}[\p{Lu}\d/-]*|[-–—/]|\([\p{Lu}\s,/-]+\)))*)\s*([:.]?)\s+(?=["“(]?\p{Lu}?\p{Ll}|\p{Lu}\s\p{Ll}|["“(]?\p{Lu}[\p{Ll}])/u.exec(
      texto,
    )
  if (corrida) {
    const [inteiro, nome = ''] = corrida
    const letras = nome.match(/\p{L}/gu)?.length ?? 0
    // Uma lista de siglas ("HTTPS, VPN …") é conteúdo, não título.
    const palavra = /\p{Lu}{5,}/u.test(nome) && /[AEIOUÁÉÍÓÚÂÊÔÃÕ]/.test(nome)
    if (letras >= 8 && palavra && !/^\d/.test(nome))
      return { nome, resto: texto.slice(inteiro.length) }
  }
  // Seguido de outro título: "DIREITO: I DIREITO ADMINISTRATIVO: 1 …".
  const dupla = /^(\p{Lu}[\p{Lu}\s,/–-]{5,}):\s+(?=[IVX]+\s+\p{Lu}{4})/u.exec(texto)
  return dupla ? { nome: dupla[1] ?? '', resto: texto.slice(dupla[0].length) } : null
}

/** Junta a linha seguinte, desfazendo a palavra cortada por hífen. */
function emendar(texto: string, linha: string): string {
  if (/\p{Ll}-$/u.test(texto) && /^\p{Ll}/u.test(linha)) {
    // "político-" + "administrativa" mantém o hífen; "desloca-" + "mento", não.
    const antes = /(\p{L}+)-$/u.exec(texto)?.[1] ?? ''
    return /(?:[oi]|pós|pré|bem|não)$/i.test(antes) ? texto + linha : texto.slice(0, -1) + linha
  }
  return texto === '' ? linha : `${texto} ${linha}`
}

/** "1. INTRODUÇÃO: 1.1 …" em maiúsculas, dentro de uma matéria já aberta. */
function itemDaMateria(materia: EmMontagem | null, texto: string): boolean {
  const numero = /^(\d{1,2})\.?\s+\p{Lu}/u.exec(texto)?.[1]
  if (!materia || !numero) return false
  if (materia.texto === '') return numero === '1'
  return /^1[.\s]/.test(materia.texto) && numero !== '1' && emMaiusculas(texto)
}

interface EmMontagem {
  cargo: string[]
  bloco: string | null
  nome: string
  pagina: number | null
  texto: string
  linhas: LinhaEdital[]
}

/** Sem título de matéria: usa o do bloco, sem a numeração nem o módulo. */
function nomeDoBloco(bloco: string | null): string {
  const nome = bloco && /CONHECIMENTOS?\s+[\p{L}]+/iu.exec(bloco)?.[0]
  return nome ?? 'Conhecimentos específicos'
}

/** Matérias numeradas em romanos dentro de outra: "II DIREITO CIVIL: 1 …". */
function separarInternas(materia: EmMontagem): EmMontagem[] {
  const partes: EmMontagem[] = []
  const padrao = /(?:^|[.;]\s+)[IVX]+\s+(\p{Lu}[\p{Lu}\s,/–-]{5,}?)\s*:?\s+(?=1\.?\s)/gu
  const achados = [...materia.texto.matchAll(padrao)]
  if (achados.length === 0) return [materia]
  const antes = materia.texto.slice(0, achados[0]?.index ?? 0).trim()
  if (antes !== '') partes.push({ ...materia, texto: antes })
  achados.forEach((achado, i) => {
    const inicio = achado.index + achado[0].length
    partes.push({
      ...materia,
      nome: achado[1] ?? materia.nome,
      texto: materia.texto.slice(inicio, achados[i + 1]?.index).trim(),
    })
  })
  return partes
}

function separar(linhas: readonly LinhaEdital[]): Omit<ConteudoEdital, 'achado'> {
  const materias: EmMontagem[] = []
  const soltas: LinhaEdital[] = []
  /** Matéria que recebe as próximas linhas; `null` = nenhuma aberta. */
  const aberta: { materia: EmMontagem | null } = { materia: null }
  let cargo: string[] = []
  let bloco: string | null = null
  /** Houve cargo e ainda não houve matéria depois dele. */
  let cargoAberto = false as boolean

  const abrir = (nome: string, pagina: number | null, texto: string) => {
    aberta.materia = { cargo, bloco, nome: nome.trim(), pagina, texto, linhas: [] }
    materias.push(aberta.materia)
    cargoAberto = false
  }
  /** Lê um título que pode ocupar várias linhas; devolve o índice da última. */
  const lerTitulo = (inicio: number): { texto: string; fim: number } => {
    let fim = inicio
    let texto = linhas[inicio]?.texto ?? ''
    while (fim - inicio < 4) {
      const linha = linhas[fim]
      const seguinte = linhas[fim + 1]
      if (!linha || !seguinte || !tituloContinua(linha) || !emMaiusculas(seguinte.texto)) break
      const semSecao = seguinte.texto.replace(NUMERACAO_SECAO, '')
      if (CARGO.test(semSecao) || BLOCO.test(semSecao)) break
      fim++
      texto = `${texto} ${seguinte.texto}`
    }
    return { texto: texto.replace(/\t/g, ' '), fim }
  }
  /** "3. ANALISTA" seguido de "3.1. CONHECIMENTOS …" abre uma parte do edital. */
  const abreParte = (inicio: number): boolean => {
    const numero = /^(\d{1,2})\.?\s+\p{Lu}/u.exec(linhas[inicio]?.texto ?? '')?.[1]
    if (!numero || !emMaiusculas(linhas[inicio]?.texto ?? '')) return false
    const seguinte = linhas[lerTitulo(inicio).fim + 1]?.texto ?? ''
    return seguinte.startsWith(`${numero}.1`) && BLOCO.test(seguinte.replace(NUMERACAO_SECAO, ''))
  }
  const definirCargo = (nome: string, detalhe: boolean, principal = false) => {
    const limpo = nome
      .trim()
      .replace(/^PARA\s+OS?\s+CARGOS?[^:]*:\s*/, '')
      .replace(/\s*[-–—:]$/, '')
    const [atual] = cargo
    // "ÁREA 2" depois de "ÁREA 1" é irmã dela; depois de um cargo, faz parte dele.
    const dentro = atual !== undefined && (detalhe ? !DETALHE_CARGO.test(atual) : GRUPO.test(atual))
    cargo = dentro && !principal && !GRUPO.test(limpo) ? [atual, limpo] : [limpo]
    aberta.materia = null
    cargoAberto = true
  }

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i]
    if (!linha) continue
    const anterior = linhas[i - 1]
    const inicioParagrafo =
      !aberta.materia ||
      !anterior ||
      anterior.fimParagrafo ||
      /[.;:!?)]$/.test(anterior.texto) ||
      aberta.materia.texto === ''
    const texto = linha.texto.replace(/\t/g, ' ')
    // "3.1 CARGO 2" e "❖ CARGO" → "CARGO 2"; "A) FILOSOFIA" → "FILOSOFIA".
    const semNumero = texto
      .replace(NUMERACAO_SECAO, '')
      .replace(/^(?:[^\p{L}\p{N}"“(]+|[A-Z]\)\s+)(?=\p{Lu})/u, '')
    const maiuscula = emMaiusculas(semNumero)

    // O que vem depois é outro anexo.
    if (materias.length > 0 && /^ANEXO\s+[IVXLC\d]+\b/.test(texto) && maiuscula) break
    // Antes de tudo: o número do grupo pode parecer o próximo item da matéria.
    if (inicioParagrafo && GRUPO_NUMERADO.test(texto) && maiuscula) {
      const { texto: titulo, fim } = lerTitulo(i)
      const grupo = titulo.replace(GRUPO_NUMERADO, '').replace(EXCECAO_GRUPO, '')
      if (GRUPO.test(grupo)) {
        definirCargo(grupo, false)
        cargoAberto = false
        i = fim
        continue
      }
    }
    if (inicioParagrafo && (abreParte(i) || !itemDaMateria(aberta.materia, texto))) {
      if (BLOCO.test(semNumero) && semNumero.length < 130 && !/[.;]\s+\S/.test(semNumero)) {
        bloco = semNumero.replace(/[:.]$/, '')
        if (/TODOS|COMUM/i.test(bloco)) cargo = []
        aberta.materia = null
        continue
      }
      if (GRUPO.test(semNumero)) {
        definirCargo(semNumero, false)
        cargoAberto = false
        continue
      }
      if (CARGO.test(semNumero) && (maiuscula || /^CARGO/.test(semNumero))) {
        const { texto: titulo, fim } = lerTitulo(i)
        const limpo = titulo.replace(texto, semNumero)
        const detalhe = !/^(?:PARA\s+OS?\s+)?(?:CARGO|EMPREGO)/.test(limpo)
        definirCargo(limpo, detalhe)
        i = fim
        continue
      }
      if (maiuscula) {
        const { texto: titulo, fim } = lerTitulo(i)
        const limpo = titulo.replace(texto, semNumero)
        const seguinte = linhas[fim + 1]
        const proxima = seguinte?.texto.replace(NUMERACAO_SECAO, '') ?? ''
        const direto = tituloNaLinha(limpo)
        if (direto) {
          abrir(direto.nome, linha.pagina, direto.resto)
          i = fim
          continue
        }
        // O título continua na linha que já traz o conteúdo.
        const emendado =
          linhas[fim] && tituloContinua(linhas[fim]) ? tituloNaLinha(`${limpo} ${proxima}`) : null
        if (emendado && emendado.nome.length > limpo.length) {
          abrir(emendado.nome, linha.pagina, emendado.resto)
          i = fim + 1
          continue
        }
        const conteudo = limpo
          .replace(TITULO_CONTEUDO, '')
          .replace(/^\s*[-–—:]\s*/, '')
          .replace(/^\(.*\)$/, '')
        const profissao = PROFISSAO.test(conteudo) && !/:\s*$/.test(conteudo)
        if (conteudo !== '' && (BLOCO.test(proxima) || profissao)) {
          // "3. ANALISTA" seguido de "3.1. CONHECIMENTOS": não faz parte do "2. CARGOS …".
          definirCargo(conteudo.replace(NUMERO_CARGO, ''), false, abreParte(i))
        } else if (conteudo !== '' && seguinte && !emMaiusculas(proxima)) {
          abrir(limpo.replace(/\s*[:.]$/, ''), linha.pagina, '')
        } else {
          soltas.push(...linhas.slice(i, fim + 1))
          aberta.materia = null
        }
        i = fim
        continue
      }
      const titulo = tituloNaLinha(semNumero)
      if (titulo) {
        if (PROFISSAO.test(titulo.nome) && emMaiusculas(titulo.nome)) {
          definirCargo(titulo.nome, false)
          abrir(nomeDoBloco(bloco), linha.pagina, titulo.resto)
        } else {
          abrir(titulo.nome, linha.pagina, titulo.resto)
        }
        continue
      }
      // "3. Arquiteto" seguido de "1. …": a numeração recomeça, é outra função.
      const funcao = /^\d+\.\s+(\p{Lu}[^.;:\d]{3,80})$/u.exec(texto)
      if (funcao && cargo.length > 0 && /^1\.?\s+\S/.test(linhas[i + 1]?.texto ?? '')) {
        definirCargo(funcao[1] ?? '', true)
        continue
      }
      // Título em minúsculas numa linha só, seguido do item 1.
      if (
        texto.length <= 80 &&
        linha.fimParagrafo &&
        /^\p{Lu}[^.;\d]+$/u.test(texto) &&
        /^1\.?\s+\S/.test(linhas[i + 1]?.texto ?? '')
      ) {
        abrir(texto.replace(/:$/, ''), linha.pagina, '')
        continue
      }
    }
    if (!aberta.materia && cargoAberto) abrir(nomeDoBloco(bloco), linha.pagina, '')
    if (aberta.materia) {
      aberta.materia.texto = emendar(aberta.materia.texto, texto)
      aberta.materia.linhas.push(linha)
    } else {
      soltas.push(linha)
    }
  }

  const lidas = materias.flatMap(separarInternas).map((materia) => ({
    materia,
    lidos: lerItens(materia.texto),
  }))
  // Assinaturas e avisos entre as matérias numeradas não são matérias.
  const numeradas = lidas.filter(({ lidos }) => lidos.itens.some((item) => item.codigo !== null))
  const quaseTodas = numeradas.length >= lidas.length * 0.7
  const resultado: MateriaEdital[] = []
  for (const { materia, lidos } of lidas) {
    const vazia = lidos.itens.length === 0
    // Cabeçalhos das explicações do Cebraspe, antes das matérias.
    const explicacao = /^(?:HABILIDADES|CONHECIMENTOS)$/.test(materia.nome) && !materia.bloco
    const estranha =
      quaseTodas && !lidos.itens.some((i) => i.codigo !== null) && materia.texto.length < 120
    if (vazia || estranha || explicacao) {
      soltas.push(
        { pagina: materia.pagina, texto: materia.nome, fimParagrafo: true },
        ...materia.linhas,
      )
      continue
    }
    const { cargo: doCargo, bloco: doBloco, nome, pagina, texto } = materia
    resultado.push({ cargo: doCargo, bloco: doBloco, nome, pagina, texto, ...lidos })
  }
  return { materias: resultado.map(cargoComoMateria), soltas }
}

/** Para comparar títulos: sem diferença de travessão, espaço ou caixa. */
function semTravessao(titulo: string): string {
  return titulo
    .toUpperCase()
    .replace(/\s*[-–—]\s*/g, ' - ')
    .replace(/\s+/g, ' ')
}

/** "ANALISTA A E ANALISTA B": o título reúne este cargo e outro. */
function reune(grupo: string, cargo: string): boolean {
  const [todos, um] = [semTravessao(grupo), semTravessao(cargo)]
  return todos.startsWith(`${um} E `) || todos.endsWith(` E ${um}`)
}

/** Dentro de "CARGOS DE NÍVEL SUPERIOR", "Advogado" é um cargo, não uma matéria. */
function cargoComoMateria(materia: MateriaEdital): MateriaEdital {
  const [grupo] = materia.cargo
  const especifico = /ESPEC[ÍI]FIC/i.test(materia.bloco ?? '')
  if (!grupo || materia.cargo.length > 1 || !especifico) return materia
  if (!GRUPO.test(grupo) && !reune(grupo, materia.nome)) return materia
  if (!PROFISSAO.test(materia.nome.toUpperCase())) return materia
  return { ...materia, cargo: [grupo, materia.nome], nome: nomeDoBloco(materia.bloco) }
}

/** Nome do cargo na tela: sem o título que só junta os nomes dos cargos. */
export function rotuloDoCargo(cargo: readonly string[]): string {
  const [grupo = '', nome] = cargo
  return nome !== undefined && reune(grupo, nome) ? cargo.slice(1).join(' · ') : cargo.join(' · ')
}

function contarItens(materias: readonly MateriaEdital[]): number {
  return materias.reduce((soma, materia) => soma + materia.itens.length, 0)
}

/**
 * Lê o conteúdo programático. O título pode aparecer mais de uma vez (sumário,
 * remissões): vale o que leva a mais itens. Com `trechoEscolhido`, as linhas já
 * são só o conteúdo e tudo é lido.
 */
export function lerConteudo(
  linhas: readonly LinhaEdital[],
  trechoEscolhido = false,
): ConteudoEdital {
  if (trechoEscolhido) return { achado: true, ...separar(linhas) }
  let melhor: ConteudoEdital = { achado: false, materias: [], soltas: [] }
  linhas.forEach((linha, i) => {
    const titulo = linha.texto.replace(/\t/g, ' ')
    if (titulo.length > 120 || !TITULO_CONTEUDO.test(titulo) || /\.{4}|[.;]$/.test(titulo)) return
    const lido = { achado: true, ...separar(linhas.slice(i + 1)) }
    if (!melhor.achado || contarItens(lido.materias) > contarItens(melhor.materias)) melhor = lido
  })
  return melhor
}

/** "CARGOS 2 A 17: PERITO": conteúdo comum a uma faixa de cargos numerados. */
function faixaDeCargos(nome: string): { de: number; ate: number } | null {
  const achado = /^(?:CARGOS|EMPREGOS)\s+(\d+)\s+(?:A|E)\s+(\d+)/.exec(nome)
  return achado ? { de: Number(achado[1]), ate: Number(achado[2]) } : null
}

/** Cargos que o usuário pode escolher: os mais específicos de cada ramo. */
export function listarCargos(materias: readonly MateriaEdital[]): string[][] {
  const vistos = new Map(materias.map(({ cargo }) => [cargo.join('\n'), cargo]))
  const todos = [...vistos.values()].filter((cargo) => cargo.length > 0)
  const temNumerados = todos.some(([nome = '']) => /^(?:CARGO|EMPREGO)\s+\d/.test(nome))
  return todos.filter(
    (cargo) =>
      !(temNumerados && faixaDeCargos(cargo[0] ?? '')) &&
      !todos.some((outro) => outro.length > cargo.length && outro[0] === cargo[0]),
  )
}

/** "… PARA OS CARGOS DE NÍVEL MÉDIO" → "NÍVEL MÉDIO"; `null` = para todos. */
function restricaoDoBloco(bloco: string | null): string | null {
  const alvo =
    /PARA\s+(?:OS?|TODAS\s+AS\s+[ÁA]REAS\s+DOS?)\s+(?:CARGOS?|EMPREGOS?)\s+(?:DE\s+)?(.+)$/i.exec(
      bloco ?? '',
    )?.[1]
  return alvo ? alvo.toUpperCase() : null
}

/** Matérias comuns a todos mais as do cargo escolhido (`null` = só há um). */
export function materiasDoCargo(
  materias: readonly MateriaEdital[],
  escolhido: readonly string[] | null,
): MateriaEdital[] {
  const nome = (escolhido ?? []).join(' ').toUpperCase()
  const numero = Number(/^(?:CARGO|EMPREGO)\s+(\d+)/.exec(nome)?.[1] ?? Number.NaN)
  // "CARGOS 2 A 17: PERITO" com um cargo 15 que é escrivão: o nome desfaz a
  // dúvida, se ele aparecer em algum dos cargos numerados.
  const numerados = materias
    .map(({ cargo }) => (cargo[0] ?? '').toUpperCase())
    .filter((titulo) => /^(?:CARGO|EMPREGO)\s+\d/.test(titulo))
  const deOutro = (titulo: string) => {
    const alvo = /^[^:]+:\s*(.+)$/.exec(titulo.toUpperCase())?.[1]
    return (
      alvo !== undefined && !nome.includes(alvo) && numerados.some((outro) => outro.includes(alvo))
    )
  }
  const dele = materias.filter(({ cargo }) => {
    const titulo = cargo[0] ?? ''
    const faixa = faixaDeCargos(titulo)
    if (faixa && numero >= faixa.de && numero <= faixa.ate) return !deOutro(titulo)
    return cargo.every((parte, i) => parte === escolhido?.[i])
  })
  // Básicas de cada nível ou cargo: ficam as que citam o escolhido, no nome dele
  // ou no título das específicas. Se nenhuma citar, ficam todas para conferir.
  const doEscolhido = new Set(
    dele.filter((m) => m.cargo.length > 0).map((m) => restricaoDoBloco(m.bloco)),
  )
  const comuns = dele.filter((m) => m.cargo.length === 0)
  const combina = (m: MateriaEdital) => {
    const alvo = restricaoDoBloco(m.bloco)
    return alvo !== null && (nome.includes(alvo) || doEscolhido.has(alvo))
  }
  const algumaCombina = comuns.some(combina)
  // O cargo que tem a própria "Língua Portuguesa" não usa a comum a todos.
  const proprias = new Set(dele.filter((m) => m.cargo.length > 0).map((m) => m.nome))
  return dele.filter((m) => {
    if (m.cargo.length > 0) return true
    if (algumaCombina && restricaoDoBloco(m.bloco) !== null && !combina(m)) return false
    return !proprias.has(m.nome)
  })
}
