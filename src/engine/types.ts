export type BasicResourceKey = 'water' | 'electric' | 'human' | 'material';
export type AdvancedResourceKey = 'oil' | 'tech' | 'money';
export type ResourceKey = BasicResourceKey | AdvancedResourceKey;

export type SkillKey = 'economy' | 'health' | 'tech' | 'community';

export type Category =
  | 'อาหาร'
  | 'พลังงาน'
  | 'โลจิสติกส์'
  | 'การค้า'
  | 'สุขภาพ'
  | 'มลพิษ';

export type StarLevel = 1 | 2 | 3;

export type GreenSkillType = '1ap' | '2ap' | '1ap_res' | 'passive';

export type ResourceBag = Partial<Record<ResourceKey, number>>;

export interface CardDef {
  id: number;
  star: StarLevel;
  vp: number;
  skillPt: number;
  category: Category;
  frontName: string;
  backName: string;
  debuffDesc: string;
  backDesc: string;
  skillType: GreenSkillType;
  cost: ResourceBag;
  skillReqs?: Partial<Record<SkillKey, number>>;
  noSkillPenalty?: ResourceBag;
  noSkillDesc?: string;
  tuckReq?: ResourceBag;
  frontImage: string;
  backImage: string;
  produces?: ResourceKey[];
  /** Extra human/basic pay needed when activating green card (ID 10, 12, 13, 14) */
  tapExtraCost?: {
    fixed?: ResourceBag;
    anyBasicCount?: number;
  };
  /** Flexible resource choices when activating green card */
  tapChoice?: {
    allowed: ResourceKey[];
    count: number;
    allowDuplicate: boolean;
  };
  /** Special green action flags */
  isShieldAction?: boolean; // ID 20
  isSmartCityAi?: boolean; // ID 31
}

export interface GreenCardInstance {
  id: number;
  tapped: boolean;
  tucked: Partial<Record<ResourceKey, number>>;
}

export interface PlayerState {
  id: string;
  name: string;
  colorIdx: number; // 0..3
  isBot: boolean;
  vp: number; // Base VP (Solved + First-Mover)
  skillPt: number;
  res: Record<ResourceKey, number>;
  skills: Record<SkillKey, number>; // 0..3
  redCards: number[]; // Card IDs
  greenCards: GreenCardInstance[];
  ignoredDebuffs: number[]; // Health Lv.2-3
  nextTurnShielded: number[]; // ID 20 output
  activeShielded: number[]; // ID 20 active this turn
  setupResPicked: number; // 0..2
  setupResTypes: BasicResourceKey[]; // Track distinct basic picks in setup
}

export interface TurnState {
  ap: number;
  maxAp: number;
  farmedTypes: ResourceKey[];
  receivedResTypes: ResourceKey[]; // Track for ID 23 debuff
  farmCount: number;
  greenTapCount: number;
  usedEconLv1: boolean;
  usedEconLv2: boolean;
  usedTechLv2: boolean;
  usedTechLv3: boolean;
  gainedId17ApThisTurn: boolean;
  endPhaseStep: null | 'discard' | 'refill';
}

export interface GameState {
  status: 'lobby' | 'setup' | 'playing' | 'ended';
  mode: 'local' | 'online';
  roomCode: string;
  hostId: string;
  players: PlayerState[];
  targetVp: 16 | 14 | 12;
  setupStage: 'resources' | 'snake_draft';
  draftOrder: number[];
  draftStep: number;
  currentPlayerIdx: number;
  turnNumber: number;
  finalRoundTriggeredBy: number | null;
  supply: Record<ResourceKey, number>;
  decks: { 1: number[]; 2: number[]; 3: number[] };
  market: { 1: number[]; 2: number[]; 3: number[] };
  firstMover: Record<SkillKey, string | null>;
  turn: TurnState;
  logs: string[];
  solvedHistory: Array<{ turn: number; playerId: string; cardId: number }>;
}

export interface PlayerConfig {
  id?: string;
  name: string;
  isBot: boolean;
  colorIdx?: number;
}

export interface CostBreakdownItem {
  source: string;
  cardId?: number;
  additions: ResourceBag;
  type: 'debuff' | 'no_skill' | 'global_no_skill';
}

export interface EffectiveCostResult {
  base: ResourceBag;
  total: Record<ResourceKey, number>;
  surcharges: CostBreakdownItem[];
  hasSurcharge: boolean;
  meetsSkillReq: boolean;
}

export interface SolvePaymentPlan {
  pay: Record<ResourceKey, number>;
  usedHealthSwap?: { from: 'water' | 'human'; to: 'water' | 'human' };
  usedTechSwap?: { from: 'electric' | 'material'; to: 'electric' | 'material' };
  moneySubstitutedBasics?: number; // how many basic tokens replaced by money (2 per money)
}

export interface EndgameScoreBreakdown {
  playerId: string;
  baseVp: number;
  endgameBonus: number;
  bonusDetails: Array<{ cardId: number; label: string; vp: number }>;
  unresolvedPenalty: number;
  totalVp: number;
  totalSkillLevels: number;
  remainingAdvanced: number;
  remainingBasic: number;
}

export interface ActionCheckResult {
  allowed: boolean;
  reason?: string;
}

export interface TapCardOptions {
  /** Basic resources paid for ID 12 ("จ่ายของทั่วไป 3 ชิ้น") */
  payBasic?: Partial<Record<BasicResourceKey, number>>;
  /** Chosen resources for ID 10, 19, 23, 24 */
  pickResources?: Partial<Record<BasicResourceKey, number>>;
  /** Chosen red card ID to shield next turn for ID 20 */
  shieldCardId?: number;
  /** For ID 31 Smart City AI: list of green card IDs to trigger for free (sum of stars <= 3) */
  freeTriggerIds?: number[];
  /** Per-card options when triggered via ID 31 */
  freeTriggerOptions?: Record<number, Omit<TapCardOptions, 'freeTriggerIds' | 'freeTriggerOptions'>>;
}
