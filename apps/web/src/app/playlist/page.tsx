import { redirect } from 'next/navigation';

/** The playlist now lives on the library home (ui-redesign U4); the old route stays valid for saved links. */
export default function Page(): never {
  redirect('/');
}
