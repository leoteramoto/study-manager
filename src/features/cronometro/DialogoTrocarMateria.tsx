import { useId, useState } from 'react'
import { AvisoErro } from '@/components/AvisoErro'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { formatarRelogio } from '@/domain/cronometro'
import { CLASSE_SELECT } from '@/lib/estilos'
import type { MateriaDoPlano } from './CardCronometro'
import { useCronometro } from './useCronometro'

interface Props {
  /** Matérias do planejamento, sem a da sessão. */
  opcoes: readonly MateriaDoPlano[]
  onFechar: () => void
}

/** Troca a matéria da sessão em andamento ou pausada, sem mexer no tempo (RN16). */
export function DialogoTrocarMateria({ opcoes, onFechar }: Props) {
  const { materia, tempoMs, erro, limparErro, trocarMateria } = useCronometro()
  const id = useId()
  const [escolhida, setEscolhida] = useState('')
  const valida = opcoes.some((m) => m.materiaId === escolhida)

  return (
    <Dialog
      open
      onOpenChange={(aberto) => {
        if (!aberto) onFechar()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Trocar a matéria do estudo</DialogTitle>
          <DialogDescription>
            O cronômetro não para e o tempo já contado ({formatarRelogio(tempoMs)}) é mantido. A
            sessão inteira passa de {materia?.codigo ?? 'uma matéria'} para a nova matéria.
          </DialogDescription>
        </DialogHeader>

        {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}

        <div className="grid gap-1.5">
          <Label htmlFor={id}>Nova matéria</Label>
          <select
            id={id}
            className={CLASSE_SELECT}
            value={valida ? escolhida : ''}
            onChange={(evento) => {
              setEscolhida(evento.target.value)
            }}
          >
            <option value="">Escolha a matéria</option>
            {opcoes.map((m) => (
              <option key={m.materiaId} value={m.materiaId}>
                {m.codigo}
              </option>
            ))}
          </select>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancelar
            </Button>
          </DialogClose>
          <Button
            type="button"
            disabled={!valida}
            onClick={() => {
              void trocarMateria(escolhida).then((trocou) => {
                if (trocou) onFechar()
              })
            }}
          >
            Trocar matéria
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
