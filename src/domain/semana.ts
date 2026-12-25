// Plano da semana e ritmo de estudo (RN71–RN77). Funções puras: a cota nunca é
// gravada, e por isso o plano se readapta sozinho a partir dos registros.
import type { LinhaPlanejamento, RegistroParaSoma } from './calculos'
import { somarDias } from './tempo'

export type Ritmo = 'umaPorVez' | 'equilibrado' | 'alternar'

/** Diferença abaixo da qual a cota conta como cumprida (ruído de ponto flutuante). */
const TOLERANCIA_SEG = 1e-6

export interface ParteSemana {
  /** Primeiro dia da parte da semana que está no mês de hoje. */
  inicio: string
  fim: string
  /** Último dia do mês. */
  fimMes: string
}

/** Parte da semana (segunda a domingo) que cai no mês de hoje (RN71). */
export function parteDaSemana(hoje: string): ParteSemana {
  const diaDaSemana = new Date(`${hoje}T00:00:00Z`).getUTCDay()
  const segunda = somarDias(hoje, -((diaDaSemana + 6) % 7))
  const domingo = somarDias(segunda, 6)
  const [ano = 0, mes = 1] = hoje.split('-').map(Number)
  const primeiro = `${hoje.slice(0, 7)}-01`
  const fimMes = new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10)
  return {
    inicio: segunda < primeiro ? primeiro : segunda,
    fim: domingo > fimMes ? fimMes : domingo,
    fimMes,
  }
}

export interface CotaMateria {
  linha: LinhaPlanejamento
  /** Posição na tabela do planejamento. */
  posicao: number
  cotaSeg: number
  /** O que faltava da meta do mês no início desta parte da semana. */
  inicialSeg: number
  /** Estudado nesta parte da semana. */
  feitoSeg: number
  /** Parte da meta do mês já cumprida antes desta semana, de 0 a 1. */
  adiantamento: number
  /** O que falta da meta do mês, agora. */
  restanteMesSeg: number
  pendente: boolean
}

export interface EntradaSemana {
  linhas: readonly LinhaPlanejamento[]
  registros: readonly RegistroParaSoma[]
  /** Data da prova por objetivo; ausente ou `null` = sem data. */
  provas: ReadonlyMap<string, string | null>
  ritmo: Ritmo
  hoje: string
  /** Minutos de estudo de cada dia (RN99); ausente = todos os dias valem igual. */
  pesoDoDia?: (data: string) => number
}

function somarPesos(inicio: string, fim: string, pesoDoDia: (data: string) => number): number {
  let soma = 0
  for (let dia = inicio; dia <= fim; dia = somarDias(dia, 1)) soma += pesoDoDia(dia)
  return soma
}

/** Segundos por matéria antes e a partir do início da parte, só no mês dela. */
function somarNoMes(registros: readonly RegistroParaSoma[], parte: ParteSemana) {
  const inicioMes = `${parte.inicio.slice(0, 7)}-01`
  const antes = new Map<string, number>()
  const naSemana = new Map<string, number>()
  for (const { excluidoEm, data, materiaId, duracaoSeg } of registros) {
    if (excluidoEm !== null || data < inicioMes || data > parte.fim) continue
    const soma = data < parte.inicio ? antes : naSemana
    soma.set(materiaId, (soma.get(materiaId) ?? 0) + duracaoSeg)
  }
  return { antes, naSemana }
}

/** Maior peso e, por fim, a ordem da tabela: o desempate de todas as ordens. */
function desempatar(a: CotaMateria, b: CotaMateria): number {
  return b.linha.peso - a.linha.peso || a.posicao - b.posicao
}

/** Fila de "Uma matéria por vez", no início da semana (RN74). */
function porFila(a: CotaMateria, b: CotaMateria): number {
  return b.adiantamento - a.adiantamento || desempatar(a, b)
}

