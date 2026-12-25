import { useId, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { criarTopico, editarTopico } from '@/db/topicosRepositorio'
import type { Materia, Prioridade, Topico } from '@/db/tipos'
import { LIMITES_TOPICO, PRIORIDADES } from '@/domain/topicos'
import { CLASSE_SELECT } from '@/lib/estilos'
import { DialogoFormulario } from './DialogoFormulario'

type Props = { onFechar: () => void } & (
  { materia: Materia; topico?: undefined } | { materia?: undefined; topico: Topico }
)

const ROTULOS: Record<Prioridade, string> = { alta: 'Alta', media: 'Média', baixa: 'Baixa' }

/** Criar ou editar um tópico (RN64, RN65). */
export function DialogoTopico({ materia, topico, onFechar }: Props) {
  const id = useId()
  const [titulo, setTitulo] = useState(topico?.titulo ?? '')
  const [codigo, setCodigo] = useState(topico?.codigo ?? '')
  const [prioridade, setPrioridade] = useState<Prioridade | null>(topico?.prioridade ?? null)

  return (
    <DialogoFormulario
      titulo={topico ? 'Editar tópico' : 'Novo tópico'}
      descricao={
        topico
          ? 'A teoria e as revisões já marcadas não mudam.'
          : `O tópico entra no fim da lista de ${materia.nome}.`
      }
      rotuloSalvar={topico ? 'Salvar' : 'Criar tópico'}
      onSalvar={() => {
        const dados = { titulo, codigo, prioridade }
        return topico ? editarTopico(topico.id, dados) : criarTopico(materia.id, dados)
      }}
      onFechar={onFechar}
    >
      <div className="grid gap-2">
        <Label htmlFor={`${id}-titulo`}>Título</Label>
        <Textarea
          id={`${id}-titulo`}
          rows={2}
          value={titulo}
          maxLength={LIMITES_TOPICO.titulo}
          onChange={(e) => {
            setTitulo(e.target.value)
          }}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-codigo`}>Código (opcional)</Label>
          <Input
            id={`${id}-codigo`}
            autoComplete="off"
            placeholder="Ex.: 5.7"
            value={codigo}
            maxLength={LIMITES_TOPICO.codigo}
            onChange={(e) => {
              setCodigo(e.target.value)
            }}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-prioridade`}>Prioridade (opcional)</Label>
          <select
            id={`${id}-prioridade`}
            className={CLASSE_SELECT}
            value={prioridade ?? ''}
            onChange={(e) => {
              setPrioridade(PRIORIDADES.find((p) => p === e.target.value) ?? null)
            }}
          >
            <option value="">Sem prioridade</option>
            {PRIORIDADES.map((p) => (
              <option key={p} value={p}>
                {ROTULOS[p]}
              </option>
            ))}
          </select>
        </div>
      </div>
    </DialogoFormulario>
  )
}
