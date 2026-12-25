import { describe, expect, it } from 'vitest'
import type { LinhaPlanejamento } from './calculos'
import {
  diasDaSemana,
  type EntradaCalendario,
  fimDoCalendario,
  montarCalendario,
  semanasDoMes,
} from './calendario'
import { somarDias } from './tempo'

const H = 3600
// Fevereiro de 2027 tem quatro semanas exatas: começa numa segunda e acaba num domingo.
const SEGUNDA = '2027-02-22'
const UTEIS = [120, 120, 120, 120, 120, 0, 0]

function linha(materiaId: string, metaH: number, objetivoId = 'anpd'): LinhaPlanejamento {
  return {
    materiaId,
    objetivoId,
    codigo: `${materiaId}-X`,
    nome: materiaId,
    sigla: 'X',
    cor: '#000000',
    peso: metaH,
    estudadoSeg: 0,
    metaSeg: metaH * H,
    percentual: 0,
    restanteSeg: metaH * H,
    atingida: false,
  }
}
const estudo = (materiaId: string, data: string, minutos: number) => ({
  materiaId,
  data,
  duracaoSeg: minutos * 60,
  excluidoEm: null,
})
const LINHAS = [linha('Direito', 4), linha('Português', 3), linha('Redes', 2)]

function montar(extra: Partial<EntradaCalendario> = {}) {
  return montarCalendario({
    linhas: LINHAS,
    registros: [],
    provas: new Map(),
    ritmo: 'equilibrado',
    hoje: SEGUNDA,
    disponibilidade: { minutosPorDia: UTEIS, ajustes: [] },
    revisoes: [],
    ultimoEstudo: new Map(),
    ...extra,
  })
}
type Resultado = ReturnType<typeof montar>
/** "Direito 60, Redes 60", para conferir um dia de uma vez. */
const texto = ({ dias }: Resultado, data: string) =>
  (dias.get(data)?.itens ?? [])
    .map((i) => `${i.tipo === 'revisao' ? `rev:${i.topicoId}` : i.materiaId} ${String(i.minutos)}`)
    .join(', ')
const semana = (r: Resultado, inicio = SEGUNDA) =>
  Array.from({ length: 7 }, (_, i) => texto(r, somarDias(inicio, i)))
const total = (r: Resultado, data: string) =>
  (r.dias.get(data)?.itens ?? []).reduce((soma, i) => soma + i.minutos, 0)

describe('distribuição pelos dias (RN101, RN102)', () => {
  it('preenche os dias em blocos de até 1 h, variando as matérias', () => {
    const r = montar()
    expect(semana(r)).toEqual([
      'Direito 60, Português 60',
      'Redes 60, Direito 60',
      'Português 60, Direito 60',
      'Redes 60, Português 60',
      'Direito 60',
      '',
      '',
    ])
    expect(r.naoCabeSeg).toBe(0)
  })

  it('"Uma matéria por vez" ocupa o dia com a mesma matéria', () => {
    expect(semana(montar({ ritmo: 'umaPorVez' })).slice(0, 5)).toEqual([
      'Direito 120',
      'Direito 120',
      'Português 120',
      'Português 60, Redes 60',
      'Redes 60',
    ])
  })

  it('"Alternar" começa pela que está há mais tempo sem estudo', () => {
    const r = montar({
      ritmo: 'alternar',
      ultimoEstudo: new Map([
        ['Direito', '2027-02-21|a'],
        ['Português', '2027-02-20|a'],
      ]),
    })
    expect(semana(r).slice(0, 2)).toEqual(['Redes 60, Português 60', 'Direito 60, Redes 60'])
  })

  it('não cria sobras de menos de 15 minutos', () => {
    const r = montar({
      linhas: [linha('A', 10), linha('B', 7)],
      disponibilidade: { minutosPorDia: [70, 100, 130, 55, 20, 10, 0], ajustes: [] },
    })
    for (const [data, { itens, disponivelMin }] of r.dias) {
      if (data > '2027-02-28') break
      expect(itens.reduce((soma, i) => soma + i.minutos, 0)).toBe(disponivelMin)
      if (disponivelMin >= 15) expect(itens.every((i) => i.minutos >= 15)).toBe(true)
    }
    expect(texto(r, SEGUNDA)).toBe('A 70')
  })

  it('sem meta, só as revisões; sem matérias, nada', () => {
    const semMeta = LINHAS.map((l) => ({ ...l, metaSeg: null }))
    const revisoes = [{ topicoId: 't1', materiaId: 'Direito', venceEm: SEGUNDA }]
    const r = montar({ linhas: semMeta, revisoes })
    expect(texto(r, SEGUNDA)).toBe('rev:t1 20')
    expect(montar({ linhas: [] }).naoCabeSeg).toBe(0)
  })
})

