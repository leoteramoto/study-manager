import { DownloadIcon } from 'lucide-react'
import { Fragment } from 'react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { MENSAGEM_DADOS_MUDARAM, MENSAGEM_FALHA_COPIA } from '@/db/backupRepositorio'
import { resumirBackup } from '@/domain/backup'
import type { ResumoJuncao } from '@/domain/juncao'
import { formatarDataHoraNoFuso } from '@/domain/tempo'
import { recarregarPagina } from '@/lib/recarregar'
import { TEXTO_AVISO_DRIVE, TEXTO_JUNTAR_NO_OUTRO } from './textosRestauracao'
import type {
  AcaoBackup,
  CopiaRestauracao,
  EtapaRestauracao,
  FluxoRestauracao,
} from './useRestauracao'

interface Props {
  fluxo: FluxoRestauracao
  /** Fuso usado para mostrar a data do backup. */
  fuso: string
}

const formatoNumero = new Intl.NumberFormat('pt-BR')

/**
 * Confirmação e conclusão da restauração (RN33, RN47) e da junção (RN54),
 * iguais para o arquivo do computador e para o Google Drive. O resumo vem
 * sempre do arquivo já validado. Nada toca o banco antes da confirmação.
 */
export function DialogoRestauracao({ fluxo, fuso }: Props) {
  const { etapa } = fluxo
  return (
    <AlertDialog
      open={etapa.tipo !== 'ocioso'}
      onOpenChange={(aberto) => {
        // Só a confirmação pode ser fechada (Cancelar ou Esc). O sucesso da
        // restauração fica aberto até "Recarregar".
        if (!aberto && podeFechar(etapa)) fluxo.fechar()
      }}
    >
      <AlertDialogContent
        onEscapeKeyDown={(evento) => {
          if (!podeFechar(etapa)) evento.preventDefault()
        }}
      >
        {etapa.tipo === 'concluido' && etapa.acao === 'substituir' && <Restaurado />}
        {etapa.tipo === 'concluido' && etapa.acao === 'juntar' && (
          <Juntado onFechar={fluxo.fechar} />
        )}
        {(etapa.tipo === 'confirmar' || etapa.tipo === 'gravando') &&
          (etapa.previa?.nadaMuda ? (
            <NadaAJuntar onFechar={fluxo.fechar} />
          ) : (
            <Confirmacao fluxo={fluxo} etapa={etapa} fuso={fuso} />
          ))}
      </AlertDialogContent>
    </AlertDialog>
  )
}

function podeFechar(etapa: EtapaRestauracao): boolean {
  return etapa.tipo === 'confirmar' || (etapa.tipo === 'concluido' && etapa.acao === 'juntar')
}

function Restaurado() {
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Backup restaurado</AlertDialogTitle>
        <AlertDialogDescription>
          Os dados foram substituídos com sucesso. Recarregue o app para ver os dados restaurados.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <Button onClick={recarregarPagina}>Recarregar</Button>
      </AlertDialogFooter>
    </>
  )
}

function Juntado({ onFechar }: { onFechar: () => void }) {
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Dados juntados</AlertDialogTitle>
        <AlertDialogDescription>
          Os estudos do backup foram somados aos deste aparelho. {TEXTO_JUNTAR_NO_OUTRO}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <Button onClick={onFechar}>Concluir</Button>
      </AlertDialogFooter>
    </>
  )
}

function NadaAJuntar({ onFechar }: { onFechar: () => void }) {
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Nada novo para juntar</AlertDialogTitle>
        <AlertDialogDescription>
          Este aparelho já tem tudo o que está neste backup. Nenhum dado foi alterado.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <Button onClick={onFechar}>Fechar</Button>
      </AlertDialogFooter>
    </>
  )
}

interface PropsConfirmacao extends Props {
  etapa: Extract<EtapaRestauracao, { tipo: 'confirmar' | 'gravando' }>
}

