// Junção dos dados de dois aparelhos (Fase 9, RN54–RN58; Fase 10, RN98). Função pura: recebe
// os dados deste aparelho e os do outro (backup já validado) e devolve o
// resultado, sem tocar no banco. Juntar nunca perde registro.
//
// Duas propriedades guiam as regras e são testadas:
// - repetir a junção com o mesmo backup não muda nada;
// - juntar A com B e B com A dá os mesmos objetivos, matérias e registros.
import type { DadosBackup, Resultado } from './backup'
import { chaveComparacao } from './codigo'
import { unificarTopicos } from './juncaoTopicos'

type Objetivo = DadosBackup['objetivos'][number]
type Materia = DadosBackup['materias'][number]
type Registro = DadosBackup['registros'][number]
type Topico = DadosBackup['topicos'][number]
type Marcacao = DadosBackup['marcacoes'][number]
type Questoes = DadosBackup['questoes'][number]

/** O que muda **neste** aparelho com a junção (mostrado antes da confirmação). */
export interface ResumoJuncao {
  registrosNovos: number
  /** Registros que passam a constar como excluídos aqui. */
  exclusoesRecebidas: number
  registrosAlterados: number
  objetivosNovos: number
  materiasNovas: number
  /** Objetivos e matérias que já existiam aqui e mudam de conteúdo. */
  cadastrosAlterados: number
  /** Siglas e códigos criados nos dois aparelhos, que viram um cadastro só. */
  unificados: string[]
  topicosNovos: number
  marcacoesNovas: number
  questoesNovas: number
  /** Tópicos, marcações e questões que já existiam aqui e mudam. */
  acompanhamentoAlterado: number
  planejamentoTrazido: boolean
  metaTrazida: boolean
  nadaMuda: boolean
}

export interface ResultadoJuncao {
  dados: DadosBackup
  resumo: ResumoJuncao
}

// ---------------------------------------------------------------------------
// Escolha entre duas versões da mesma linha
// ---------------------------------------------------------------------------

/**
 * Campos que a junção muda sem mexer em `atualizadoEm` (`separarOrdens` e o
 * arquivamento junto com o objetivo). Ficam fora do desempate: senão, a versão
 * escolhida poderia mudar ao repetir a junção.
 */
const AJUSTADOS = ['ordem', 'ativo', 'idsEquivalentes']

/** Texto da linha que não depende da ordem dos campos. */
function serializar(linha: object, ignorar: readonly string[] = []): string {
  return JSON.stringify(
    Object.entries(linha)
      .filter(([campo]) => !ignorar.includes(campo))
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  )
}

/**
 * Vale a versão alterada por último (RN56). Com o mesmo instante e conteúdos
 * diferentes, o desempate é pelo conteúdo: assim os dois aparelhos escolhem a
 * mesma versão, seja qual for o lado em que a junção é feita.
 */
function maisRecente<T extends { atualizadoEm: string }>(a: T, b: T): T {
  const diferenca = Date.parse(a.atualizadoEm) - Date.parse(b.atualizadoEm)
  if (diferenca !== 0) return diferenca > 0 ? a : b
  return serializar(a, AJUSTADOS) >= serializar(b, AJUSTADOS) ? a : b
}

/**
 * Como `maisRecente`; no empate, os campos que a própria junção ajusta ficam
 * com o valor ajustado: a maior `ordem` e arquivado, se um dos lados estiver.
 */
function cadastroMaisRecente<T extends { atualizadoEm: string; ordem: number; ativo: boolean }>(
  a: T,
  b: T,
): T {
  const escolhido = maisRecente(a, b)
  if (Date.parse(a.atualizadoEm) !== Date.parse(b.atualizadoEm)) return escolhido
  return { ...escolhido, ordem: Math.max(a.ordem, b.ordem), ativo: a.ativo && b.ativo }
}

/** A exclusão sempre vence, mesmo contra uma edição posterior (RN55). */
function escolherRegistro<T extends { atualizadoEm: string; excluidoEm: string | null }>(
  a: T,
  b: T,
): T {
  if ((a.excluidoEm === null) !== (b.excluidoEm === null)) return a.excluidoEm === null ? b : a
  return maisRecente(a, b)
}

