import { describe, expect, it } from 'vitest'
import {
  aplicarTopicosDigitados,
  type Conferencia,
  conferirCargo,
  juntarMaterias,
  nomesRepetidos,
  lerEditalEmTexto,
  type MateriaConferencia,
  montarEdital,
  mudarDetalhe,
  mudarQuestoes,
  parteDaMeta,
  problemasDaConferencia,
  topicosEmTexto,
} from './conferencia'
import { lerRespostaIa, montarPedidoIa } from './ia'
import { agruparItens, lerItens } from './itens'
import { lerConteudo, listarCargos, materiasDoCargo, rotuloDoCargo } from './leitura'
import { linhasDeTexto, montarLinhas, type PedacoTexto } from './linhas'
import { capitalizar, semelhancaNomes, sugerirNome, sugerirSigla } from './nomes'
import { lerProva } from './prova'

// Editais fictícios, nos formatos encontrados nos editais de verdade.
const NUMERADO = `AGÊNCIA DE EXEMPLO (AGEX)
EDITAL Nº 1, DE 2 DE JANEIRO DE 2027

7 DAS PROVAS
PROVA/TIPO\tÁREA DE CONHECIMENTO\tNÚMERO DE ITENS\tCARÁTER
Prova objetiva (P1)\tConhecimentos básicos\t50
Prova objetiva (P2)\tConhecimentos específicos\t70

7.1 A nota em cada item será igual a 1,00 ponto, no acerto; 1,00 ponto negativo, no erro.

17 DOS OBJETOS DE AVALIAÇÃO (HABILIDADES E CONHECIMENTOS)

HABILIDADES

17.1 Os itens poderão avaliar habilidades.

CONHECIMENTOS BÁSICOS PARA TODOS OS CARGOS

LÍNGUA PORTUGUESA: 1 Compreensão de textos. 2 Ortografia. 2.1 Acentuação. 2.2 Crase.

NOÇÕES DE INFORMÁTICA: 1 Redes. 1.1 Internet. 3 Segurança.

ATUALIDADES (SOMENTE PARA A PROVA DISCURSIVA): 1 Tópicos atuais.

CONHECIMENTOS ESPECÍFICOS

CARGO 1: ANALISTA – ESPECIALIDADE: DIREITO

DIREITO CONSTITUCIONAL: 1 Constituição de 1988. 1.1 Princípios. 2 Lei nº 9.784/1999 e art. 5 da Constituição.

DIREITO CIVIL: 1 Pessoas. 2 Bens.

CARGO 2: ANALISTA – ESPECIALIDADE: ECONOMIA

ECONOMIA: 1 Oferta e demanda. 2 Elasticidade.

FULANO DE TAL
Presidente

ANEXO I
CRONOGRAMA
Aplicação das provas objetivas\t18/4/2027
`

const COM_QUADRO = `Edital do concurso – ORG
9.1 A Prova Objetiva será aplicada na data provável de 21 de março de 2027.
9.2 São 14 (quatorze) questões de Conhecimentos Básicos, com peso 1 (um), e 30 (trinta) questões de Conhecimentos Específicos, com peso 2 (dois).

AUDITOR
MÓDULO I – CONHECIMENTOS BÁSICOS
Disciplina\tQuestões
Língua Portuguesa\t10
Língua Inglesa\t4
Total\t14
AUDITOR
MÓDULO II – CONHECIMENTOS ESPECÍFICOS
Disciplina\tQuestões
Contabilidade\t20
Direito Tributário\t10
Total\t30
TÉCNICO
MÓDULO I – CONHECIMENTOS BÁSICOS
Disciplina\tQuestões
Língua Portuguesa\t12
Redação Oficial\t2
Total\t14

ANEXO II – CONTEÚDO PROGRAMÁTICO

AUDITOR
MÓDULO I – CONHECIMENTOS BÁSICOS

Língua Portuguesa: 1. Textos. 1.1. Tipologia. 1.1.1. Narração. 1.1.2. Descrição. 2. Sintaxe.

Língua Inglesa: 1. Compreensão de textos. Observação: conforme o quadro europeu.

MÓDULO II – CONHECIMENTOS ESPECÍFICOS

Contabilidade: 1. Balanço. 2. Custos.

Direito Tributário: 1. Tributos. 2. Impostos.

TÉCNICO
MÓDULO I – CONHECIMENTOS BÁSICOS

Língua Portuguesa: 1. Textos.
`

