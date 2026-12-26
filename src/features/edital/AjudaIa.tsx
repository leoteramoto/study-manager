import { CopyIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { Conferencia } from '@/domain/leitorEdital/conferencia'
import { lerRespostaIa, montarPedidoIa } from '@/domain/leitorEdital/ia'

/** Pedido pronto para levar a uma IA e campo para colar a resposta (RN114). */
export function AjudaIa({ onConferir }: { onConferir: (conferencia: Conferencia) => void }) {
  const id = useId()
  const [cargo, setCargo] = useState('')
  const [resposta, setResposta] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const pedido = montarPedidoIa(cargo)

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(pedido)
      setAviso('Pedido copiado.')
    } catch {
      setAviso('Não foi possível copiar. Selecione o texto do pedido e copie.')
    }
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(evento) => {
        evento.preventDefault()
        const lida = lerRespostaIa(resposta)
        if (lida.ok) onConferir(lida.valor)
        else setErro(lida.erro)
      }}
    >
      <p>
        Para um edital que o app não conseguir ler. Copie o pedido, cole numa conversa com a IA (por
        exemplo, o Claude) junto com o PDF e traga a resposta para cá. O app não envia nada sozinho.
      </p>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-cargo`}>1. Seu cargo</Label>
        <Input
          id={`${id}-cargo`}
          autoComplete="off"
          maxLength={200}
          value={cargo}
          onChange={(evento) => {
            setCargo(evento.target.value)
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-pedido`}>2. Pedido para a IA</Label>
        <Textarea id={`${id}-pedido`} className="max-h-40" readOnly value={pedido} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" onClick={() => void copiar()}>
            <CopyIcon />
            Copiar pedido
          </Button>
          <span role="status">{aviso}</span>
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-resposta`}>3. Resposta da IA</Label>
        <Textarea
          id={`${id}-resposta`}
          className="max-h-60"
          rows={5}
          value={resposta}
          onChange={(evento) => {
            setResposta(evento.target.value)
            setErro(null)
          }}
        />
        {erro && (
          <p role="alert" className="text-destructive">
            {erro}
          </p>
        )}
        <div>
          <Button type="submit" variant="outline" disabled={resposta.trim() === ''}>
            Conferir a resposta
          </Button>
        </div>
      </div>
    </form>
  )
}
