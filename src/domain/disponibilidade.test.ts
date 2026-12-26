import { describe, expect, it } from 'vitest'
import {
  comAjuste,
  diaDaSemana,
  esquemaAjustes,
  esquemaMinutosPorDia,
  formatarMinutosCurto,
  interpretarHoras,
  minutosDoDia,
  sugerirMeta,
} from './disponibilidade'

const SEMANA = [120, 120, 120, 120, 120, 240, 0]

describe('horas por dia da semana (RN99)', () => {
  it('aceita sete dias de 0 a 24 h, com pelo menos um acima de zero', () => {
    expect(esquemaMinutosPorDia.safeParse(SEMANA).success).toBe(true)
    for (const invalida of [
      [0, 0, 0, 0, 0, 0, 0],
      [60, 60],
      [1441, 0, 0, 0, 0, 0, 0],
      [-1, 60, 0, 0, 0, 0, 0],
      [30.5, 0, 0, 0, 0, 0, 0],
    ]) {
      expect(esquemaMinutosPorDia.safeParse(invalida).success).toBe(false)
    }
  })

  it('a semana começa na segunda', () => {
    expect(diaDaSemana('2027-02-08')).toBe(0)
    expect(diaDaSemana('2027-02-14')).toBe(6)
  })
})

describe('dia ajustado (RN100)', () => {
  it('vale no lugar do padrão, inclusive como folga', () => {
    const disponibilidade = {
      minutosPorDia: SEMANA,
      ajustes: [
        { data: '2027-02-10', minutos: 0 },
        { data: '2027-02-14', minutos: 60 },
      ],
    }
    expect(minutosDoDia(disponibilidade, '2027-02-09')).toBe(120)
    expect(minutosDoDia(disponibilidade, '2027-02-10')).toBe(0)
    expect(minutosDoDia(disponibilidade, '2027-02-14')).toBe(60)
    expect(minutosDoDia({ minutosPorDia: [], ajustes: [] }, '2027-02-14')).toBe(0)
  })

  it('troca, ordena e volta ao padrão', () => {
    let ajustes = comAjuste([], '2027-02-10', 0)
    ajustes = comAjuste(ajustes, '2027-02-08', 60)
    ajustes = comAjuste(ajustes, '2027-02-10', 30)
    expect(ajustes).toEqual([
      { data: '2027-02-08', minutos: 60 },
      { data: '2027-02-10', minutos: 30 },
    ])
    expect(comAjuste(ajustes, '2027-02-08', null)).toEqual([{ data: '2027-02-10', minutos: 30 }])
    expect(esquemaAjustes.safeParse(ajustes).success).toBe(true)
    expect(esquemaAjustes.safeParse([...ajustes].reverse()).success).toBe(false)
  })
})

describe('meta sugerida (RN106)', () => {
  it('usa a semana média do mês, para baixo', () => {
    expect(sugerirMeta(SEMANA)).toBe(60) // 14 h × 52 ÷ 12 = 60,67
    expect(sugerirMeta([5, 0, 0, 0, 0, 0, 0])).toBe(1)
    expect(sugerirMeta(Array<number>(7).fill(1440))).toBe(728)
    expect(sugerirMeta([0, 0, 0, 0, 0, 0, 0])).toBeNull()
  })
})

describe('texto das horas', () => {
  it.each([
    ['', 0],
    ['2', 120],
    ['1,5', 90],
    ['1.5', 90],
    ['1h30', 90],
    ['1:30', 90],
    ['2 h', 120],
    ['20min', 20],
    ['1h75', null],
    ['duas', null],
    ['-1', null],
  ])('%j → %j', (texto, minutos) => {
    expect(interpretarHoras(texto)).toBe(minutos)
  })

  it('mostra um texto que o próprio campo aceita de volta', () => {
    for (const minutos of [20, 60, 65, 90, 120, 1440]) {
      expect(interpretarHoras(formatarMinutosCurto(minutos))).toBe(minutos)
    }
    expect(formatarMinutosCurto(0)).toBe('0h')
    expect(formatarMinutosCurto(65)).toBe('1h05')
  })
})
