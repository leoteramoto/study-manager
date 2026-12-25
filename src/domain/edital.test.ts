import { describe, expect, it } from 'vitest'
import {
  analisarEdital,
  type Edital,
  type EscolhasEdital,
  type EstadoCadastro,
  lerEdital,
  type MudancasEdital,
  planejarImportacao,
  semMudancas,
} from './edital'

const AGORA = new Date('2027-01-05T12:00:00.000Z')
const uuid = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`
let contador = 0
const novoId = () => uuid(9000 + contador++)

/** O exemplo do pedido, com uma segunda matéria sem os campos opcionais. */
function arquivo() {
  return {
    app: 'study-manager',
    tipo: 'edital',
    versao: 1,
    objetivo: { nome: 'ANPD', sigla: 'ANPD', dataProva: '2027-04-18', descontoPorErro: 1 },
    materias: [
      {
        nome: 'Língua Portuguesa',
        descricao: null,
        bloco: 'Conhecimentos básicos',
        topicos: [
          {
            id: uuid(1),
            codigo: 'LP-5.7',
            titulo: 'Emprego do sinal indicativo de crase',
            prioridade: 'alta',
            equivaleA: [],
          },
          { id: uuid(2), titulo: '  Regência  verbal ' },
        ],
      },
      { nome: 'Proteção de dados', topicos: [{ id: uuid(3), titulo: 'LGPD' }] },
    ],
  }
}
type Arquivo = ReturnType<typeof arquivo>

function ler(alterar: (a: Arquivo) => void = () => undefined): Edital {
  const dados = arquivo()
  alterar(dados)
  const lido = lerEdital(JSON.stringify(dados))
  if (!lido.ok) throw new Error(lido.erro)
  return lido.valor
}
function erroAoLer(alterar: (a: Record<string, unknown> & Arquivo) => void): string {
  const dados = arquivo()
  alterar(dados)
  const lido = lerEdital(JSON.stringify(dados))
  return lido.ok ? '' : lido.erro
}

const VAZIO: EstadoCadastro = { objetivos: [], materias: [], topicos: [], questoes: [] }

function importar(
  edital: Edital,
  estado: EstadoCadastro,
  escolhas: Partial<EscolhasEdital> = {},
): { mudancas: MudancasEdital; depois: EstadoCadastro } {
  const plano = planejarImportacao(
    edital,
    estado,
    { ligacoes: {}, aceitarDadosDoConcurso: true, ...escolhas },
    AGORA,
    novoId,
  )
  if (!plano.ok) throw new Error(plano.erro)
  const gravar = <T extends { id: string }>(antes: T[], novas: T[]) => [
    ...new Map([...antes, ...novas].map((l) => [l.id, l])).values(),
  ]
  const { objetivos, materias, topicos, questoes } = plano.valor
  return {
    mudancas: plano.valor,
    depois: {
      objetivos: gravar(estado.objetivos, objetivos),
      materias: gravar(estado.materias, materias),
      topicos: gravar(estado.topicos, topicos),
      questoes: gravar(estado.questoes, questoes),
    },
  }
}
const erroAoImportar = (...args: Parameters<typeof importar>) => {
  try {
    importar(...args)
    return ''
  } catch (erro) {
    return (erro as Error).message
  }
}

describe('lerEdital', () => {
  it('lê o exemplo; campos ausentes viram nulos e os textos são normalizados', () => {
    const edital = ler()
    expect(edital.materias[0]?.topicos[1]).toEqual({
      id: uuid(2),
      codigo: null,
      titulo: 'Regência verbal',
      prioridade: null,
      equivaleA: [],
    })
    expect(edital.materias[1]).toMatchObject({ descricao: null, bloco: null })
  })

  it('recusa o que não é edital', () => {
    expect(lerEdital('{')).toMatchObject({
      ok: false,
      erro: expect.stringMatching(/JSON/) as string,
    })
    expect(lerEdital('null')).toMatchObject({ ok: false })
    expect(erroAoLer((a) => (a.tipo = 'backup'))).toMatch(/não é um edital/)
    expect(erroAoLer((a) => (a.versao = 2))).toMatch(/Atualize o app/)
  })

  it('diz onde está o erro', () => {
    const materia = (a: Arquivo, i = 0) => a.materias[i] ?? { nome: '', topicos: [] }
    const casos: [(a: Record<string, unknown> & Arquivo) => void, RegExp][] = [
      [(a) => (a.extra = 1), /campo desconhecido "extra"/],
      [(a) => (a.objetivo.sigla = 'A-N'), /campo "sigla": use até 10/],
      [(a) => (a.objetivo.dataProva = '2027-02-30'), /data não existe/],
      [(a) => (a.objetivo.descontoPorErro = 2), /descontoPorErro/],
      [(a) => (materia(a, 1).nome = 'x'.repeat(61)), /matéria 2, campo "nome"/],
      [
        (a) => Object.assign(materia(a).topicos[1] ?? {}, { titulo: ' ' }),
        /matéria 1, tópico 2, campo "titulo"/,
      ],
      [(a) => Object.assign(materia(a).topicos[0] ?? {}, { id: 'LP-1' }), /tópico 1, campo "id"/],
      [(a) => Object.assign(materia(a).topicos[0] ?? {}, { prioridade: 'x' }), /"prioridade"/],
      [(a) => (materia(a, 1).nome = 'LÍNGUA PORTUGUESA'), /aparece mais de uma vez/],
      [(a) => Object.assign(materia(a, 1).topicos[0] ?? {}, { id: uuid(1) }), /id de tópico/],
      [(a) => (a.materias = []), /campo "materias"/],
    ]
    for (const [alterar, mensagem] of casos) expect(erroAoLer(alterar)).toMatch(mensagem)
  })
})

describe('planejarImportacao', () => {
  it('app vazio: cria tudo, com os ids do arquivo e na ordem dele', () => {
    const { mudancas, depois } = importar(ler(), VAZIO)
    expect(mudancas.resumo).toMatchObject({
      objetivoNovo: true,
      materiasNovas: ['Língua Portuguesa', 'Proteção de dados'],
      topicosNovos: 3,
    })
    expect(depois.objetivos[0]).toMatchObject({ dataProva: '2027-04-18', descontoPorErro: 1 })
    expect(depois.topicos.map((t) => [t.id, t.ordem])).toEqual([
      [uuid(1), 1],
      [uuid(2), 2],
      [uuid(3), 1],
    ])
  })

  it('importar o mesmo arquivo de novo não muda nada', () => {
    const { depois } = importar(ler(), VAZIO)
    const { mudancas } = importar(ler(), depois)
    expect(semMudancas(mudancas)).toBe(true)
    expect(mudancas.resumo).toMatchObject({ topicosIguais: 3, topicosNovos: 0 })
  })

  it('usa o que já existe: liga a matéria à mão e mantém a descrição', () => {
    const { depois } = importar(ler(), VAZIO)
    const [port, dados] = depois.materias
    if (!port || !dados) throw new Error('sem matérias')
    const estado: EstadoCadastro = {
      ...depois,
      topicos: [],
      materias: [
        { ...port, nome: 'Português', codigo: 'Português-ANPD', descricao: 'Minha nota' },
        dados,
      ],
    }
    const analise = analisarEdital(ler(), estado)
    expect(analise.livres.map((m) => m.nome)).toEqual(['Português'])
    expect(analise.temTopicos).toBe(false)
    const { mudancas, depois: final } = importar(ler(), estado, { ligacoes: { 0: port.id } })
    expect(mudancas.resumo).toMatchObject({
      materiasNovas: [],
      materiasRenomeadas: ['Português → Língua Portuguesa'],
      materiasExistentes: 1,
    })
    expect(final.materias[0]).toMatchObject({
      id: port.id,
      codigo: 'Língua Portuguesa-ANPD',
      descricao: 'Minha nota',
    })
    expect(
      erroAoImportar(
        ler((a) => a.materias.push({ nome: 'Redação', topicos: [] })),
        estado,
        { ligacoes: { 0: port.id, 2: port.id } },
      ),
    ).toMatch(/só pode receber uma/)
  })

  it('data e desconto do arquivo só entram se aceitos, e ausentes não apagam', () => {
    const { depois } = importar(ler(), VAZIO)
    const nova = ler((a) => (a.objetivo.dataProva = '2027-05-02'))
    expect(importar(nova, depois).depois.objetivos[0]?.dataProva).toBe('2027-05-02')
    const recusado = importar(nova, depois, { aceitarDadosDoConcurso: false })
    expect(recusado.depois.objetivos[0]?.dataProva).toBe('2027-04-18')
    const semData = ler((a) => Object.assign(a.objetivo, { dataProva: null }))
    expect(importar(semData, depois).depois.objetivos[0]?.dataProva).toBe('2027-04-18')
  })

  it('retificação com os mesmos ids: texto novo, mais tópicos e mudança de matéria', () => {
    const { depois } = importar(ler(), VAZIO)
    const questoes = [
      {
        id: uuid(50),
        materiaId: depois.materias[0]?.id ?? '',
        topicoId: uuid(2),
        data: '2027-01-04',
        certas: 1,
        erradas: 0,
        emBranco: 0,
        excluidoEm: null,
        criadoEm: AGORA.toISOString(),
        atualizadoEm: AGORA.toISOString(),
      },
    ]
    const retificado = ler((a) => {
      const [port, dados] = a.materias
      const movido = port?.topicos.pop()
      if (movido) dados?.topicos.push(movido, { id: uuid(4), titulo: 'ANPD' })
      Object.assign(port?.topicos[0] ?? {}, { titulo: 'Crase' })
    })
    const { mudancas, depois: final } = importar(retificado, { ...depois, questoes })
    expect(mudancas.resumo).toMatchObject({
      topicosNovos: 1,
      topicosAlterados: 2,
      topicosIguais: 1,
    })
    const destino = final.materias[1]?.id
    expect(final.topicos.find((t) => t.id === uuid(2))?.materiaId).toBe(destino)
    expect(final.questoes[0]?.materiaId).toBe(destino)
  })

  it('reconhece o tópico por um id equivalente e reativa o arquivado', () => {
    const { depois } = importar(ler(), VAZIO)
    const estado = {
      ...depois,
      topicos: depois.topicos.map((t) =>
        t.id === uuid(1) ? { ...t, id: uuid(70), idsEquivalentes: [uuid(1)], ativo: false } : t,
      ),
    }
    const { depois: final } = importar(ler(), estado)
    expect(final.topicos).toHaveLength(3)
    expect(final.topicos[0]).toMatchObject({ id: uuid(70), ativo: true })
  })

  it('bloqueia: tópicos de fora do arquivo, objetivo arquivado e edital de outro objetivo', () => {
    const { depois } = importar(ler(), VAZIO)
    const menor = ler((a) => a.materias[0]?.topicos.pop())
    expect(erroAoImportar(menor, depois)).toMatch(/"Regência verbal".*próxima versão/)
    const arquivado = {
      ...depois,
      objetivos: depois.objetivos.map((o) => ({ ...o, ativo: false })),
    }
    expect(erroAoImportar(ler(), arquivado)).toMatch(/está arquivado/)
    const outro = ler((a) => (a.objetivo.sigla = 'OUTRO'))
    expect(erroAoImportar(outro, depois)).toMatch(/outro objetivo/)
  })
})
