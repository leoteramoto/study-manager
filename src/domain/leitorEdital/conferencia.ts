// Do edital lido à conferência na tela e dela ao edital que o app importa
// (RN110 a RN112). Funções puras: nada é gravado aqui.
import { arredondarPeso, PESO_MAXIMO, PESO_MINIMO, PESO_PADRAO } from '../calculos'
import type { Resultado } from '../backup'
import { TAMANHO_MAXIMO_BLOCO, TAMANHO_MAXIMO_NOME } from '../cadastro'
import { chaveComparacao, normalizarNome } from '../codigo'
import { type Edital, lerEdital } from '../edital'
import { LIMITES_TOPICO } from '../topicos'
import {
  agruparItens,
  type Detalhe,
  DETALHE_PADRAO,
  type ItemEdital,
  lerLinhaTopico,
  type TopicoLido,
} from './itens'
import { type ConteudoEdital, lerConteudo, type MateriaEdital, materiasDoCargo } from './leitura'
import type { LinhaEdital } from './linhas'
import { sugerirNome, sugerirSigla } from './nomes'
import { blocoDe, type DadosProva, lerProva, type QuestoesDoCargo, questoesDoCargo } from './prova'

export interface EditalLido {
  /** Números dos cargos citados no edital que ficaram sem matérias. */
  cargosSemMaterias: number[]
  conteudo: ConteudoEdital
  prova: DadosProva
  sigla: string
}

export interface MateriaConferencia {
  /** Só para a tela: identifica a linha. */
  chave: number
  incluir: boolean
  nome: string
  descricao: string | null
  bloco: string | null
  pagina: number | null
  /** Texto do edital, para comparar; `null` na resposta da IA. */
  original: string | null
  /** `null` depois de o usuário mudar os tópicos à mão. */
  itens: ItemEdital[] | null
  detalhe: Detalhe
  topicos: TopicoLido[]
  questoes: number | null
  /** Peso de cada questão, já na escala de 0,1 a 100. */
  pesoQuestao: number
  /** `null` = o edital não informa. */
  peso: number | null
  avisos: string[]
}

export interface Conferencia {
  sigla: string
  dataProva: string | null
  descontoPorErro: number | null
  materias: MateriaConferencia[]
  avisos: string[]
  /** Trechos do conteúdo que não entraram em nenhuma matéria. */
  soltas: string[]
}

/** Lê o edital inteiro. `trecho` = páginas do conteúdo, quando o título não é achado. */
export function lerEditalEmTexto(
  linhas: readonly LinhaEdital[],
  trecho: { de: number; ate: number } | null = null,
): EditalLido {
  const conteudo = trecho
    ? lerConteudo(
        linhas.filter(
          ({ pagina }) => pagina === null || (pagina >= trecho.de && pagina <= trecho.ate),
        ),
        true,
      )
    : lerConteudo(linhas)
  return {
    conteudo,
    prova: lerProva(linhas),
    sigla: sugerirSigla(linhas),
    cargosSemMaterias: cargosSemMaterias(linhas, conteudo.materias),
  }
}

/** "CARGO 303: …" aparece no edital, mas não no conteúdo lido. */
function cargosSemMaterias(
  linhas: readonly LinhaEdital[],
  materias: readonly MateriaEdital[],
): number[] {
  const numerosDe = (textos: readonly string[]) =>
    new Set(
      textos.flatMap((texto) => {
        const achado = /^(?:CARGO|EMPREGO)S?\s+(\d{1,3})(?:\s+[AE]\s+(\d{1,3}))?\s*[:–-]/.exec(
          texto,
        )
        if (!achado) return []
        const de = Number(achado[1])
        const ate = Number(achado[2] ?? achado[1])
        return Array.from({ length: Math.max(0, ate - de) + 1 }, (_, i) => de + i)
      }),
    )
  const lidos = numerosDe(materias.flatMap(({ cargo }) => cargo))
  if (lidos.size === 0) return []
  const citados = numerosDe(linhas.map((linha) => linha.texto.replace(/^\d+(?:\.\d+)+\.?\s+/, '')))
  return [...citados].filter((numero) => !lidos.has(numero)).sort((a, b) => a - b)
}

/** Acima disso, é provável que duas matérias tenham vindo juntas. */
const MUITOS_TOPICOS = 120

