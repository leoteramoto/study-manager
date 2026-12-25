import { useId, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { marcarRevisao, marcarTeoria } from '@/db/topicosRepositorio'
import type { Topico } from '@/db/tipos'
import { useComBackup } from '@/features/nuvem/useComBackup'
import { DialogoFormulario } from './DialogoFormulario'

interface Props {
  topico: Topico
  tipo: 'teoria' | 'revisao'
  dataInicial: string
  hoje: string
  onFechar: () => void
}

/** Teoria ou revisão numa data escolhida (RN66, RN69). */
export function DialogoMarcacao({ topico, tipo, dataInicial, hoje, onFechar }: Props) {
  const id = useId()
  const [data, setData] = useState(dataInicial)
  const comBackup = useComBackup()
  const teoria = tipo === 'teoria'

  return (
    <DialogoFormulario
      titulo={teoria ? 'Data da teoria' : 'Registrar revisão'}
      descricao={topico.titulo}
      rotuloSalvar="Salvar"
      onSalvar={() =>
        comBackup(() => (teoria ? marcarTeoria(topico.id, data) : marcarRevisao(topico.id, data)))
      }
      onFechar={onFechar}
    >
      <div className="grid gap-2">
        <Label htmlFor={`${id}-data`}>Data</Label>
        <Input
          id={`${id}-data`}
          type="date"
          max={hoje}
          value={data}
          onChange={(e) => {
            setData(e.target.value)
          }}
        />
        {teoria && (
          <p className="text-sm text-muted-foreground">
            As próximas revisões são recalculadas a partir desta data.
          </p>
        )}
      </div>
    </DialogoFormulario>
  )
}
