// Tipos das tabelas do IndexedDB, conforme a seção "Data model" da especificação.
// Datas-hora: ISO em UTC. Datas de calendário: `YYYY-MM-DD` no fuso configurado.

import type { AjusteDia } from '@/domain/disponibilidade'

export interface Objetivo {
  id: string
  nome: string
  /** Única e imutável (RN01). */
  sigla: string
  ordem: number
  /** `false` = arquivado. */
  ativo: boolean
  /** `YYYY-MM-DD`, opcional (RN62). */
  dataProva: string | null
  /** Acertos descontados por erro, de 0 a 1 (RN62). */
  descontoPorErro: number | null
  /** Semanas antes da prova só para revisão e questões (RN82). */
  semanasRetaFinal: number | null
  /** Outros ids do mesmo objetivo, criados em outros aparelhos (RN57). */
  idsEquivalentes: string[]
  criadoEm: string
  atualizadoEm: string
}

export interface Materia {
  id: string
  /** Imutável (RN02). */
  objetivoId: string
  nome: string
  /** `${nome.trim()}-${sigla}`, único (RN03). */
  codigo: string
  descricao: string | null
  /** Bloco do edital, texto livre. */
  bloco: string | null
  /** Questões que o edital informa para a matéria (RN113). */
  questoesEdital: number | null
  /** Peso calculado do edital, para comparar e voltar a ele (RN113). */
  pesoEdital: number | null
  cor: string
  ordem: number
  ativo: boolean
  /** Outros ids da mesma matéria, criados em outros aparelhos (RN57). */
  idsEquivalentes: string[]
  criadoEm: string
  atualizadoEm: string
}

export interface ItemPlanejamento {
  materiaId: string
  peso: number
  adicionadoEm: string
}

export type OrigemRegistro = 'cronometro' | 'manual'
export type TipoEncerramento = 'concluido' | 'antecipado' | 'recuperado' | 'manual'

export interface Registro {
  id: string
  materiaId: string
  objetivoId: string
  /** Data de início no fuso configurado (RN22). */
  data: string
  inicio: string | null
  fim: string | null
  duracaoSeg: number
  duracaoPlanejadaMin: number | null
  origem: OrigemRegistro
  tipoEncerramento: TipoEncerramento
  /** Exclusão lógica (RN31). */
  excluidoEm: string | null
  criadoEm: string
  atualizadoEm: string
}

export type Prioridade = 'alta' | 'media' | 'baixa'

/** Tópico do edital ou criado pelo usuário (RN64). */
export interface Topico {
  id: string
  materiaId: string
  titulo: string
  codigo: string | null
  prioridade: Prioridade | null
  /** Ordem de estudo dentro da matéria. */
  ordem: number
  ativo: boolean
  /** Outros ids do mesmo tópico, em outros arquivos ou aparelhos (RN93). */
  idsEquivalentes: string[]
  criadoEm: string
  atualizadoEm: string
}

/** Teoria ou revisão de um tópico (RN66, RN69). */
export interface Marcacao {
  id: string
  topicoId: string
  tipo: 'teoria' | 'revisao'
  data: string
  excluidoEm: string | null
  criadoEm: string
  atualizadoEm: string
}

/** Resultado de uma bateria de questões (RN86). */
export interface Questoes {
  id: string
  materiaId: string
  topicoId: string | null
  data: string
  certas: number
  erradas: number
  emBranco: number
  excluidoEm: string | null
  criadoEm: string
  atualizadoEm: string
}

export type RitmoEstudo = 'umaPorVez' | 'equilibrado' | 'alternar'

// A sessão ativa do cronômetro é o estado da máquina de estados do domínio.
export type {
  EstadoSessao,
  MotivoPausaAutomatica,
  Sessao as SessaoAtiva,
} from '@/domain/cronometro'

export interface Configuracoes {
  id: 'app'
  metaMensalHoras: number | null
  fusoHorario: string
  somAtivo: boolean
  somId: string
  volume: number
  notificacoesAtivas: boolean
  ultimoBackupEm: string | null
  ritmoEstudo: RitmoEstudo
  /** Dias depois da teoria, em ordem crescente (RN68). */
  intervalosRevisaoDias: number[]
  /** Meta aceita para um mês só (RN83). */
  metaDoMes: { mes: string; horas: number } | null
  /** Minutos de estudo de segunda a domingo; `null` = sem calendário (RN99). */
  minutosPorDia: number[] | null
  /** Dias com horas próprias, em ordem; 0 = folga (RN100). */
  ajustesDia: AjusteDia[]
  /** Menor tempo de uma matéria num dia do calendário (RN102). */
  blocoMinimoMin: number
  schemaVersion: number
}