describe('reajuste (RN103)', () => {
  // A meta de março é a mesma; a semana de 22/02 termina o mês.
  const JANELA = { hoje: '2027-02-15' }
  const inicio = '2027-02-15'
  const dobro = [linha('Direito', 8), linha('Português', 6), linha('Redes', 4)]

  it('o dia perdido volta para os seguintes, sem passar das horas de nenhum', () => {
    const antes = montar({ ...JANELA, linhas: dobro })
    expect(semana(antes, inicio).slice(0, 5)).toEqual([
      'Direito 60, Português 60',
      'Redes 60, Direito 60',
      'Português 60, Direito 60',
      'Redes 60, Português 60',
      'Direito 60',
    ])
    // Estudou a segunda e faltou na terça: na quarta, o plano se refaz.
    const depois = montar({
      linhas: dobro,
      hoje: '2027-02-17',
      registros: [estudo('Direito', inicio, 60), estudo('Português', inicio, 60)],
    })
    expect(['2027-02-17', '2027-02-18', '2027-02-19'].map((d) => texto(depois, d))).toEqual([
      'Redes 60, Direito 60',
      'Português 60, Direito 60',
      'Redes 60, Português 60',
    ])
    // A hora que não coube (Direito) vai para a semana seguinte, que tinha 9 h.
    const seguinte = Array.from({ length: 5 }, (_, i) => total(depois, somarDias(SEGUNDA, i)))
    expect(seguinte).toEqual([120, 120, 120, 120, 120])
    expect(depois.naoCabeSeg).toBe(0)
  })

  it('o que não cabe até o fim do mês é informado e não passa para o mês seguinte', () => {
    const r = montar({ hoje: '2027-02-25' })
    expect(r.naoCabeSeg).toBe(5 * H) // faltam 9 h e só cabem 4 h
    const marco = [...r.dias.values()].filter((d) => d.data.startsWith('2027-03'))
    const minutosMarco = marco.flatMap((d) => d.itens).reduce((soma, i) => soma + i.minutos, 0)
    expect(minutosMarco / 60).toBeCloseTo(9, 0) // a meta cheia, sem as 5 h
  })

  it('o que já foi estudado hoje sai das horas de hoje', () => {
    const r = montar({ registros: [estudo('Direito', SEGUNDA, 60)] })
    expect(texto(r, SEGUNDA)).toBe('Português 60')
    // Estudo fora do planejamento também ocupa o dia.
    expect(texto(montar({ registros: [estudo('Outra', SEGUNDA, 118)] }), SEGUNDA)).toBe('')
  })

  it('folga fica vazia, e estudar nela alivia os dias seguintes', () => {
    const disponibilidade = {
      minutosPorDia: UTEIS,
      ajustes: [{ data: SEGUNDA, minutos: 0 }],
    }
    const folga = montar({ disponibilidade })
    expect(texto(folga, SEGUNDA)).toBe('')
    expect(folga.naoCabeSeg).toBe(H) // 9 h em quatro dias de 2 h
    const estudou = montar({ disponibilidade, registros: [estudo('Direito', SEGUNDA, 120)] })
    expect(estudou.naoCabeSeg).toBe(0)
    expect(total(estudou, '2027-02-26')).toBe(60)
  })

  it('um dia ajustado muda só as horas dele', () => {
    const r = montar({
      disponibilidade: { minutosPorDia: UTEIS, ajustes: [{ data: '2027-02-24', minutos: 60 }] },
    })
    expect([0, 1, 2, 3, 4].map((i) => total(r, somarDias(SEGUNDA, i)))).toEqual([
      120, 120, 60, 120, 120,
    ])
  })
})