function unir<T extends { id: string }>(
  locais: readonly T[],
  outros: readonly T[],
  escolher: (a: T, b: T) => T,
): Map<string, T> {
  const resultado = new Map(locais.map((linha) => [linha.id, linha]))
  for (const outra of outros) {
    const local = resultado.get(outra.id)
    resultado.set(outra.id, local ? escolher(local, outra) : outra)
  }
  return resultado
}

// ---------------------------------------------------------------------------
// Unificação de cadastros criados nos dois aparelhos (RN57)
// ---------------------------------------------------------------------------

interface Unificacao {
  /** Id que sai → id que fica. */
  mapa: Map<string, string>
  /** Grupo que não pode ser unificado com segurança. */
  conflito: string[] | null
}

/**
 * Linhas com a mesma chave viram uma só: fica a criada primeiro. Só é seguro
 * se cada uma existe num aparelho apenas; se um dos lados conhece as duas,
 * elas são cadastros diferentes que acabaram com o mesmo nome.
 */
function unificar<T extends { id: string; criadoEm: string }>(
  linhas: Map<string, T>,
  chave: (linha: T) => string,
  lados: readonly ReadonlySet<string>[],
): Unificacao {
  const grupos = new Map<string, T[]>()
  for (const linha of linhas.values()) {
    const grupo = grupos.get(chave(linha))
    if (grupo) grupo.push(linha)
    else grupos.set(chave(linha), [linha])
  }
  const mapa = new Map<string, string>()
  for (const grupo of grupos.values()) {
    if (grupo.length === 1) continue
    if (lados.some((ids) => grupo.filter((linha) => ids.has(linha.id)).length > 1)) {
      return { mapa, conflito: grupo.map((linha) => linha.id) }
    }
    const [fica, ...saem] = [...grupo].sort(porCriacao)
    if (!fica) continue
    for (const sai of saem) {
      mapa.set(sai.id, fica.id)
      linhas.delete(sai.id)
    }
  }
  return { mapa, conflito: null }
}

function porCriacao(
  a: { id: string; criadoEm: string },
  b: { id: string; criadoEm: string },
): number {
  const diferenca = Date.parse(a.criadoEm) - Date.parse(b.criadoEm)
  if (diferenca !== 0) return diferenca
  return a.id < b.id ? -1 : 1
}

/**
 * Cadastros criados em aparelhos diferentes podem ter a mesma `ordem`, e
 * "subir"/"descer" não trocaria nada. Os repetidos são empurrados para a
 * frente. A ordem só aumenta e, no empate de versões, vale a maior: por isso
 * repetir a junção não volta a mexer nela.
 */
function separarOrdens<T extends { id: string; ordem: number; criadoEm: string }>(
  linhas: readonly T[],
): T[] {
  let anterior = Number.NEGATIVE_INFINITY
  return [...linhas]
    .sort((a, b) => a.ordem - b.ordem || porCriacao(a, b))
    .map((linha) => {
      const ordem = linha.ordem > anterior ? linha.ordem : anterior + 1
      anterior = ordem
      return ordem === linha.ordem ? linha : { ...linha, ordem }
    })
}

function ids(linhas: readonly { id: string }[]): Set<string> {
  return new Set(linhas.map((linha) => linha.id))
}

function mensagemConflito(
  conflito: readonly string[],
  materias: ReadonlyMap<string, Materia>,
  local: DadosBackup,
): string {
  const codigo = materias.get(conflito[0] ?? '')?.codigo ?? ''
  const daqui = local.materias
    .filter((materia) => conflito.includes(materia.id))
    .map((materia) => `"${materia.codigo}"`)
    .join(' e ')
  return `Não foi possível juntar: duas matérias diferentes ficariam com o código "${codigo}". Nada foi alterado. Renomeie neste aparelho a matéria ${daqui} e junte de novo.`
}

