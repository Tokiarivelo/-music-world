import type { StoreTemplate, Template } from '@/templates/generated';
import { useT } from '@/i18n';
import { BUILTIN_THUMBNAILS } from '../consts/template-store.consts';
import { TemplatePreview } from './TemplatePreview';

interface TemplateThumbnailProps {
  /** A store template: its stored thumbnail is shown. */
  item?: Pick<StoreTemplate, 'thumbnailUrl' | 'template'>;
  /** A template without a store entry (the built-in default): the palette preview is drawn. */
  template?: Template;
}

/** The thumbnail of a template: the stored image, or a palette preview drawn on a canvas when there is none. */
export function TemplateThumbnail({ item, template }: TemplateThumbnailProps) {
  const t = useT('store');
  const shown = item?.template ?? template;
  if (!shown) return null;
  const src = item?.thumbnailUrl ?? (item ? undefined : BUILTIN_THUMBNAILS[shown.id]);
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- same-origin API image, already small (≤ 128 KB)
      <img
        src={src}
        alt={t('previewAlt', { name: shown.name })}
        width={256}
        height={256}
        className="aspect-square w-full rounded object-cover"
      />
    );
  }
  return <TemplatePreview template={shown} />;
}
