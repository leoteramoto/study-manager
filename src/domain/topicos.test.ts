import { describe, expect, it } from 'vitest'
import {
  calcularSituacao,
  calcularSituacoes,
  chaveTitulo,
  esquemaIntervalos,
  esquemaTopico,
  interpretarIntervalos,
  interpretarLista,
  type MarcacaoParaCalculo,
  percentualVisto,
  revisaoVencida,
  situacaoDe,
} from './topicos'

const PADRAO = [1, 7, 30]
const marca = (
  tipo: 'teoria' | 'revisao',
  data: string,
  excluidoEm: string | null = null,
): MarcacaoParaCalculo => ({ topicoId: 't1', tipo, data, excluidoEm })

describe('revisões (RN68, RN69)', () => {
  const proxima = (...marcacoes: MarcacaoParaCalculo[]) =>
    calcularSituacao(marcacoes, PADRAO).proximaRevisaoEm

  it('em dia: 1, 7 e 30 dias depois da teoria', () => {
    const teoria = marca('teoria', '2027-01-10')
    const r1 = marca('revisao', '2027-01-11')
    const r2 = marca('revisao', '2027-01-17')
    expect(proxima()).toBeNull()
    expect(proxima(teoria)).toBe('2027-01-11')
    expect(proxima(teoria, r1)).toBe('2027-01-17')
    expect(proxima(teoria, r1, r2)).toBe('2027-02-09')
    expect(proxima(teoria, r1, r2, marca('revisao', '2027-02-09'))).toBeNull()
  })

  it('atrasada: a próxima conta do dia em que foi feita', () => {
    const teoria = marca('teoria', '2027-01-10')
    expect(proxima(teoria, marca('revisao', '2027-01-20'))).toBe('2027-01-26')
  })

  it('duas no mesmo dia contam uma; no dia da teoria ou antes, nenhuma; desfeita, nenhuma', () => {
    const teoria = marca('teoria', '2027-01-10')
    const r1 = marca('revisao', '2027-01-11')
    expect(proxima(teoria, r1, { ...r1 })).toBe('2027-01-17')
    expect(proxima(teoria, marca('revisao', '2027-01-10'))).toBe('2027-01-11')
    expect(proxima(teoria, marca('revisao', '2027-01-11', '2027-01-12T00:00:00Z'))).toBe(
      '2027-01-11',
    )
  })

  it('teoria marcada nos dois aparelhos: vale a mais antiga', () => {
    const situacao = calcularSituacao(
      [marca('teoria', '2027-01-12'), marca('teoria', '2027-01-10')],
      PADRAO,
    )
    expect(situacao.teoriaEm).toBe('2027-01-10')
  })

  it('mudar os intervalos recalcula a próxima data', () => {
    const marcacoes = [marca('teoria', '2027-01-10'), marca('revisao', '2027-01-11')]
    expect(calcularSituacao(marcacoes, [2, 5]).proximaRevisaoEm).toBe('2027-01-14')
    expect(calcularSituacao(marcacoes, [3]).proximaRevisaoEm).toBeNull()
  })

  it('vence no dia e continua vencida depois', () => {
    const situacoes = calcularSituacoes([marca('teoria', '2027-01-10')], PADRAO)
    const situacao = situacaoDe(situacoes, 't1')
    expect(revisaoVencida(situacao, '2027-01-10')).toBe(false)
    expect(revisaoVencida(situacao, '2027-01-11')).toBe(true)
    expect(revisaoVencida(situacao, '2027-03-01')).toBe(true)
    expect(revisaoVencida(situacaoDe(situacoes, 'outro'), '2027-03-01')).toBe(false)
  })
})

describe('intervalos', () => {
  it('lê o texto e valida', () => {
    expect(interpretarIntervalos('1, 7; 30')).toEqual([1, 7, 30])
    expect(interpretarIntervalos('1, x')).toBeNull()
    expect(interpretarIntervalos('1,5.5')).toBeNull()
    expect(esquemaIntervalos.safeParse([1, 7, 30]).success).toBe(true)
    for (const ruim of [
      [],
      [0],
      [7, 1],
      [1, 1],
      [366],
      Array.from({ length: 11 }, (_, i) => i + 1),
    ]) {
      expect(esquemaIntervalos.safeParse(ruim).success).toBe(false)
    }
  })
})

describe('títulos', () => {
  it('compara sem maiúsculas, acentos nem pontuação', () => {
    expect(chaveTitulo('Licitações: noções gerais.')).toBe(chaveTitulo('licitacoes  NOÇÕES gerais'))
    expect(chaveTitulo('Atos')).not.toBe(chaveTitulo('Ato'))
    expect(chaveTitulo('***')).toBe('***')
  })

  it('lista colada: uma linha por tópico, sem vazias nem repetidas', () => {
    const lista = interpretarLista(
      `Crase\r\n\n  Regência   verbal \nCRASE!\nAtos\n${'x'.repeat(501)}`,
      ['atos'],
    )
    expect(lista.novos).toEqual(['Crase', 'Regência verbal'])
    expect(lista.repetidos).toEqual(['CRASE!', 'Atos'])
    expect(lista.longos).toHaveLength(1)
  })

  it('normaliza título e código', () => {
    expect(
      esquemaTopico.parse({ titulo: '  Uso  da crase ', codigo: ' ', prioridade: null }),
    ).toEqual({ titulo: 'Uso da crase', codigo: null, prioridade: null })
    expect(esquemaTopico.safeParse({ titulo: ' ', codigo: '', prioridade: null }).success).toBe(
      false,
    )
  })
})

it('% visto só chega a 100 com todos vistos', () => {
  expect(percentualVisto(0, 0)).toBeNull()
  expect(percentualVisto(199, 200)).toBe(99)
  expect(percentualVisto(200, 200)).toBe(100)
})
