import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './banco'
import { importarEdital } from './editalRepositorio'
import { type Edital, type EscolhasEdital, lerEdital } from '@/domain/edital'

function edital(pesos: Record<string, number | null>): Edital {
  const lido = lerEdital(
    JSON.stringify({
      app: 'study-manager',
      tipo: 'edital',
      versao: 1,
      objetivo: { nome: 'Órgão', sigla: 'ORG' },
      materias: Object.entries(pesos).map(([nome, peso]) => ({
        nome,
        questoes: peso === null ? null : 10,
        peso,
        // Ids novos a cada leitura, como no PDF.
        topicos: [{ id: crypto.randomUUID(), titulo: `Tópico de ${nome}` }],
      })),
    }),
  )
  if (!lido.ok) throw new Error(lido.erro)
  return lido.valor
}

const ESCOLHAS: EscolhasEdital = {
  ligacoes: {},
  aceitarDadosDoConcurso: true,
  casarPorTitulo: true,
}

async function pesos(): Promise<Record<string, number>> {
  const materias = await db.materias.toArray()
  const plano = await db.planejamento.toArray()
  return Object.fromEntries(
    plano.map((p) => [materias.find((m) => m.id === p.materiaId)?.nome ?? '', p.peso]),
  )
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('importarEdital com os dados da prova (RN113)', () => {
  it('guarda questões e peso, e a matéria nova entra no mês com o peso do edital', async () => {
    await importarEdital(edital({ Português: 20, Redação: null }), ESCOLHAS, true)
    expect(await pesos()).toEqual({ Português: 20, Redação: 1 })
    expect(await db.materias.toArray()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ nome: 'Português', questoesEdital: 10, pesoEdital: 20 }),
        expect.objectContaining({ nome: 'Redação', questoesEdital: null, pesoEdital: null }),
      ]),
    )
  })

  it('só troca o peso de quem já está no mês quando pedido, e não põe ninguém no mês', async () => {
    await importarEdital(edital({ Português: 20 }), ESCOLHAS, true)
    await importarEdital(edital({ Português: 20, Direito: 5 }), ESCOLHAS)
    const novo = () => edital({ Português: 30, Direito: 8 })

    await importarEdital(novo(), ESCOLHAS)
    expect(await pesos()).toEqual({ Português: 20 })
    const resumo = await importarEdital(novo(), ESCOLHAS, false, true)
    expect(resumo.nadaMudou).toBe(false)
    expect(await pesos()).toEqual({ Português: 30 })
  })

  it('ler o mesmo edital de novo, com outros ids, não repete tópicos nem muda nada', async () => {
    await importarEdital(edital({ Português: 20 }), ESCOLHAS, true)
    const antes = await db.topicos.toArray()
    const resumo = await importarEdital(edital({ Português: 20 }), ESCOLHAS, true, true)
    expect(resumo.nadaMudou).toBe(true)
    expect(await db.topicos.toArray()).toEqual(antes)
  })
})
