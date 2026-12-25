// Tópicos, teoria e revisões (RN64–RN69). Tópicos são arquivados e marcações
// recebem exclusão lógica: nada daqui apaga linhas do banco.
import { db } from './banco'
import { hojeNoFuso } from './configuracoesRepositorio'
import { ErroNegocio, validarOuFalhar } from './erros'
import type { Marcacao, Materia, Topico } from './tipos'
import { calcularTroca, type Direcao, proximaOrdem } from '@/domain/cadastro'
import { dataValida } from '@/domain/tempo'
import {
  calcularSituacao,
  chaveTitulo,
  type DadosTopico,
  esquemaTopico,
  interpretarLista,
  type ListaColada,
} from '@/domain/topicos'

export async function listarTopicos(): Promise<Topico[]> {
  return db.topicos.toArray()
}

/** Inclui as desfeitas: quem calcula a situação as ignora. */
export async function listarMarcacoes(): Promise<Marcacao[]> {
  return db.marcacoes.toArray()
}

async function obterTopico(id: string): Promise<Topico> {
  const topico = await db.topicos.get(id)
  if (!topico) throw new ErroNegocio('Tópico não encontrado.')
  return topico
}

/** Matéria que pode receber tópicos: ativa (as de objetivo arquivado também estão arquivadas). */
async function obterMateriaAtiva(id: string): Promise<Materia> {
  const materia = await db.materias.get(id)
  if (!materia) throw new ErroNegocio('Matéria não encontrada.')
  if (!materia.ativo) throw new ErroNegocio(`A matéria ${materia.codigo} está arquivada.`)
  return materia
}

async function garantirTituloLivre(materiaId: string, titulo: string, ignorarId?: string) {
  const chave = chaveTitulo(titulo)
  const irmaos = await db.topicos.where('materiaId').equals(materiaId).toArray()
  const repetido = irmaos.find((t) => t.id !== ignorarId && chaveTitulo(t.titulo) === chave)
  if (repetido) {
    throw new ErroNegocio(
      `Esta matéria já tem o tópico "${repetido.titulo}"${repetido.ativo ? '' : ' (arquivado)'}.`,
    )
  }
  return irmaos
}

function montarTopico(
  materiaId: string,
  dados: Pick<Topico, 'titulo' | 'codigo' | 'prioridade' | 'ordem'>,
): Topico {
  const agora = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    materiaId,
    ...dados,
    ativo: true,
    idsEquivalentes: [],
    criadoEm: agora,
    atualizadoEm: agora,
  }
}

export async function criarTopico(materiaId: string, dados: DadosTopico): Promise<Topico> {
  const validos = validarOuFalhar(esquemaTopico, dados)
  return db.transaction('rw', [db.materias, db.topicos], async () => {
    await obterMateriaAtiva(materiaId)
    const irmaos = await garantirTituloLivre(materiaId, validos.titulo)
    const topico = montarTopico(materiaId, { ...validos, ordem: proximaOrdem(irmaos) })
    await db.topicos.add(topico)
    return topico
  })
}

/** Cria um tópico por linha colada, no fim da lista. Devolve o que entrou e o que não (RN64). */
export async function criarTopicosDaLista(materiaId: string, texto: string): Promise<ListaColada> {
  return db.transaction('rw', [db.materias, db.topicos], async () => {
    await obterMateriaAtiva(materiaId)
    const irmaos = await db.topicos.where('materiaId').equals(materiaId).toArray()
    const lista = interpretarLista(
      texto,
      irmaos.map((t) => t.titulo),
    )
    const ordem = proximaOrdem(irmaos)
    await db.topicos.bulkAdd(
      lista.novos.map((titulo, i) =>
        montarTopico(materiaId, { titulo, codigo: null, prioridade: null, ordem: ordem + i }),
      ),
    )
    return lista
  })
}

export async function editarTopico(id: string, dados: DadosTopico): Promise<void> {
  const validos = validarOuFalhar(esquemaTopico, dados)
  await db.transaction('rw', db.topicos, async () => {
    const topico = await obterTopico(id)
    await garantirTituloLivre(topico.materiaId, validos.titulo, id)
    await db.topicos.update(id, { ...validos, atualizadoEm: new Date().toISOString() })
  })
}