const CORRIDO = `CONTEÚDO PROGRAMÁTICO
CARGO: AGENTE TÉCNICO
MÓDULO I – CONHECIMENTOS BÁSICOS
LÍNGUA PORTUGUESA
Leitura de textos. Coesão e coerência. Pontuação.
RACIOCÍNIO LÓGICO Proposições e conectivos. Porcentagem. Regra de três.
MÓDULO II – CONHECIMENTOS ESPECÍFICOS
1. Administrador
1. Planejamento e controle. 2. Licitações.
2. Arquiteto
1. Projeto de edificações. 2. Topografia.
`

const ler = (texto: string) => lerEditalEmTexto(linhasDeTexto(texto))
const nomes = (materias: readonly { nome: string }[]) => materias.map((m) => m.nome)

function conferir(texto: string, indice = 0): Conferencia {
  const lido = ler(texto)
  return conferirCargo(lido, listarCargos(lido.conteudo.materias)[indice] ?? null)
}

describe('linhas do PDF', () => {
  const pedaco = (
    texto: string,
    x: number,
    y: number,
    largura = texto.length * 5,
  ): PedacoTexto => ({
    texto,
    x,
    y,
    largura,
  })

  it('junta pedaços, separa colunas e tira cabeçalho e número de página', () => {
    const paginas = Array.from({ length: 5 }, (_, i) => [
      pedaco('Edital nº 1', 50, 800),
      pedaco('Disciplina', 50, 700 + i),
      pedaco(String(i), 101.8, 700 + i),
      pedaco('Questões', 300, 700 + i),
      pedaco('', 0, 0),
      pedaco(String(i + 1), 300, 20),
    ])
    const linhas = montarLinhas(paginas)
    expect(linhas.map((l) => l.texto)).not.toContain('Edital nº 1')
    // "Disciplina #" se repete em todas as páginas e também sai.
    expect(linhas).toEqual([])
    expect(montarLinhas(paginas.slice(0, 1)).map((l) => l.texto)).toEqual([
      'Edital nº 1',
      'Disciplina 0\tQuestões',
    ])
  })

  it('marca o fim do parágrafo pela margem e pelo espaço', () => {
    const linhas = montarLinhas([
      [
        pedaco('Linha cheia de texto', 50, 700, 450),
        pedaco('continua aqui até o fim', 50, 685, 450),
        pedaco('acaba.', 50, 670, 40),
        pedaco('Outro parágrafo cheio', 50, 655, 450),
        pedaco('Depois de um espaço', 50, 600, 450),
      ],
    ])
    expect(linhas.map((l) => l.fimParagrafo)).toEqual([false, false, true, true, false])
  })
})

describe('itens e tópicos', () => {
  it('não confunde números do texto com a numeração', () => {
    const { itens, saltos } = lerItens(
      '1 Lei nº 9.784/1999. 2 Art. 5 da Constituição e 3 poderes. 2.1 Prazo de 10 dias. 3 Fim.',
    )
    expect(itens.map((i) => [i.codigo, i.titulo])).toEqual([
      ['1', 'Lei nº 9.784/1999'],
      ['2', 'Art. 5 da Constituição e 3 poderes'],
      ['2.1', 'Prazo de 10 dias'],
      ['3', 'Fim'],
    ])
    expect(saltos).toEqual([])
  })

  it('avisa quando a numeração pula e guarda introdução e observação', () => {
    const lidos = lerItens(
      'Código Civil. 1 Pessoas. 1.1 Capacidade. 3 Bens. Observação: vale a lei em vigor.',
    )
    expect(lidos.saltos).toEqual(['1.1 → 3'])
    expect(lidos.introducao).toBe('Código Civil')
    expect(lidos.observacao).toBe('Observação: vale a lei em vigor.')
  })

  it('texto corrido vira um item por frase ou por ponto e vírgula', () => {
    expect(lerItens('Leitura. Coesão textual. Uso do art. 5 na prova.').itens).toHaveLength(3)
    expect(lerItens('Soma; produto; divisão; resto').itens.map((i) => i.titulo)).toEqual([
      'Soma',
      'produto',
      'divisão',
      'resto',
    ])
  })

  it('agrupa pelo nível, sem perder texto', () => {
    const { itens } = lerItens('1 Textos. 1.1 Tipos. 1.1.1 Narração. 1.1.2 Descrição. 2 Sintaxe.')
    expect(agruparItens(itens, 1).map((t) => t.titulo)).toEqual([
      'Textos: Tipos: Narração; Descrição',
      'Sintaxe',
    ])
    expect(agruparItens(itens, 2).map((t) => t.titulo)).toEqual([
      'Textos',
      'Tipos: Narração; Descrição',
      'Sintaxe',
    ])
    expect(agruparItens(itens, 3)).toHaveLength(5)
  })

  it('títulos repetidos ganham o item de cima, e os longos são divididos', () => {
    const { itens } = lerItens('1 Civil. 1.1 Conceito. 2 Penal. 2.1 Conceito. 2.2 Conceito.')
    expect(agruparItens(itens, 3).map((t) => t.titulo)).toEqual([
      'Civil',
      'Civil: Conceito',
      'Penal',
      'Penal: Conceito',
      'Penal: Conceito (2.2)',
    ])
    const palavra = 'palavra '.repeat(200).trim()
    const partes = agruparItens([{ codigo: null, nivel: 1, titulo: palavra }], 2)
    expect(partes.every((p) => p.titulo.length <= 500)).toBe(true)
    expect(partes.map((p) => p.titulo.replace(/ \(\d\)$/, '')).join(' ')).toBe(palavra)
  })
})

