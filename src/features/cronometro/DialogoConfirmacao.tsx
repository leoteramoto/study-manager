import { XIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { AvisoErro } from '@/components/AvisoErro'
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
import { podeGravar, ROTULOS_ENCERRAMENTO } from '@/domain/cronometro'
import { dataNoFuso, formatarDataCurta, formatarHoraNoFuso, formatarMinutos } from '@/domain/tempo'
import { ConfirmarDescarte } from './ConfirmarDescarte'
import { useCronometro } from './useCronometro'

/**
 * Confirmação da sessão (RN21), aberta em qualquer tela. Depois de Encerrar,
 * "Cancelar", o "x" e Esc voltam ao estudo como estava. Com o tempo concluído
 * não há a que voltar: só sai por Confirmar ou Descartar. Clique fora não fecha.
 */
export function DialogoConfirmacao() {
  const {
    sessao,
    materia,
    objetivo,
    fuso,
    erro,
    limparErro,
    confirmar,
    descartar,
    voltarDoEncerramento,
  } = useCronometro()
  const [salvando, setSalvando] = useState(false)
  // Clique duplo antes de o botão desabilitar: uma confirmação e um popup só.
  const confirmando = useRef(false)
  const [confirmandoDescarte, setConfirmandoDescarte] = useState(false)

  if (sessao?.estado !== 'aguardando_confirmacao') return null

  const gravavel = podeGravar(sessao)
  const podeVoltar = sessao.tipoEncerramento !== 'concluido'
  const segundos = Math.floor(Number(sessao.acumuladoSeg.toPrecision(12)))
  const linhas: [string, string][] = [
    ['Matéria', materia?.nome ?? '—'],
    ['Código', materia?.codigo ?? '—'],
    ['Objetivo', objetivo?.nome ?? '—'],
    ['Data', formatarDataCurta(dataNoFuso(new Date(sessao.inicioEm), fuso))],
    ['Início', formatarHoraNoFuso(sessao.inicioEm, fuso)],
    ['Término', sessao.fimEm ? formatarHoraNoFuso(sessao.fimEm, fuso) : '—'],
    ['Tempo estudado', `${formatarMinutos(segundos)} min`],
    ['Tempo planejado', `${sessao.duracaoPlanejadaMin} min`],
    ['Encerramento', sessao.tipoEncerramento ? ROTULOS_ENCERRAMENTO[sessao.tipoEncerramento] : '—'],
  ]

  const aoConfirmar = async () => {
    if (confirmando.current) return
    confirmando.current = true
    // `confirmar` é chamado antes de qualquer await: pede o token ao Google
    // ainda dentro do clique (RN41).
    const confirmacao = confirmar()
    setSalvando(true)
    try {
      await confirmacao
    } finally {
      confirmando.current = false
      setSalvando(false)
    }
  }

  return (
    <>
      <AlertDialog
        open
        onOpenChange={(aberto) => {
          // Esc, "x" e Cancelar. Enquanto grava, não há mais volta.
          if (!aberto && podeVoltar && !confirmando.current) void voltarDoEncerramento()
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {sessao.tipoEncerramento === 'concluido' ? 'Tempo concluído!' : 'Revisar sessão'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {gravavel
                ? 'Confira os dados. O estudo só é registrado ao confirmar.'
                : 'Sessões com menos de 1 minuto não podem ser registradas.'}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}

          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
            {linhas.map(([rotulo, valor]) => (
              <div key={rotulo} className="contents">
                <dt className="text-muted-foreground">{rotulo}</dt>
                <dd className="font-medium tabular-nums">{valor}</dd>
              </div>
            ))}
          </dl>

          {/* Em linha também no celular: o padrão empilha botões da largura da tela. */}
          <AlertDialogFooter className="flex-row flex-wrap justify-end">
            <Button
              variant="ghost"
              className="mr-auto px-1 text-destructive sm:px-4"
              disabled={salvando}
              onClick={() => {
                if (gravavel) setConfirmandoDescarte(true)
                else void descartar()
              }}
            >
              Descartar
            </Button>
            {podeVoltar && (
              <AlertDialogCancel className="px-3 sm:px-4" disabled={salvando}>
                Cancelar
              </AlertDialogCancel>
            )}
            {gravavel && (
              <Button
                className="px-3 sm:px-4"
                disabled={salvando}
                onClick={() => void aoConfirmar()}
              >
                Confirmar
              </Button>
            )}
          </AlertDialogFooter>

          {podeVoltar && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-2 right-2"
              aria-label="Voltar ao estudo"
              disabled={salvando}
              onClick={() => void voltarDoEncerramento()}
            >
              <XIcon />
            </Button>
          )}
        </AlertDialogContent>
      </AlertDialog>

      {confirmandoDescarte && (
        <ConfirmarDescarte
          onConfirmar={() => {
            setConfirmandoDescarte(false)
            void descartar()
          }}
          onFechar={() => {
            setConfirmandoDescarte(false)
          }}
        />
      )}
    </>
  )
}
