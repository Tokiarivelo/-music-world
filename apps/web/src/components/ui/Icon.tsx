import {
  Activity,
  Captions,
  Check,
  Ellipsis,
  Glasses,
  Globe,
  Keyboard,
  Layers,
  Library,
  ListMusic,
  Maximize,
  Menu,
  Map as MapIcon,
  PanelLeft,
  Redo2,
  Undo2,
  Box,
  Trash2,
  Copy,
  MousePointer2,
  MicVocal,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Search,
  Settings,
  ShieldCheck,
  Shuffle,
  SkipBack,
  SkipForward,
  Store,
  Upload,
  Volume2,
  X,
  type LucideIcon,
} from 'lucide-react';

/** Names used by the interface, mapped to Lucide (ISC licence). Add a name here, never an inline `<svg>` in a feature. */
const ICONS = {
  play: Play,
  pause: Pause,
  prev: SkipBack,
  next: SkipForward,
  volume: Volume2,
  search: Search,
  plus: Plus,
  close: X,
  check: Check,
  library: Library,
  store: Store,
  create: Pencil,
  more: Ellipsis,
  studio: ShieldCheck,
  shuffle: Shuffle,
  repeat: Repeat,
  queue: ListMusic,
  lyrics: MicVocal,
  world: Globe,
  analysis: Activity,
  upload: Upload,
  vr: Glasses,
  fullscreen: Maximize,
  settings: Settings,
  layers: Layers,
  keyboard: Keyboard,
  captions: Captions,
  menu: Menu,
  sidebar: PanelLeft,
  map: MapIcon,
  undo: Undo2,
  redo: Redo2,
  cube: Box,
  trash: Trash2,
  copy: Copy,
  pointer: MousePointer2,
} as const satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

/** Transport glyphs read better solid. */
const SOLID: ReadonlySet<IconName> = new Set<IconName>(['play', 'pause', 'prev', 'next']);

/** Decorative icon (`aria-hidden`): the control that holds it carries the accessible name. Inherits `currentColor`. */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const Glyph = ICONS[name];
  return <Glyph aria-hidden="true" focusable="false" size={size} strokeWidth={1.8} fill={SOLID.has(name) ? 'currentColor' : 'none'} />;
}
