import type { TransitionKind } from '../types/project';

export interface TransitionPreset {
  kind: TransitionKind;
  name: string;
  category: 'video' | 'manim';
  description: string;
  defaultDuration: number;
}

export const TRANSITION_PRESETS: TransitionPreset[] = [
  // Video & Overlay Transitions
  {
    kind: 'fade',
    name: 'Fade',
    category: 'video',
    description: 'Smooth opacity fade in/out or cross-fade',
    defaultDuration: 1.0,
  },
  {
    kind: 'dissolve',
    name: 'Dissolve',
    category: 'video',
    description: 'Classic soft blend between two clips',
    defaultDuration: 1.0,
  },
  {
    kind: 'blur_dissolve',
    name: 'Blur Dissolve',
    category: 'video',
    description: 'Dreamy Gaussian blur cross-dissolve',
    defaultDuration: 1.0,
  },
  {
    kind: 'zoom_in',
    name: 'Zoom In',
    category: 'video',
    description: 'Dynamic punch-in scale transition',
    defaultDuration: 0.8,
  },
  {
    kind: 'zoom_out',
    name: 'Zoom Out',
    category: 'video',
    description: 'Smooth pull-back scale transition',
    defaultDuration: 0.8,
  },
  {
    kind: 'slide_left',
    name: 'Slide Left',
    category: 'video',
    description: 'Slide incoming clip from right to left',
    defaultDuration: 0.8,
  },
  {
    kind: 'slide_right',
    name: 'Slide Right',
    category: 'video',
    description: 'Slide incoming clip from left to right',
    defaultDuration: 0.8,
  },
  {
    kind: 'slide_up',
    name: 'Slide Up',
    category: 'video',
    description: 'Slide incoming clip upward',
    defaultDuration: 0.8,
  },
  {
    kind: 'slide_down',
    name: 'Slide Down',
    category: 'video',
    description: 'Slide incoming clip downward',
    defaultDuration: 0.8,
  },
  {
    kind: 'flash',
    name: 'Flash',
    category: 'video',
    description: 'Bright white flash cut between clips',
    defaultDuration: 0.6,
  },
  // Math Morph Transitions (Manim)
  {
    kind: 'manim_transform_matching_tex',
    name: 'TransformMatchingTex (Equation Morph)',
    category: 'manim',
    description: 'Auto-split LaTeX tokens so matching symbols fly smoothly',
    defaultDuration: 1.4,
  },
  {
    kind: 'manim_replacement_transform',
    name: 'ReplacementTransform (Shape Morph)',
    category: 'manim',
    description: 'Smooth geometric morph between shapes or formulas',
    defaultDuration: 1.2,
  },
  {
    kind: 'manim_write_unwrite',
    name: 'Write / Unwrite Reveal',
    category: 'manim',
    description: 'Hand-drawn pen unwrite & write reveal',
    defaultDuration: 1.2,
  },
];
