import { useId, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { definirMetaMensal } from '@/db/configuracoesRepositorio'
import { interpretarNumeroBr } from '@/domain/calculos'
import { sugerirMeta } from '@/domain/disponibilidade'
import { DialogoFormulario } from '@/features/topicos/DialogoFormulario'
import { formatarDecimal } from '@/lib/formatacao'

interface Props {
  metaAtual: number | null
  minutosPorDia: readonly number[] | null
  onFechar: () => void
}

/** Mudar a meta do mês (RN08). */
export function DialogoMeta({ metaAtual, minutosPorDia, onFechar }: Props) {
  const id = useId()
  const [texto, setTexto] = useState(metaAtual === null ? '' : formatarDecimal(metaAtual))
  const sugerida = minutosPorDia && sugerirMeta(minutosPorDia)
  return (
    <DialogoFormulario
      titulo="Meta do mês"
      descricao="Quantas horas você quer estudar por mês. Nenhum tempo já estudado muda."
      rotuloSalvar="Salvar"
      onSalvar={() => definirMetaMensal(interpretarNumeroBr(texto) ?? Number.NaN)}
      onFechar={onFechar}
    >
      <div className="grid gap-2">
        <Label htmlFor={id}>Meta do mês (horas)</Label>
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="Ex.: 60"
          className="max-w-32"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value)
          }}
        />
        {sugerida !== null && (
          <p className="text-sm text-muted-foreground">
            Com as horas do seu calendário, cabem cerca de {sugerida} horas por mês.
          </p>
        )}
      </div>
    </DialogoFormulario>
  )
}