/** Troca com o vizinho da lista visível. */
export async function moverTopico(
  id: string,
  direcao: Direcao,
  incluirArquivados: boolean,
): Promise<void> {
  await db.transaction('rw', db.topicos, async () => {
    const { materiaId } = await obterTopico(id)
    const irmaos = await db.topicos.where('materiaId').equals(materiaId).toArray()
    const visiveis = irmaos.filter((t) => incluirArquivados || t.ativo || t.id === id)
    const troca = calcularTroca(visiveis, id, direcao)
    const atualizadoEm = new Date().toISOString()
    for (const { id: idItem, ordem } of troca ?? []) {
      await db.topicos.update(idItem, { ordem, atualizadoEm })
    }
  })
}

/** Arquiva ou desarquiva. As marcações continuam guardadas (RN64). */
export async function definirTopicoAtivo(id: string, ativo: boolean): Promise<void> {
  await db.transaction('rw', db.topicos, async () => {
    await obterTopico(id)
    await db.topicos.update(id, { ativo, atualizadoEm: new Date().toISOString() })
  })
}

const TABELAS_MARCACAO = [db.topicos, db.marcacoes, db.configuracoes]

async function validarData(data: string, agora: Date): Promise<void> {
  if (!dataValida(data)) throw new ErroNegocio('Informe uma data válida.')
  if (data > (await hojeNoFuso(agora))) throw new ErroNegocio('A data não pode ser futura.')
}

function montarMarcacao(topicoId: string, tipo: Marcacao['tipo'], data: string, agora: Date) {
  const instante = agora.toISOString()
  return {
    id: crypto.randomUUID(),
    topicoId,
    tipo,
    data,
    excluidoEm: null,
    criadoEm: instante,
    atualizadoEm: instante,
  } satisfies Marcacao
}

async function excluirMarcacoes(topicoId: string, agora: Date, quais: (m: Marcacao) => boolean) {
  const instante = agora.toISOString()
  await db.marcacoes
    .where('topicoId')
    .equals(topicoId)
    .filter((m) => m.excluidoEm === null && quais(m))
    .modify({ excluidoEm: instante, atualizadoEm: instante })
}

/** Marca a teoria como vista, ou corrige a data (RN66). */
export async function marcarTeoria(
  topicoId: string,
  data: string,
  agora: Date = new Date(),
): Promise<void> {
  await db.transaction('rw', TABELAS_MARCACAO, async () => {
    await obterTopico(topicoId)
    await validarData(data, agora)
    await excluirMarcacoes(topicoId, agora, (m) => m.tipo === 'teoria')
    await db.marcacoes.add(montarMarcacao(topicoId, 'teoria', data, agora))
  })
}

/** Desfaz a teoria e as revisões dela: o tópico volta a "não visto" (RN66). */
export async function desfazerTeoria(topicoId: string, agora: Date = new Date()): Promise<void> {
  await db.transaction('rw', db.marcacoes, () => excluirMarcacoes(topicoId, agora, () => true))
}

/** Registra uma revisão: depois do dia da teoria e no máximo uma por dia (RN69). */
export async function marcarRevisao(
  topicoId: string,
  data: string,
  agora: Date = new Date(),
): Promise<void> {
  await db.transaction('rw', TABELAS_MARCACAO, async () => {
    await obterTopico(topicoId)
    await validarData(data, agora)
    const marcacoes = await db.marcacoes.where('topicoId').equals(topicoId).toArray()
    const { teoriaEm, revisoes } = calcularSituacao(marcacoes, [])
    if (teoriaEm === null) throw new ErroNegocio('Marque a teoria antes da revisão.')
    if (data <= teoriaEm) throw new ErroNegocio('A revisão deve ser depois do dia da teoria.')
    if (revisoes.includes(data)) {
      throw new ErroNegocio('Este tópico já tem uma revisão nesse dia.')
    }
    await db.marcacoes.add(montarMarcacao(topicoId, 'revisao', data, agora))
  })
}

/** Desfaz a revisão mais recente. */
export async function desfazerRevisao(topicoId: string, agora: Date = new Date()): Promise<void> {
  await db.transaction('rw', db.marcacoes, async () => {
    const marcacoes = await db.marcacoes.where('topicoId').equals(topicoId).toArray()
    const ultima = calcularSituacao(marcacoes, []).revisoes.at(-1)
    if (ultima === undefined) return
    await excluirMarcacoes(topicoId, agora, (m) => m.tipo === 'revisao' && m.data === ultima)
  })
}
