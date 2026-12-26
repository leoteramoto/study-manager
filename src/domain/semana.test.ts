import { describe, expect, it } from 'vitest'
import type { LinhaPlanejamento } from './calculos'
import { calcularCotas, ordenarPorRitmo, parteDaSemana, type Ritmo } from './semana'
import { listarRevisoes, sugerirEstudos, type TopicoParaSugestao } from './sugestoes'
import { calcularSituacoes } from './topicos'

const H = 3600
// Fevereiro de 2027 começa numa segunda; em 08/02 (segunda) faltam 21 dias.
const HOJE = '2027-02-08'

function linha(materiaId: string, metaH: number, extra: Partial<LinhaPlanejamento> = {}) {
  return {
    materiaId,
    objetivoId: 'anpd',
    codigo: `${materiaId}-ANPD`,
    nome: materiaId,
    sigla: 'ANPD',
    cor: '#000000',
    peso: metaH,
    estudadoSeg: 0,
    metaSeg: metaH * H,
    percentual: 0,
    restanteSeg: metaH * H,
    atingida: false,
    ...extra,
  } satisfies LinhaPlanejamento
}
const estudo = (
  materiaId: string,
  data: string,
  horas: number,
  excluidoEm: string | null = null,
) => ({
  materiaId,
  data,
  duracaoSeg: horas * H,
  excluidoEm,
})

interface Caso {
  ritmo?: Ritmo
  hoje?: string
  prova?: string
}
function cotas(
  linhas: LinhaPlanejamento[],
  registros: ReturnType<typeof estudo>[],
  { ritmo = 'equilibrado', hoje = HOJE, prova }: Caso = {},
) {
  return calcularCotas({
    linhas,
    registros,
    ritmo,
    hoje,
    provas: new Map([['anpd', prova ?? null]]),
  })
}
const horas = (lista: ReturnType<typeof cotas>) =>
  Object.fromEntries(lista.map((c) => [c.linha.materiaId, Number((c.cotaSeg / H).toFixed(3))]))

describe('parteDaSemana (RN71)', () => {
  it('vai de segunda a domingo', () => {
    const semana = { inicio: '2027-02-08', fim: '2027-02-14', fimMes: '2027-02-28' }
    for (const dia of ['2027-02-08', '2027-02-10', '2027-02-14']) {
      expect(parteDaSemana(dia)).toEqual(semana)
    }
  })

  it('semana entre dois meses (e dois anos) vira duas partes', () => {
    expect(parteDaSemana('2026-12-30')).toEqual({
      inicio: '2026-12-28',
      fim: '2026-12-31',
      fimMes: '2026-12-31',
    })
    expect(parteDaSemana('2027-01-02')).toEqual({
      inicio: '2027-01-01',
      fim: '2027-01-03',
      fimMes: '2027-01-31',
    })
  })
})

describe('cota do Equilibrado (RN72, RN73)', () => {
  it('exemplo do pedido: 6h e 21 dias dão 2h; sem estudar, 3h; estudando 4h, 1h', () => {
    const a = [linha('A', 6)]
    expect(horas(cotas(a, []))).toEqual({ A: 2 })
    expect(horas(cotas(a, [], { hoje: '2027-02-15' }))).toEqual({ A: 3 })
    expect(horas(cotas(a, [estudo('A', HOJE, 4)], { hoje: '2027-02-15' }))).toEqual({ A: 1 })
  })

  it('a cota não muda durante a semana; o feito sim', () => {
    const [cota] = cotas([linha('A', 6)], [estudo('A', HOJE, 1)], { hoje: '2027-02-11' })
    expect(cota).toMatchObject({ cotaSeg: 2 * H, feitoSeg: H, pendente: true })
    const [feita] = cotas([linha('A', 6)], [estudo('A', HOJE, 2)], { hoje: '2027-02-11' })
    expect(feita?.pendente).toBe(false)
  })

  it('na última semana, a cota é tudo o que falta', () => {
    expect(horas(cotas([linha('A', 6)], [], { hoje: '2027-02-24' }))).toEqual({ A: 6 })
  })

  it('o mês novo não herda nada do anterior', () => {
    // 1 a 3 de janeiro: 3 de 31 dias da meta inteira, sem contar dezembro.
    const lista = cotas([linha('A', 31)], [estudo('A', '2026-12-30', 5)], { hoje: '2027-01-02' })
    expect(horas(lista)).toEqual({ A: 3 })
    expect(lista[0]?.feitoSeg).toBe(0)
  })

  it('ignora excluídos e outras matérias; meta já cumprida não tem cota', () => {
    const lista = cotas(
      [linha('A', 6), linha('B', 2)],
      [
        estudo('A', '2027-02-02', 3, '2027-02-03T00:00:00Z'),
        estudo('X', '2027-02-02', 9),
        estudo('B', '2027-02-02', 5),
      ],
    )
    expect(horas(lista)).toEqual({ A: 2, B: 0 })
    expect(lista[1]).toMatchObject({ restanteMesSeg: 0, pendente: false })
  })

  it('sem meta mensal não há cota', () => {
    expect(cotas([linha('A', 6, { metaSeg: null })], [])).toEqual([])
  })
})