// ---------------------------------------------------------------------------
// Junção
// ---------------------------------------------------------------------------

export function juntarDados(local: DadosBackup, outro: DadosBackup): Resultado<ResultadoJuncao> {
  // Objetivos: a sigla é imutável, então a mesma sigla com ids diferentes só
  // acontece quando ela foi criada nos dois aparelhos.
  const objetivos = unir<Objetivo>(local.objetivos, outro.objetivos, cadastroMaisRecente)
  const mapaObjetivos = unificar(objetivos, (o) => chaveComparacao(o.sigla), []).mapa

  // Matérias, já apontando para o objetivo que ficou.
  const comObjetivoFinal = (materia: Materia): Materia => {
    const objetivoId = mapaObjetivos.get(materia.objetivoId)
    return objetivoId ? { ...materia, objetivoId } : materia
  }
  const materias = unir<Materia>(
    local.materias.map(comObjetivoFinal),
    outro.materias.map(comObjetivoFinal),
    cadastroMaisRecente,
  )
  const { mapa: mapaMaterias, conflito } = unificar(materias, (m) => chaveComparacao(m.codigo), [
    ids(local.materias),
    ids(outro.materias),
  ])
  if (conflito) return { ok: false, erro: mensagemConflito(conflito, materias, local) }

  // Objetivo arquivado: as matérias dele também ficam arquivadas (RN04).
  for (const [id, materia] of materias) {
    if (materia.ativo && objetivos.get(materia.objetivoId)?.ativo === false) {
      materias.set(id, { ...materia, ativo: false })
    }
  }

  const objetivosFinais = separarOrdens([...objetivos.values()])
  const materiasFinais = objetivosFinais.flatMap((objetivo) =>
    separarOrdens([...materias.values()].filter((materia) => materia.objetivoId === objetivo.id)),
  )

  // Registros, já apontando para a matéria e o objetivo que ficaram.
  const comMateriaFinal = (registro: Registro): Registro => {
    const materiaId = mapaMaterias.get(registro.materiaId) ?? registro.materiaId
    const objetivoId = materias.get(materiaId)?.objetivoId ?? registro.objetivoId
    return materiaId === registro.materiaId && objetivoId === registro.objetivoId
      ? registro
      : { ...registro, materiaId, objetivoId }
  }
  const registros = [
    ...unir<Registro>(
      local.registros.map(comMateriaFinal),
      outro.registros.map(comMateriaFinal),
      escolherRegistro,
    ).values(),
  ]

  // Tópicos, já na matéria que ficou; marcações e questões, no tópico que ficou.
  const comMateriaDoTopico = (topico: Topico): Topico => {
    const materiaId = mapaMaterias.get(topico.materiaId)
    return materiaId ? { ...topico, materiaId } : topico
  }
  const topicosLocais = local.topicos.map(comMateriaDoTopico)
  const topicosOutros = outro.topicos.map(comMateriaDoTopico)
  const topicos = unir<Topico>(topicosLocais, topicosOutros, cadastroMaisRecente)
  const mapaTopicos = unificarTopicos(topicos, [topicosLocais, topicosOutros])
  const topicosFinais = materiasFinais.flatMap((materia) =>
    separarOrdens([...topicos.values()].filter((topico) => topico.materiaId === materia.id)),
  )
  const comTopicoFinal = <T extends Marcacao | Questoes>(linha: T): T => {
    const topicoId = mapaTopicos.get(linha.topicoId ?? '')
    return topicoId ? { ...linha, topicoId } : linha
  }
  const comMateriaDasQuestoes = (questoes: Questoes): Questoes => {
    const comTopico = comTopicoFinal(questoes)
    const materiaId =
      topicos.get(comTopico.topicoId ?? '')?.materiaId ??
      mapaMaterias.get(comTopico.materiaId) ??
      comTopico.materiaId
    return materiaId === comTopico.materiaId ? comTopico : { ...comTopico, materiaId }
  }
  const marcacoes = [
    ...unir<Marcacao>(
      local.marcacoes.map(comTopicoFinal),
      outro.marcacoes.map(comTopicoFinal),
      escolherRegistro,
    ).values(),
  ]
  const questoes = [
    ...unir<Questoes>(
      local.questoes.map(comMateriaDasQuestoes),
      outro.questoes.map(comMateriaDasQuestoes),
      escolherRegistro,
    ).values(),
  ]

  // Planejamento e meta: os deste aparelho; vazios, vêm do outro (RN58).
  const aproveitar = (itens: DadosBackup['planejamento']) =>
    itens
      .map((item) => ({ ...item, materiaId: mapaMaterias.get(item.materiaId) ?? item.materiaId }))
      .filter((item) => materias.get(item.materiaId)?.ativo === true)
  const daqui = aproveitar(local.planejamento)
  const planejamento = daqui.length > 0 ? daqui : aproveitar(outro.planejamento)
  const metaTrazida = local.configuracoes.metaMensalHoras === null
  // As horas de estudo, os dias ajustados e o bloco mínimo andam juntos (RN98).
  const { minutosPorDia, ajustesDia, blocoMinimoMin } =
    local.configuracoes.minutosPorDia === null ? outro.configuracoes : local.configuracoes
  const configuracoes = {
    ...local.configuracoes,
    minutosPorDia,
    ajustesDia,
    blocoMinimoMin,
    metaMensalHoras: local.configuracoes.metaMensalHoras ?? outro.configuracoes.metaMensalHoras,
    // A meta aceita para um mês acompanha a meta mensal (RN83).
    metaDoMes: metaTrazida ? outro.configuracoes.metaDoMes : local.configuracoes.metaDoMes,
  }

  const dados: DadosBackup = {
    objetivos: objetivosFinais,
    materias: materiasFinais,
    planejamento,
    registros,
    topicos: topicosFinais,
    marcacoes,
    questoes,
    configuracoes,
  }
  const unificados = [
    ...[...mapaObjetivos.values()].map((id) => objetivos.get(id)?.sigla ?? ''),
    ...[...mapaMaterias.values()].map((id) => materias.get(id)?.codigo ?? ''),
  ]
  return {
    ok: true,
    valor: {
      dados,
      resumo: {
        ...compararRegistros(local.registros, registros),
        ...compararCadastros(local, dados, mapaObjetivos, mapaMaterias),
        ...compararAcompanhamento(local, dados, mapaTopicos),
        unificados,
        planejamentoTrazido: daqui.length === 0 && planejamento.length > 0,
        metaTrazida: metaTrazida && configuracoes.metaMensalHoras !== null,
        nadaMuda: mesmosDados(local, dados),
      },
    },
  }
}

