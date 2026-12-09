export type EasingType = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';

export type AnimatableProperty =
  | 'x'
  | 'y'
  | 'scaleX'
  | 'scaleY'
  | 'rotation'
  | 'opacity'
  | 'volume';

export interface Keyframe {
  id: string;
  /** Time offset relative to the start of the clip in seconds */
  time: number;
  value: number;
  easing: EasingType;
}

export type KeyframeMap = Partial<Record<AnimatableProperty, Keyframe[]>>;

export interface TransformState {
  /** Offset X in project pixels from center */
  x: number;
  /** Offset Y in project pixels from center */
  y: number;
  scaleX: number;
  scaleY: number;
  /** Rotation in degrees */
  rotation: number;
  /** 0.0 to 1.0 */
  opacity: number;
}

export interface AudioState {
  /** 0.0 to 2.0 (1.0 = 100%) */
  volume: number;
  muted: boolean;
  fadeIn: number;
  fadeOut: number;
}

export type MediaKind = 'video' | 'audio' | 'image';

export interface MediaAsset {
  id: string;
  name: string;
  filePath: string;
  kind: MediaKind;
  /** Duration in seconds (default 5s for images) */
  duration: number;
  width?: number;
  height?: number;
  fps?: number;
  hasAudio?: boolean;
  thumbnailDataUrl?: string;
}

export type ManimAuthorMode = 'preset' | 'code' | 'ai';

export interface ContentBounds {
  /** Normalized 0..1 relative to video frame */
  x: number;
  y: number;
  width: number;
  height: number;
}

export type EquationHighlightMode = 'none' | 'color' | 'pulse' | 'box' | 'glow';

export interface EquationStep {
  id: string;
  latex: string;
  highlight: EquationHighlightMode;
  color?: string;
  /** Legacy total step duration (seconds) */
  duration?: number;
  inDuration?: number;
  holdDuration?: number;
  outDuration?: number;
  speed?: number;
}

export type ManimParamValue =
  | string
  | number
  | boolean
  | EquationStep[];

export interface ManimClipConfig {
  mode: ManimAuthorMode;
  presetId?: string;
  params?: Record<string, ManimParamValue>;
  code: string;
  prompt?: string;
  cacheKey?: string;
  outputPath?: string;
  contentBounds?: ContentBounds;
  renderStatus: 'idle' | 'rendering' | 'ready' | 'error';
  lastError?: string;
  errorLine?: number;
  rawLog?: string;
}

export type ClipKind = 'video' | 'audio' | 'image' | 'manim' | 'text';

export type TransitionKind =
  | 'fade'
  | 'dissolve'
  | 'blur_dissolve'
  | 'zoom_in'
  | 'zoom_out'
  | 'slide_left'
  | 'slide_right'
  | 'slide_up'
  | 'slide_down'
  | 'flash'
  | 'manim_transform_matching_tex'
  | 'manim_replacement_transform'
  | 'manim_write_unwrite';

export type TransitionPlacement = 'start' | 'end' | 'between';

export interface TimelineTransition {
  id: string;
  trackId: string;
  kind: TransitionKind;
  name: string;
  placement: TransitionPlacement;
  leftClipId?: string;
  rightClipId?: string;
  /** Timeline start time in seconds */
  startTime: number;
  /** Transition duration in seconds */
  duration: number;
  /** Optional rendered Manim morph video path for math morph transitions */
  renderedMorphPath?: string;
  morphStatus?: 'idle' | 'rendering' | 'ready' | 'error';
}

export interface TextOverlayConfig {
  text: string;
  fontSize: number;
  color: string;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold';
  textAlign?: 'left' | 'center' | 'right';
  bgEnabled?: boolean;
  bgColor?: string;
  bgOpacity?: number;
  outlineEnabled?: boolean;
}

export interface TimelineClip {
  id: string;
  trackId: string;
  kind: ClipKind;
  name: string;
  /** Reference to MediaAsset.id for video/audio/image clips */
  assetId?: string;
  /** Start time on timeline in seconds */
  startTime: number;
  /** Visible duration on timeline in seconds */
  duration: number;
  /** In-point offset within the source media in seconds */
  sourceIn: number;
  /** Playback speed multiplier (default 1.0) */
  speed: number;
  /** When true, clip is muted/hidden from preview and export */
  disabled?: boolean;
  transform: TransformState;
  audio: AudioState;
  keyframes: KeyframeMap;
  manim?: ManimClipConfig;
  textOverlay?: TextOverlayConfig;
}

export type TrackKind = 'video' | 'overlay' | 'audio';

export interface TimelineTrack {
  id: string;
  name: string;
  kind: TrackKind;
  order: number;
  muted: boolean;
  hidden: boolean;
  locked: boolean;
  clipIds: string[];
}

export type CanvasThemeId = 'black' | 'grid' | 'blackboard' | 'slate' | 'whiteboard';

export interface ProjectSettings {
  name: string;
  width: number;
  height: number;
  fps: number;
  /** Total timeline ruler / project duration in seconds */
  duration: number;
  backgroundColor: string;
  canvasTheme?: CanvasThemeId;
  /** Automatically lower non-voiceover audio when Track A1 / Voiceover clips play */
  autoDucking?: boolean;
  duckingLevel?: number;
}

export interface TimelineMarker {
  id: string;
  /** Time position on timeline in seconds */
  time: number;
  label: string;
  color?: string;
}

export interface ProjectData {
  schemaVersion: 1;
  settings: ProjectSettings;
  assets: Record<string, MediaAsset>;
  tracks: Record<string, TimelineTrack>;
  trackOrder: string[];
  clips: Record<string, TimelineClip>;
  transitions?: Record<string, TimelineTransition>;
  markers?: TimelineMarker[];
}

export interface ProjectDocument {
  filePath: string | null;
  dirty: boolean;
  data: ProjectData;
}
