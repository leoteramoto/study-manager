import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ajustarDia } from '@/db/configuracoesRepositorio'
import { ErroNegocio } from '@/db/erros'
import {
  diaDaSemana,
  type Disponibilidade,
  formatarMinutosCurto,
  interpretarHoras,
} from '@/domain/disponibilidade'
import { formatarDiaPorExtenso } from '@/domain/tempo'
import { useExecutar } from '@/lib/useExecutar'
import { MENSAGEM_HORAS } from './semanaDigitada'
import { duracaoCurta, ehFolga } from './textosCalendario'
import type { DiaDoCalendario, ParteDoDia } from './useDiasDoCalendario'

interface Props {
  dia: DiaDoCalendario
  disponibilidade: Disponibilidade
  onFechar: () => void
}

function Lista({ titulo, partes }: { titulo: string; partes: ParteDoDia[] }) {
  if (partes.length === 0) return null
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-medium">{titulo}</h3>
      <ul className="grid gap-2 text-sm">
        {partes.map(({ materiaId, nome, cor, segundos, revisoes }) => (
          <li key={materiaId} className="flex items-start gap-2">
            <span
              aria-hidden
              className="mt-1 size-3 shrink-0 rounded-full"
              style={{ backgroundColor: cor }}
            />
            <span className="min-w-0 flex-1 wrap-break-word">
              {nome}
              {revisoes.map((topico, i) => (
                <span key={`${String(i)}-${topico}`} className="block text-muted-foreground">
                  Revisar: {topico}
                </span>
              ))}
            </span>
            <span className="tabular-nums">{duracaoCurta(segundos)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Detalhes do dia e, de hoje em diante, as horas só dele (RN100, RN104). */
export function DialogoDia({ dia, disponibilidade, onFechar }: Props) {
  const id = useId()
  const { erro, executar } = useExecutar()
  const atual = dia.disponivelMin ?? 0
  const [horas, setHoras] = useState(atual === 0 ? '' : formatarMinutosCurto(atual))
  const padrao = disponibilidade.minutosPorDia[diaDaSemana(dia.data)] ?? 0

  const gravar = (minutos: number | null) => {
    void executar(() => ajustarDia(dia.data, minutos)).then((ok) => {
      if (ok) onFechar()
    })
  }

  return (
    <Dialog
      open
      onOpenChange={(aberto) => {
        if (!aberto) onFechar()
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="first-letter:uppercase">
            {formatarDiaPorExtenso(dia.data)}
          </DialogTitle>
          <DialogDescription>
            {dia.quando === 'passado'
              ? 'O que você estudou neste dia.'
              : ehFolga(dia)
                ? 'Sem estudo previsto. Se você estudar mesmo assim, o tempo conta normalmente.'
                : 'O plano se refaz sozinho a cada estudo.'}
          </DialogDescription>
        </DialogHeader>
        <Lista titulo="Estudado" partes={dia.estudado} />
        {dia.quando === 'passado' && dia.estudado.length === 0 && (
          <p className="text-sm">Nenhum estudo registrado.</p>
        )}
        <Lista titulo={dia.quando === 'hoje' ? 'Falta hoje' : 'Previsto'} partes={dia.previsto} />
        {dia.disponivelMin !== null && (
          <form
            noValidate
            className="grid gap-2 border-t pt-4"
            onSubmit={(e) => {
              e.preventDefault()
              const minutos = interpretarHoras(horas)
              if (minutos === null) {
                void executar(() => Promise.reject(new ErroNegocio(MENSAGEM_HORAS)))
              } else gravar(minutos)
            }}
          >
            <Label htmlFor={id}>Horas só neste dia</Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id={id}
                autoComplete="off"
                placeholder="0"
                className="w-24"
                value={horas}
                onChange={(e) => {
                  setHoras(e.target.value)
                }}
              />
              <Button type="submit">Salvar</Button>
              {atual !== 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    gravar(0)
                  }}
                >
                  Marcar folga
                </Button>
              )}
              {dia.ajustado && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    gravar(null)
                  }}
                >
                  Voltar ao padrão ({formatarMinutosCurto(padrao)})
                </Button>
              )}
            </div>
          </form>
        )}
        {erro && (
          <p role="alert" className="text-sm text-destructive">
            {erro}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