/** O que não fecha no cargo escolhido (RN111). */
function avisosDoCargo(
  doCargo: readonly MateriaEdital[],
  todas: readonly MateriaEdital[],
  numeros: QuestoesDoCargo,
  prova: DadosProva,
): string[] {
  const avisos: string[] = []
  const soma = Math.round(
    numeros.materias.reduce((total, n) => total + (n.questoes ?? n.estimativa ?? 0), 0),
  )
  const { total } = numeros
  if (soma === 0) {
    const cita = total !== null || prova.pagina !== null
    const onde = prova.pagina === null ? '' : ` (página ${String(prova.pagina)})`
    avisos.push(
      cita
        ? `O edital fala do número de questões${onde}, mas não consegui ligar às matérias. Elas começam com peso 1: confira no edital e preencha.`
        : 'Não achei o número de questões no edital: todas as matérias começam com peso 1.',
    )
  } else if (total !== null && soma < total) {
    avisos.push(
      `Achei ${String(soma)} das ${String(total)} questões da prova. Confira no edital o que falta.`,
    )
  } else if (total !== null && soma > total) {
    avisos.push(
      `As questões somam ${String(soma)}, mais que as ${String(total)} da prova. Confira no edital.`,
    )
  }
  const partes = (materias: readonly MateriaEdital[]) =>
    new Set(materias.map(({ bloco }) => blocoDe(bloco ?? '')))
  const [daqui, doEdital] = [partes(doCargo), partes(todas)]
  // Com matérias fora de qualquer parte, não dá para saber o que falta.
  const separado = !daqui.has(null)
  if (separado && doEdital.has('especifico') && !daqui.has('especifico')) {
    avisos.push(
      'Este cargo veio sem as matérias específicas. Elas podem estar em outro cargo da lista: confira no edital.',
    )
  }
  if (separado && doEdital.has('geral') && !daqui.has('geral')) {
    avisos.push(
      'Este cargo veio sem as matérias gerais. Elas podem estar em outro cargo da lista: confira no edital.',
    )
  }
  return avisos
}

/** Peso dentro de 0,1 a 100, com uma casa. */
export function limitarPeso(valor: number): number {
  return Math.min(PESO_MAXIMO, Math.max(PESO_MINIMO, arredondarPeso(valor)))
}

/** Monta a conferência com as matérias do cargo (`null` = edital de um cargo só). */
export function conferirCargo(lido: EditalLido, cargo: readonly string[] | null): Conferencia {
  const { conteudo, prova } = lido
  const doCargo = materiasDoCargo(conteudo.materias, cargo)
  const questoesLidas = questoesDoCargo(prova, doCargo, cargo)
  const { materias: numeros, semMateria } = questoesLidas
  const maior = Math.max(
    0,
    ...numeros.map((n) => (n.questoes ?? n.estimativa ?? 0) * n.pesoQuestao),
  )
  const fator = maior > PESO_MAXIMO ? PESO_MAXIMO / maior : 1
  const materias = doCargo.map((materia, chave): MateriaConferencia => {
    const { questoes = null, estimativa = null, pesoQuestao = 1 } = numeros[chave] ?? {}
    const { nome, descricao, ressalva } = sugerirNome(materia.nome)
    const base = questoes ?? estimativa
    const avisos: string[] = []
    if (ressalva) avisos.push(`O edital faz uma ressalva: ${ressalva}.`)
    if (descricao) avisos.push('Nome encurtado: o completo fica na descrição.')
    if (materia.saltos.length > 0) {
      avisos.push(`A numeração do edital pula (${materia.saltos.join(', ')}). Confira os tópicos.`)
    }
    if (base === null && maior > 0) {
      avisos.push('Não achei as questões desta matéria: peso 1.')
    }
    if (materia.itens.length > MUITOS_TOPICOS) {
      avisos.push(
        `São ${String(materia.itens.length)} itens: pode haver mais de uma matéria aqui. Para separar, escreva "# Nome" numa linha dos tópicos.`,
      )
    }
    const { itens, bloco, pagina, texto, introducao, observacao } = materia
    const complemento = [descricao, introducao, observacao].filter((t) => t !== null).join(' ')
    return {
      chave,
      incluir: true,
      nome,
      descricao: complemento === '' ? null : complemento.slice(0, 500).trim(),
      bloco: bloco === null ? null : sugerirBloco(bloco),
      pagina,
      original: texto,
      itens,
      detalhe: DETALHE_PADRAO,
      topicos: agruparItens(itens, DETALHE_PADRAO),
      questoes,
      pesoQuestao: pesoQuestao * fator,
      peso: base === null ? null : limitarPeso(base * pesoQuestao * fator),
      avisos,
    }
  })
  return {
    sigla: lido.sigla,
    dataProva: prova.dataProva,
    descontoPorErro: prova.descontoPorErro,
    materias,
    avisos: [
      ...avisosDoCargo(doCargo, conteudo.materias, questoesLidas, prova),
      ...(numeros.some((n) => n.questoes === null && n.estimativa !== null)
        ? [
            'O edital só informa o total de questões de algumas partes da prova. O peso foi dividido por igual entre as matérias da parte: ajuste se quiser.',
          ]
        : []),
      ...semMateria.map(
        (nome) =>
          `O quadro de questões cita "${nome}", que não foi achada no conteúdo programático.`,
      ),
    ],
    soltas: conteudo.soltas.map((linha) => linha.texto.replace(/\t/g, ' ')),
  }
}

