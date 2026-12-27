import { X } from 'lucide-react';

export interface NoticeMessage {
  readonly text: string;
  readonly error?: boolean;
}

/** One message over the page: what happened and what to do, dismissed by the reader. */
export function Notice({
  notice,
  onClose,
}: {
  readonly notice: NoticeMessage;
  readonly onClose: () => void;
}) {
  return (
    <div
      className={`notice-toast${notice.error ? ' problem' : ''}`}
      role={notice.error ? 'alert' : 'status'}
    >
      <p>{notice.text}</p>
      <button type="button" className="icon-button" aria-label="Dismiss" onClick={onClose}>
        <X aria-hidden="true" />
      </button>
    </div>
  );
}