describe('cargos e matérias', () => {
  it('não trava com uma linha cheia de parênteses', () => {
    const linha = `D${'(a)'.repeat(60)} fim`
    const inicio = performance.now()
    lerConteudo(linhasDeTexto(`CONTEÚDO PROGRAMÁTICO\n${linha}\n${linha}`))
    expect(performance.now() - inicio).toBeLessThan(1000)
  })

  it('formato numerado: comuns, específicas de cada cargo e sobras', () => {
    const { conteudo } = ler(NUMERADO)
    const cargos = listarCargos(conteudo.materias)
    expect(cargos).toHaveLength(2)
    expect(nomes(materiasDoCargo(conteudo.materias, cargos[0] ?? null))).toEqual([
      'LÍNGUA PORTUGUESA',
      'NOÇÕES DE INFORMÁTICA',
      'ATUALIDADES (SOMENTE PARA A PROVA DISCURSIVA)',
      'DIREITO CONSTITUCIONAL',
      'DIREITO CIVIL',
    ])
    expect(conteudo.soltas.map((l) => l.texto)).toContain('FULANO DE TAL')
    expect(conteudo.materias.at(-1)?.itens).toHaveLength(2)
  })

  it('conteúdo em texto corrido, com as funções numeradas dentro do cargo', () => {
    const { materias } = ler(CORRIDO).conteudo
    expect(listarCargos(materias)).toEqual([
      ['CARGO: AGENTE TÉCNICO', 'Administrador'],
      ['CARGO: AGENTE TÉCNICO', 'Arquiteto'],
    ])
    const doArquiteto = materiasDoCargo(materias, ['CARGO: AGENTE TÉCNICO', 'Arquiteto'])
    expect(nomes(doArquiteto)).toEqual([
      'LÍNGUA PORTUGUESA',
      'RACIOCÍNIO LÓGICO',
      'CONHECIMENTOS ESPECÍFICOS',
    ])
    expect(doArquiteto.map((m) => m.itens.length)).toEqual([3, 3, 2])
  })

  it('o cargo com a própria matéria não usa a comum de mesmo nome', () => {
    const base = ler(NUMERADO).conteudo.materias.slice(0, 1)
    const propria = base.map((m) => ({ ...m, cargo: ['X'] }))
    expect(materiasDoCargo([...base, ...propria], ['X'])).toEqual(propria)
  })

  it('a faixa de números não traz as básicas de um cargo para outro', () => {
    const { conteudo } = ler(`CONTEÚDO PROGRAMÁTICO

CARGOS 2 A 4: PERITO

CONHECIMENTOS BÁSICOS PARA TODAS AS ÁREAS DO CARGO DE PERITO

LÍNGUA PORTUGUESA: 1 Textos. 2 Crase.

CARGO 2: PERITO – ÁREA 1

CONHECIMENTOS ESPECÍFICOS

CONTABILIDADE: 1 Balanço. 2 Custos.

CARGO 4: ESCRIVÃO

CONHECIMENTOS ESPECÍFICOS

LÍNGUA PORTUGUESA: 1 Textos. 2 Ortografia.`)
    expect(nomes(materiasDoCargo(conteudo.materias, ['CARGO 2: PERITO – ÁREA 1']))).toEqual([
      'LÍNGUA PORTUGUESA',
      'CONTABILIDADE',
    ])
    const doEscrivao = materiasDoCargo(conteudo.materias, ['CARGO 4: ESCRIVÃO'])
    expect(doEscrivao.map((m) => m.itens.map((i) => i.titulo))).toEqual([['Textos', 'Ortografia']])
  })

  it('separa as matérias em romanos e os títulos em várias linhas', () => {
    const { materias } = lerConteudo(
      linhasDeTexto(`DIREITO: I DIREITO ADMINISTRATIVO: 1 Atos. 2 Poderes. II DIREITO PENAL: 1 Crime.

NOÇÕES DE ADMINISTRAÇÃO E DE
GESTÃO PÚBLICA: 1 Planejamento. 2 Controle de
desloca-
mento.

Atualidades
1 Economia. 2 Política.`),
      true,
    )
    expect(nomes(materias)).toEqual([
      'DIREITO ADMINISTRATIVO',
      'DIREITO PENAL',
      'NOÇÕES DE ADMINISTRAÇÃO E DE GESTÃO PÚBLICA',
      'Atualidades',
    ])
    expect(materias[2]?.itens[1]?.titulo).toBe('Controle de deslocamento')
  })

  it('faixa de cargos, áreas irmãs e básicas só de um nível', () => {
    const { materias } = lerConteudo(
      linhasDeTexto(`CONHECIMENTOS BÁSICOS PARA OS CARGOS DE NÍVEL SUPERIOR

LÍNGUA INGLESA: 1 Textos.

CONHECIMENTOS BÁSICOS PARA OS CARGOS DE NÍVEL MÉDIO

LÍNGUA PORTUGUESA: 1 Crase.

CARGOS 1 A 2: PERITO

CONHECIMENTOS ESPECÍFICOS PARA OS CARGOS DE NÍVEL SUPERIOR

CRIMINALÍSTICA: 1 Vestígios.

CARGO 1: PERITO – ÁREA CONTÁBIL

CONTABILIDADE: 1 Balanço.

CARGO 3: ESCRIVÃO

CONHECIMENTOS ESPECÍFICOS PARA OS CARGOS DE NÍVEL MÉDIO

REDAÇÃO OFICIAL: 1 Ofício.`),
      true,
    )
    const cargos = listarCargos(materias)
    expect(cargos).toEqual([['CARGO 1: PERITO – ÁREA CONTÁBIL'], ['CARGO 3: ESCRIVÃO']])
    expect(cargos.map((cargo) => nomes(materiasDoCargo(materias, cargo)))).toEqual([
      ['LÍNGUA INGLESA', 'CRIMINALÍSTICA', 'CONTABILIDADE'],
      ['LÍNGUA PORTUGUESA', 'REDAÇÃO OFICIAL'],
    ])
    const areas = lerConteudo(
      linhasDeTexto(
        'ÁREA 1: AUDITORIA\n\nCONTABILIDADE: 1 Balanço.\n\nÁREA 2: TECNOLOGIA\n\nREDES: 1 Internet.',
      ),
      true,
    )
    expect(listarCargos(areas.materias)).toEqual([['ÁREA 1: AUDITORIA'], ['ÁREA 2: TECNOLOGIA']])
  })

  it('cargos listados como matérias dentro de um nível, com itens em maiúsculas', () => {
    const { materias } = lerConteudo(
      linhasDeTexto(`CARGOS DE NÍVEL SUPERIOR

CONHECIMENTOS BÁSICOS

Legislação e Ética

1. INTRODUÇÃO: 1.1. Princípios da administração pública brasileira na Constituição Federal vigente.

2. ÉTICA PÚBLICA: 2.1. Decreto nº 1.171/1994.

CONHECIMENTOS ESPECÍFICOS

Advogado

1. Direito Civil. 2. Direito Penal.

CONTADOR

1. Balanço. 2. Custos.`),
      true,
    )
    expect(listarCargos(materias)).toEqual([
      ['CARGOS DE NÍVEL SUPERIOR', 'Advogado'],
      ['CARGOS DE NÍVEL SUPERIOR', 'CONTADOR'],
    ])
    const doAdvogado = materiasDoCargo(materias, ['CARGOS DE NÍVEL SUPERIOR', 'Advogado'])
    expect(nomes(doAdvogado)).toEqual(['Legislação e Ética', 'CONHECIMENTOS ESPECÍFICOS'])
    expect(doAdvogado[0]?.itens.map((i) => i.codigo)).toEqual(['1', '1.1', '2', '2.1'])
  })

  it('cargo só pela profissão e título de cargo em mais de uma linha', () => {
    const { materias } = lerConteudo(
      linhasDeTexto(`CARGO 1: ANALISTA DE PLANEJAMENTO E DE
ORÇAMENTO PÚBLICO

CONHECIMENTOS ESPECÍFICOS

1 Planejamento. 2 Orçamento.

ENFERMEIRO: 1 Triagem. 2 Curativos.

MÉDICO

Anamnese e exame físico. Prescrição.`),
      true,
    )
    expect(materias.map((m) => [m.cargo[0], m.nome, m.itens.length])).toEqual([
      ['CARGO 1: ANALISTA DE PLANEJAMENTO E DE ORÇAMENTO PÚBLICO', 'CONHECIMENTOS ESPECÍFICOS', 2],
      ['ENFERMEIRO', 'CONHECIMENTOS ESPECÍFICOS', 2],
      ['MÉDICO', 'CONHECIMENTOS ESPECÍFICOS', 2],
    ])
  })

  it('sem o título do conteúdo, nada é achado; com as páginas, lê o trecho', () => {
    const linhas = linhasDeTexto('Introdução.\n\nLÍNGUA PORTUGUESA: 1 Crase. 2 Verbo.').map(
      (linha, i) => ({ ...linha, pagina: i + 1 }),
    )
    expect(lerEditalEmTexto(linhas).conteudo).toMatchObject({ achado: false, materias: [] })
    const { conteudo } = lerEditalEmTexto(linhas, { de: 2, ate: 2 })
    expect(nomes(conteudo.materias)).toEqual(['LÍNGUA PORTUGUESA'])
  })
})

