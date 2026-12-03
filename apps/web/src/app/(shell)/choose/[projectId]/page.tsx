import { TemplateChoicePage } from '@/features/upload';

interface ChoosePageProps {
  params: Promise<{ projectId: string }>;
}

export default async function ChooseTemplatePage({ params }: ChoosePageProps) {
  const { projectId } = await params;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col gap-4 p-4 sm:p-6">
      <TemplateChoicePage projectId={projectId} />
    </main>
  );
}
