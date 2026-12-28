/**
 * Account-reactivated notification.
 * Informs the user access is restored.
 */
import * as React from 'react';

import { DataSection, FieldRow, MailLayout, Paragraph } from './MailLayout';

export interface AccountReactivatedProps {
  name: string;
  loginName: string;
  loginUrl: string;
}

export function AccountReactivatedEmail({
  name,
  loginName,
  loginUrl,
}: AccountReactivatedProps): React.ReactElement {
  return (
    <MailLayout
      preview="Twoje konto w myfleet jest znów aktywne"
      overline="Twoje konto"
      title="Konto reaktywowane"
      badge={{ tone: 'success', label: 'Aktywne' }}
      cta={{ href: loginUrl, label: 'Zaloguj się' }}
    >
      <Paragraph>Witaj {name},</Paragraph>
      <Paragraph>
        Twoje konto w systemie myfleet zostało ponownie aktywowane. Możesz
        znów się zalogować.
      </Paragraph>

      <DataSection heading="Konto">
        <FieldRow label="Login" value={loginName} />
      </DataSection>
    </MailLayout>
  );
}

export default AccountReactivatedEmail;