describe('dados da prova', () => {
  it('data do cronograma, desconto e total de cada parte', () => {
    expect(lerProva(linhasDeTexto(NUMERADO))).toMatchObject({
      dataProva: '2027-04-18',
      descontoPorErro: 1,
      quadros: [],
      blocos: {
        geral: { questoes: 50, peso: null },
        especifico: { questoes: 70, peso: null },
      },
    })
  })

  it('data por extenso, sem desconto, data impossível e penalidade por fórmula', () => {
    expect(lerProva(linhasDeTexto(COM_QUADRO))).toMatchObject({
      dataProva: '2027-03-21',
      descontoPorErro: null,
    })
    const outra = lerProva(
      linhasDeTexto('Aplicação das provas\t31/02/2027\n70 ÷ (70 – n) ponto negativo, no erro.'),
    )
    expect(outra).toMatchObject({ dataProva: null, descontoPorErro: 1 })
  })

  it('usa o quadro do cargo e o peso de cada parte', () => {
    const auditor = conferir(COM_QUADRO)
    expect(auditor.materias.map((m) => [m.nome, m.questoes, m.peso])).toEqual([
      ['Língua Portuguesa', 10, 10],
      ['Língua Inglesa', 4, 4],
      ['Contabilidade', 20, 40],
      ['Direito Tributário', 10, 20],
    ])
    expect(auditor.avisos).toEqual([])
  })

  it('avisa da matéria do quadro que não está no conteúdo', () => {
    const lido = ler(COM_QUADRO)
    const { quadros } = lido.prova
    const semIngles = {
      ...lido,
      conteudo: {
        ...lido.conteudo,
        materias: lido.conteudo.materias.filter((m) => m.nome !== 'Língua Inglesa'),
      },
      prova: {
        ...lido.prova,
        quadros: quadros.map((q, i) =>
          i === 1
            ? { ...q, linhas: [...q.linhas, { nome: 'Auditoria', questoes: 5, peso: 3 }] }
            : q,
        ),
      },
    }
    expect(conferirCargo(semIngles, ['AUDITOR']).avisos.join(' ')).toContain('"Auditoria"')
  })

  it('totais diferentes por cargo não valem para nenhum', () => {
    const { blocos } = lerProva(
      linhasDeTexto('(P1)\tConhecimentos básicos\t50\n(P1)\tConhecimentos básicos\t60'),
    )
    expect(blocos.geral.questoes).toBeNull()
  })

  it('coluna com o valor de cada questão, não o total', () => {
    const { quadros } = lerProva(linhasDeTexto('Disciplina\tQuestões\tValor\nPortuguês\t10\t2'))
    expect(quadros[0]?.linhas[0]?.peso).toBe(2)
  })

  it('lê a pontuação do quadro como peso da questão', () => {
    const { quadros } = lerProva(
      linhasDeTexto('DISCIPLINAS\tQUESTÕES\tPONTOS\nPortuguês\t10\t15\nTOTAL DE QUESTÕES\t10\t15'),
    )
    expect(quadros).toMatchObject([
      { total: 10, linhas: [{ nome: 'Português', questoes: 10, peso: 1.5 }] },
    ])
  })
})

