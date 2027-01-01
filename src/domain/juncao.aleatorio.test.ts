// Junção com históricos aleatórios (semente fixa): dois aparelhos criam,
// renomeiam, arquivam, reordenam, lançam e excluem, e trocam dados várias vezes.
import { expect, it } from 'vitest'
import { type DadosBackup, validarDados } from './backup'
import { chaveComparacao, gerarCodigo } from './codigo'
import { juntarDados } from './juncao'
import { CAMPOS_NOVOS_OBJETIVO } from './migracao'

let semente = 1
function sortear(limite: number): number {
  semente = (semente * 48271) % 2147483647
  return Math.floor((semente / 2147483647) * limite)
}

let contador = 0
/** Id novo, com prefixo aleatório (a ordem dos ids não segue a de criação). */
function novoId(): string {
  const prefixo = String(sortear(1e8)).padStart(8, '0')
  return `${prefixo}-0000-4000-8000-${String(contador++).padStart(12, '0')}`
}

let relogio = Date.parse('2026-01-01T00:00:00Z')
/** O relógio às vezes não anda: também exercita os empates. */
const agora = () => new Date((relogio += sortear(3) * 1000)).toISOString()

const idsDeArquivo = Array.from({ length: 6 }, novoId)

function vazio(): DadosBackup {
  return {
    objetivos: [],
    materias: [],
    planejamento: [],
    registros: [],
    topicos: [],
    marcacoes: [],
    questoes: [],
    configuracoes: {
      id: 'app',
      metaMensalHoras: null,
      fusoHorario: 'America/Sao_Paulo',
      somAtivo: true,
      somId: 'sino',
      volume: 0.7,
      notificacoesAtivas: false,
      ultimoBackupEm: null,
      ritmoEstudo: 'equilibrado',
      intervalosRevisaoDias: [1, 7, 30],
      metaDoMes: null,
      minutosPorDia: null,
      ajustesDia: [],
      blocoMinimoMin: 30,
      schemaVersion: 4,
    },
  }
}

const escolher = <T>(lista: readonly T[]): T | undefined => lista[sortear(lista.length)]
const proxima = (linhas: readonly { ordem: number }[]) =>
  Math.max(0, ...linhas.map((linha) => linha.ordem)) + 1