/** "MÓDULO I – CONHECIMENTOS BÁSICOS" → "Conhecimentos básicos". */
function sugerirBloco(bloco: string): string {
  const inteiro = bloco.replace(/^M[ÓO]DULO\s+\S+\s*[-–—:]?\s*/i, '').toLowerCase()
  const nome =
    inteiro.length > TAMANHO_MAXIMO_BLOCO ? inteiro.replace(/\s+para\s+os?\s.*$/, '') : inteiro
  return (nome.charAt(0).toUpperCase() + nome.slice(1)).slice(0, TAMANHO_MAXIMO_BLOCO)
}

export function mudarDetalhe(materia: MateriaConferencia, detalhe: Detalhe): MateriaConferencia {
  if (!materia.itens) return materia
  return { ...materia, detalhe, topicos: agruparItens(materia.itens, detalhe) }
}

/** Mudar as questões recalcula o peso; o peso ainda pode ser ajustado depois. */
export function mudarQuestoes(
  materia: MateriaConferencia,
  questoes: number | null,
): MateriaConferencia {
  if (questoes === null) return { ...materia, questoes }
  return { ...materia, questoes, peso: limitarPeso(questoes * materia.pesoQuestao) }
}

/** Um tópico por linha, com a numeração na frente. */
export function topicosEmTexto(topicos: readonly TopicoLido[]): string {
  return topicos.map(({ codigo, titulo }) => (codigo ? `${codigo} ${titulo}` : titulo)).join('\n')
}

/**
 * Troca os tópicos pelos digitados. Uma linha "# Nome" separa o que vem depois
 * numa matéria nova, para quando o leitor não viu um título.
 */
export function aplicarTopicosDigitados(
  materias: readonly MateriaConferencia[],
  chave: number,
  texto: string,
): MateriaConferencia[] {
  let proxima = Math.max(-1, ...materias.map((m) => m.chave)) + 1
  return materias.flatMap((materia) => {
    if (materia.chave !== chave) return [materia]
    const partes: { nome: string | null; linhas: string[] }[] = [{ nome: null, linhas: [] }]
    for (const linha of texto.split('\n')) {
      const titulo = /^\s*#+\s*(\S.*)$/.exec(linha)
      if (titulo) partes.push({ nome: normalizarNome(titulo[1] ?? ''), linhas: [] })
      else partes.at(-1)?.linhas.push(linha)
    }
    return partes.map(({ nome, linhas }): MateriaConferencia => {
      const topicos = linhas.map(lerLinhaTopico).filter((topico) => topico !== null)
      if (nome === null) return { ...materia, itens: null, topicos }
      return {
        ...materia,
        chave: proxima++,
        nome,
        descricao: null,
        itens: null,
        topicos,
        questoes: null,
        peso: null,
        avisos: ['Matéria separada por você: informe as questões ou o peso.'],
      }
    })
  })
}

/**
 * Junta a matéria `chave` na matéria `destino`. Com nomes diferentes (um título
 * lido a mais), o nome vira tópico; com nomes iguais, os tópicos repetidos saem.
 */
