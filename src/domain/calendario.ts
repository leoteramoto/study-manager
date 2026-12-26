// Calendário de estudos (RN99–RN105). Função pura: nada do plano é gravado, e por
// isso ele se refaz sozinho a cada estudo, marcação ou virada do dia.
import type { LinhaPlanejamento, RegistroParaSoma } from './calculos'
import { diaDaSemana, type Disponibilidade, minutosDoDia } from './disponibilidade'
import { calcularCotas, type CotaMateria, ordenarPorRitmo, type Ritmo } from './semana'
import { intervaloDoMes, somarDias } from './tempo'

export const MINUTOS_REVISAO = 20
const BLOCO_MAXIMO_MIN = 60
const PASSO_MIN = 5

export interface RevisaoPrevista {
  topicoId: string
  materiaId: string
  venceEm: string
}

export interface RevisaoDoDia {
  tipo: 'revisao'
  materiaId: string
  topicoId: string
  minutos: number
}
export interface EstudoDoDia {
  tipo: 'estudo'
  materiaId: string
  minutos: number
}
export type ItemDoDia = RevisaoDoDia | EstudoDoDia

export interface DiaPlanejado {
  data: string
  /** Horas do dia, com o ajuste dele. */
  disponivelMin: number
  /** O que falta estudar no dia, na ordem. */
  itens: ItemDoDia[]
}

export interface Calendario {
  /** De hoje ao fim do próximo mês, por data. */
  dias: ReadonlyMap<string, DiaPlanejado>
  /** O que falta da meta deste mês e não cabe nos dias que restam (RN103). */
  naoCabeSeg: number
}

export interface EntradaCalendario {
  linhas: readonly LinhaPlanejamento[]
  /** Registros deste mês. */
  registros: readonly RegistroParaSoma[]
  /** Data da prova por objetivo; ausente ou `null` = sem data. */
  provas: ReadonlyMap<string, string | null>
  ritmo: Ritmo
  hoje: string
  disponibilidade: Disponibilidade
  /** Menor tempo de uma matéria num dia (RN102). */
  blocoMinimoMin: number
  /** A próxima revisão de cada tópico das matérias do planejamento, da mais antiga à mais nova. */
  revisoes: readonly RevisaoPrevista[]
  ultimoEstudo: ReadonlyMap<string, string>
}

/** Último dia do mês seguinte ao de `hoje`. */
export function fimDoCalendario(hoje: string): string {
  const [ano = 0, mes = 1] = hoje.split('-').map(Number)
  return intervaloDoMes(mes === 12 ? { ano: ano + 1, mes: 1 } : { ano, mes: mes + 1 }).fim
}

/**
 * Tamanho do próximo bloco, em minutos (RN102). A parte da semana pode ser
 * passada para completar o mínimo: a semana seguinte desconta. `minimo` é 0
 * quando a matéria já está no dia.
 */
function tamanhoDoBloco(livre: number, faltaSemana: number, faltaMes: number, minimo: number) {
  const maximo = Math.max(BLOCO_MAXIMO_MIN, minimo)
  let bloco = Math.max(minimo, Math.min(maximo, faltaSemana))
  // Uma sobra do mês menor que o mínimo não teria dia próprio: entra neste bloco.
  if (faltaMes > bloco && faltaMes - bloco < minimo) bloco = faltaMes
  // O dia também não termina com uma sobra menor que o mínimo, se couber aqui.
  if (livre - bloco < minimo && faltaMes >= livre) bloco = livre
  return Math.min(bloco, livre)
}

/** Menos de um minuto não vira bloco: entra na conta da semana seguinte. */
function temBloco({ cotaSeg, feitoSeg }: CotaMateria): boolean {
  return cotaSeg - feitoSeg >= 60
}

