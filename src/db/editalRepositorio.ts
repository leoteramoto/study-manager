// Importação de edital (RN89–RN96): lê o cadastro, calcula e grava o que muda
// numa única transação. As regras ficam em `domain/edital`.
import Dexie from 'dexie'
import { db } from './banco'
import { ErroNegocio } from './erros'
import { PESO_PADRAO } from '@/domain/calculos'
import { chaveComparacao, gerarCodigo } from '@/domain/codigo'
import {
  type Edital,
  type EscolhasEdital,
  type EstadoCadastro,
  planejarImportacao,
  type ResumoEdital,
  semMudancas,
} from '@/domain/edital'

export async function lerEstadoCadastro(): Promise<EstadoCadastro> {
  const [objetivos, materias, topicos, questoes] = await Promise.all([
    db.objetivos.toArray(),
    db.materias.toArray(),
    db.topicos.toArray(),
    db.questoes.toArray(),
  ])
  return { objetivos, materias, topicos, questoes }
}

/**
 * Importa o edital. O cadastro é relido e o cálculo é refeito dentro da
 * transação: qualquer problema desfaz tudo. Devolve o que mudou.
 */
export async function importarEdital(
  edital: Edital,
  escolhas: EscolhasEdital,
  /** As matérias novas já entram nas do mês (RN91). */
  noPlanejamento = false,
  /** As matérias que já estão nas do mês passam a usar o peso do edital (RN113). */
  pesosDoEdital = false,
  agora: Date = new Date(),
): Promise<ResumoEdital & { nadaMudou: boolean }> {
  const tabelas = [db.objetivos, db.materias, db.topicos, db.questoes, db.planejamento]
  try {
    return await db.transaction('rw', tabelas, async () => {
      const antes = await lerEstadoCadastro()
      const plano = planejarImportacao(edital, antes, escolhas, agora, () => crypto.randomUUID())
      if (!plano.ok) throw new ErroNegocio(plano.erro)
      const { objetivos, materias, topicos, questoes, resumo } = plano.valor
      await db.objetivos.bulkPut(objetivos)
      await db.materias.bulkPut(materias)
      await db.topicos.bulkPut(topicos)
      await db.questoes.bulkPut(questoes)
      if (noPlanejamento) {
        const existentes = new Set(antes.materias.map((m) => m.id))
        await db.planejamento.bulkAdd(
          materias
            .filter((m) => m.ativo && !existentes.has(m.id))
            .map((m) => ({
              materiaId: m.id,
              peso: m.pesoEdital ?? PESO_PADRAO,
              adicionadoEm: agora.toISOString(),
            })),
        )
      }
      let pesosMudados = 0
      if (pesosDoEdital) {
        const porCodigo = new Map(
          (await db.materias.toArray()).map((m) => [chaveComparacao(m.codigo), m.id]),
        )
        for (const { nome, peso } of edital.materias) {
          const id = porCodigo.get(chaveComparacao(gerarCodigo(nome, edital.objetivo.sigla)))
          // Só muda quem já está nas matérias do mês; o resto continua fora.
          const item = id === undefined ? undefined : await db.planejamento.get(id)
          if (!item || peso === null || item.peso === peso) continue
          await db.planejamento.put({ ...item, peso })
          pesosMudados++
        }
      }
      return { ...resumo, nadaMudou: semMudancas(plano.valor) && pesosMudados === 0 }
    })
  } catch (erro) {
    if (erro instanceof Dexie.BulkError) {
      throw new ErroNegocio('Não foi possível gravar o edital. Nada foi alterado.')
    }
    throw erro
  }
}
