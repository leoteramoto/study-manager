// Importação de edital em JSON (RN89–RN96). Funções puras: leem o arquivo e
// calculam o que mudaria. Quem grava é o repositório (`db/editalRepositorio`).
//
// O arquivo é dado não confiável: nada é usado antes de passar pelo Zod.
import { z } from 'zod'
import type { DadosBackup, Resultado } from './backup'
import { esquemaPeso } from './calculos'
import {
  corPadrao,
  esquemaDesconto,
  esquemaQuestoesEdital,
  proximaOrdem,
  TAMANHO_MAXIMO_BLOCO,
  TAMANHO_MAXIMO_DESCRICAO,
  TAMANHO_MAXIMO_NOME,
} from './cadastro'
import {
  chaveComparacao,
  codigoEmUso,
  gerarCodigo,
  normalizarNome,
  normalizarSigla,
  validarSigla,
} from './codigo'
import { CAMPOS_NOVOS_OBJETIVO } from './migracao'
import { dataValida } from './tempo'
import { chaveTitulo, LIMITES_TOPICO, PRIORIDADES } from './topicos'

export const TAMANHO_MAXIMO_EDITAL_BYTES = 5 * 1024 * 1024
const MAXIMO_MATERIAS = 100
const MAXIMO_TOPICOS = 5000

export const MENSAGENS_EDITAL = {
  grande: 'O arquivo é grande demais para ser um edital (limite de 5 MB).',
  json: 'O arquivo não pôde ser lido: o conteúdo não é um JSON válido.',
  outro: 'Este arquivo não é um edital do Study Manager.',
  versao: 'Este edital usa um formato mais novo. Atualize o app para importá-lo.',
} as const

type Objetivo = DadosBackup['objetivos'][number]
type Materia = DadosBackup['materias'][number]
type Topico = DadosBackup['topicos'][number]
type Questoes = DadosBackup['questoes'][number]

// ---------------------------------------------------------------------------
// Leitura do arquivo
// ---------------------------------------------------------------------------

const obrigatorio = (maximo: number) =>
  z.string().transform(normalizarNome).pipe(z.string().min(1).max(maximo))

/** Aceita `null` ou ausência; texto vazio também vira `null`. */
const opcional = (maximo: number) =>
  z
    .string()
    .transform((texto) => texto.normalize('NFC').trim())
    .pipe(z.string().max(maximo))
    .nullish()
    .transform((texto) => (texto ? texto : null))

const esquemaEdital = z.strictObject({
  app: z.literal('study-manager'),
  tipo: z.literal('edital'),
  versao: z.literal(1),
  objetivo: z.strictObject({
    nome: obrigatorio(TAMANHO_MAXIMO_NOME),
    sigla: z
      .string()
      .transform(normalizarSigla)
      .refine((sigla) => validarSigla(sigla) === null, 'use até 10 letras sem acento ou números'),
    dataProva: z
      .string()
      .refine(dataValida, 'a data não existe; use AAAA-MM-DD')
      .nullish()
      .transform((data) => data ?? null),
    descontoPorErro: esquemaDesconto.nullish().transform((valor) => valor ?? null),
  }),
  materias: z
    .array(
      z.strictObject({
        nome: obrigatorio(TAMANHO_MAXIMO_NOME),
        descricao: opcional(TAMANHO_MAXIMO_DESCRICAO),
        bloco: opcional(TAMANHO_MAXIMO_BLOCO),
        questoes: esquemaQuestoesEdital.nullish().transform((valor) => valor ?? null),
        peso: esquemaPeso.nullish().transform((valor) => valor ?? null),
        topicos: z.array(
          z.strictObject({
            id: z.uuid().transform((id) => id.toLowerCase()),
            codigo: opcional(LIMITES_TOPICO.codigo),
            titulo: obrigatorio(LIMITES_TOPICO.titulo),
            prioridade: z
              .enum(PRIORIDADES)
              .nullish()
              .transform((valor) => valor ?? null),
            equivaleA: z
              .array(z.uuid().transform((id) => id.toLowerCase()))
              .nullish()
              .transform((ids) => ids ?? []),
          }),
        ),
      }),
    )
    .min(1)
    .max(MAXIMO_MATERIAS),
})

export type Edital = z.output<typeof esquemaEdital>