/** Distribui revisões e matérias pelos dias, de hoje ao fim do próximo mês (RN101). */
export function montarCalendario({
  linhas,
  registros,
  provas,
  ritmo,
  hoje,
  disponibilidade,
  blocoMinimoMin,
  revisoes,
  ultimoEstudo,
}: EntradaCalendario): Calendario {
  const pesoDoDia = (data: string) => minutosDoDia(disponibilidade, data)
  // Prova já passada conta como sem data (RN63); a futura encerra a matéria.
  const terminou = (linha: LinhaPlanejamento, dia: string) => {
    const prova = provas.get(linha.objetivoId)
    return prova != null && prova > hoje && dia >= prova
  }
  const porMateria = new Map(linhas.map((linha) => [linha.materiaId, linha]))
  const arredondar = (seg: number) => Math.ceil(seg / 60 / PASSO_MIN) * PASSO_MIN
  // O plano é simulado como se cada item fosse cumprido no dia dele.
  const estudos: RegistroParaSoma[] = registros.filter((r) => r.excluidoEm === null)
  const ultimos = new Map(ultimoEstudo)
  const dias = new Map<string, DiaPlanejado>()
  const mesAtual = hoje.slice(0, 7)
  const fim = fimDoCalendario(hoje)
  let pendentes = [...revisoes]
  let cotas: CotaMateria[] = []
  let sequencia = 0

  const anotar = (materiaId: string, data: string, minutos: number) => {
    const duracaoSeg = minutos * 60
    estudos.push({ materiaId, data, duracaoSeg, excluidoEm: null })
    sequencia += 1
    ultimos.set(materiaId, `${data}|~${String(sequencia).padStart(6, '0')}`)
    const cota = cotas.find((c) => c.linha.materiaId === materiaId)
    if (!cota) return
    cota.feitoSeg += duracaoSeg
    cota.restanteMesSeg = Math.max(0, cota.restanteMesSeg - duracaoSeg)
    cota.pendente = temBloco(cota)
  }

  for (let data = hoje; data <= fim; data = somarDias(data, 1)) {
    if (data === hoje || data.endsWith('-01') || diaDaSemana(data) === 0) {
      cotas = calcularCotas({
        linhas: linhas.filter((linha) => !terminou(linha, data)),
        registros: estudos,
        provas,
        ritmo,
        hoje: data,
        pesoDoDia,
      })
      for (const cota of cotas) cota.pendente = temBloco(cota)
    }
    const disponivelMin = pesoDoDia(data)
    const estudadoSeg =
      data === hoje
        ? estudos.reduce((soma, r) => (r.data === hoje ? soma + r.duracaoSeg : soma), 0)
        : 0
    const abertoHoje = estudadoSeg > 0
    let livre = Math.max(0, disponivelMin - Math.floor(estudadoSeg / 60))
    livre -= livre % PASSO_MIN
    const itens: ItemDoDia[] = []

    const adiadas: RevisaoPrevista[] = []
    for (const revisao of pendentes) {
      const linha = porMateria.get(revisao.materiaId)
      if (!linha || terminou(linha, data)) continue
      if (revisao.venceEm > data || livre === 0) {
        adiadas.push(revisao)
        continue
      }
      const minutos = Math.min(MINUTOS_REVISAO, livre)
      livre -= minutos
      itens.push({ tipo: 'revisao', ...revisaoSemData(revisao), minutos })
      anotar(revisao.materiaId, data, minutos)
    }
    pendentes = adiadas

    const doDia = new Map<string, EstudoDoDia>()
    // Matérias que já têm tempo neste dia, da última para a primeira: continuar
    // uma delas não depende do mínimo.
    const noDia = itens.map((item) => item.materiaId)
    if (abertoHoje) {
      for (const { data: dia, materiaId } of estudos) if (dia === data) noDia.push(materiaId)
    }
    while (livre > 0) {
      const { itens: ordem, adiantando } = ordenarPorRitmo(cotas, ritmo, ultimos, true)
      if (adiantando) break
      const candidatas = ordem.filter((c) => !terminou(c.linha, data))
      let proxima: CotaMateria | undefined
      let minimo = blocoMinimoMin
      if (livre < blocoMinimoMin && noDia.length > 0) {
        // Sobra pequena: continua uma matéria do dia que ainda tem meta. Sem
        // nenhuma, o tempo fica livre.
        for (const id of [...noDia].reverse()) {
          proxima ??= cotas.find(
            (c) =>
              c.linha.materiaId === id &&
              !terminou(c.linha, data) &&
              c.restanteMesSeg >= livre * 60,
          )
        }
      } else {
        proxima = candidatas[0]
        // Num dia (ou resto de dia) menor que o mínimo, uma matéria só.
        if (proxima && noDia.includes(proxima.linha.materiaId)) minimo = 0
      }
      if (!proxima) break
      const minutos =
        livre < blocoMinimoMin
          ? livre
          : tamanhoDoBloco(
              livre,
              arredondar(proxima.cotaSeg - proxima.feitoSeg),
              arredondar(proxima.restanteMesSeg),
              minimo,
            )
      const { materiaId } = proxima.linha
      noDia.push(materiaId)
      const existente = doDia.get(materiaId)
      if (existente) existente.minutos += minutos
      else {
        const item: EstudoDoDia = { tipo: 'estudo', materiaId, minutos }
        doDia.set(materiaId, item)
        itens.push(item)
      }
      livre -= minutos
      anotar(materiaId, data, minutos)
    }
    dias.set(data, { data, disponivelMin, itens })
  }

  const feitoNoMes = new Map<string, number>()
  for (const { materiaId, data, duracaoSeg } of estudos) {
    if (data.startsWith(mesAtual)) {
      feitoNoMes.set(materiaId, (feitoNoMes.get(materiaId) ?? 0) + duracaoSeg)
    }
  }
  const naoCabeSeg = linhas.reduce(
    (soma, { materiaId, metaSeg }) =>
      soma + Math.max(0, (metaSeg ?? 0) - (feitoNoMes.get(materiaId) ?? 0)),
    0,
  )
  return { dias, naoCabeSeg }
}

function revisaoSemData({ topicoId, materiaId }: RevisaoPrevista) {
  return { topicoId, materiaId }
}

/** Os sete dias da semana (segunda a domingo) de uma data. */
export function diasDaSemana(data: string): string[] {
  const segunda = somarDias(data, -diaDaSemana(data))
  return Array.from({ length: 7 }, (_, i) => somarDias(segunda, i))
}

/** Semanas completas que cobrem o mês de uma data. */
export function semanasDoMes(data: string): string[][] {
  const mes = data.slice(0, 7)
  const semanas: string[][] = []
  for (let dia = `${mes}-01`; ;) {
    const semana = diasDaSemana(dia)
    if (!semana.some((d) => d.startsWith(mes))) return semanas
    semanas.push(semana)
    dia = somarDias(semana[0] ?? dia, 7)
  }
}