describe('mês da prova: conta até a véspera (RN72)', () => {
  it('seguindo as cotas à risca, a meta inteira cabe antes da prova', () => {
    const registros: ReturnType<typeof estudo>[] = []
    for (const hoje of ['2027-04-01', '2027-04-05', '2027-04-12']) {
      const [cota] = cotas([linha('A', 56.5)], registros, { hoje, prova: '2027-04-18' })
      registros.push(estudo('A', hoje, (cota?.cotaSeg ?? 0) / H))
    }
    expect(registros.reduce((soma, r) => soma + r.duracaoSeg, 0) / H).toBeCloseTo(56.5, 6)
    const semProva = cotas([linha('A', 56.5)], [], { hoje: '2027-04-01' })
    expect(horas(semProva).A).toBeCloseTo((56.5 * 4) / 30, 2)
  })

  it('prova na semana corrente, em outro mês ou já passada', () => {
    const a = [linha('A', 6)]
    expect(horas(cotas(a, [], { prova: '2027-02-10' }))).toEqual({ A: 6 })
    expect(horas(cotas(a, [], { prova: '2027-04-18' }))).toEqual({ A: 2 })
    expect(horas(cotas(a, [], { prova: HOJE }))).toEqual({ A: 2 })
  })
})

describe('ritmos (RN74 a RN76)', () => {
  const abc = [linha('A', 6), linha('B', 3), linha('C', 3)]

  it('exemplo do pedido: 2h, 1h e 1h; ou 4h só de A', () => {
    expect(horas(cotas(abc, []))).toEqual({ A: 2, B: 1, C: 1 })
    expect(horas(cotas(abc, [], { ritmo: 'alternar' }))).toEqual({ A: 2, B: 1, C: 1 })
    expect(horas(cotas(abc, [], { ritmo: 'umaPorVez' }))).toEqual({ A: 4, B: 0, C: 0 })
  })

  it('cumpridas as 4h, a semana seguinte é A 2h e B 2h', () => {
    const depois = cotas(abc, [estudo('A', HOJE, 4)], { ritmo: 'umaPorVez', hoje: '2027-02-15' })
    expect(horas(depois)).toEqual({ A: 2, B: 2, C: 0 })
  })

  it('uma revisão curta de C no domingo não tira A da frente da fila', () => {
    const registros = [estudo('A', HOJE, 4), estudo('C', '2027-02-14', 1 / 3)]
    const lista = cotas(abc, registros, { ritmo: 'umaPorVez', hoje: '2027-02-15' })
    expect(horas(lista)).toEqual({ A: 2, B: 0, C: 1.833 })
  })

  const ordem = (
    ritmo: Ritmo,
    registros: ReturnType<typeof estudo>[],
    ultimo: [string, string][] = [],
  ) => {
    const { itens, adiantando } = ordenarPorRitmo(
      cotas(abc, registros, { ritmo, hoje: '2027-02-10' }),
      ritmo,
      new Map(ultimo),
    )
    return { ordem: itens.map((c) => c.linha.materiaId).join(''), adiantando }
  }

  it('Equilibrado: menor parte da cota cumprida primeiro, mesmo que seja a última estudada', () => {
    expect(ordem('equilibrado', []).ordem).toBe('ABC')
    expect(ordem('equilibrado', [estudo('A', HOJE, 1), estudo('B', HOJE, 0.25)]).ordem).toBe('CBA')
  })

  it('Alternar: a que está há mais tempo sem estudo; nunca estudada vem antes', () => {
    const ultimo: [string, string][] = [
      ['A', '2027-02-09|x'],
      ['B', '2027-02-08|x'],
    ]
    expect(ordem('alternar', [estudo('A', HOJE, 0.5)], ultimo).ordem).toBe('CBA')
  })

  it('Uma por vez: só a que tem cota; com tudo cumprido, adianta o mês', () => {
    expect(ordem('umaPorVez', [])).toEqual({ ordem: 'A', adiantando: false })
    expect(ordem('umaPorVez', [estudo('A', HOJE, 4)])).toEqual({ ordem: 'ABC', adiantando: true })
    expect(
      ordem('equilibrado', [estudo('A', HOJE, 6), estudo('B', HOJE, 2), estudo('C', HOJE, 1)]),
    ).toEqual({ ordem: 'CB', adiantando: true })
  })
})