function descreverErro(erro: z.ZodError): string {
  const problema = erro.issues[0]
  if (!problema) return 'O edital não é válido.'
  const [secao, indiceMateria, campoMateria, indiceTopico] = problema.path
  const partes: string[] = []
  if (secao === 'materias' && typeof indiceMateria === 'number') {
    partes.push(`matéria ${indiceMateria + 1}`)
    if (campoMateria === 'topicos' && typeof indiceTopico === 'number') {
      partes.push(`tópico ${indiceTopico + 1}`)
    }
  }
  const desconhecido = problema.code === 'unrecognized_keys' ? problema.keys[0] : undefined
  const campo = [...problema.path].reverse().find((parte) => typeof parte === 'string')
  if (desconhecido) partes.push(`campo desconhecido "${desconhecido}"`)
  else if (typeof campo === 'string') partes.push(`campo "${campo}"`)
  const detalhe = problema.code === 'custom' ? `: ${problema.message}` : ''
  return `O edital não é válido (${partes.join(', ') || 'formato'}${detalhe}).`
}

function repetido(valores: readonly string[]): string | null {
  const vistos = new Set<string>()
  for (const valor of valores) {
    if (vistos.has(valor)) return valor
    vistos.add(valor)
  }
  return null
}

export function lerEdital(texto: string): Resultado<Edital> {
  let bruto: unknown
  try {
    bruto = JSON.parse(texto.replace(/^\uFEFF/, '')) as unknown
  } catch {
    return { ok: false, erro: MENSAGENS_EDITAL.json }
  }
  const campo = (nome: string): unknown =>
    typeof bruto === 'object' && bruto !== null ? Reflect.get(bruto, nome) : undefined
  if (campo('app') !== 'study-manager' || campo('tipo') !== 'edital') {
    return { ok: false, erro: MENSAGENS_EDITAL.outro }
  }
  const versao = campo('versao')
  if (typeof versao === 'number' && versao > 1) return { ok: false, erro: MENSAGENS_EDITAL.versao }

  const lido = esquemaEdital.safeParse(bruto)
  if (!lido.success) return { ok: false, erro: descreverErro(lido.error) }
  const { materias } = lido.data
  const nome = repetido(materias.map((m) => chaveComparacao(m.nome)))
  if (nome) return { ok: false, erro: `A matéria "${nome}" aparece mais de uma vez no edital.` }
  const topicos = materias.flatMap((m) => m.topicos)
  if (topicos.length > MAXIMO_TOPICOS) {
    return { ok: false, erro: 'O edital tem tópicos demais (limite de 5.000).' }
  }
  const id = repetido(topicos.map((t) => t.id))
  if (id) return { ok: false, erro: `O id de tópico "${id}" aparece mais de uma vez no edital.` }
  return { ok: true, valor: lido.data }
}

// ---------------------------------------------------------------------------
// O que mudaria
// ---------------------------------------------------------------------------

export type EstadoCadastro = Pick<DadosBackup, 'objetivos' | 'materias' | 'topicos' | 'questoes'>

export interface AnaliseEdital {
  /** Objetivo com a mesma sigla, se já existir (RN90). */
  objetivo: Objetivo | null
  /** O objetivo já tem tópicos: a cópia dos dados é obrigatória (RN89). */
  temTopicos: boolean
  /** Matéria daqui de cada matéria do arquivo, pelo código (`null` = nenhuma). */
  correspondencias: (Materia | null)[]
  /** Matérias do objetivo que não estão no arquivo e podem ser ligadas à mão (RN91). */
  livres: Materia[]
}

export function analisarEdital(edital: Edital, estado: EstadoCadastro): AnaliseEdital {
  const { sigla } = edital.objetivo
  const chave = chaveComparacao(sigla)
  const objetivo = estado.objetivos.find((o) => chaveComparacao(o.sigla) === chave) ?? null
  const daqui = objetivo ? estado.materias.filter((m) => m.objetivoId === objetivo.id) : []
  const correspondencias = edital.materias.map((materia) => {
    const codigo = chaveComparacao(gerarCodigo(materia.nome, sigla))
    return daqui.find((m) => chaveComparacao(m.codigo) === codigo) ?? null
  })
  const usadas = new Set(correspondencias.map((m) => m?.id))
  const ids = new Set(daqui.map((m) => m.id))
  return {
    objetivo,
    temTopicos: estado.topicos.some((t) => ids.has(t.materiaId)),
    correspondencias,
    livres: daqui.filter((m) => !usadas.has(m.id)),
  }
}

