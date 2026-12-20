import type { EngineInput, RuleModule, SerializableInput } from './types';
import abilityScores from './rules/ability-scores';
import proficiency from './rules/proficiency';
import ac from './rules/ac';
import cover from './rules/cover';
import hp from './rules/hp';
import classPaladinLevel1 from './rules/class-paladin-level1';
import classPaladinLevel2 from './rules/class-paladin-level2';
import classPaladinLevel3 from './rules/class-paladin-level3';
import classPaladinLevel4 from './rules/class-paladin-level4';
import classPaladinLevel5 from './rules/class-paladin-level5';
import classPaladinLevel6 from './rules/class-paladin-level6';
import classPaladinLevel7 from './rules/class-paladin-level7';
import classPaladinDivinity from './rules/class-paladin-divinity';
import classPaladinOathRedemptionLevel3 from './rules/class-paladin-oath-redemption-level3';
import classPaladinOathRedemptionLevel4 from './rules/class-paladin-oath-redemption-level4';
import layOnHands from './rules/lay-on-hands';
import actionEconomy from './rules/action-economy';
import freeActions from './rules/free-actions';
import coreEvents from './rules/core-events';
import concentration from './rules/concentration';
import heroicInspiration from './rules/heroic-inspiration';
import attacks from './rules/attacks';
import spellcasting from './rules/spellcasting';
import paladinSmite from './rules/paladin-smite';
import divineSmite from './rules/divine-smite';
import divineFavour from './rules/divine-favour';
import bless from './rules/bless';
import thunderousSmite from './rules/thunderous-smite';
import createAndDestroyWater from './rules/create-and-destroy-water';
import sanctuary from './rules/sanctuary';
import protectionFromEvilAndGood from './rules/protection-from-evil-and-good';
import sleep from './rules/sleep';
import command from './rules/command';
import calmEmotions from './rules/calm-emotions';
import holdPerson from './rules/hold-person';
import classPaladinOathRedemptionLevel5 from './rules/class-paladin-oath-redemption-level5';
import classPaladinOathRedemptionLevel6 from './rules/class-paladin-oath-redemption-level6';
import classPaladinOathRedemptionLevel7 from './rules/class-paladin-oath-redemption-level7';
import findSteed from './rules/find-steed';
import paladinFindSteed from './rules/paladin-find-steed';
import paladinSpellsL1 from './rules/paladin-spells-l1';
import buildLock from './rules/build-lock';
import initiative from './rules/initiative';
import passiveSkills from './rules/passive-skills';
import skillChecks from './rules/skill-checks';
import simpleActions from './rules/simple-actions';
import dash from './rules/dash';
import grapple from './rules/grapple';
import shove from './rules/shove';
import conditionProne from './rules/condition-prone';
import conditionCharmed from './rules/condition-charmed';
import conditionDeafened from './rules/condition-deafened';
import conditionBlinded from './rules/condition-blinded';
import conditionPoisoned from './rules/condition-poisoned';
import conditionIncapacitated from './rules/condition-incapacitated';
import conditionGrappled from './rules/condition-grappled';
import conditionRestrained from './rules/condition-restrained';
import conditionParalyzed from './rules/condition-paralyzed';
import conditionPetrified from './rules/condition-petrified';
import conditionStunned from './rules/condition-stunned';
import conditionInvisible from './rules/condition-invisible';
import conditionUnconscious from './rules/condition-unconscious';
import conditionExhaustion from './rules/condition-exhaustion';
import conditionFrightened from './rules/condition-frightened';
import featAlert from './rules/feat-alert';
import featSentinel from './rules/feat-sentinel';
import fightingStyleGreatWeapon from './rules/fighting-style-great-weapon';
import hitDie from './rules/hit-die';
import speciesHuman from './rules/species-human';
import movement from './rules/movement';
import leatherArmor from './rules/leather-armor';
import splintArmor from './rules/splint-armor';
import shield from './rules/shield';
import hands from './rules/hands';
import loadout from './rules/loadout';
import preparedSpells from './rules/prepared-spells';
import dagger from './rules/dagger';
import daggerMastery from './rules/dagger-mastery';
import greataxe from './rules/greataxe';
import greataxeMastery from './rules/greataxe-mastery';
import scimitar from './rules/scimitar';
import scimitarMastery from './rules/scimitar-mastery';
import javelin from './rules/javelin';
import javelinMastery from './rules/javelin-mastery';
import spear from './rules/spear';
import spearPlus1 from './rules/spear-plus1';
import featSavageAttacker from './rules/feat-savage-attacker';
import spellAid from './rules/spell-aid';
import prayerOfHealing from './rules/prayer-of-healing';
import shieldOfFaith from './rules/shield-of-faith';
import searingSmite from './rules/searing-smite';
import cureWounds from './rules/cure-wounds';
import detectEvilAndGood from './rules/detect-evil-and-good';
import vehicleInfernalShared from './rules/vehicle-infernal-shared';
import vehicleTormentor from './rules/vehicle-tormentor';
import vehicleDemonGrinder from './rules/vehicle-demon-grinder';