/**
 * Cotas da semana, na ordem da tabela (RN72, RN74). `[]` sem meta mensal.
 * No mês da prova, os dias contam só até a véspera dela. Com horas de estudo
 * definidas, cada dia vale os minutos dele.
 */
export function calcularCotas({
  linhas,
  registros,
  provas,
  ritmo,
  hoje,
  pesoDoDia = () => 1,
}: EntradaSemana): CotaMateria[] {
  const parte = parteDaSemana(hoje)
  const { antes, naSemana } = somarNoMes(registros, parte)
  const cotas = linhas.flatMap((linha, posicao): CotaMateria[] => {
    if (linha.metaSeg === null) return []
    const antesSeg = antes.get(linha.materiaId) ?? 0
    const feitoSeg = naSemana.get(linha.materiaId) ?? 0
    const inicialSeg = Math.max(0, linha.metaSeg - antesSeg)
    const prova = provas.get(linha.objetivoId)
    const vespera = prova && prova > hoje ? somarDias(prova, -1) : parte.fimMes
    const limite = vespera < parte.fimMes ? vespera : parte.fimMes
    const fim = parte.fim < limite ? parte.fim : limite
    const pesoRestante = somarPesos(parte.inicio, limite, pesoDoDia)
    return [
      {
        linha,
        posicao,
        cotaSeg:
          pesoRestante === 0
            ? 0
            : (inicialSeg * somarPesos(parte.inicio, fim, pesoDoDia)) / pesoRestante,
        inicialSeg,
        feitoSeg,
        adiantamento: Math.min(1, antesSeg / linha.metaSeg),
        restanteMesSeg: Math.max(0, inicialSeg - feitoSeg),
        pendente: false,
      },
    ]
  })
  if (ritmo === 'umaPorVez') {
    let total = cotas.reduce((soma, cota) => soma + cota.cotaSeg, 0)
    for (const cota of [...cotas].sort(porFila)) {
      cota.cotaSeg = Math.min(total, cota.inicialSeg)
      total -= cota.cotaSeg
    }
  }
  for (const cota of cotas) cota.pendente = cota.cotaSeg - cota.feitoSeg > TOLERANCIA_SEG
  return cotas
}

/**
 * Ordem sugerida (RN74–RN76): as cotas pendentes; com todas cumpridas, o que
 * ainda falta no mês. `ultimoEstudo` é uma chave crescente no tempo (ausente =
 * nunca estudada).
 */
export function ordenarPorRitmo(
  cotas: readonly CotaMateria[],
  ritmo: Ritmo,
  ultimoEstudo: ReadonlyMap<string, string>,
  /** Empate no "Equilibrado": primeiro a menos adiantada no mês (só no calendário, RN102). */
  desempatarPeloMes = false,
): { itens: CotaMateria[]; adiantando: boolean } {
  const pendentes = cotas.filter((cota) => cota.pendente)
  const adiantando = pendentes.length === 0
  const itens = adiantando
    ? cotas.filter((cota) => cota.restanteMesSeg > TOLERANCIA_SEG)
    : pendentes
  const cumprido = ({ cotaSeg, feitoSeg, restanteMesSeg, linha }: CotaMateria) =>
    adiantando ? 1 - restanteMesSeg / (linha.metaSeg ?? 1) : feitoSeg / cotaSeg
  const chave = ({ linha }: CotaMateria) => ultimoEstudo.get(linha.materiaId) ?? ''
  const comparar = {
    umaPorVez: porFila,
    equilibrado: (a: CotaMateria, b: CotaMateria) =>
      cumprido(a) - cumprido(b) ||
      (desempatarPeloMes ? a.adiantamento - b.adiantamento : 0) ||
      desempatar(a, b),
    alternar: (a: CotaMateria, b: CotaMateria) =>
      chave(a) === chave(b) ? desempatar(a, b) : chave(a) < chave(b) ? -1 : 1,
  }[ritmo]
  return { itens: [...itens].sort(comparar), adiantando }
}
