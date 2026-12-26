// Formatos de edital encontrados na medição com editais de verdade. Os textos
// são fictícios e curtos: nenhum edital fica no repositório.
import { describe, expect, it } from 'vitest'
import { conferirCargo, lerEditalEmTexto } from './conferencia'
import { listarCargos, rotuloDoCargo } from './leitura'
import { linhasDeTexto } from './linhas'
import { citaNome, comecaCom, contemNome, semelhancaNomes } from './nomes'
import { lerProva } from './prova'

const ler = (texto: string) => lerEditalEmTexto(linhasDeTexto(texto))

function cargosDe(texto: string): string[] {
  return listarCargos(ler(texto).conteudo.materias).map(rotuloDoCargo)
}

function conferir(texto: string, cargo?: string) {
  const lido = ler(texto)
  const cargos = listarCargos(lido.conteudo.materias)
  const escolhido = cargo ? cargos.find((c) => rotuloDoCargo(c).includes(cargo)) : cargos[0]
  return conferirCargo(lido, escolhido ?? null)
}

const resumo = (texto: string, cargo?: string) =>
  conferir(texto, cargo).materias.map((m) => [m.nome, m.questoes, m.peso])
const nomes = (texto: string, cargo?: string) => conferir(texto, cargo).materias.map((m) => m.nome)