/**
 * Static ruleGroupId -> module registry, keyed by each module's own `id` — which
 * is the **canonical** rule-group id the backend uses everywhere (DynamoDB
 * `ruleGroupId`, `requires`, persisted character assignments, the search index).
 * Keeping the key === `module.id` means published metadata, lazy loading by id,
 * and persisted assignments all share one id namespace.
 *
 * Note the scenarios reference groups as `<directory>/<id>` (a file-location
 * convention); the parity harness strips that prefix to the canonical id before
 * resolving here. M2 keeps this hand-written; the lazy chunk loader (lazy.ts)
 * mirrors these keys.
 */
const MODULES: RuleModule[] = [
  abilityScores,
  proficiency,
  ac,
  cover,
  hp,
  actionEconomy,
  freeActions,
  coreEvents,
  concentration,
  heroicInspiration,
  attacks,
  spellcasting,
  classPaladinLevel1,
  classPaladinLevel2,
  classPaladinLevel3,
  classPaladinLevel4,
  classPaladinLevel5,
  classPaladinLevel6,
  classPaladinLevel7,
  classPaladinDivinity,
  classPaladinOathRedemptionLevel3,
  classPaladinOathRedemptionLevel4,
  layOnHands,
  paladinSmite,
  divineSmite,
  divineFavour,
  bless,
  thunderousSmite,
  createAndDestroyWater,
  sanctuary,
  protectionFromEvilAndGood,
  sleep,
  command,
  calmEmotions,
  holdPerson,
  classPaladinOathRedemptionLevel5,
  classPaladinOathRedemptionLevel6,
  classPaladinOathRedemptionLevel7,
  findSteed,
  paladinFindSteed,
  paladinSpellsL1,
  buildLock,
  initiative,
  passiveSkills,
  skillChecks,
  simpleActions,
  dash,
  grapple,
  shove,
  conditionProne,
  conditionCharmed,
  conditionDeafened,
  conditionBlinded,
  conditionPoisoned,
  conditionIncapacitated,
  conditionGrappled,
  conditionRestrained,
  conditionParalyzed,
  conditionPetrified,
  conditionStunned,
  conditionInvisible,
  conditionUnconscious,
  conditionExhaustion,
  conditionFrightened,
  featAlert,
  featSentinel,
  fightingStyleGreatWeapon,
  hitDie,
  speciesHuman,
  movement,
  leatherArmor,
  splintArmor,
  shield,
  hands,
  loadout,
  preparedSpells,
  dagger,
  daggerMastery,
  greataxe,
  greataxeMastery,
  scimitar,
  scimitarMastery,
  javelin,
  javelinMastery,
  spear,
  spearPlus1,
  featSavageAttacker,
  spellAid,
  prayerOfHealing,
  shieldOfFaith,
  searingSmite,
  cureWounds,
  detectEvilAndGood,
  vehicleInfernalShared,
  vehicleTormentor,
  vehicleDemonGrinder
];

const REGISTRY: Record<string, RuleModule> = Object.fromEntries(MODULES.map((m) => [m.id, m]));

/** The module for a rule-group id, or undefined if not (yet) ported. */
export function getModule(ruleGroupId: string): RuleModule | undefined {
  return REGISTRY[ruleGroupId];
}

/** Whether a rule-group id has a rule module. */
export function isRegistered(ruleGroupId: string): boolean {
  return Object.prototype.hasOwnProperty.call(REGISTRY, ruleGroupId);
}

/** Every registered rule-group id (the ported set). */
export function registeredRuleGroupIds(): string[] {
  return Object.keys(REGISTRY);
}

/**
 * Resolve a list of rule-group ids to modules, preserving order. Ids without a
 * rule module are returned in `missing` (the harness uses this to skip-list
 * scenarios whose groups aren't all ported yet) rather than throwing — the app
 * never reaches here with an unported group, but the harness deliberately does.
 */
export function resolveModules(ruleGroupIds: string[]): {
  modules: RuleModule[];
  missing: string[];
} {
  const modules: RuleModule[] = [];
  const missing: string[] = [];
  for (const id of ruleGroupIds) {
    const m = REGISTRY[id];
    if (m) modules.push(m);
    else missing.push(id);
  }
  return { modules, missing };
}

/** A rehydrated input plus any ids that had no module (surfaced, not swallowed). */
export interface ResolvedInput {
  input: EngineInput;
  /** Ids with no registered module — stale or not-yet-ported. */
  missing: string[];
}

/**
 * Rehydrate a serialized input into a runnable `EngineInput` via the static
 * registry. Unported/stale ids are returned in `missing` rather than silently
 * dropped: the engine would otherwise compute facts/offers from only the resolved
 * subset (while `next` still echoes the full id list), yielding wrong resources.
 * The caller decides — warn, skip, or proceed.
 *
 * Lives here (not in the registry-free `input.ts`) because it needs the eager
 * registry; the runtime rehydration path uses the async chunk loader instead.
 */
export function resolveInput(serialized: SerializableInput): ResolvedInput {
  const { modules, missing } = resolveModules(serialized.ruleGroupIds);
  return {
    input: {
      modules,
      ruleGroupIds: serialized.ruleGroupIds,
      inputFacts: serialized.inputFacts,
      planned: serialized.planned,
      committed: serialized.committed
    },
    missing
  };
}