describe('revisões no calendário', () => {
  const revisao = (topicoId: string, venceEm: string, materiaId = 'Direito') => ({
    topicoId,
    materiaId,
    venceEm,
  })

  it('vêm antes das matérias, 20 minutos cada, e contam na matéria', () => {
    const r = montar({ revisoes: [revisao('t1', '2027-02-20'), revisao('t2', '2027-02-23')] })
    expect(texto(r, SEGUNDA)).toBe('rev:t1 20, Português 60, Redes 40')
    expect(texto(r, '2027-02-23')).toMatch(/^rev:t2 20, /)
    expect(r.naoCabeSeg).toBe(0)
  })

  it('a que cai num dia sem horas, ou não cabe, vai para o próximo', () => {
    const r = montar({
      revisoes: [revisao('sab', '2027-02-27')],
      disponibilidade: { minutosPorDia: UTEIS, ajustes: [] },
    })
    expect(texto(r, '2027-02-27')).toBe('')
    expect(texto(r, '2027-03-01')).toMatch(/^rev:sab 20/)
    const cheias = montar({
      revisoes: ['a', 'b', 'c'].map((id) => revisao(id, SEGUNDA)),
      disponibilidade: { minutosPorDia: [30, 30, 0, 0, 0, 0, 0], ajustes: [] },
    })
    expect(texto(cheias, SEGUNDA)).toBe('rev:a 20, rev:b 10')
    expect(texto(cheias, '2027-02-23')).toMatch(/^rev:c 20/)
  })

  it('ignora a de matéria fora do planejamento', () => {
    expect(texto(montar({ revisoes: [revisao('x', SEGUNDA, 'Outra')] }), SEGUNDA)).not.toContain(
      'rev',
    )
  })
})

describe('data da prova', () => {
  it('a matéria recebe horas só até a véspera; as outras continuam', () => {
    const r = montar({
      linhas: [linha('A', 4, 'prova'), linha('B', 4, 'livre')],
      provas: new Map([
        ['prova', '2027-02-25'],
        ['livre', null],
      ]),
      revisoes: [{ topicoId: 'depois', materiaId: 'A', venceEm: '2027-02-25' }],
    })
    const datas = [...r.dias.values()].filter((d) => d.itens.some((i) => i.materiaId === 'A'))
    expect(datas.at(-1)?.data).toBe('2027-02-24')
    expect(total(r, '2027-03-01')).toBeGreaterThan(0)
  })

  it('prova já passada conta como sem data', () => {
    const provas = new Map([['anpd', '2027-02-01']])
    expect(semana(montar({ provas }))).toEqual(semana(montar()))
  })
})

describe('datas do calendário', () => {
  it('vai até o fim do próximo mês, inclusive na virada do ano', () => {
    expect(fimDoCalendario('2027-02-22')).toBe('2027-03-31')
    expect(fimDoCalendario('2026-12-31')).toBe('2027-01-31')
    expect([...montar().dias.keys()].at(-1)).toBe('2027-03-31')
  })

  it('monta a semana e as semanas do mês', () => {
    expect(diasDaSemana('2027-01-01')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ])
    expect(semanasDoMes('2027-02-10')).toHaveLength(4)
    const janeiro = semanasDoMes('2027-01-15')
    expect(janeiro).toHaveLength(5)
    expect(janeiro[0]?.[0]).toBe('2026-12-28')
    expect(janeiro[4]?.[6]).toBe('2027-01-31')
  })
})