// ---------------------------------------------------------------------------
// Resumo do que muda neste aparelho
// ---------------------------------------------------------------------------

function compararRegistros(antes: readonly Registro[], depois: readonly Registro[]) {
  const anteriores = new Map(antes.map((registro) => [registro.id, registro]))
  let registrosNovos = 0
  let exclusoesRecebidas = 0
  let registrosAlterados = 0
  for (const registro of depois) {
    const anterior = anteriores.get(registro.id)
    if (registro.excluidoEm !== null && (anterior?.excluidoEm ?? null) === null) {
      exclusoesRecebidas++
    } else if (!anterior) {
      registrosNovos++
    } else if (serializar(anterior) !== serializar(registro)) {
      registrosAlterados++
    }
  }
  return { registrosNovos, exclusoesRecebidas, registrosAlterados }
}

function compararCadastros(
  local: DadosBackup,
  dados: DadosBackup,
  mapaObjetivos: ReadonlyMap<string, string>,
  mapaMaterias: ReadonlyMap<string, string>,
) {
  let cadastrosAlterados = 0
  const contarNovos = (
    antes: readonly { id: string }[],
    depois: readonly { id: string }[],
    mapa: ReadonlyMap<string, string>,
  ): number => {
    const anteriores = new Map(antes.map((linha) => [linha.id, linha]))
    // O cadastro que substituiu um daqui (unificação) não é novo.
    const substitutos = new Set(
      antes.flatMap((linha) => {
        const fica = mapa.get(linha.id)
        return fica ? [fica] : []
      }),
    )
    let novos = 0
    for (const linha of depois) {
      const anterior = anteriores.get(linha.id)
      if (!anterior) {
        if (!substitutos.has(linha.id)) novos++
      } else if (serializar(anterior) !== serializar(linha)) {
        cadastrosAlterados++
      }
    }
    return novos
  }
  const objetivosNovos = contarNovos(local.objetivos, dados.objetivos, mapaObjetivos)
  const materiasNovas = contarNovos(local.materias, dados.materias, mapaMaterias)
  return { objetivosNovos, materiasNovas, cadastrosAlterados }
}