export interface EscolhasEdital {
  /** Índice da matéria no arquivo → id da matéria daqui que recebe o nome novo (RN91). */
  ligacoes: Readonly<Record<number, string>>
  /** Aceita a data da prova e o desconto do arquivo num objetivo que já existe (RN90). */
  aceitarDadosDoConcurso: boolean
  /**
   * Edital lido do PDF, que não traz ids (RN113): um tópico com o mesmo título
   * na mesma matéria é o mesmo tópico, e ler o edital de novo não o repete.
   */
  casarPorTitulo?: boolean
}

export interface ResumoEdital {
  objetivoNovo: boolean
  materiasNovas: string[]
  /** "Nome antigo → nome novo". */
  materiasRenomeadas: string[]
  materiasExistentes: number
  topicosNovos: number
  topicosAlterados: number
  topicosIguais: number
  /** Matérias arquivadas que recebem tópicos e continuam arquivadas. */
  arquivadas: string[]
}

export interface MudancasEdital {
  /** Só as linhas novas ou alteradas. */
  objetivos: Objetivo[]
  materias: Materia[]
  topicos: Topico[]
  questoes: Questoes[]
  resumo: ResumoEdital
}

function igual(a: object, b: object): boolean {
  return Object.entries(a).every(([campo, valor]) => Reflect.get(b, campo) === valor)
}

/**
 * Calcula todas as linhas a gravar. Nesta entrega, um objetivo que já tem
 * tópicos só aceita um arquivo com todos os ids deles (RN92).
 */