export function juntarMaterias(
  materias: readonly MateriaConferencia[],
  chave: number,
  destino: number,
): MateriaConferencia[] {
  const alvo = materias.find((m) => m.chave === destino)
  const atual = materias.find((m) => m.chave === chave)
  if (!alvo || !atual || alvo === atual) return [...materias]
  const mesmoNome = chaveNome(alvo.nome) === chaveNome(atual.nome)
  const jaTem = new Set(alvo.topicos.map((t) => chaveNome(t.titulo)))
  const soma = (a: number | null, b: number | null) =>
    a === null && b === null ? null : (a ?? 0) + (b ?? 0)
  const peso = soma(alvo.peso, atual.peso)
  const junta: MateriaConferencia = {
    ...alvo,
    itens: null,
    topicos: [
      ...alvo.topicos,
      ...(mesmoNome
        ? atual.topicos.filter((t) => !jaTem.has(chaveNome(t.titulo)))
        : [{ codigo: null, titulo: atual.nome }, ...atual.topicos]),
    ],
    original: [alvo.original, atual.nome, atual.original].filter(Boolean).join('\n'),
    questoes: soma(alvo.questoes, atual.questoes),
    peso: peso === null ? null : limitarPeso(peso),
  }
  return materias.flatMap((m) => (m === atual ? [] : m === alvo ? [junta] : [m]))
}

function chaveNome(nome: string): string {
  return chaveComparacao(normalizarNome(nome))
}

/** Matérias incluídas com o nome de outra que vem antes na lista → a outra. */
export function nomesRepetidos(
  materias: readonly MateriaConferencia[],
): Map<number, MateriaConferencia> {
  const vistas = new Map<string, MateriaConferencia>()
  const repetidas = new Map<number, MateriaConferencia>()
  for (const materia of materias) {
    const nome = chaveNome(materia.nome)
    if (!materia.incluir || nome === '') continue
    const outra = vistas.get(nome)
    if (outra) repetidas.set(materia.chave, outra)
    else vistas.set(nome, materia)
  }
  return repetidas
}

/** Quanto da meta do mês cabe a cada matéria incluída, em % (RN09, RN112). */
export function parteDaMeta(
  materias: readonly MateriaConferencia[],
  /** Soma dos pesos das outras matérias do mês. */
  outrosPesos: number,
): Map<number, number> {
  const incluidas = materias.filter((m) => m.incluir)
  const soma = incluidas.reduce((total, m) => total + (m.peso ?? PESO_PADRAO), outrosPesos)
  return new Map(incluidas.map((m) => [m.chave, ((m.peso ?? PESO_PADRAO) / soma) * 100]))
}

/** O que impede de continuar, por matéria incluída. */
export function problemasDaConferencia(
  materias: readonly MateriaConferencia[],
): Map<number, string> {
  const problemas = new Map<number, string>()
  const repetidas = nomesRepetidos(materias)
  for (const { chave, incluir, nome, topicos } of materias) {
    if (!incluir) continue
    const limpo = normalizarNome(nome)
    const outra = repetidas.get(chave)
    if (limpo === '') problemas.set(chave, 'Informe o nome.')
    else if (limpo.length > TAMANHO_MAXIMO_NOME) {
      problemas.set(chave, `O nome deve ter no máximo ${String(TAMANHO_MAXIMO_NOME)} caracteres.`)
    } else if (outra) {
      const onde = outra.pagina === null ? '' : ` (a outra está na página ${String(outra.pagina)})`
      problemas.set(
        chave,
        `Este edital traz duas matérias com este nome${onde}. Junte as duas, mude o nome de uma ou desmarque uma.`,
      )
    } else if (topicos.some((t) => t.titulo.length > LIMITES_TOPICO.titulo)) {
      problemas.set(
        chave,
        `Há um tópico com mais de ${String(LIMITES_TOPICO.titulo)} caracteres: divida-o em duas linhas.`,
      )
    }
  }
  return problemas
}

export interface DadosObjetivo {
  nome: string
  sigla: string
  dataProva: string | null
  descontoPorErro: number | null
}

/** O resultado passa pela mesma validação do arquivo de edital (RN89). */
export function montarEdital(
  objetivo: DadosObjetivo,
  materias: readonly MateriaConferencia[],
  novoId: () => string,
): Resultado<Edital> {
  const incluidas = materias.filter((m) => m.incluir)
  if (incluidas.length === 0) return { ok: false, erro: 'Escolha pelo menos uma matéria.' }
  const conteudo = {
    app: 'study-manager',
    tipo: 'edital',
    versao: 1,
    objetivo,
    materias: incluidas.map(({ nome, descricao, bloco, questoes, peso, topicos }) => ({
      nome,
      descricao,
      bloco,
      questoes,
      peso,
      topicos: topicos.map(({ codigo, titulo }) => ({ id: novoId(), codigo, titulo })),
    })),
  }
  return lerEdital(JSON.stringify(conteudo))
}