describe('títulos e cargos', () => {
  it('título sozinho na linha e texto corrido, com a parte comum de cada grupo (FCC)', () => {
    const texto = `CONTEÚDO PROGRAMÁTICO
PARA TODAS AS ESPECIALIDADES DOS CARGOS DE ANALISTA PREVIDENCIÁRIO
CONHECIMENTOS GERAIS
Língua Portuguesa
Interpretação de texto. Ortografia. Crase.
Noções de Informática
Redes de computadores. Segurança.
CONHECIMENTOS ESPECÍFICOS
B02 – ANALISTA PREVIDENCIÁRIO – ESPECIALIDADE ADMINISTRAÇÃO
Administração: Planejamento. Direção. Controle.
C03 – ANALISTA PREVIDENCIÁRIO – ESPECIALIDADE ARQUIVOLOGIA
Arquivologia Geral: Gestão de documentos. Protocolo.
PARA TODAS AS ESPECIALIDADES DOS CARGOS DE TÉCNICO PREVIDENCIÁRIO
CONHECIMENTOS GERAIS
Matemática
Frações. Porcentagem.
CONHECIMENTOS ESPECÍFICOS
L12 – TÉCNICO PREVIDENCIÁRIO – ESPECIALIDADE ADMINISTRATIVA
Noções de Administração: Organização. Atendimento.`
    expect(cargosDe(texto)).toHaveLength(3)
    expect(nomes(texto, 'B02')).toEqual([
      'Língua Portuguesa',
      'Noções de Informática',
      'Administração',
    ])
    expect(nomes(texto, 'L12')).toEqual(['Matemática', 'Noções de Administração'])
  })

  it('a parte comum de uma área não passa para a outra, e a área sem especialidade é uma opção', () => {
    const texto = `CONTEÚDO PROGRAMÁTICO
CONHECIMENTOS BÁSICOS
PARA TODOS OS CARGOS
Língua Portuguesa: Interpretação. Crase.
CONHECIMENTOS ESPECÍFICOS
ANALISTA JUDICIÁRIO – ÁREA JUDICIÁRIA e
ANALISTA JUDICIÁRIO – ÁREA JUDICIÁRIA – ESPECIALIDADE OFICIAL DE JUSTIÇA
Direito Civil: Pessoas. Bens.
PARA TODOS OS CARGOS DE TÉCNICO JUDICIÁRIO – ÁREA ADMINISTRATIVA E
TÉCNICO JUDICIÁRIO – ÁREA APOIO ESPECIALIZADO
Noções de Direito Administrativo: Atos. Poderes.
TÉCNICO JUDICIÁRIO – ÁREA ADMINISTRATIVA – ESPECIALIDADE SEGURANÇA
Noções de Direitos Humanos: Tratados. Garantias.`
    expect(nomes(texto, 'OFICIAL DE JUSTIÇA')).toEqual(['Língua Portuguesa', 'Direito Civil'])
    expect(nomes(texto, 'SEGURANÇA')).toEqual([
      'Língua Portuguesa',
      'Noções de Direito Administrativo',
      'Noções de Direitos Humanos',
    ])
    expect(cargosDe(texto)).toContain('TÉCNICO JUDICIÁRIO – ÁREA ADMINISTRATIVA')
  })

  it('"para os cargos de A e B" e "sem e com especialidade" valem só para os citados', () => {
    const texto = `CONTEÚDO PROGRAMÁTICO
ANALISTA JUDICIÁRIO – SEM E COM ESPECIALIDADE
CONHECIMENTOS GERAIS
LEGISLAÇÃO ESPECIAL
Estatuto da pessoa com deficiência. Acessibilidade.
CONHECIMENTOS ESPECÍFICOS
CARGO: ANALISTA JUDICIÁRIO – SEM ESPECIALIDADE

DIREITO CIVIL
Pessoas. Bens.
CARGO: TÉCNICO DE ATIVIDADE

DIREITO PENAL
Crimes. Penas.`
    expect(nomes(texto, 'ANALISTA')).toEqual(['Legislação Especial', 'Direito Civil'])
    expect(nomes(texto, 'TÉCNICO')).toEqual(['Direito Penal'])
  })

  it('blocos com nome, matérias numeradas e as questões abaixo do título (TJSP)', () => {
    const texto = `CONTEÚDO PROGRAMÁTICO
BLOCO I: Língua Portuguesa
(24) questões:
1. Interpretação de textos.
2. Crase.
BLOCO II: Conhecimentos em Direito
(40) questões:
1. DIREITO PENAL: Código Penal, artigos 293 a 305.
2. DIREITO CONSTITUCIONAL: Constituição Federal, Título II.`
    expect(resumo(texto)).toEqual([
      ['Língua Portuguesa', 24, 24],
      ['Direito Penal', null, 20],
      ['Direito Constitucional', null, 20],
    ])
  })

  it('programas em dois anexos, com etiquetas de cargo e de programa (FUNDATEC)', () => {
    const texto = `ANEXO VIII – PROGRAMAS – PROVA BASE
NÍVEL SUPERIOR COMPLETO
LÍNGUA PORTUGUESA
CARGOS: TODOS
PROGRAMA: Interpretação de textos. Crase.
INFORMÁTICA
CARGOS: TODOS, EXCETO ENGENHEIRO E
ANALISTA DE TI
PROGRAMA:
Planilhas. Redes.
ANEXO IX – PROGRAMAS – CONHECIMENTOS ESPECÍFICOS
CARGO 01: ARQUIVISTA
PROGRAMAS: Gestão de documentos. Protocolo.
CARGO 02: BIÓLOGO
PROGRAMA: Genética. Ecologia.
ANEXO X – CRONOGRAMA
Inscrições de janeiro a março.`
    expect(cargosDe(texto)).toEqual(['CARGO 01: ARQUIVISTA', 'CARGO 02: BIÓLOGO'])
    expect(nomes(texto, 'ARQUIVISTA')).toEqual([
      'Língua Portuguesa',
      'Informática',
      'Conhecimentos Específicos',
    ])
  })

  it('cargos com código e o conteúdo programático geral antes', () => {
    const texto = `CONTEÚDO PROGRAMÁTICO GERAL A TODAS AS ÁREAS
Língua Portuguesa
1. Interpretação de textos.
CONTEÚDO PROGRAMÁTICO ESPECÍFICO A CADA CARGO
201 - Assistente de Alunos (Classe C)
1. Estatuto da criança.
2. Primeiros socorros.
202 - Assistente em Administração (Classe D)
1. Arquivo.
2. Redação oficial.`
    const completo = `CONTEÚDO PROGRAMÁTICO\n${texto}`
    expect(cargosDe(completo)).toEqual([
      '201 - Assistente de Alunos (Classe C)',
      '202 - Assistente em Administração (Classe D)',
    ])
    expect(nomes(completo, '202')).toEqual(['Língua Portuguesa', 'Conhecimentos específicos'])
  })

  it('o bloco diz o cargo, sem linha própria para ele', () => {
    const texto = `CONTEÚDO PROGRAMÁTICO
CONHECIMENTOS BÁSICOS
LÍNGUA PORTUGUESA: 1 Textos. 2 Crase.
CONHECIMENTOS ESPECÍFICOS - TÉCNICO BANCÁRIO NOVO
ATENDIMENTO BANCÁRIO: 1 Vendas. 2 Marketing.
CONHECIMENTOS ESPECÍFICOS - TÉCNICO BANCÁRIO NOVO - TI
REDES DE COMPUTADORES: 1 Protocolos. 2 Segurança.`
    expect(cargosDe(texto)).toHaveLength(2)
    expect(nomes(texto, '- TI')).toEqual(['Língua Portuguesa', 'Redes de Computadores'])
  })
})