describe('nomes', () => {
  it('capitaliza sem estragar siglas', () => {
    expect(capitalizar('GOVERNANÇA DE TI E SQL')).toBe('Governança de TI e SQL')
    expect(capitalizar('DESENVOLVIMENTO WEB, APIs E LGPD')).toBe('Desenvolvimento Web, APIs e LGPD')
    expect(capitalizar('Língua Portuguesa')).toBe('Língua Portuguesa')
    expect(capitalizar('DIREITO I E DIREITO II')).toBe('Direito I e Direito II')
  })

  it('encurta o nome longo e guarda o inteiro', () => {
    const { nome, descricao } = sugerirNome(
      'NOÇÕES DE PROTEÇÃO DE DADOS PESSOAIS, PROTEÇÃO DE CRIANÇAS E ADOLESCENTES NO AMBIENTE DIGITAL',
    )
    expect(nome.length).toBeLessThanOrEqual(60)
    expect(descricao).toContain('Adolescentes no Ambiente Digital')
    expect(sugerirNome('A'.repeat(80)).nome).toHaveLength(60)
  })

  it('compara ignorando acentos, "noções de" e parênteses', () => {
    expect(semelhancaNomes('NOÇÕES DE INFORMÁTICA', 'Informatica')).toBe(1)
    expect(semelhancaNomes('Português', 'Direito Penal')).toBe(0)
    expect(semelhancaNomes('', 'Direito')).toBe(0)
    expect(
      semelhancaNomes(
        'Legislação e Código de Ética do MP',
        'LEGISLAÇÃO E CÓDIGO DE ÉTICA DO MINISTÉRIO PÚBLICO',
      ),
    ).toBe(0.8)
  })

  it('sugere a sigla que mais aparece', () => {
    expect(ler(NUMERADO).sigla).toBe('AGEX')
    expect(sugerirSigla([{ texto: 'Concurso – SP e (ORG)' }, { texto: 'ORG' }])).toBe('ORG')
    expect(sugerirSigla([{ texto: 'sem sigla' }])).toBe('')
  })
})