export function planejarImportacao(
  edital: Edital,
  estado: EstadoCadastro,
  escolhas: EscolhasEdital,
  agora: Date,
  novoId: () => string,
): Resultado<MudancasEdital> {
  const instante = agora.toISOString()
  const datas = { criadoEm: instante, atualizadoEm: instante }
  const { objetivo: existente, correspondencias, livres } = analisarEdital(edital, estado)
  if (existente && !existente.ativo) {
    return {
      ok: false,
      erro: `O objetivo ${existente.nome} está arquivado. Desarquive-o antes de importar.`,
    }
  }

  // Objetivo
  const { nome, sigla, dataProva, descontoPorErro } = edital.objetivo
  let objetivo: Objetivo
  if (existente) {
    const novos = escolhas.aceitarDadosDoConcurso
      ? {
          dataProva: dataProva ?? existente.dataProva,
          descontoPorErro: descontoPorErro ?? existente.descontoPorErro,
        }
      : {}
    objetivo = igual(novos, existente)
      ? existente
      : { ...existente, ...novos, atualizadoEm: instante }
  } else {
    objetivo = {
      ...CAMPOS_NOVOS_OBJETIVO,
      idsEquivalentes: [],
      id: novoId(),
      nome,
      sigla,
      ordem: proximaOrdem(estado.objetivos),
      ativo: true,
      dataProva,
      descontoPorErro,
      ...datas,
    }
  }

  // Matérias
  const materias: Materia[] = []
  const finais: Materia[] = []
  const resumo: ResumoEdital = {
    objetivoNovo: !existente,
    materiasNovas: [],
    materiasRenomeadas: [],
    materiasExistentes: 0,
    topicosNovos: 0,
    topicosAlterados: 0,
    topicosIguais: 0,
    arquivadas: [],
  }
  let proxima = proximaOrdem(estado.materias.filter((m) => m.objetivoId === objetivo.id))
  let total = estado.materias.length
  const ligadas = new Set<string>()
  for (const [indice, doArquivo] of edital.materias.entries()) {
    const ligadaId = correspondencias[indice] ? undefined : escolhas.ligacoes[indice]
    const atual =
      correspondencias[indice] ?? livres.find((materia) => materia.id === ligadaId) ?? null
    if (ligadaId && (!atual || ligadas.has(ligadaId))) {
      return { ok: false, erro: 'Cada matéria só pode receber uma matéria do edital.' }
    }
    if (!atual) {
      const materia: Materia = {
        id: novoId(),
        objetivoId: objetivo.id,
        nome: doArquivo.nome,
        codigo: gerarCodigo(doArquivo.nome, objetivo.sigla),
        descricao: doArquivo.descricao,
        bloco: doArquivo.bloco,
        questoesEdital: doArquivo.questoes,
        idsEquivalentes: [],
        pesoEdital: doArquivo.peso,
        cor: corPadrao(total++),
        ordem: proxima++,
        ativo: true,
        ...datas,
      }
      materias.push(materia)
      finais.push(materia)
      resumo.materiasNovas.push(materia.nome)
      continue
    }
    ligadas.add(atual.id)
    const campos = {
      descricao: atual.descricao ?? doArquivo.descricao,
      bloco: doArquivo.bloco ?? atual.bloco,
      questoesEdital: doArquivo.questoes ?? atual.questoesEdital,
      pesoEdital: doArquivo.peso ?? atual.pesoEdital,
      ...(ligadaId
        ? { nome: doArquivo.nome, codigo: gerarCodigo(doArquivo.nome, objetivo.sigla) }
        : {}),
    }
    const materia = igual(campos, atual) ? atual : { ...atual, ...campos, atualizadoEm: instante }
    if (ligadaId && codigoEmUso(estado.materias, materia.codigo, materia.id)) {
      return { ok: false, erro: `Já existe uma matéria com o código ${materia.codigo}.` }
    }
    if (materia !== atual) materias.push(materia)
    finais.push(materia)
    if (ligadaId) resumo.materiasRenomeadas.push(`${atual.nome} → ${materia.nome}`)
    else resumo.materiasExistentes++
    if (!materia.ativo) resumo.arquivadas.push(materia.nome)
  }

  // Tópicos
  const doObjetivo = new Set(
    estado.materias.filter((m) => m.objetivoId === objetivo.id).map((m) => m.id),
  )
  const porId = new Map(
    estado.topicos.flatMap((t) => [t.id, ...t.idsEquivalentes].map((id) => [id, t])),
  )
  const encontrados = new Set<string>()
  const porTitulo = new Map<string, Topico[]>()
  if (escolhas.casarPorTitulo) {
    for (const topico of estado.topicos) {
      const chave = `${topico.materiaId} ${chaveTitulo(topico.titulo)}`
      porTitulo.set(chave, [...(porTitulo.get(chave) ?? []), topico])
    }
  }
  const mesmoTitulo = (materiaId: string, titulo: string) =>
    porTitulo
      .get(`${materiaId} ${chaveTitulo(titulo)}`)
      ?.find((topico) => !encontrados.has(topico.id))
  const topicos: Topico[] = []
  const mudaramDeMateria = new Map<string, string>()
  for (const [indice, doArquivo] of edital.materias.entries()) {
    const materiaId = finais[indice]?.id ?? ''
    for (const [posicao, linha] of doArquivo.topicos.entries()) {
      const campos = {
        materiaId,
        titulo: linha.titulo,
        codigo: linha.codigo,
        prioridade: linha.prioridade,
        ordem: posicao + 1,
        ativo: true,
      }
      const atual = porId.get(linha.id) ?? mesmoTitulo(materiaId, linha.titulo)
      if (!atual) {
        topicos.push({ id: linha.id, ...campos, idsEquivalentes: [], ...datas })
        resumo.topicosNovos++
        continue
      }
      if (!doObjetivo.has(atual.materiaId)) {
        return {
          ok: false,
          erro: `Este edital já foi importado em outro objetivo (tópico "${atual.titulo}").`,
        }
      }
      if (encontrados.has(atual.id)) {
        return {
          ok: false,
          erro: `Dois tópicos do edital correspondem ao mesmo tópico daqui ("${atual.titulo}").`,
        }
      }
      encontrados.add(atual.id)
      if (igual(campos, atual)) {
        resumo.topicosIguais++
        continue
      }
      topicos.push({ ...atual, ...campos, atualizadoEm: instante })
      resumo.topicosAlterados++
      if (atual.materiaId !== materiaId) mudaramDeMateria.set(atual.id, materiaId)
    }
  }
  const sobraram = estado.topicos.filter(
    (t) => t.ativo && doObjetivo.has(t.materiaId) && !encontrados.has(t.id),
  )
  if (sobraram.length > 0) {
    return {
      ok: false,
      erro: `O objetivo ${objetivo.nome} já tem tópicos que não estão neste arquivo (por exemplo, "${sobraram[0]?.titulo ?? ''}"). A troca de edital, com a correspondência entre os tópicos, chega na próxima versão. Nada foi alterado.`,
    }
  }

  // RN96: as questões acompanham o tópico que mudou de matéria.
  const questoes = estado.questoes.flatMap((linha) => {
    const materiaId = mudaramDeMateria.get(linha.topicoId ?? '')
    return materiaId ? [{ ...linha, materiaId, atualizadoEm: instante }] : []
  })
  return {
    ok: true,
    valor: {
      objetivos: objetivo === existente ? [] : [objetivo],
      materias,
      topicos,
      questoes,
      resumo,
    },
  }
}

/** Nada a gravar: o arquivo já foi importado inteiro. */
export function semMudancas({ objetivos, materias, topicos }: MudancasEdital): boolean {
  return objetivos.length + materias.length + topicos.length === 0
}