describe('questões e pesos', () => {
  const materias = (...lista: string[]) =>
    `CONTEÚDO PROGRAMÁTICO\n${lista.map((nome) => `${nome}: 1 Um. 2 Dois.`).join('\n')}`

  it('questões em frase, com e sem o valor de cada uma', () => {
    const conteudo = materias('LÍNGUA PORTUGUESA', 'NOÇÕES DE DIREITO', 'MATEMÁTICA BÁSICA')
    const frase = `Língua Portuguesa com 15 (quinze) questões; Noções de Direito com 10 (dez) questões e Matemática Básica com 5 questões.\n`
    expect(resumo(frase + conteudo).map(([, q]) => q)).toEqual([15, 10, 5])
    const itens = `a) Língua Portuguesa: 10 (dez) questões com valor de 1,5 ponto cada;
b) Noções de Direito: 5 (cinco) questões com valor de 1,0 ponto cada;
c) Matemática Básica: 5 (cinco) questões com valor de 1,5 ponto cada.\n`
    expect(resumo(itens + conteudo).map(([, , peso]) => peso)).toEqual([15, 5, 7.5])
  })

  it('o número do bloco é das matérias todas dele, e o do grupo é das que ele cita', () => {
    const blocos = `DISCIPLINAS\tQUESTÕES
Bloco I:
Direito Civil
Direito Empresarial\t40
Direito do Consumidor
TOTAL\t40\n`
    const conteudo = `CONTEÚDO PROGRAMÁTICO
BLOCO I
DIREITO CIVIL: 1 Um. 2 Dois.
DIREITO EMPRESARIAL: 1 Um. 2 Dois.`
    expect(resumo(blocos + conteudo)).toEqual([
      ['Direito Civil', null, 20],
      ['Direito Empresarial', null, 20],
    ])
    const grupo = `DISCIPLINAS\tQUESTÕES
Direito Penal e Direito Processual Penal\t7
Legislação\t10
TOTAL\t17\n`
    expect(
      resumo(grupo + materias('DIREITO PENAL', 'DIREITO PROCESSUAL PENAL', 'LEGISLAÇÃO GERAL')),
    ).toEqual([
      ['Direito Penal', null, 3.5],
      ['Direito Processual Penal', null, 3.5],
      ['Legislação Geral', 10, 10],
    ])
  })

  it('escolhe o quadro do cargo, mesmo com as mesmas matérias em outro', () => {
    const texto = `8.1. Professor I:
DISCIPLINA\tQUESTÕES
Português\t7
Didática Geral\t8
TOTAL\t15
8.2. Professor II:
DISCIPLINA\tQUESTÕES
Português\t15
Didática Geral\t12
TOTAL\t27
CONTEÚDO PROGRAMÁTICO
PORTUGUÊS: 1 Um. 2 Dois.
DIDÁTICA GERAL: 1 Um. 2 Dois.
CARGO: PROFESSOR I
ALFABETIZAÇÃO: 1 Um. 2 Dois.
CARGO: PROFESSOR II
LITERATURA: 1 Um. 2 Dois.`
    const questoes = (indice: number) => {
      const lido = ler(texto)
      const cargo = listarCargos(lido.conteudo.materias)[indice] ?? null
      return conferirCargo(lido, cargo).materias.map((m) => m.questoes)
    }
    expect(questoes(0)).toEqual([7, 8, null])
    expect(questoes(1)).toEqual([15, 12, null])
  })

  it('usa o quadro do nível do cargo', () => {
    const texto = `Disciplinas para os cargos de nível médio:
DISCIPLINAS\tQUESTÕES
Português\t20
Informática\t5
Disciplinas para os cargos de nível superior:
DISCIPLINAS\tQUESTÕES
Português\t15
Informática\t8
Auditoria\t3
CONTEÚDO PROGRAMÁTICO
CARGOS DE NÍVEL MÉDIO
PORTUGUÊS: 1 Um. 2 Dois.
INFORMÁTICA: 1 Um. 2 Dois.
CARGOS DE NÍVEL SUPERIOR
PORTUGUÊS: 1 Um. 2 Dois.
INFORMÁTICA: 1 Um. 2 Dois.`
    expect(resumo(texto, 'MÉDIO').map(([, q]) => q)).toEqual([20, 5])
    expect(resumo(texto, 'SUPERIOR').map(([, q]) => q)).toEqual([15, 8])
  })

  it('entre as questões e os pontos pode vir o mínimo de acertos', () => {
    const { quadros } = lerProva(
      linhasDeTexto('Matéria\tQuestões\tMínimo\tMáximo\nPortuguês\t30\t18\t30,00'),
    )
    expect(quadros[0]?.linhas[0]).toMatchObject({ questoes: 30, peso: 1 })
  })

  it('total e peso das partes na mesma linha; o de cada cargo diferente não vale', () => {
    const { blocos } = lerProva(
      linhasDeTexto('Conhecimentos Básicos\t30\t1\nConhecimentos Específicos 40\t3\t4h30'),
    )
    expect(blocos).toMatchObject({
      geral: { questoes: 30, peso: 1 },
      especifico: { questoes: 40, peso: 3 },
    })
  })

  it('datas com marcador, com pontos e "prevista"', () => {
    const data = (texto: string) => lerProva(linhasDeTexto(texto)).dataProva
    expect(data('· Aplicação da prova\t31.01.2027')).toBe('2027-01-31')
    expect(data('A prova objetiva tem data prevista para o dia 26/04/2026.')).toBe('2026-04-26')
  })
})

