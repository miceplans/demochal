import type { ReactNode } from 'react';
import { BizShell } from '@/components/biz/BizShell';
import { BizAccessGate } from '@/components/biz/BizAccessGate';
import { noIndexMetadata } from '@/lib/seo';

export const metadata = noIndexMetadata;

export default function BizConsoleLayout({ children }: { children: ReactNode }) {
  return (
    <BizAccessGate>
      <BizShell>{children}</BizShell>
    </BizAccessGate>
  );
}
