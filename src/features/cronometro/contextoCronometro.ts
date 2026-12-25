import { createContext } from 'react'
import type { Materia, Objetivo, SessaoAtiva } from '@/db/tipos'

/** Por que a sessão foi pausada sozinha, quando o navegador avisou. */
export type CausaPausa = 'congelamento' | 'descarte'

export interface ValorCronometro {
  /** `undefined` enquanto carrega; `null` sem sessão. */
  sessao: SessaoAtiva | null | undefined
  materia: Materia | undefined
  objetivo: Objetivo | undefined
  /** Instante do último tick (atualizado a cada segundo). */
  agora: Date
  /** Tempo contado, em milissegundos, pelo relógio (RN17). */
  tempoMs: number
  causaPausa: CausaPausa | null
  /** Fuso configurado, para exibir datas e horas. */
  fuso: string
  erro: string | null
  limparErro: () => void
  /** Texto do campo Minutos, usado pelo Iniciar e pelos botões da lista. */
  minutosTexto: string
  definirMinutosTexto: (texto: string) => void
  /** Duração digitada, ou `null` se não for um inteiro de 1 a 480. */
  minutos: number | null
  /**
   * Matéria escolhida no cronômetro ('' = nenhuma). Depois de um estudo, fica a
   * que foi estudada, até a página ser recarregada.
   */
  materiaEscolhida: string
  escolherMateria: (materiaId: string) => void
  iniciar: (materiaId: string, duracaoMin: number) => Promise<boolean>
  /** Muda a matéria da sessão sem mexer no tempo (RN16). */
  trocarMateria: (materiaId: string) => Promise<boolean>
  pausar: () => Promise<boolean>
  continuar: () => Promise<boolean>
  encerrar: () => Promise<boolean>
  /** Fecha a revisão sem registrar nem descartar: o estudo segue como antes (RN21). */
  voltarDoEncerramento: () => Promise<boolean>
  descartar: () => Promise<boolean>
  contarIntervalo: () => Promise<boolean>
  encerrarRecuperada: () => Promise<boolean>
  confirmar: () => Promise<boolean>
}

export const ContextoCronometro = createContext<ValorCronometro | null>(null)
