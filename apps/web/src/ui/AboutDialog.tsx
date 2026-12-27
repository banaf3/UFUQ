import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';

/** Where the sky comes from. The licences ask for these credits to stay with the work. */
export function AboutDialog({ attributions }: { readonly attributions: readonly string[] }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className="text-button">About and credits</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="scrim" />
        <Dialog.Content className="dialog about-dialog" aria-describedby={undefined}>
          <Dialog.Title>About UFUQ</Dialog.Title>
          <p>
            UFUQ teaches how to find al-Jady, true north and the Qibla from the stars, using the
            star figures of the Arabian tradition. The sky is calculated for the city and time you
            choose.
          </p>
          <p>
            Al-Jady stays within a degree of true north. Use the Qibla you find here for learning,
            and confirm it with a trusted source before you rely on it.
          </p>
          <h3>Credits</h3>
          <ul>
            {attributions.map((credit) => (
              <li key={credit}>{credit}</li>
            ))}
            <li>Fonts: Readex Pro and Tajawal (SIL Open Font License 1.1).</li>
          </ul>
          <Dialog.Close className="icon-button dialog-close" aria-label="Close">
            <X aria-hidden="true" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