describe('conferência', () => {
  const objetivo = { nome: 'Agex', sigla: 'AGEX', dataProva: null, descontoPorErro: null }
  let contador = 0
  const novoId = () => `${String(++contador).padStart(8, '0')}-0000-4000-8000-000000000000`

  it('divide o total da parte por igual e deixa claro que é divisão', () => {
    const { materias, avisos } = conferir(NUMERADO)
    expect(materias.map((m) => [m.nome, m.questoes, m.peso])).toEqual([
      ['Língua Portuguesa', null, 25],
      ['Noções de Informática', null, 25],
      ['Atualidades', null, null],
      ['Direito Constitucional', null, 35],
      ['Direito Civil', null, 35],
    ])
    expect(avisos.join()).toContain('dividido por igual')
    expect(materias[1]?.avisos.join()).toContain('1.1 → 3')
    expect(materias[2]?.avisos.join()).toContain('somente para a prova discursiva')
    // Matéria sozinha na parte: o total é dela.
    expect(conferir(NUMERADO, 1).materias.at(-1)).toMatchObject({ questoes: 70, peso: 70 })
  })

  it('sem número de questões, todas começam com peso 1', () => {
    const { materias, avisos } = conferir(CORRIDO)
    expect(materias.every((m) => m.peso === null && m.avisos.length === 0)).toBe(true)
    expect(avisos).toHaveLength(1)
    expect([...parteDaMeta(materias, 1).values()]).toEqual([25, 25, 25])
  })

  it('pesos acima de 100 são reduzidos na mesma proporção', () => {
    const lido = ler(COM_QUADRO)
    lido.prova.blocos.especifico.peso = 10
    const pesos = conferirCargo(lido, ['AUDITOR']).materias.map((m) => m.peso)
    expect(pesos).toEqual([5, 2, 100, 50])
  })

  it('muda questões, nível e tópicos; separa e junta matérias', () => {
    const [portugues, ingles] = conferir(COM_QUADRO).materias as [
      MateriaConferencia,
      MateriaConferencia,
    ]
    expect(mudarQuestoes(portugues, 15).peso).toBe(15)
    expect(mudarQuestoes(portugues, null)).toMatchObject({ questoes: null, peso: 10 })
    expect(mudarDetalhe(portugues, 1).topicos).toHaveLength(2)

    const texto = `${topicosEmTexto(portugues.topicos)}\n\n# Redação  Oficial\nOfício\n2.1 Ata`
    const separadas = aplicarTopicosDigitados([portugues, ingles], portugues.chave, texto)
    expect(nomes(separadas)).toEqual(['Língua Portuguesa', 'Redação Oficial', 'Língua Inglesa'])
    expect(separadas[0]?.topicos).toEqual(portugues.topicos)
    expect(separadas[1]).toMatchObject({
      peso: null,
      topicos: [
        { codigo: null, titulo: 'Ofício' },
        { codigo: '2.1', titulo: 'Ata' },
      ],
    })
    expect(new Set(separadas.map((m) => m.chave)).size).toBe(3)
    // Depois de mexer à mão, o nível não refaz os tópicos.
    expect(mudarDetalhe(separadas[0] as MateriaConferencia, 1)).toBe(separadas[0])

    const [junta, ...resto] = juntarMaterias([portugues, ingles], ingles.chave, portugues.chave)
    expect(resto).toEqual([])
    expect(junta).toMatchObject({ nome: 'Língua Portuguesa', questoes: 14, peso: 14 })
    expect(junta?.topicos).toHaveLength(portugues.topicos.length + 1 + ingles.topicos.length)
    expect(juntarMaterias([portugues], portugues.chave, 99)).toEqual([portugues])
  })

  it('junta duas matérias de mesmo nome sem repetir os tópicos', () => {
    const [basica] = conferir(COM_QUADRO).materias as [MateriaConferencia]
    const topico = (titulo: string) => ({ codigo: null, titulo })
    const lista: MateriaConferencia[] = [
      { ...basica, chave: 1, pagina: 39, peso: null, topicos: [topico('Crase'), topico('Verbo')] },
      { ...basica, chave: 2, nome: 'Direito', topicos: [topico('Atos')] },
      {
        ...basica,
        chave: 3,
        nome: 'LÍNGUA portuguesa',
        peso: 1.5,
        topicos: [topico('CRASE'), topico('Estilo')],
      },
    ]
    expect(problemasDaConferencia(lista).get(3)).toContain('a outra está na página 39')
    const outra = nomesRepetidos(lista).get(3)
    expect(outra?.chave).toBe(1)
    const juntas = juntarMaterias(lista, 3, 1)
    expect(juntas.map((m) => m.chave)).toEqual([1, 2])
    expect(juntas[0]?.topicos.map((t) => t.titulo)).toEqual(['Crase', 'Verbo', 'Estilo'])
    expect(juntas[0]?.peso).toBe(1.5)
    expect(problemasDaConferencia(juntas).size).toBe(0)
  })

  it('aponta nome vazio, longo, repetido e tópico longo só nas incluídas', () => {
    const [base] = conferir(COM_QUADRO).materias as [MateriaConferencia]
    const com = (chave: number, campos: Partial<MateriaConferencia>) => ({
      ...base,
      chave,
      ...campos,
    })
    const problemas = problemasDaConferencia([
      com(0, {}),
      com(1, { nome: 'LÍNGUA  portuguesa' }),
      com(2, { nome: ' ' }),
      com(3, { nome: 'x'.repeat(61) }),
      com(4, { nome: 'Outra', topicos: [{ codigo: null, titulo: 'x'.repeat(501) }] }),
      com(5, { incluir: false }),
    ])
    expect([...problemas.keys()]).toEqual([1, 2, 3, 4])
  })

  it('monta o edital validado só com as incluídas', () => {
    const { materias } = conferir(COM_QUADRO)
    const montado = montarEdital(
      objetivo,
      materias.map((m, i) => ({ ...m, incluir: i === 1 })),
      novoId,
    )
    expect(montado).toMatchObject({
      ok: true,
      valor: {
        materias: [
          {
            nome: 'Língua Inglesa',
            bloco: 'Conhecimentos básicos',
            descricao: 'Observação: conforme o quadro europeu.',
            questoes: 4,
            peso: 4,
            topicos: [{ codigo: '1', titulo: 'Compreensão de textos' }],
          },
        ],
      },
    })
    expect(montarEdital(objetivo, [], novoId).ok).toBe(false)
    expect(montarEdital({ ...objetivo, sigla: 'Á' }, materias, novoId).ok).toBe(false)
  })
})

