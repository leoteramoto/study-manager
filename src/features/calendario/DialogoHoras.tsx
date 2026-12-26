import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { definirBlocoMinimo, definirMinutosPorDia } from '@/db/configuracoesRepositorio'
import { ErroNegocio } from '@/db/erros'
import { Label } from '@/components/ui/label'
import { OPCOES_BLOCO_MINIMO } from '@/domain/disponibilidade'
import { DialogoFormulario } from '@/features/topicos/DialogoFormulario'
import { CamposHoras } from './CamposHoras'
import { lerSemana, MENSAGEM_HORAS, semanaParaTexto } from './semanaDigitada'

interface Props {
  minutosPorDia: readonly number[] | null
  blocoMinimoMin: number
  onFechar: () => void
}

/** Horas padrão de cada dia da semana (RN99). */
export function DialogoHoras({ minutosPorDia, blocoMinimoMin, onFechar }: Props) {
  const [horas, setHoras] = useState(() => semanaParaTexto(minutosPorDia))
  const [minimo, setMinimo] = useState(blocoMinimoMin)
  const id = useId()
  return (
    <DialogoFormulario
      titulo="Meus dias de estudo"
      descricao="Valem para todas as semanas. Para mudar um dia só, toque nele no calendário."
      rotuloSalvar="Salvar"
      onSalvar={async () => {
        const semana = lerSemana(horas)
        if (!semana) throw new ErroNegocio(MENSAGEM_HORAS)
        await definirMinutosPorDia(semana)
        await definirBlocoMinimo(minimo)
      }}
      onFechar={onFechar}
    >
      <CamposHoras valores={horas} onMudar={setHoras} />
      <div className="grid gap-1.5">
        <Label htmlFor={id}>Tempo mínimo por matéria</Label>
        <select
          id={id}
          className="h-9 w-32 cursor-pointer rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          value={minimo}
          aria-describedby={`${id}-dica`}
          onChange={(e) => {
            setMinimo(Number(e.target.value))
          }}
        >
          {OPCOES_BLOCO_MINIMO.map((minutos) => (
            <option key={minutos} value={minutos}>
              {minutos} min
            </option>
          ))}
        </select>
        <p id={`${id}-dica`} className="text-sm text-muted-foreground">
          O calendário não põe menos que isso de uma matéria num dia. As que não couberem vão para
          os dias seguintes.
        </p>
      </div>
      {minutosPorDia && (
        <div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void definirMinutosPorDia(null).then(onFechar)}
          >
            Parar de usar o calendário
          </Button>
        </div>
      )}
    </DialogoFormulario>
  )
}