describe('o que estudar agora (RN78)', () => {
  const topico = (
    id: string,
    materiaId: string,
    ordem: number,
    ativo = true,
  ): TopicoParaSugestao => ({
    id,
    materiaId,
    titulo: id,
    ordem,
    ativo,
  })
  const topicos = [
    topico('a2', 'A', 2),
    topico('a1', 'A', 1),
    topico('b1', 'B', 1),
    topico('c1', 'C', 1),
    topico('c0', 'C', 0, false),
    topico('x1', 'X', 1),
  ]
  const teoria = (topicoId: string, data: string) => ({
    topicoId,
    tipo: 'teoria' as const,
    data,
    excluidoEm: null,
  })
  const linhas = [linha('A', 6), linha('B', 3), linha('C', 3)]
  const sugerir = (marcacoes: ReturnType<typeof teoria>[], ritmo: Ritmo = 'equilibrado') =>
    sugerirEstudos({
      linhas,
      cotas: cotas(linhas, [], { ritmo }),
      ritmo,
      ultimoEstudo: new Map(),
      topicos,
      situacoes: calcularSituacoes(marcacoes, [1, 7, 30]),
      hoje: HOJE,
    }).map((s) => [s.linha.materiaId, s.motivo, s.topico?.id ?? null, s.venceEm])

  it('sem revisões: a ordem do ritmo, com o próximo tópico não visto', () => {
    expect(sugerir([teoria('a1', HOJE)])).toEqual([
      ['A', 'cota', 'a2', null],
      ['B', 'cota', 'b1', null],
      ['C', 'cota', 'c1', null],
    ])
  })

  it('revisão vencida vem antes, a mais antiga primeiro, mesmo sem cota na semana', () => {
    const marcas = [
      teoria('c1', '2027-02-05'),
      teoria('b1', '2027-02-01'),
      teoria('c0', '2027-01-01'),
    ]
    for (const ritmo of ['umaPorVez', 'equilibrado', 'alternar'] as const) {
      expect(sugerir(marcas, ritmo)).toEqual([
        ['B', 'revisao', 'b1', '2027-02-02'],
        ['C', 'revisao', 'c1', '2027-02-06'],
        ['A', 'cota', 'a1', null],
      ])
    }
  })

  it('vencendo no mesmo dia, maior peso primeiro; matéria fora do plano não entra', () => {
    const marcas = ['c1', 'a1', 'a2', 'x1'].map((id) => teoria(id, '2027-02-01'))
    expect(sugerir(marcas).map(([materia, , id]) => [materia, id])).toEqual([
      ['A', 'a1'],
      ['C', 'c1'],
      ['B', 'b1'],
    ])
    expect(listarRevisoes(topicos, calcularSituacoes(marcas, [1]), HOJE)).toHaveLength(4)
  })

  it('todos os tópicos vistos: sugere só a matéria', () => {
    expect(sugerir([teoria('b1', HOJE)])).toContainEqual(['B', 'cota', null, null])
  })
})
