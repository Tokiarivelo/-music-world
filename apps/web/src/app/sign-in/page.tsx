import { SignInForm } from '@/features/auth';

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col items-center justify-center p-4 sm:p-6">
      <SignInForm failed={error !== undefined} />
    </main>
  );
}