/** Partes numeradas por nível, exceção no título e quadro de cabeçalho partido. */
const POR_NIVEL = `CÂMARA DE EXEMPLO

servidores da CMEX; cargos da CMEX (IDIB)

Nº de\tPontuação
Área de Conhecimento\tDisciplina\tPeso
Questões\tMáxima
Língua Portuguesa\t10\t10,0
Conhecimentos Gerais Raciocínio Lógico\t05\t1,0\t5,0
Conhecimentos Gerais\t1,0
Conhecimentos Específicos Conhecimentos específicos ao cargo\t20\t2,0\t40,0
Total – Nível Médio\t35\t-\t55,0

ANEXO II – CONTEÚDOS PROGRAMÁTICOS

1. CARGOS DE NÍVEL MÉDIO

1.1. CONHECIMENTOS GERAIS

LÍNGUA PORTUGUESA:

1. Textos. 2. Crase.

RACIOCÍNIO LÓGICO:

1. Conjuntos. 2. Lógica.

1.2. CONHECIMENTOS ESPECÍFICOS

AGENTE LEGISLATIVO:

1. Protocolo. 2. Arquivo.

TRADUTOR DE LIBRAS:

1. Libras.

2. CARGOS DE NÍVEL SUPERIOR, COM EXCEÇÃO DOS CARGOS DE ANALISTA – ÁREA
REDES E ANALISTA – ÁREA SISTEMAS

2.1. CONHECIMENTOS GERAIS

LÍNGUA PORTUGUESA:

1. Coesão. 2. Estilo.

2.2. CONHECIMENTOS ESPECÍFICOS

ANALISTA:

1. Gestão. 2. Atos.

ANALISTA – ÁREA DIREITO:

1. Contratos. 2. Licitações.

3. ANALISTA – ÁREA REDES E ANALISTA – ÁREA SISTEMAS

3.1. CONHECIMENTOS GERAIS

RACIOCÍNIO LÓGICO:

1. Proposições. 2. Tabelas.

3.2. CONHECIMENTOS ESPECÍFICOS

ANALISTA - ÁREA REDES:

1. Protocolos. 2. Cabos.

ANALISTA – ÁREA SISTEMAS:

1. Código. 2. Testes.`

