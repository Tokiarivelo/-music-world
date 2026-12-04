'use client';

import { useT } from '@/i18n';
import { BUILTIN_KINDS } from '../consts/template-editor.consts';

type Builtin = (typeof BUILTIN_KINDS)[number];
const isBuiltin = (kind: string): kind is Builtin => (BUILTIN_KINDS as readonly string[]).includes(kind);

/** The plain name of an object kind: "Building" for a shape, the recipe's own name for `recipe:<name>`. */
export function useKindLabel(): (kind: string) => string {
  const t = useT('editor');
  return (kind) => (kind.startsWith('recipe:') ? kind.slice('recipe:'.length) : isBuiltin(kind) ? t(`kind.${kind}`) : kind);
}
