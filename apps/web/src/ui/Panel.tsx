import { X } from 'lucide-react';
import { Dialog, Popover } from 'radix-ui';
import type { ReactNode } from 'react';
import { Drawer } from 'vaul';

import { usePhone } from './use-phone.js';

interface PanelProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  /** The button that opens the panel. */
  readonly trigger?: ReactNode;
  readonly children: ReactNode;
}

function Sheet({ open, onOpenChange, title, trigger, children }: PanelProps) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Drawer.Trigger asChild>{trigger}</Drawer.Trigger>}
      <Drawer.Portal>
        <Drawer.Overlay className="scrim" />
        <Drawer.Content className="sheet" aria-describedby={undefined}>
          <Drawer.Handle className="sheet-handle" />
          <div className="sheet-head">
            <Drawer.Title>{title}</Drawer.Title>
            <Drawer.Close className="icon-button" aria-label="Close">
              <X aria-hidden="true" />
            </Drawer.Close>
          </div>
          <div className="sheet-body">{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** A small panel under its button on a desktop, and a sheet from the bottom on a phone. */
export function PopPanel(props: PanelProps & { readonly align?: 'start' | 'end' }) {
  const phone = usePhone();
  if (phone) return <Sheet {...props} />;
  return (
    <Popover.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Popover.Trigger asChild>{props.trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="popover"
          align={props.align ?? 'start'}
          sideOffset={8}
          collisionPadding={12}
          aria-label={props.title}
        >
          {props.children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** A column from the left edge on a desktop, and a sheet from the bottom on a phone. */
export function SidePanel(props: PanelProps) {
  const phone = usePhone();
  if (phone) return <Sheet {...props} />;
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      {props.trigger && <Dialog.Trigger asChild>{props.trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="scrim" />
        <Dialog.Content className="side-panel" aria-describedby={undefined}>
          <div className="sheet-head">
            <Dialog.Title>{props.title}</Dialog.Title>
            <Dialog.Close className="icon-button" aria-label="Close">
              <X aria-hidden="true" />
            </Dialog.Close>
          </div>
          <div className="sheet-body">{props.children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