describe('cargos separados por nível', () => {
  const lido = ler(POR_NIVEL)
  const cargos = listarCargos(lido.conteudo.materias)

  it('oferece cada cargo, mesmo com a exceção no título do nível', () => {
    expect(cargos.map(rotuloDoCargo)).toEqual([
      'CARGOS DE NÍVEL MÉDIO · AGENTE LEGISLATIVO',
      'CARGOS DE NÍVEL MÉDIO · TRADUTOR DE LIBRAS',
      'CARGOS DE NÍVEL SUPERIOR · ANALISTA',
      'CARGOS DE NÍVEL SUPERIOR · ANALISTA – ÁREA DIREITO',
      'ANALISTA - ÁREA REDES',
      'ANALISTA – ÁREA SISTEMAS',
    ])
    expect(lido.conteudo.soltas).toEqual([])
  })

  it('traz só as gerais do nível e as específicas do cargo, sem repetir nomes', () => {
    const itens = (indice: number) =>
      materiasDoCargo(lido.conteudo.materias, cargos[indice] ?? null).map(
        (m) => `${m.nome}: ${m.itens.map((i) => i.titulo).join(', ')}`,
      )
    expect(itens(0)).toEqual([
      'LÍNGUA PORTUGUESA: Textos, Crase',
      'RACIOCÍNIO LÓGICO: Conjuntos, Lógica',
      'CONHECIMENTOS ESPECÍFICOS: Protocolo, Arquivo',
    ])
    expect(itens(3)).toEqual([
      'LÍNGUA PORTUGUESA: Coesão, Estilo',
      'CONHECIMENTOS ESPECÍFICOS: Contratos, Licitações',
    ])
    expect(itens(4)).toEqual([
      'RACIOCÍNIO LÓGICO: Proposições, Tabelas',
      'CONHECIMENTOS ESPECÍFICOS: Protocolos, Cabos',
    ])
  })

  it('lê o quadro com o cabeçalho partido e a célula mesclada', () => {
    const { materias, sigla } = conferirCargo(lido, cargos[0] ?? null)
    expect(materias.map((m) => [m.questoes, m.peso])).toEqual([
      [10, 10],
      [5, 5],
      [20, 40],
    ])
    expect(sigla).toBe('CMEX')
  })
})

describe('resposta da IA', () => {
  it('o pedido leva o cargo', () => {
    expect(montarPedidoIa(' Auditor ')).toContain('Cargo: Auditor')
    expect(montarPedidoIa('')).toContain('pergunte-me o cargo')
  })

  it('aceita o bloco de código e corrige o que não serve', () => {
    const resposta = {
      sigla: 'Órg-1',
      dataProva: '2027-02-31',
      descontoPorErro: 7,
      materias: [
        {
          nome: 'LÍNGUA PORTUGUESA',
          bloco: ' ',
          questoes: 10,
          pesoQuestao: 2,
          topicos: ['1 Crase', ''],
        },
        { nome: 'Ética', questoes: 2.5, pesoQuestao: -1, topicos: ['Conceito'] },
      ],
    }
    const lida = lerRespostaIa(`Aqui está:\n\`\`\`json\n${JSON.stringify(resposta)}\n\`\`\``)
    if (!lida.ok) throw new Error(lida.erro)
    expect(lida.valor).toMatchObject({ sigla: 'RG1', dataProva: null, descontoPorErro: null })
    expect(lida.valor.materias).toMatchObject([
      {
        nome: 'Língua Portuguesa',
        bloco: null,
        peso: 20,
        topicos: [{ codigo: '1', titulo: 'Crase' }],
      },
      { nome: 'Ética', questoes: null, pesoQuestao: 1, peso: null },
    ])
  })

  it.each(['', 'não consegui', '{"materias": []}', '{"materias": [{"nome": 1}]}', '{x}'])(
    'recusa %j',
    (texto) => {
      expect(lerRespostaIa(texto).ok).toBe(false)
    },
  )

  it('recusa uma resposta grande demais', () => {
    expect(lerRespostaIa(`{${' '.repeat(2_000_001)}}`).ok).toBe(false)
  })
})
