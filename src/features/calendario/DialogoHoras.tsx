import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { definirMinutosPorDia } from '@/db/configuracoesRepositorio'
import { ErroNegocio } from '@/db/erros'
import { DialogoFormulario } from '@/features/topicos/DialogoFormulario'
import { CamposHoras } from './CamposHoras'
import { lerSemana, MENSAGEM_HORAS, semanaParaTexto } from './semanaDigitada'

interface Props {
  minutosPorDia: readonly number[] | null
  onFechar: () => void
}

/** Horas padrão de cada dia da semana (RN99). */
export function DialogoHoras({ minutosPorDia, onFechar }: Props) {
  const [horas, setHoras] = useState(() => semanaParaTexto(minutosPorDia))
  return (
    <DialogoFormulario
      titulo="Meus dias de estudo"
      descricao="Valem para todas as semanas. Para mudar um dia só, toque nele no calendário."
      rotuloSalvar="Salvar"
      onSalvar={async () => {
        const semana = lerSemana(horas)
        if (!semana) throw new ErroNegocio(MENSAGEM_HORAS)
        await definirMinutosPorDia(semana)
      }}
      onFechar={onFechar}
    >
      <CamposHoras valores={horas} onMudar={setHoras} />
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
