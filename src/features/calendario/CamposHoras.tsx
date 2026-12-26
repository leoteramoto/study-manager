import { useId } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatarMinutosCurto, interpretarHoras } from '@/domain/disponibilidade'
import { DIAS_DA_SEMANA, lerSemana } from './semanaDigitada'

interface Props {
  valores: string[]
  onMudar: (valores: string[]) => void
}

/** Horas de cada dia da semana (RN99). */
export function CamposHoras({ valores, onMudar }: Props) {
  const id = useId()
  const total = lerSemana(valores)?.reduce((soma, m) => soma + m, 0)
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-3 text-sm font-medium">Horas por dia</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {DIAS_DA_SEMANA.map((dia, i) => (
          <div key={dia} className="grid gap-1.5">
            <Label htmlFor={`${id}-${String(i)}`} className="font-normal">
              {dia}
            </Label>
            <Input
              id={`${id}-${String(i)}`}
              autoComplete="off"
              placeholder="0"
              value={valores[i] ?? ''}
              aria-invalid={interpretarHoras(valores[i] ?? '') === null || undefined}
              aria-describedby={`${id}-dica`}
              onChange={(e) => {
                onMudar(valores.map((valor, j) => (j === i ? e.target.value : valor)))
              }}
            />
          </div>
        ))}
      </div>
      <p id={`${id}-dica`} className="text-sm text-muted-foreground">
        Escreva 2, 1,5 ou 1h30.
        {total ? ` Total: ${formatarMinutosCurto(total)} por semana.` : ''}
      </p>
    </fieldset>
  )
}