function compararAcompanhamento(
  local: DadosBackup,
  dados: DadosBackup,
  mapaTopicos: ReadonlyMap<string, string>,
) {
  let acompanhamentoAlterado = 0
  const contarNovos = (
    antes: readonly { id: string }[],
    depois: readonly { id: string }[],
  ): number => {
    const anteriores = new Map(antes.map((linha) => [linha.id, linha]))
    const substitutos = new Set(antes.map((linha) => mapaTopicos.get(linha.id)))
    let novos = 0
    for (const linha of depois) {
      const anterior = anteriores.get(linha.id)
      if (!anterior) novos += substitutos.has(linha.id) ? 0 : 1
      else if (serializar(anterior) !== serializar(linha)) acompanhamentoAlterado++
    }
    return novos
  }
  const topicosNovos = contarNovos(local.topicos, dados.topicos)
  const marcacoesNovas = contarNovos(local.marcacoes, dados.marcacoes)
  const questoesNovas = contarNovos(local.questoes, dados.questoes)
  return { topicosNovos, marcacoesNovas, questoesNovas, acompanhamentoAlterado }
}

/**
 * Um arquivo de formato anterior não conhece os campos novos: eles chegam
 * vazios da conversão, e não porque alguém os apagou. Valem os deste aparelho,
 * achados pelo id ou pela sigla/código (RN98).
 */
export function manterCamposNovos(
  local: DadosBackup,
  outro: DadosBackup,
  formato: number,
): DadosBackup {
  if (formato >= 3) return outro
  const objetivos = new Map(
    local.objetivos.flatMap((o) => [[o.id, o] as const, [chaveComparacao(o.sigla), o] as const]),
  )
  const materias = new Map(
    local.materias.flatMap((m) => [[m.id, m] as const, [chaveComparacao(m.codigo), m] as const]),
  )
  return {
    ...outro,
    objetivos: outro.objetivos.map((o) => {
      const daqui = objetivos.get(o.id) ?? objetivos.get(chaveComparacao(o.sigla))
      if (!daqui || formato > 1) return o
      const { dataProva, descontoPorErro, semanasRetaFinal } = daqui
      return { ...o, dataProva, descontoPorErro, semanasRetaFinal }
    }),
    materias: outro.materias.map((m) => {
      const daqui = materias.get(m.id) ?? materias.get(chaveComparacao(m.codigo))
      if (!daqui) return m
      const { bloco, questoesEdital, pesoEdital } = daqui
      return { ...m, ...(formato === 1 ? { bloco } : {}), questoesEdital, pesoEdital }
    }),
  }
}

function mesmosDados(a: DadosBackup, b: DadosBackup): boolean {
  const iguais = (x: readonly object[], y: readonly object[]) => {
    if (x.length !== y.length) return false
    const linhas = new Set(x.map((linha) => serializar(linha)))
    return y.every((linha) => linhas.has(serializar(linha)))
  }
  return (
    iguais(a.objetivos, b.objetivos) &&
    iguais(a.materias, b.materias) &&
    iguais(a.planejamento, b.planejamento) &&
    iguais(a.registros, b.registros) &&
    iguais(a.topicos, b.topicos) &&
    iguais(a.marcacoes, b.marcacoes) &&
    iguais(a.questoes, b.questoes) &&
    iguais([a.configuracoes], [b.configuracoes])
  )
}
