export type Vec3 = [number, number, number];

export type BiomeId = 'sanctuary' | 'sunlit-meadows' | 'coral-lagoon' | 'cloudtop-ruins';

export type CatId = 'pip' | 'bruno' | 'zephyr' | 'marina';

export type ActorId = 'explorer' | CatId;

export type AbilityTag = 'squeeze' | 'heavy' | 'push' | 'glide' | 'swim' | 'crank';

export type PlatformStyle = 'grass' | 'stone' | 'wood' | 'bridge' | 'sand' | 'cloud' | 'water' | 'gate';

export interface PlatformDef {
  id: string;
  /** Center X, top surface Y, center Z */
  position: Vec3;
  /** Width (X), Depth (Z) */
  size: [number, number];
  /** Vertical depth extending downward from top surface Y */
  thickness: number;
  style: PlatformStyle;
  /** Optional signal ID required for this platform/bridge to be solid/extended */
  requiresSignal?: string;
  /** If true, platform is solid by default and retracts/opens when signal is active */
  invertedSignal?: boolean;
  /** Offset applied smoothly when activated (e.g. gate lowering or lift rising) */
  moveOffset?: Vec3;
  /** Blocks horizontal movement at its height (walls, fences, closed gates) */
  isWall?: boolean;
  /** Water surface: non-swimmers get bubble-rescued, swimmers can traverse */
  isWater?: boolean;
}

export interface VentDef {
  id: string;
  entryA: Vec3;
  entryB: Vec3;
  style?: 'log' | 'stone-pipe' | 'hedge';
  requiresSignal?: string;
}

export interface CrateDef {
  id: string;
  /** Resting floor center X, Y, Z */
  position: Vec3;
  size?: number;
  heavy: boolean;
}

export interface PlateDef {
  id: string;
  position: Vec3;
  radius?: number;
  signalId: string;
  /** True requires Bruno (heavy) or a crate; false triggers on any character */
  requiresHeavy: boolean;
  /** If true, stays permanently active once triggered */
  latch?: boolean;
  color?: string;
}

export interface SwitchDef {
  id: string;
  position: Vec3;
  signalId: string;
  kind: 'paw-button' | 'crank' | 'wind-chime';
  requiredAbility?: AbilityTag;
  label?: string;
}

export interface UpdraftDef {
  id: string;
  /** Base floor center X, Y, Z */
  position: Vec3;
  radius: number;
  height: number;
  requiresSignal?: string;
}

export interface TreatDef {
  id: string;
  position: Vec3;
}

export interface RescueCatDef {
  catId: CatId;
  position: Vec3;
  greeting: string;
}

export interface PortalDef {
  id: string;
  position: Vec3;
  targetLevelId?: string;
  label: string;
  subtitle?: string;
  color: string;
  lockedReason?: string;
  requiredCompletedLevelId?: string;
}

export interface GoalDef {
  position: Vec3;
  requiresSignal?: string;
}

export interface SignalGateDef {
  outputSignal: string;
  requireAll: string[];
}

export type PropKind =
  | 'tree'
  | 'pine'
  | 'bush'
  | 'flower-patch'
  | 'rock'
  | 'lantern'
  | 'lighthouse'
  | 'cat-house'
  | 'signpost'
  | 'waterfall'
  | 'windmill'
  | 'arch';

export interface PropDef {
  kind: PropKind;
  position: Vec3;
  scale?: number;
  rotationY?: number;
  color?: string;
}

export interface HintStepDef {
  id: string;
  completeWhenSignal?: string;
  completeWhenCatUnlocked?: CatId;
  recommendedActor: ActorId;
  tier1Focus: Vec3;
  tier2Tip: string;
  tier3Target: Vec3;
}

export interface LevelDef {
  id: string;
  name: string;
  subtitle: string;
  biome: BiomeId;
  isHub?: boolean;
  /** Initial unlocked actors available on entering this level (merged with global unlocks) */
  starterActors: ActorId[];
  spawnPoint: Vec3;
  /** Lower Y boundary triggering a gentle bubble rescue */
  fallY: number;
  /** Optional initial camera yaw in radians */
  cameraYaw?: number;
  platforms: PlatformDef[];
  vents?: VentDef[];
  crates?: CrateDef[];
  plates?: PlateDef[];
  switches?: SwitchDef[];
  updrafts?: UpdraftDef[];
  signalGates?: SignalGateDef[];
  treats?: TreatDef[];
  rescueCats?: RescueCatDef[];
  portals?: PortalDef[];
  goal?: GoalDef;
  props?: PropDef[];
  hints?: HintStepDef[];
}
