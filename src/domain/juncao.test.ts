import { describe, expect, it } from 'vitest'
import { type ContextoBackup, type DadosBackup, validarDados } from './backup'
import { juntarDados, type ResultadoJuncao } from './juncao'

const CONTEXTO: ContextoBackup = { idsSons: ['sino'], fusoValido: () => true }

type Objetivo = DadosBackup['objetivos'][number]
type Materia = DadosBackup['materias'][number]
type Registro = DadosBackup['registros'][number]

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
    configuracoes: {
      id: 'app',
      metaMensalHoras: meta,
      fusoHorario: 'America/Sao_Paulo',
      somAtivo: true,
      somId: 'sino',
      volume: 0.7,
      notificacoesAtivas: false,
      ultimoBackupEm: null,
      schemaVersion: 1,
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
    expect(juntos.objetivos).toEqual([objetivo()])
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
