import { describe, expect, it } from 'vitest'
import { type ContextoBackup, type DadosBackup, validarDados } from './backup'
import { juntarDados, type ResultadoJuncao } from './juncao'
import { CAMPOS_NOVOS_OBJETIVO } from './migracao'

const CONTEXTO: ContextoBackup = { idsSons: ['sino'], fusoValido: () => true }

type Objetivo = DadosBackup['objetivos'][number]
type Materia = DadosBackup['materias'][number]
type Registro = DadosBackup['registros'][number]
type Topico = DadosBackup['topicos'][number]
type Marcacao = DadosBackup['marcacoes'][number]

/** UUID v4 estável a partir de um número. */
const uuid = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`
/** Instante crescente: `dia(1)` é anterior a `dia(2)`. */
const dia = (n: number) => `2026-11-${String(n).padStart(2, '0')}T12:00:00.000Z`

const PF = uuid(1)
const MAT = uuid(11)
const PORT = uuid(12)

function objetivo(parcial: Partial<Objetivo> = {}): Objetivo {
  return {
    id: PF,
    nome: 'Polícia Federal',
    sigla: 'PF',
    ordem: 1,
    ativo: true,
    ...CAMPOS_NOVOS_OBJETIVO,
    idsEquivalentes: [],
    criadoEm: dia(1),
    atualizadoEm: dia(1),
    ...parcial,
  }
}

function materia(parcial: Partial<Materia> = {}): Materia {
  const nome = parcial.nome ?? 'Matemática'
  return {
    id: MAT,
    objetivoId: PF,
    codigo: `${nome}-PF`,
    descricao: null,
    bloco: null,
    questoesEdital: null,
    pesoEdital: null,
    idsEquivalentes: [],
    cor: '#4f46e5',
    ordem: 1,
    ativo: true,
    criadoEm: dia(1),
    atualizadoEm: dia(1),
    ...parcial,
    nome,
  }
}

function registro(n: number, parcial: Partial<Registro> = {}): Registro {
  return {
    id: uuid(100 + n),
    materiaId: MAT,
    objetivoId: PF,
    data: '2026-11-02',
    inicio: null,
    fim: null,
    duracaoSeg: 60 * n,
    duracaoPlanejadaMin: null,
    origem: 'manual',
    tipoEncerramento: 'manual',
    excluidoEm: null,
    criadoEm: dia(2),
    atualizadoEm: dia(2),
    ...parcial,
  }
}

function dados(parcial: Partial<DadosBackup> = {}, meta: number | null = 60): DadosBackup {
  return {
    objetivos: [objetivo()],
    materias: [materia()],
    planejamento: [{ materiaId: MAT, peso: 1, adicionadoEm: dia(1) }],
    registros: [],
    topicos: [],
    marcacoes: [],
    questoes: [],
    configuracoes: {
      id: 'app',
      metaMensalHoras: meta,
      fusoHorario: 'America/Sao_Paulo',
      somAtivo: true,
      somId: 'sino',
      volume: 0.7,
      notificacoesAtivas: false,
      ultimoBackupEm: null,
      ritmoEstudo: 'equilibrado',
      intervalosRevisaoDias: [1, 7, 30],
      metaDoMes: null,
      minutosPorDia: null,
      ajustesDia: [],
      blocoMinimoMin: 30,
      schemaVersion: 4,
    },
    ...parcial,
  }
}

/** Junta, exigindo sucesso, resultado válido e as propriedades gerais. */
function juntar(local: DadosBackup, outro: DadosBackup): ResultadoJuncao {
  const resultado = juntarDados(local, outro)
  if (!resultado.ok) throw new Error(resultado.erro)
  const { dados: juntos } = resultado.valor
  expect(validarDados(juntos, CONTEXTO)).toMatchObject({ ok: true })

  // Repetir com o mesmo backup não muda nada.
  const repetido = juntarDados(juntos, outro)
  expect(repetido).toMatchObject({ ok: true, valor: { resumo: { nadaMuda: true } } })

  // Nenhum registro se perde.
  const presentes = new Set(juntos.registros.map((r) => r.id))
  for (const r of [...local.registros, ...outro.registros]) expect(presentes).toContain(r.id)

  // Do outro lado, os mesmos cadastros e registros; e depois da troca completa também.
  const inverso = juntarDados(outro, local)
  if (!inverso.ok) throw new Error(inverso.erro)
  expect(comum(inverso.valor.dados)).toEqual(comum(juntos))
  const volta = juntarDados(outro, juntos)
  if (!volta.ok) throw new Error(volta.erro)
  expect(comum(volta.valor.dados)).toEqual(comum(juntos))
  return resultado.valor
}

/** O que tem de ficar igual nos dois aparelhos, sem depender da ordem das linhas. */
function comum({ objetivos, materias, registros }: DadosBackup) {
  const porId = <T extends { id: string }>(linhas: T[]) =>
    [...linhas].sort((a, b) => (a.id < b.id ? -1 : 1))
  return {
    objetivos: porId(objetivos),
    materias: porId(materias),
    registros: porId(registros),
  }
}

describe('registros', () => {
  it('soma os dos dois aparelhos, sem repetir o mesmo registro', () => {
    const local = dados({ registros: [registro(1), registro(2)] })
    const outro = dados({ registros: [registro(1), registro(3)] })
    const { dados: juntos, resumo } = juntar(local, outro)
    expect(juntos.registros.map((r) => r.id).sort()).toEqual([uuid(101), uuid(102), uuid(103)])
    expect(resumo).toMatchObject({
      registrosNovos: 1,
      exclusoesRecebidas: 0,
      registrosAlterados: 0,
      nadaMuda: false,
    })
  })

  it('dados iguais: nada muda', () => {
    const iguais = dados({ registros: [registro(1)] })
    const { resumo } = juntar(iguais, structuredClone(iguais))
    expect(resumo).toEqual({
      registrosNovos: 0,
      exclusoesRecebidas: 0,
      registrosAlterados: 0,
      objetivosNovos: 0,
      materiasNovas: 0,
      cadastrosAlterados: 0,
      unificados: [],
      topicosNovos: 0,
      marcacoesNovas: 0,
      questoesNovas: 0,
      acompanhamentoAlterado: 0,
      planejamentoTrazido: false,
      metaTrazida: false,
      nadaMuda: true,
    })
  })

  it('exclusão vence, mesmo contra uma edição posterior', () => {
    const excluido = registro(1, { excluidoEm: dia(3), atualizadoEm: dia(3) })
    const editado = registro(1, { duracaoSeg: 6000, atualizadoEm: dia(9) })
    const recebida = juntar(dados({ registros: [editado] }), dados({ registros: [excluido] }))
    expect(recebida.dados.registros).toEqual([excluido])
    expect(recebida.resumo.exclusoesRecebidas).toBe(1)

    const daqui = juntar(dados({ registros: [excluido] }), dados({ registros: [editado] }))
    expect(daqui.dados.registros).toEqual([excluido])
    expect(daqui.resumo.nadaMuda).toBe(true)
  })

  it('registro que chega já excluído continua excluído', () => {
    const excluido = registro(1, { excluidoEm: dia(3), atualizadoEm: dia(3) })
    const { dados: juntos, resumo } = juntar(dados(), dados({ registros: [excluido] }))
    expect(juntos.registros).toEqual([excluido])
    expect(resumo).toMatchObject({ registrosNovos: 0, exclusoesRecebidas: 1 })
  })

  it('edição: vale a alterada por último', () => {
    const antiga = registro(1, { duracaoSeg: 600, atualizadoEm: dia(3) })
    const nova = registro(1, { duracaoSeg: 1200, atualizadoEm: dia(4) })
    const { dados: juntos, resumo } = juntar(
      dados({ registros: [antiga] }),
      dados({ registros: [nova] }),
    )
    expect(juntos.registros).toEqual([nova])
    expect(resumo.registrosAlterados).toBe(1)
  })
})

describe('objetivos e matérias', () => {
  it('traz os cadastros novos do outro aparelho', () => {
    const outro = dados({
      objetivos: [objetivo(), objetivo({ id: uuid(2), nome: 'Tribunais', sigla: 'TRT', ordem: 2 })],
      materias: [materia(), materia({ id: PORT, nome: 'Português', ordem: 2 })],
    })
    const { dados: juntos, resumo } = juntar(dados(), outro)
    expect(juntos.objetivos.map((o) => o.sigla)).toEqual(['PF', 'TRT'])
    expect(juntos.materias.map((m) => m.nome)).toEqual(['Matemática', 'Português'])
    expect(resumo).toMatchObject({ objetivosNovos: 1, materiasNovas: 1, cadastrosAlterados: 0 })
  })

  it('renomear: vale a alteração mais recente', () => {
    const outro = dados({ materias: [materia({ nome: 'Raciocínio', atualizadoEm: dia(5) })] })
    const { dados: juntos, resumo } = juntar(dados({ registros: [registro(1)] }), outro)
    expect(juntos.materias).toMatchObject([{ id: MAT, codigo: 'Raciocínio-PF' }])
    expect(resumo.cadastrosAlterados).toBe(1)
  })

  it('objetivo arquivado: matéria criada no outro fica arquivada e fora do planejamento', () => {
    const local = dados({
      objetivos: [objetivo({ ativo: false, atualizadoEm: dia(5) })],
      materias: [materia({ ativo: false, atualizadoEm: dia(5) })],
      planejamento: [],
    })
    const outro = dados({
      materias: [materia(), materia({ id: PORT, nome: 'Português', ordem: 2 })],
      planejamento: [{ materiaId: PORT, peso: 2, adicionadoEm: dia(2) }],
    })
    const { dados: juntos } = juntar(local, outro)
    expect(juntos.materias.every((m) => !m.ativo)).toBe(true)
    expect(juntos.planejamento).toEqual([])
  })

  it('ordens repetidas são separadas, por objetivo', () => {
    const local = dados({
      materias: [materia(), materia({ id: PORT, nome: 'Português', ordem: 2, criadoEm: dia(2) })],
    })
    const outro = dados({
      materias: [
        materia(),
        materia({ id: uuid(13), nome: 'Direito', ordem: 2, criadoEm: dia(3) }),
        materia({ id: uuid(14), nome: 'Inglês', ordem: 3, criadoEm: dia(3) }),
      ],
    })
    const { dados: juntos } = juntar(local, outro)
    expect(juntos.materias.map((m) => [m.nome, m.ordem])).toEqual([
      ['Matemática', 1],
      ['Português', 2],
      ['Direito', 3],
      ['Inglês', 4],
    ])
  })
})

describe('mesmo cadastro criado nos dois aparelhos', () => {
  it('mesma sigla e mesma matéria: viram uma, com os registros das duas', () => {
    const local = dados({ registros: [registro(1)] })
    const outro = dados({
      objetivos: [objetivo({ id: uuid(2), nome: 'PF 2026', criadoEm: dia(3) })],
      materias: [
        materia({ id: PORT, objetivoId: uuid(2), nome: 'matemática', criadoEm: dia(3) }),
        materia({ id: uuid(13), objetivoId: uuid(2), nome: 'Direito', ordem: 2 }),
      ],
      planejamento: [{ materiaId: PORT, peso: 1, adicionadoEm: dia(3) }],
      registros: [registro(2, { materiaId: PORT, objetivoId: uuid(2) })],
    })
    const { dados: juntos, resumo } = juntar(local, outro)
    expect(juntos.objetivos).toEqual([objetivo({ idsEquivalentes: [uuid(2)] })])
    expect(juntos.materias.map((m) => [m.id, m.objetivoId])).toEqual([
      [MAT, PF],
      [uuid(13), PF],
    ])
    expect(juntos.registros.every((r) => r.materiaId === MAT && r.objetivoId === PF)).toBe(true)
    expect(resumo).toMatchObject({
      unificados: ['PF', 'Matemática-PF'],
      objetivosNovos: 0,
      materiasNovas: 1,
      registrosNovos: 1,
    })
  })

  it('fica o mais antigo também quando ele vem do outro; o planejamento daqui acompanha', () => {
    const local = dados({
      materias: [materia({ id: PORT, criadoEm: dia(4) })],
      planejamento: [{ materiaId: PORT, peso: 3, adicionadoEm: dia(4) }],
      registros: [registro(1, { materiaId: PORT })],
    })
    const { dados: juntos, resumo } = juntar(local, dados())
    expect(juntos.materias.map((m) => m.id)).toEqual([MAT])
    expect(juntos.planejamento).toEqual([{ materiaId: MAT, peso: 3, adicionadoEm: dia(4) }])
    expect(juntos.registros[0]?.materiaId).toBe(MAT)
    expect(resumo).toMatchObject({ materiasNovas: 0, registrosAlterados: 1 })
  })

  it('criados no mesmo instante: a escolha é a mesma nos dois lados', () => {
    const local = dados({ materias: [materia({ id: PORT })], planejamento: [] })
    expect(juntar(local, dados()).dados.materias.map((m) => m.id)).toEqual([MAT])
  })
})

describe('depois da união, um aparelho renomeia (RN57)', () => {
  const daqui = materia({ nome: 'Direito' })
  const deLa = materia({ id: PORT, nome: 'Direito', criadoEm: dia(2), atualizadoEm: dia(2) })
  const local = dados({ materias: [daqui], registros: [registro(1)] })
  const outro = dados({
    materias: [deLa],
    planejamento: [{ materiaId: PORT, peso: 2, adicionadoEm: dia(2) }],
    registros: [registro(2, { materiaId: PORT })],
  })

  it('a matéria renomeada não volta com o nome antigo na segunda junção', () => {
    const primeira = juntar(local, outro).dados
    expect(primeira.materias).toEqual([{ ...daqui, idsEquivalentes: [PORT] }])
    const renomeada = {
      ...primeira,
      materias: primeira.materias.map((m) => ({
        ...m,
        nome: 'Direito Penal',
        codigo: 'Direito Penal-PF',
        atualizadoEm: dia(5),
      })),
    }
    const estudouMais = {
      ...outro,
      registros: [...outro.registros, registro(3, { materiaId: PORT })],
    }
    const { dados: juntos, resumo } = juntar(renomeada, estudouMais)
    expect(juntos.materias.map((m) => [m.id, m.nome])).toEqual([[MAT, 'Direito Penal']])
    expect(juntos.registros.map((r) => r.materiaId)).toEqual([MAT, MAT, MAT])
    expect(resumo).toMatchObject({ materiasNovas: 0, registrosNovos: 1 })
  })

  it('o objetivo também guarda o id do outro aparelho', () => {
    const comOutroId = dados({
      objetivos: [objetivo({ id: uuid(2), criadoEm: dia(3) })],
      materias: [],
      planejamento: [],
    })
    expect(juntar(dados(), comOutroId).dados.objetivos).toEqual([
      objetivo({ idsEquivalentes: [uuid(2)] }),
    ])
  })

  it('as duas no planejamento de um aparelho: fica um item só, o da que ficou', () => {
    const asDuas = dados({
      materias: [daqui, { ...deLa, nome: 'Penal', codigo: 'Penal-PF', ordem: 2 }],
      planejamento: [
        { materiaId: PORT, peso: 2, adicionadoEm: dia(2) },
        { materiaId: MAT, peso: 3, adicionadoEm: dia(1) },
      ],
    })
    const unida = dados({ materias: [{ ...daqui, idsEquivalentes: [PORT] }] })
    expect(juntar(asDuas, unida).dados.planejamento).toEqual([
      { materiaId: MAT, peso: 3, adicionadoEm: dia(1) },
    ])
  })
})

describe('conflito sem solução segura', () => {
  it('um lado conhece as duas matérias: nada é juntado e a mensagem diz qual renomear', () => {
    // Aqui, Matemática virou "Direito"; no outro, "Direito" é uma matéria à parte.
    const local = dados({ materias: [materia({ nome: 'Direito', atualizadoEm: dia(5) })] })
    const outro = dados({
      materias: [materia(), materia({ id: PORT, nome: 'Direito', ordem: 2 })],
    })
    const resultado = juntarDados(local, outro)
    expect(resultado).toMatchObject({ ok: false })
    if (resultado.ok) return
    expect(resultado.erro).toContain('ficariam com o código "Direito-PF"')
    expect(resultado.erro).toContain('Nada foi alterado')
    expect(resultado.erro).toContain('a matéria "Direito-PF"')

    // Renomeada aqui, a junção passa.
    const renomeada = dados({ materias: [materia({ nome: 'Lógica', atualizadoEm: dia(6) })] })
    expect(juntar(renomeada, outro).dados.materias.map((m) => m.nome)).toEqual([
      'Lógica',
      'Direito',
    ])
  })
})

describe('planejamento e configurações', () => {
  const outro = dados(
    {
      materias: [materia(), materia({ id: PORT, nome: 'Português', ordem: 2 })],
      planejamento: [{ materiaId: PORT, peso: 5, adicionadoEm: dia(2) }],
    },
    90,
  )

  it('ficam os deste aparelho', () => {
    const { dados: juntos, resumo } = juntar(dados(), outro)
    expect(juntos.planejamento.map((p) => p.materiaId)).toEqual([MAT])
    expect(juntos.configuracoes.metaMensalHoras).toBe(60)
    expect(resumo).toMatchObject({ planejamentoTrazido: false, metaTrazida: false })
  })

  it('vazios, vêm do outro; as demais configurações nunca vêm', () => {
    const local = dados({ planejamento: [] }, null)
    const diferente = {
      ...outro,
      configuracoes: { ...outro.configuracoes, volume: 0.1, fusoHorario: 'America/Manaus' },
    }
    const { dados: juntos, resumo } = juntar(local, diferente)
    expect(juntos.planejamento.map((p) => p.peso)).toEqual([5])
    expect(juntos.configuracoes).toEqual({ ...local.configuracoes, metaMensalHoras: 90 })
    expect(resumo).toMatchObject({ planejamentoTrazido: true, metaTrazida: true })
  })

  it('aparelho vazio recebe tudo', () => {
    const vazio = dados({ objetivos: [], materias: [], planejamento: [] }, null)
    const cheio = dados({ registros: [registro(1)] })
    const { dados: juntos } = juntar(vazio, cheio)
    expect(comum(juntos)).toEqual(comum(cheio))
  })
})

describe('três aparelhos', () => {
  it('a ordem das junções não muda os registros nem os cadastros', () => {
    const a = dados({ registros: [registro(1)] })
    const b = dados({
      registros: [registro(2), registro(1, { excluidoEm: dia(4), atualizadoEm: dia(4) })],
    })
    const c = dados({
      materias: [materia({ nome: 'Lógica', atualizadoEm: dia(7) })],
      registros: [registro(3)],
    })
    const abc = juntar(juntar(a, b).dados, c).dados
    const cba = juntar(juntar(c, b).dados, a).dados
    expect(comum(abc)).toEqual(comum(cba))
  })
})

describe('tópicos, marcações e questões (RN98)', () => {
  const T1 = uuid(201)
  const T2 = uuid(202)
  const T3 = uuid(203)
  const topico = (id: string, parcial: Partial<Topico> = {}): Topico => ({
    id,
    materiaId: MAT,
    titulo: 'Crase',
    codigo: null,
    prioridade: null,
    ordem: 1,
    ativo: true,
    idsEquivalentes: [],
    criadoEm: dia(1),
    atualizadoEm: dia(1),
    ...parcial,
  })
  const marcacao = (n: number, topicoId: string, parcial: Partial<Marcacao> = {}): Marcacao => ({
    id: uuid(300 + n),
    topicoId,
    tipo: 'teoria',
    data: '2026-11-02',
    excluidoEm: null,
    criadoEm: dia(2),
    atualizadoEm: dia(2),
    ...parcial,
  })

  it('editar o tópico aqui não apaga a teoria marcada no outro aparelho', () => {
    const local = dados({ topicos: [topico(T1, { titulo: 'Uso da crase', atualizadoEm: dia(9) })] })
    const outro = dados({ topicos: [topico(T1)], marcacoes: [marcacao(1, T1)] })
    const { dados: juntos, resumo } = juntar(local, outro)
    expect(juntos.topicos[0]?.titulo).toBe('Uso da crase')
    expect(juntos.marcacoes).toEqual([marcacao(1, T1)])
    expect(resumo).toMatchObject({ topicosNovos: 0, marcacoesNovas: 1, nadaMuda: false })
  })

  it('marcação desfeita num aparelho não volta', () => {
    const desfeita = marcacao(1, T1, { excluidoEm: dia(3), atualizadoEm: dia(3) })
    const local = dados({ topicos: [topico(T1)], marcacoes: [marcacao(1, T1)] })
    const outro = dados({ topicos: [topico(T1)], marcacoes: [desfeita] })
    const { dados: juntos, resumo } = juntar(local, outro)
    expect(juntos.marcacoes).toEqual([desfeita])
    expect(resumo.acompanhamentoAlterado).toBe(1)
  })

  it('o mesmo título criado nos dois vira um só, com o progresso dos dois', () => {
    const local = dados({ topicos: [topico(T1)], marcacoes: [marcacao(1, T1)] })
    const outro = dados({
      topicos: [topico(T2, { titulo: 'CRASE.', criadoEm: dia(2) })],
      marcacoes: [marcacao(2, T2, { tipo: 'revisao', data: '2026-11-03' })],
      questoes: [
        {
          id: uuid(400),
          materiaId: MAT,
          topicoId: T2,
          data: '2026-11-03',
          certas: 8,
          erradas: 1,
          emBranco: 1,
          excluidoEm: null,
          criadoEm: dia(3),
          atualizadoEm: dia(3),
        },
      ],
    })
    const { dados: juntos } = juntar(local, outro)
    expect(juntos.topicos).toEqual([topico(T1, { idsEquivalentes: [T2] })])
    expect(juntos.marcacoes.map((m) => m.topicoId)).toEqual([T1, T1])
    expect(juntos.questoes[0]?.topicoId).toBe(T1)
  })

  it('títulos iguais que um lado já conhece como dois tópicos continuam separados', () => {
    const local = dados({ topicos: [topico(T1), topico(T2, { ordem: 2 })] })
    const outro = dados({ topicos: [topico(T3, { criadoEm: dia(2) })] })
    expect(juntar(local, outro).dados.topicos).toHaveLength(3)
  })

  it('a ligação feita num aparelho vale para os dois', () => {
    // Aqui o tópico antigo foi ligado ao id T2 do edital novo; lá, T2 entrou como novo.
    const local = dados({
      topicos: [
        topico(T1, { titulo: 'Crase (novo)', idsEquivalentes: [T2], atualizadoEm: dia(5) }),
      ],
      marcacoes: [marcacao(1, T1)],
    })
    const outro = dados({
      topicos: [
        topico(T1, { ativo: false, atualizadoEm: dia(4) }),
        topico(T2, { titulo: 'Emprego da crase', ordem: 2, criadoEm: dia(4) }),
      ],
      marcacoes: [marcacao(2, T2, { tipo: 'revisao', data: '2026-11-06' })],
    })
    const { dados: juntos } = juntar(local, outro)
    expect(juntos.topicos).toHaveLength(1)
    expect(juntos.topicos[0]).toMatchObject({ id: T1, idsEquivalentes: [T2], ativo: true })
    expect(juntos.marcacoes.map((m) => m.topicoId)).toEqual([T1, T1])
  })

  it('ligações trocadas (um aponta para o outro) ficam com o criado primeiro', () => {
    const local = dados({ topicos: [topico(T1, { titulo: 'A', idsEquivalentes: [T2] })] })
    const outro = dados({
      topicos: [topico(T2, { titulo: 'B', idsEquivalentes: [T1], criadoEm: dia(2) })],
    })
    expect(juntar(local, outro).dados.topicos).toEqual([
      topico(T1, { titulo: 'A', idsEquivalentes: [T2] }),
    ])
  })

  it('o mesmo id ligado a dois tópicos fica com o criado primeiro', () => {
    const base = [
      topico(T1, { titulo: 'A' }),
      topico(T2, { titulo: 'B', ordem: 2, criadoEm: dia(2) }),
    ]
    const ligado = (id: string) =>
      base.map((t) => (t.id === id ? { ...t, idsEquivalentes: [T3], atualizadoEm: dia(3) } : t))
    const { dados: juntos } = juntar(dados({ topicos: ligado(T2) }), dados({ topicos: ligado(T1) }))
    expect(juntos.topicos.map((t) => t.idsEquivalentes)).toEqual([[T3], []])
  })

  it('as horas de estudo e os dias ajustados só vêm do outro quando faltam aqui', () => {
    const outro = dados()
    outro.configuracoes.minutosPorDia = [120, 0, 120, 0, 120, 0, 0]
    outro.configuracoes.ajustesDia = [{ data: '2027-02-10', minutos: 0 }]
    outro.configuracoes.blocoMinimoMin = 45
    expect(juntar(dados(), outro).dados.configuracoes).toMatchObject({
      minutosPorDia: [120, 0, 120, 0, 120, 0, 0],
      ajustesDia: [{ data: '2027-02-10', minutos: 0 }],
      blocoMinimoMin: 45,
    })
    const local = dados()
    local.configuracoes.minutosPorDia = [60, 0, 0, 0, 0, 0, 0]
    expect(juntar(local, outro).dados.configuracoes).toMatchObject({
      minutosPorDia: [60, 0, 0, 0, 0, 0, 0],
      ajustesDia: [],
      blocoMinimoMin: 30,
    })
  })

  it('a meta aceita para um mês acompanha a meta mensal', () => {
    const outro = dados()
    outro.configuracoes.metaDoMes = { mes: '2027-04', horas: 34 }
    expect(juntar(dados(), outro).dados.configuracoes.metaDoMes).toBeNull()
    expect(juntar(dados({}, null), outro).dados.configuracoes.metaDoMes).toEqual({
      mes: '2027-04',
      horas: 34,
    })
  })
})