function Confirmacao({ fluxo, etapa, fuso }: PropsConfirmacao) {
  const { copia, normal } = fluxo
  const { acao, previa, origem } = etapa
  const juntar = acao === 'juntar'
  const resumo = resumirBackup(etapa.backup)
  const gravando = etapa.tipo === 'gravando'
  const podeGravar = copia.situacao === 'baixada' || copia.situacao === 'dispensada'
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {juntar ? 'Juntar com este backup?' : 'Restaurar este backup?'}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {juntar
            ? 'Os dados do backup serão somados aos atuais. Nenhum registro é apagado.'
            : 'Isto substituirá todos os dados atuais.'}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Backup de</dt>
        <dd>{formatarDataHoraNoFuso(resumo.exportadoEm, fuso)}</dd>
        {previa ? (
          <Mudancas previa={previa} />
        ) : (
          <>
            <dt className="text-muted-foreground">Objetivos</dt>
            <dd>{formatoNumero.format(resumo.objetivos)}</dd>
            <dt className="text-muted-foreground">Matérias</dt>
            <dd>{formatoNumero.format(resumo.materias)}</dd>
            <dt className="text-muted-foreground">Registros</dt>
            <dd>
              {formatoNumero.format(resumo.registros)}
              {resumo.registrosExcluidos > 0 &&
                ` (${formatoNumero.format(resumo.registrosExcluidos)} excluídos)`}
            </dd>
          </>
        )}
      </dl>
      {origem === 'drive' && !juntar && <p className="text-sm">{TEXTO_AVISO_DRIVE}</p>}
      {!normal && (
        <p className="text-sm">
          O banco não abriu, mas talvez ainda dê para ler os dados dele. Depois da restauração, o
          que houver só nele será perdido.
        </p>
      )}
      <PassoCopia
        copia={copia}
        acao={acao}
        desabilitado={gravando}
        onBaixar={() => void fluxo.baixarCopia(acao)}
        onDispensar={fluxo.dispensarCopia}
      />
      <AlertDialogFooter>
        <AlertDialogCancel disabled={gravando}>Cancelar</AlertDialogCancel>
        <Button
          variant={juntar ? 'default' : 'destructive'}
          disabled={gravando || !podeGravar}
          onClick={() => {
            if (etapa.tipo === 'confirmar') void fluxo.confirmar(etapa)
          }}
        >
          {juntar
            ? gravando
              ? 'Juntando…'
              : 'Juntar dados'
            : gravando
              ? 'Restaurando…'
              : 'Substituir dados'}
        </Button>
      </AlertDialogFooter>
    </>
  )
}

/** O que a junção muda neste aparelho; só as linhas com alguma mudança (RN54). */
function Mudancas({ previa }: { previa: ResumoJuncao }) {
  const linhas: [string, number][] = [
    ['Registros novos', previa.registrosNovos],
    ['Registros excluídos no outro', previa.exclusoesRecebidas],
    ['Registros alterados', previa.registrosAlterados],
    ['Objetivos novos', previa.objetivosNovos],
    ['Matérias novas', previa.materiasNovas],
    ['Objetivos e matérias alterados', previa.cadastrosAlterados],
    ['Tópicos novos', previa.topicosNovos],
    ['Teorias e revisões novas', previa.marcacoesNovas],
    ['Lançamentos de questões novos', previa.questoesNovas],
    ['Tópicos, revisões e questões alterados', previa.acompanhamentoAlterado],
  ]
  return (
    <>
      {linhas
        .filter(([, quantidade]) => quantidade > 0)
        .map(([rotulo, quantidade]) => (
          <Fragment key={rotulo}>
            <dt className="text-muted-foreground">{rotulo}</dt>
            <dd>{formatoNumero.format(quantidade)}</dd>
          </Fragment>
        ))}
      {previa.unificados.length > 0 && (
        <>
          <dt className="text-muted-foreground">Criados nos dois, viram um só</dt>
          <dd className="break-words">{previa.unificados.join(', ')}</dd>
        </>
      )}
      {(previa.planejamentoTrazido || previa.metaTrazida) && (
        <>
          <dt className="text-muted-foreground">Também vem do backup</dt>
          <dd>
            {[previa.planejamentoTrazido && 'planejamento', previa.metaTrazida && 'meta mensal']
              .filter(Boolean)
              .join(' e ')}
          </dd>
        </>
      )}
    </>
  )
}

interface PropsPassoCopia {
  copia: CopiaRestauracao
  acao: AcaoBackup
  desabilitado: boolean
  onBaixar: () => void
  onDispensar: () => void
}

/** Botão da cópia dos dados atuais e a situação dela. */
function PassoCopia({ copia, acao, desabilitado, onBaixar, onDispensar }: PropsPassoCopia) {
  const verbo = acao === 'juntar' ? 'juntar' : 'substituir'
  return (
    <div className="grid gap-2 text-sm">
      <p>Antes de {verbo}, baixe uma cópia dos dados atuais.</p>
      <div>
        <Button
          variant="outline"
          disabled={desabilitado || copia.situacao === 'copiando'}
          onClick={onBaixar}
        >
          <DownloadIcon aria-hidden="true" />
          Baixar cópia dos dados atuais
        </Button>
      </div>
      {copia.situacao === 'baixada' && (
        <p role="status">
          Cópia baixada: <span className="font-medium break-all">{copia.nome}</span>. Confira se o
          arquivo foi salvo antes de {verbo}.
        </p>
      )}
      {copia.situacao === 'desatualizada' && (
        <p role="alert" className="text-destructive font-medium">
          {MENSAGEM_DADOS_MUDARAM}
        </p>
      )}
      {copia.situacao === 'falhou' && (
        <div role="alert" className="grid gap-2">
          <p className="text-destructive font-medium">{MENSAGEM_FALHA_COPIA}</p>
          <p>
            Tente de novo ou siga sem cópia.{' '}
            {acao === 'juntar'
              ? 'Sem cópia, não dá para voltar ao estado de antes da junção.'
              : 'Sem cópia, os dados atuais serão perdidos definitivamente.'}
          </p>
          <div>
            <Button variant="outline" disabled={desabilitado} onClick={onDispensar}>
              Seguir sem cópia
            </Button>
          </div>
        </div>
      )}
      {copia.situacao === 'dispensada' && (
        <p role="status">Você escolheu seguir sem cópia dos dados atuais.</p>
      )}
    </div>
  )
}
