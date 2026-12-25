import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { ResumoEdital } from '@/domain/edital'

interface Props {
  resultado: ResumoEdital & { nadaMudou: boolean }
  onFechar: () => void
}

/** O que a importação mudou. */
export function ResultadoEdital({ resultado, onFechar }: Props) {
  const { nadaMudou, materiasNovas, materiasRenomeadas, arquivadas } = resultado
  return (
    <Dialog
      open
      onOpenChange={(aberto) => {
        if (!aberto) onFechar()
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{nadaMudou ? 'Nada novo neste edital' : 'Edital importado'}</DialogTitle>
          <DialogDescription>
            {nadaMudou
              ? 'Este arquivo já tinha sido importado. Nenhum dado foi alterado.'
              : 'Nenhum estudo registrado foi alterado.'}
          </DialogDescription>
        </DialogHeader>
        {!nadaMudou && (
          <div className="grid gap-3 text-sm wrap-break-word">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted-foreground">Matérias novas</dt>
              <dd>{materiasNovas.length}</dd>
              <dt className="text-muted-foreground">Matérias renomeadas</dt>
              <dd>{materiasRenomeadas.length === 0 ? 0 : materiasRenomeadas.join('; ')}</dd>
              <dt className="text-muted-foreground">Tópicos novos</dt>
              <dd>{resultado.topicosNovos}</dd>
              <dt className="text-muted-foreground">Tópicos atualizados</dt>
              <dd>{resultado.topicosAlterados}</dd>
            </dl>
            {arquivadas.length > 0 && (
              <p>Continuam arquivadas: {arquivadas.join(', ')}. Desarquive-as no Cadastro.</p>
            )}
            {materiasNovas.length > 0 && (
              <p>
                As matérias novas ainda não estão no planejamento. Para estudá-las, adicione-as na{' '}
                <Link to="/" className="font-medium underline underline-offset-4">
                  tela Principal
                </Link>
                , em &quot;Editar planejamento&quot;.
              </p>
            )}
          </div>
        )}
        <DialogFooter>
          <Button onClick={onFechar}>Concluir</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
