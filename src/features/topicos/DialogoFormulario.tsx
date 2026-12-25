import { useState, type ReactNode, type SyntheticEvent } from 'react'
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
import { mensagemDeErro } from '@/db/erros'

interface Props {
  titulo: string
  descricao: string
  rotuloSalvar: string
  desabilitado?: boolean
  /** Chamado de forma síncrona no envio. Com erro ou `false`, continua aberto. */
  onSalvar: () => Promise<unknown>
  onFechar: () => void
  children: ReactNode
}

/** Diálogo com formulário curto: envia, mostra o erro ou fecha. */
export function DialogoFormulario({
  titulo,
  descricao,
  rotuloSalvar,
  desabilitado = false,
  onSalvar,
  onFechar,
  children,
}: Props) {
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  async function salvar(evento: SyntheticEvent) {
    evento.preventDefault()
    setErro(null)
    setSalvando(true)
    try {
      if ((await onSalvar()) !== false) onFechar()
    } catch (e) {
      setErro(mensagemDeErro(e))
      setSalvando(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(aberto) => {
        if (!aberto) onFechar()
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <form
          noValidate
          className="grid min-w-0 gap-4"
          onSubmit={(e) => {
            void salvar(e)
          }}
        >
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription className="wrap-break-word">{descricao}</DialogDescription>
          </DialogHeader>
          {children}
          {erro && (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={salvando || desabilitado}>
              {rotuloSalvar}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
