import { CircleUserRound } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

import type { AccountUserV1 } from '@ufuq/contracts';

/** The signed-in learner's menu. */
export function AccountMenu({
  user,
  onProgress,
  onReset,
  onSignOut,
}: {
  readonly user: AccountUserV1;
  readonly onProgress: () => void;
  readonly onReset: () => void;
  readonly onSignOut: () => void;
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="icon-button" aria-label={`Account: ${user.name}`}>
        <CircleUserRound aria-hidden="true" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align="end" sideOffset={8} collisionPadding={12}>
          <DropdownMenu.Label>
            {user.name}
            <small>{user.email}</small>
          </DropdownMenu.Label>
          <DropdownMenu.Item onSelect={onProgress}>My progress</DropdownMenu.Item>
          <DropdownMenu.Item onSelect={onReset}>Reset progress</DropdownMenu.Item>
          <DropdownMenu.Item onSelect={onSignOut}>Sign out</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
