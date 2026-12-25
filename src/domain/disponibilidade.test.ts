import { describe, expect, it } from 'vitest'
import {
  comAjuste,
  diaDaSemana,
  esquemaAjustes,
  esquemaMinutosPorDia,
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
