import type { CanvasThemeId } from '../types/project';

export interface CanvasThemeDefinition {
  id: CanvasThemeId;
  label: string;
  backgroundColor: string;
  isLight: boolean;
  swatchColor: string;
}

export const CANVAS_THEMES: CanvasThemeDefinition[] = [
  {
    id: 'black',
    label: 'Pure Black',
    backgroundColor: '#000000',
    isLight: false,
    swatchColor: '#09090b',
  },
  {
    id: 'grid',
    label: 'Math Grid',
    backgroundColor: '#0b1120',
    isLight: false,
    swatchColor: '#1e293b',
  },
  {
    id: 'blackboard',
    label: 'Blackboard',
    backgroundColor: '#132a1c',
    isLight: false,
    swatchColor: '#1b4332',
  },
  {
    id: 'slate',
    label: 'Deep Slate',
    backgroundColor: '#0f172a',
    isLight: false,
    swatchColor: '#1e293b',
  },
  {
    id: 'whiteboard',
    label: 'Whiteboard',
    backgroundColor: '#f8fafc',
    isLight: true,
    swatchColor: '#f1f5f9',
  },
];

export function getCanvasThemeDef(id?: CanvasThemeId): CanvasThemeDefinition {
  return CANVAS_THEMES.find((t) => t.id === id) ?? CANVAS_THEMES[0];
}