/** Uma ação qualquer do usuário, com as mesmas restrições do app. */
function agir(dados: DadosBackup): void {
  const instante = agora()
  const datas = { criadoEm: instante, atualizadoEm: instante }
  const objetivo = escolher(dados.objetivos)
  const materia = escolher(dados.materias)
  const registro = escolher(dados.registros)
  const nome = escolher(['Direito', 'direito', 'Lógica', 'Português', 'Inglês']) ?? 'Direito'
  const livre = (codigo: string, id?: string) =>
    !dados.materias.some(
      (m) => m.id !== id && chaveComparacao(m.codigo) === chaveComparacao(codigo),
    )

  switch (sortear(20)) {
    case 0: {
      const sigla = escolher(['PF', 'TRT', 'CF']) ?? 'PF'
      if (dados.objetivos.some((o) => o.sigla === sigla)) break
      const ordem = proxima(dados.objetivos)
      dados.objetivos.push({
        id: novoId(),
        nome: 'Concurso',
        sigla,
        ordem,
        ativo: true,
        ...CAMPOS_NOVOS_OBJETIVO,
        idsEquivalentes: [],
        ...datas,
      })
      break
    }
    case 1:
    case 2: {
      if (!objetivo?.ativo) break
      const codigo = gerarCodigo(nome, objetivo.sigla)
      if (!livre(codigo)) break
      dados.materias.push({
        id: novoId(),
        objetivoId: objetivo.id,
        nome,
        codigo,
        descricao: null,
        bloco: null,
        questoesEdital: null,
        pesoEdital: null,
        idsEquivalentes: [],
        cor: '#4f46e5',
        ordem: proxima(dados.materias.filter((m) => m.objetivoId === objetivo.id)),
        ativo: true,
        ...datas,
      })
      break
    }
    case 3: {
      const sigla = dados.objetivos.find((o) => o.id === materia?.objetivoId)?.sigla
      if (!materia || !sigla) break
      const codigo = gerarCodigo(nome, sigla)
      if (livre(codigo, materia.id)) {
        Object.assign(materia, { nome, codigo, atualizadoEm: instante })
      }
      break
    }
    case 4: {
      if (!objetivo || sortear(3) > 0) break
      const mudanca = { ativo: !objetivo.ativo, atualizadoEm: instante }
      Object.assign(objetivo, mudanca)
      for (const m of dados.materias) {
        if (m.objetivoId === objetivo.id && m.ativo !== mudanca.ativo) Object.assign(m, mudanca)
      }
      break
    }
    case 5:
      if (materia && dados.objetivos.find((o) => o.id === materia.objetivoId)?.ativo) {
        Object.assign(materia, { ativo: !materia.ativo, atualizadoEm: instante })
      }
      break
    case 6: {
      const vizinha = dados.materias.find(
        (m) => m.objetivoId === materia?.objetivoId && m.id !== materia.id,
      )
      if (!materia || !vizinha) break
      const { ordem } = materia
      Object.assign(materia, { ordem: vizinha.ordem, atualizadoEm: instante })
      Object.assign(vizinha, { ordem, atualizadoEm: instante })
      break
    }
    case 7:
      if (registro?.excluidoEm === null) {
        Object.assign(registro, { excluidoEm: instante, atualizadoEm: instante })
      }
      break
    case 8:
      if (materia?.ativo && !dados.planejamento.some((p) => p.materiaId === materia.id)) {
        dados.planejamento.push({ materiaId: materia.id, peso: 1, adicionadoEm: instante })
      }
      break
    case 12:
    case 13: {
      if (!materia) break
      const titulo = escolher(['Crase', 'crase.', 'Atos', 'Poderes', 'Prazos']) ?? 'Crase'
      const doGrupo = dados.topicos.filter((t) => t.materiaId === materia.id)
      dados.topicos.push({
        id: novoId(),
        materiaId: materia.id,
        titulo,
        codigo: null,
        prioridade: null,
        ordem: proxima(doGrupo),
        ativo: true,
        idsEquivalentes: [],
        ...datas,
      })
      break
    }
    case 14: {
      const topico = escolher(dados.topicos)
      if (!topico) break
      // Renomeia, arquiva, muda de matéria ou liga a um id de outro arquivo.
      const acao = sortear(4)
      if (acao === 0) topico.titulo = escolher(['Crase', 'Atos', 'Regência']) ?? 'Crase'
      else if (acao === 1) topico.ativo = !topico.ativo
      else if (acao === 2 && materia) {
        topico.materiaId = materia.id
        for (const q of dados.questoes) if (q.topicoId === topico.id) q.materiaId = materia.id
      } else {
        const id = escolher(idsDeArquivo) ?? ''
        const usado = dados.topicos.some((t) => t.id === id || t.idsEquivalentes.includes(id))
        if (!usado) topico.idsEquivalentes = [...topico.idsEquivalentes, id].sort()
      }
      topico.atualizadoEm = instante
      break
    }
    case 15: {
      // O mesmo arquivo importado: ids fixos, iguais nos dois aparelhos.
      const id = escolher(idsDeArquivo) ?? ''
      const usado = dados.topicos.some((t) => t.id === id || t.idsEquivalentes.includes(id))
      if (!materia || usado) break
      dados.topicos.push({
        id,
        materiaId: materia.id,
        titulo: escolher(['Crase', 'Licitações']) ?? 'Crase',
        codigo: 'A-1',
        prioridade: 'alta',
        ordem: proxima(dados.topicos.filter((t) => t.materiaId === materia.id)),
        ativo: true,
        idsEquivalentes: [],
        ...datas,
      })
      break
    }
    case 16:
    case 17: {
      const topico = escolher(dados.topicos)
      if (!topico) break
      dados.marcacoes.push({
        id: novoId(),
        topicoId: topico.id,
        tipo: sortear(2) === 0 ? 'teoria' : 'revisao',
        data: '2026-01-02',
        excluidoEm: null,
        ...datas,
      })
      break
    }
    case 18: {
      const topico = escolher(dados.topicos.filter((t) => t.materiaId === materia?.id))
      if (!materia) break
      dados.questoes.push({
        id: novoId(),
        materiaId: materia.id,
        topicoId: topico?.id ?? null,
        data: '2026-01-02',
        certas: 1 + sortear(9),
        erradas: 0,
        emBranco: 0,
        excluidoEm: null,
        ...datas,
      })
      break
    }
    case 19: {
      const linha = escolher([...dados.marcacoes, ...dados.questoes])
      if (linha?.excluidoEm === null) {
        Object.assign(linha, { excluidoEm: instante, atualizadoEm: instante })
      }
      break
    }
    default:
      if (!materia) break
      dados.registros.push({
        id: novoId(),
        materiaId: materia.id,
        objetivoId: materia.objetivoId,
        data: '2026-01-01',
        inicio: null,
        fim: null,
        duracaoSeg: 60 + sortear(600),
        duracaoPlanejadaMin: null,
        origem: 'manual',
        tipoEncerramento: 'manual',
        excluidoEm: null,
        ...datas,
      })
  }
  const ativas = new Set(dados.materias.filter((m) => m.ativo).map((m) => m.id))
  dados.planejamento = dados.planejamento.filter((p) => ativas.has(p.materiaId))
}

/** Cadastros e registros, sem depender da ordem das linhas nem dos campos. */
function comum(dados: DadosBackup): string {
  const { objetivos, materias, registros, topicos, marcacoes, questoes } = dados
  return JSON.stringify(
    [objetivos, materias, registros, topicos, marcacoes, questoes].map((linhas) =>
      linhas.map((linha) => JSON.stringify(Object.entries(linha).sort())).sort(),
    ),
  )
}

it('nunca perde registro, o resultado é válido, repetir não muda nada e os dois ficam iguais', () => {
  const contexto = { idsSons: ['sino'], fusoValido: () => true }
  let juncoes = 0
  for (let historico = 0; historico < 150; historico++) {
    let a = vazio()
    let b = vazio()
    for (let troca = 0; troca < 6; troca++) {
      for (const dados of [a, b]) for (let vezes = sortear(20); vezes > 0; vezes--) agir(dados)

      const emA = juntarDados(a, b)
      if (!emA.ok) {
        // Conflito de nomes: tem de aparecer dos dois lados, e ninguém muda.
        expect(juntarDados(b, a).ok).toBe(false)
        continue
      }
      juncoes++
      const juntos = emA.valor.dados
      expect(validarDados(juntos, contexto).ok).toBe(true)
      for (const tabela of ['registros', 'marcacoes', 'questoes'] as const) {
        const ids = new Set(juntos[tabela].map((r) => r.id))
        expect([...a[tabela], ...b[tabela]].every((r) => ids.has(r.id))).toBe(true)
      }
      expect(juntarDados(juntos, b)).toMatchObject({ valor: { resumo: { nadaMuda: true } } })

      const emB = juntarDados(b, juntos)
      if (!emB.ok) throw new Error(emB.erro)
      expect(comum(emB.valor.dados)).toBe(comum(juntos))
      a = structuredClone(juntos)
      b = structuredClone(emB.valor.dados)
    }
  }
  expect(juncoes).toBeGreaterThan(700)
}, 30_000)