describe('avisos do que não fecha', () => {
  const PROVA = 'A Prova Objetiva será composta por 60 (sessenta) questões de múltipla escolha.\n'
  const QUADRO = `DISCIPLINAS\tQUESTÕES
Português\t10
Direito Penal\t20
Auditoria\t30\n`
  const CONTEUDO = `CONTEÚDO PROGRAMÁTICO
PORTUGUÊS: 1 Um. 2 Dois.
DIREITO PENAL: 1 Um. 2 Dois.`
  const avisos = (texto: string) => conferir(texto).avisos.join('\n')

  it('faltam ou sobram questões em relação ao total da prova', () => {
    expect(avisos(PROVA + QUADRO + CONTEUDO)).toContain('Achei 30 das 60 questões da prova')
    const menor = PROVA.replace('60 (sessenta)', '20 (vinte)')
    expect(avisos(menor + QUADRO + CONTEUDO)).toContain('somam 30, mais que as 20 da prova')
    const completo = `${CONTEUDO}\nAUDITORIA: 1 Um. 2 Dois.`
    expect(avisos(PROVA + QUADRO + completo)).toBe('')
  })

  it('separa "o edital não informa" de "não consegui ligar"', () => {
    expect(avisos(CONTEUDO)).toContain('Não achei o número de questões no edital')
    expect(avisos(PROVA + CONTEUDO)).toContain('mas não consegui ligar às matérias')
    // Uma lista de vagas não é um quadro de questões.
    const vagas = 'Rio Branco\t12\nSena Madureira\t11\nBrasileia\t9\n'
    expect(avisos(vagas + CONTEUDO)).toContain('Não achei o número de questões no edital')
  })

  it('cargo sem as matérias gerais ou sem as específicas', () => {
    const texto = `CONTEÚDO PROGRAMÁTICO
CARGO 1: ANALISTA
CONHECIMENTOS GERAIS
PORTUGUÊS: 1 Um. 2 Dois.
CARGO 2: TÉCNICO
CONHECIMENTOS ESPECÍFICOS
DIREITO PENAL: 1 Um. 2 Dois.`
    expect(conferir(texto, 'ANALISTA').avisos.join()).toContain('sem as matérias específicas')
    expect(conferir(texto, 'TÉCNICO').avisos.join()).toContain('sem as matérias gerais')
  })

  it('cargos numerados que o edital cita e que ficaram sem matérias', () => {
    const texto = `CARGO 1: ANALISTA
CARGO 2: TÉCNICO
CARGOS 3 A 4: AUXILIAR
CONTEÚDO PROGRAMÁTICO
CARGO 1: ANALISTA
DIREITO PENAL: 1 Um. 2 Dois.`
    expect(ler(texto).cargosSemMaterias).toEqual([2, 3, 4])
    expect(ler(CONTEUDO).cargosSemMaterias).toEqual([])
  })

  it('matéria com itens demais pode ser mais de uma', () => {
    const itens = Array.from({ length: 121 }, () => 'Um assunto.').join(' ')
    const { materias } = conferir(`CONTEÚDO PROGRAMÁTICO\nDIREITO PENAL\n${itens}`)
    expect(materias[0]?.avisos.join()).toContain('São 121 itens')
  })
})

describe('comparação de nomes', () => {
  it('plural, nome contido, citado e começo', () => {
    expect(semelhancaNomes('Banco de Dados', 'Bancos de Dados')).toBe(1)
    expect(contemNome('Direito Penal e Processual Penal', 'Direito Penal')).toBe(true)
    expect(contemNome('Direito Penal', '')).toBe(false)
    expect(citaNome('Quadro do Professor II', 'Professor I')).toBe(false)
    expect(citaNome('Quadro do Professor I', 'Professor I')).toBe(true)
    expect(comecaCom('Legislação do Serviço Público', 'Legislação')).toBe(true)
  })
})
