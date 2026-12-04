// The plan (2D) view and the pure model of hand-placed objects. The editor workspace (`features/template-editor`) hosts them.
export { MapCanvas, type MapCanvasProps, type MapTool } from './components/MapCanvas';
export {
  arrayPlaced,
  copyPlaced,
  MAX_PLACED,
  placedOf,
  placeObject,
  removePlaced,
  replaceKind,
  updatePlaced,
  withPlaced,
  type PlacedAppear,
  type PlacedObject,
} from './lib/map-model';
export { clearMapDraft, loadMapDraft, parseMapDraft, readRawMapDraft, saveMapDraft } from './lib/map-draft-storage';
export { canRedo, canUndo, commit, redo, startHistory, undo, type History } from './lib/history';
