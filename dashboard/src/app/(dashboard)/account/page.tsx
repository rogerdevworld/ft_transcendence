import PageContainer from '@/components/layout/page-container';
import { AccountSettings } from '@/features/account/components/account-settings';

export const metadata = {
  title: 'Dashboard: Account'
};

export default function AccountPage() {
  return (
    <PageContainer
      pageTitle='Mi cuenta'
      pageDescription='Gestiona tu perfil personal y los ajustes de tu cuenta.'
    >
      <AccountSettings />
    </PageContainer>
  );
}
