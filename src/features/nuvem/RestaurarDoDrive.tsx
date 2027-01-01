import { CloudDownloadIcon, MergeIcon } from 'lucide-react'
import { useState } from 'react'
import { AvisoErro } from '@/components/AvisoErro'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { MENSAGEM_SESSAO_ATIVA } from '@/db/backupRepositorio'
import { mensagemDeErro } from '@/db/erros'
import { type BackupNuvem, backupsParaJuntar, relogioAdiantado } from '@/domain/backupNuvem'
import { formatarDataHoraNoFuso } from '@/domain/tempo'
import { DialogoRestauracao } from '@/features/backup/DialogoRestauracao'
import { type AcaoBackup, useRestauracao } from '@/features/backup/useRestauracao'
import { useEstadoNuvem, useNuvem } from './useNuvem'

interface Props {
  fuso: string
}

const formatoNumero = new Intl.NumberFormat('pt-BR')

/** "1 objetivo", "2 objetivos", "0 objetivos". */
function contar(quantidade: number, singular: string, plural: string): string {
  return `${formatoNumero.format(quantidade)} ${quantidade === 1 ? singular : plural}`
}

function textoResumo(backup: BackupNuvem): string {
  const { resumo } = backup
  if (!resumo) return 'Resumo não informado pelo Drive.'
  return `Informado pelo Drive, ainda não conferido: ${contar(resumo.objetivos, 'objetivo', 'objetivos')}, ${contar(resumo.materias, 'matéria', 'matérias')}, ${contar(resumo.registros, 'registro', 'registros')}.`
}

/** De qual aparelho é o backup (RN60, RN61). */
function nomeDoAparelho(backup: BackupNuvem, aparelhoId: string | null): string {
  if (backup.aparelhoId === null) return 'Aparelho não identificado (backup antigo)'
  const nome = backup.nomeAparelho ?? 'Aparelho sem nome'
  return backup.aparelhoId === aparelhoId ? `${nome} (este aparelho)` : nome
}

/** O dia do arquivo está errado; a ordem da lista não, porque usa a hora do Google. */
const TEXTO_RELOGIO_ADIANTADO =
  'Este aparelho estava com a data adiantada quando enviou. Confira a data e a hora dele.'

const TEXTOS_LISTA = {
  substituir: {
    titulo: 'Backups no Google Drive',
    descricao:
      'O resumo de cada backup é a informação gravada no Drive, ainda não conferida. O app confere o arquivo escolhido antes de restaurar.',
    vazia: 'Nenhum backup do Study Manager foi encontrado na pasta do Google Drive.',
  },
  juntar: {
    titulo: 'Juntar com outro aparelho',
    descricao:
      'O backup mais recente de cada outro aparelho. Escolha um: os estudos dele serão somados aos deste, depois da sua confirmação.',
    vazia:
      'Nenhum outro aparelho enviou backups para este Google Drive. Abra o app no outro aparelho e conecte a mesma conta.',
  },
} as const

/**
 * "Juntar com outro aparelho" (RN54) e "Restaurar do Google Drive" (RN47): lista os backups da pasta e passa o
 * escolhido pelo mesmo fluxo da restauração por arquivo (validação, resumo
 * do arquivo validado, cópia dos dados atuais e confirmação).
 */
export function RestaurarDoDrive({ fuso }: Props) {
  const { orquestrador } = useNuvem()
  const aparelhoId = useEstadoNuvem()?.aparelhoId ?? null
  const fluxo = useRestauracao('normal')
  const [buscando, setBuscando] = useState<AcaoBackup | null>(null)
  const [acao, setAcao] = useState<AcaoBackup>('substituir')
  const [lista, setLista] = useState<BackupNuvem[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const abrirLista = (escolhida: AcaoBackup) => {
    if (!orquestrador) return
    const busca = orquestrador.listarBackupsParaRestaurar() // síncrono no clique (popup)
    setErro(null)
    fluxo.limparErro()
    setAcao(escolhida)
    setBuscando(escolhida)
    void busca
      .then(
        (backups) => {
          setLista(escolhida === 'juntar' ? backupsParaJuntar(backups, aparelhoId) : backups)
        },
        (falha: unknown) => {
          setErro(mensagemDeErro(falha))
        },
      )
      .finally(() => {
        setBuscando(null)
      })
  }

  const escolher = (backup: BackupNuvem) => {
    if (!orquestrador) return
    // Síncrono no clique (popup, se o token venceu); o fluxo espera o download.
    const download = orquestrador.baixarBackupParaRestaurar(backup.id)
    download.catch(() => undefined) // o erro é tratado pelo fluxo
    setLista(null)
    void fluxo.iniciar('drive', () => download, acao)
  }

  const textos = TEXTOS_LISTA[acao]
  const desabilitado = buscando !== null || fluxo.bloqueado || !orquestrador
  const mensagemErro = erro ?? fluxo.erro
  return (
    <div className="grid gap-3">
      {mensagemErro && (
        <AvisoErro
          mensagem={mensagemErro}
          onFechar={() => {
            setErro(null)
            fluxo.limparErro()
          }}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={desabilitado}
          onClick={() => {
            abrirLista('juntar')
          }}
        >
          <MergeIcon aria-hidden="true" />
          {buscando === 'juntar' ? 'Buscando backups…' : 'Juntar com outro aparelho'}
        </Button>
        <Button
          variant="outline"
          disabled={desabilitado}
          onClick={() => {
            abrirLista('substituir')
          }}
        >
          <CloudDownloadIcon aria-hidden="true" />
          {buscando === 'substituir' ? 'Buscando backups…' : 'Restaurar do Google Drive'}
        </Button>
      </div>
      {fluxo.bloqueado && <p className="text-muted-foreground text-sm">{MENSAGEM_SESSAO_ATIVA}</p>}

      <Dialog
        open={lista !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setLista(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{textos.titulo}</DialogTitle>
            <DialogDescription>{textos.descricao}</DialogDescription>
          </DialogHeader>
          {lista?.length === 0 ? (
            <p className="text-sm">{textos.vazia}</p>
          ) : (
            <ul className="grid max-h-[60vh] gap-2 overflow-y-auto" aria-label="Backups no Drive">
              {lista?.map((backup) => {
                const aparelho = nomeDoAparelho(backup, aparelhoId)
                const enviadoEm = formatarDataHoraNoFuso(backup.modificadoEm, fuso)
                return (
                  <li
                    key={backup.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
                  >
                    <div className="grid min-w-0 gap-0.5 text-sm">
                      <span className="font-medium break-words">{aparelho}</span>
                      <span>Enviado em {enviadoEm}</span>
                      <span className="text-muted-foreground">{textoResumo(backup)}</span>
                      {relogioAdiantado(backup) && (
                        <span className="text-destructive">{TEXTO_RELOGIO_ADIANTADO}</span>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={
                        acao === 'juntar'
                          ? `Juntar com ${aparelho}, backup enviado em ${enviadoEm}`
                          : `Restaurar o backup enviado em ${enviadoEm}`
                      }
                      onClick={() => {
                        escolher(backup)
                      }}
                    >
                      {acao === 'juntar' ? 'Juntar' : 'Restaurar'}
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <DialogoRestauracao fluxo={fluxo} fuso={fuso} />
    </div>
  )
}
