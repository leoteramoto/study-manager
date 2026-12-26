import { useId, useMemo, useState } from 'react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { criarTopicosDaLista } from '@/db/topicosRepositorio'
import type { Materia } from '@/db/tipos'
import { interpretarLista, LIMITES_TOPICO } from '@/domain/topicos'
import { DialogoFormulario } from './DialogoFormulario'

interface Props {
  materia: Materia
  /** Títulos que a matéria já tem, inclusive os arquivados. */
  existentes: readonly string[]
  onFechar: () => void
}

function contar(quantidade: number): string {
  return quantidade === 1 ? '1 tópico' : `${quantidade} tópicos`
}

/** Colar vários tópicos, um por linha, com o aviso do que será ignorado (RN64). */
export function DialogoLista({ materia, existentes, onFechar }: Props) {
  const id = useId()
  const [texto, setTexto] = useState('')
  const { novos, repetidos, longos } = useMemo(
    () => interpretarLista(texto, existentes),
    [texto, existentes],
  )

  return (
    <DialogoFormulario
      titulo="Colar lista de tópicos"
      descricao={`Um tópico por linha. Eles entram no fim da lista de ${materia.nome}, na ordem colada.`}
      rotuloSalvar={novos.length === 0 ? 'Adicionar' : `Adicionar ${contar(novos.length)}`}
      desabilitado={novos.length === 0}
      onSalvar={() => criarTopicosDaLista(materia.id, texto)}
      onFechar={onFechar}
    >
      <div className="grid gap-2">
        <Label htmlFor={`${id}-lista`}>Tópicos</Label>
        <Textarea
          id={`${id}-lista`}
          rows={8}
          className="max-h-[40svh]"
          value={texto}
          aria-describedby={`${id}-aviso`}
          onChange={(e) => {
            setTexto(e.target.value)
          }}
        />
        <div id={`${id}-aviso`} role="status" className="grid gap-1 text-sm wrap-break-word">
          {repetidos.length > 0 && (
            <p>
              {contar(repetidos.length)} já {repetidos.length === 1 ? 'existe' : 'existem'} ou se
              repete{repetidos.length === 1 ? '' : 'm'} na lista e não{' '}
              {repetidos.length === 1 ? 'será adicionado' : 'serão adicionados'}, como &quot;
              {repetidos[0]}&quot;.
            </p>
          )}
          {longos.length > 0 && (
            <p>
              {contar(longos.length)} com mais de {LIMITES_TOPICO.titulo} caracteres não{' '}
              {longos.length === 1 ? 'será adicionado' : 'serão adicionados'}.
            </p>
          )}
        </div>
      </div>
    </DialogoFormulario>
  )
}
