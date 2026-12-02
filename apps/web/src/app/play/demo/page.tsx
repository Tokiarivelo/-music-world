import { isPlanId } from '@/engine/base-plan';
import { DemoPlayback } from '@/features/player';

export default async function DemoPlayPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string | string[]; plan?: string | string[] }>;
}) {
  const { template, plan } = await searchParams;
  return (
    <main className="h-dvh w-full">
      <DemoPlayback storeTemplateId={typeof template === 'string' ? template : null} planId={typeof plan === 'string' && isPlanId(plan) ? plan : null} />
    </main>
  );
}
