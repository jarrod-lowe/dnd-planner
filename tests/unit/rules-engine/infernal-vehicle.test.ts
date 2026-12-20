import { describe, it, expect } from 'vitest';
import {
  endTurn,
  evaluate as evaluateEngine,
  type EffectInstance,
  type FactReader,
  type Offer
} from '$lib/rules-engine';
import { getModule, isRegistered } from '$lib/rules-engine/registry';
import { lazyRuleGroupIds } from '$lib/rules-engine/lazy';
import {
  buildInfernalVehicle,
  infernalAcquireEffect,
  type InfernalVehicleSpec
} from '$lib/rules-engine/rules/infernal-vehicle';
import infernalVehicleShared from '$lib/rules-engine/rules/vehicle-infernal-shared';
import coreEvents from '$lib/rules-engine/rules/core-events';
import hp from '$lib/rules-engine/rules/hp';
import findSteed, { steedEffect } from '$lib/rules-engine/rules/find-steed';
import en from '$lib/i18n/en/common.json';
import tlh from '$lib/i18n/en-x-tlh/common.json';

/**
 * The infernal-vehicle FACTORY surface — the spec→module emission pins. The
 * Tormentor's behaviour is pinned by tormentor-ui.test.ts + the 51 yaml
 * scenarios (the corpus this factory must reproduce byte-for-byte); what THIS
 * file pins is the PARAMETERISATION: one spec in, one fully-templated rule
 * group out, with every identity string derived from the spec (id → module id,
 * offer ids, effect ids/keys, i18n prefixes and diagnostics; subject → panel
 * declarations; factStem → every baked fact) and every NUMBER read from the
 * stat block. The spec under test is deliberately NOT the Tormentor's — a
 * different id, subject, stem, stat block and seat list, so a string or number
 * that survived the extraction hardcoded fails here even though the Tormentor
 * corpus stays green.
 *
 * The last describe is the migration's i18n guard: the factory builds its keys
 * from spec data, which the STATIC module-i18n-coverage scan cannot see (it
 * expands `${PREFIX}.suffix` templates in the module SOURCE only), so this file
 * walks the registered Tormentor module's EMITTED surface — offer ui, legality
 * diagnostics, advertised effect chips, plan-row diagnostics, annotations,
 * panels — and asserts every key resolves in BOTH locales, restoring the guard
 * the templating moved out of static reach.
 */

/**
 * Every evaluation carries the SHARED `infernal-vehicle` module, as in the app
 * (every vehicle rule group `requires` it): it derives
 * `companion.vehicle.seated` from the vehicles' summed seat counts, which the
 * take-seat exclusivity leg reads.
 */
function evaluate(
  input: Parameters<typeof evaluateEngine>[0],
  opts?: Parameters<typeof evaluateEngine>[1]
): ReturnType<typeof evaluateEngine> {
  return evaluateEngine({ ...input, modules: [...input.modules, infernalVehicleShared] }, opts);
}

const SPEC_ID = 'infernal-test';
const SUBJECT = 'infernal-test';
const F = 'companion.infernalTest';
const T = 'rule.infernal-test';

/** A vehicle that is NOT the Tormentor: every number differs on purpose. */
const TEST_SPEC: InfernalVehicleSpec = {
  id: SPEC_ID,
  subject: SUBJECT,
  factStem: F,
  statBlock: {
    hpBase: 200,
    damageThreshold: 10,
    mishapThreshold: 20,
    cargo: 2000,
    creatureCapacity: 8,
    abilities: [
      { ability: 'str', score: 18, modifier: 4, checkName: `${T}.check-str.name` },
      { ability: 'dex', score: 10, modifier: 0, checkName: `${T}.check-dex.name` },
      { ability: 'con', score: 18, modifier: 4, checkName: `${T}.check-con.name` }
    ]
  },
  acMode: { moving: 19, motionless: 17 },
  fuelSpeeds: [0, 60, 50],
  boostBonus: 25,
  dashAllowanceBase: 3,
  juke: true,
  details: {
    statBlock: 'vehicle/infernal-test',
    damage: 'vehicle/infernal-test-damage',
    prone: 'vehicle/infernal-test-prone',
    helm: 'vehicle/infernal-test-helm',
    fuel: 'vehicle/infernal-test-fuel'
  },
  seats: [
    {
      station: 'helm',
      take: { name: `${T}.take-helm-seat.name`, description: `${T}.take-helm-seat.description` },
      leave: { name: `${T}.leave-helm-seat.name`, description: `${T}.leave-helm-seat.description` },
      effectName: `${T}.seat-helm-effect.name`,
      consumesSeat: true
    },
    {
      station: 'ballista',
      take: {
        name: `${T}.take-ballista-seat.name`,
        description: `${T}.take-ballista-seat.description`
      },
      leave: {
        name: `${T}.leave-ballista-seat.name`,
        description: `${T}.leave-ballista-seat.description`
      },
      effectName: `${T}.seat-ballista-effect.name`,
      consumesSeat: true,
      weapon: {
        fire: { name: `${T}.fire-ballista.name`, description: `${T}.fire-ballista.description` },
        noAction: `${T}.fire-ballista.no_action`,
        detailKey: 'vehicle/infernal-test-ballista',
        hitBonus: 9,
        damageBonus: 4,
        damageDie: 8,
        damageCount: 8,
        damageType: 'bludgeoning'
      }
    },
    {
      station: 'net',
      take: { name: `${T}.take-net-seat.name`, description: `${T}.take-net-seat.description` },
      leave: { name: `${T}.leave-net-seat.name`, description: `${T}.leave-net-seat.description` },
      effectName: `${T}.seat-net-effect.name`,
      consumesSeat: false,
      detailKey: 'vehicle/infernal-test-net',
      notice: { key: `${T}.net-notice`, body: `${T}.net-notice.body` }
    }
  ]
};

/** The same vehicle with NO acMode but a FLAT AC — the stat block that prints
 *  "AC 19" with no rider (the Demon Grinder shape): the flat-AC branch, where
 *  the spec's number becomes a derive + chip INSTEAD of the mode machinery. */
const FLAT_SPEC: InfernalVehicleSpec = { ...TEST_SPEC, acMode: undefined, flatAc: 19 };

/** A spec with NEITHER an acMode NOR a flat AC (a vehicle whose stat block
 *  prints no AC line at all): no AC machinery of either kind. */
const NO_AC_SPEC: InfernalVehicleSpec = { ...TEST_SPEC, acMode: undefined };

/**
 * A SECOND vehicle — different id, subject, stem AND speeds (a soul coin opens
 * 90 ft., not the first spec's 60), so the shared spend's cross-vehicle
 * arithmetic cannot pass on any per-vehicle fact. TEST-ONLY: it is built and
 * evaluated directly and never registered (pinned in the shared-spend describe
 * below) — a real second vehicle is its own merged rule group with its own
 * yaml corpus, not a fixture here.
 */
const SECOND_ID = 'infernal-second';
const SECOND_SPEC: InfernalVehicleSpec = {
  id: SECOND_ID,
  subject: SECOND_ID,
  factStem: 'companion.infernalSecond',
  statBlock: {
    hpBase: 100,
    damageThreshold: 5,
    mishapThreshold: 15,
    cargo: 1000,
    creatureCapacity: 6,
    abilities: [
      { ability: 'str', score: 20, modifier: 5, checkName: 'rule.infernal-second.check-str.name' },
      { ability: 'dex', score: 12, modifier: 1, checkName: 'rule.infernal-second.check-dex.name' },
      { ability: 'con', score: 16, modifier: 3, checkName: 'rule.infernal-second.check-con.name' }
    ]
  },
  fuelSpeeds: [0, 90, 70],
  boostBonus: 20,
  dashAllowanceBase: 2,
  details: {
    statBlock: 'vehicle/infernal-second',
    damage: 'vehicle/infernal-second-damage',
    prone: 'vehicle/infernal-second-prone',
    helm: 'vehicle/infernal-second-helm',
    fuel: 'vehicle/infernal-second-fuel'
  },
  seats: [
    {
      station: 'helm',
      take: {
        name: 'rule.infernal-second.take-helm-seat.name',
        description: 'rule.infernal-second.take-helm-seat.description'
      },
      leave: {
        name: 'rule.infernal-second.leave-helm-seat.name',
        description: 'rule.infernal-second.leave-helm-seat.description'
      },
      effectName: 'rule.infernal-second.seat-helm-effect.name',
      consumesSeat: true
    }
  ]
};

/** The built module's offer catalog (empty while the factory is a stub). */
function offers(spec: InfernalVehicleSpec = TEST_SPEC): Offer[] {
  return buildInfernalVehicle(spec).offer?.({ selections: {} }) ?? [];
}

describe('factory: spec identity → module identity', () => {
  it('the module id is the spec id, with meta keys templated from it', () => {
    const mod = buildInfernalVehicle(TEST_SPEC);
    expect(mod.id).toBe(SPEC_ID);
    expect(mod.meta).toEqual({
      name: `${T}.name`,
      description: `${T}.description`,
      keywords: `${T}.keywords`
    });
  });

  it('the acquire offer is the PLAYER-side offer: id and keys templated, no subject', () => {
    const acquire = offers().find((o) => o.id === `acquire-${SPEC_ID}`);
    expect(acquire, `the catalog carries acquire-${SPEC_ID}`).toBeDefined();
    const ui = acquire!.ui as Record<string, unknown>;
    expect(ui.subject).toBeUndefined();
    expect(ui.name).toBe(`${T}.acquire.name`);
    expect(ui.description).toBe(`${T}.acquire.description`);
    expect(ui.detailKey).toBe('vehicle/infernal-test');
  });

  it('the abandon offer sits under the spec SUBJECT', () => {
    const abandon = offers().find((o) => o.id === `abandon-${SPEC_ID}`);
    expect(abandon, `the catalog carries abandon-${SPEC_ID}`).toBeDefined();
    expect((abandon!.ui as Record<string, unknown>).subject).toBe(SUBJECT);
  });
});

describe('factory: statBlock → the acquire effect', () => {
  it('bakes exactly the spec stat block under the spec fact stem', () => {
    const e = infernalAcquireEffect(TEST_SPEC);
    expect(e.id).toBe(`effect-${SPEC_ID}-acquire`);
    expect(e.key).toBe(`${SPEC_ID}-acquire`);
    expect(e.expiry).toEqual({ kind: 'permanent' });
    expect(e.state).toEqual({
      [`${F}.active`]: 1,
      [`${F}.hp.base`]: 200,
      [`${F}.damageThreshold`]: 10,
      [`${F}.mishapThreshold`]: 20,
      [`${F}.cargo`]: 2000,
      [`${F}.str`]: 18,
      [`${F}.dex`]: 10,
      [`${F}.con`]: 18,
      [`${F}.str.modifier`]: 4,
      [`${F}.dex.modifier`]: 0,
      [`${F}.con.modifier`]: 4,
      [`${F}.creatureCapacity.max`]: 8,
      [`${F}.acMotionless`]: 0
    });
    expect(e.display).toEqual({
      name: `${T}.effect.name`,
      section: 'mount',
      subject: SUBJECT,
      detailKey: 'vehicle/infernal-test'
    });
  });

  it("the acquire selection's mode flows into the bake (the creature-type idiom)", () => {
    expect(infernalAcquireEffect(TEST_SPEC, 1).state?.[`${F}.acMotionless`]).toBe(1);
  });

  it('a spec with NO acMode bakes no mode fact', () => {
    const state = infernalAcquireEffect(FLAT_SPEC).state ?? {};
    expect(Object.keys(state).some((k) => k.includes('acMotionless'))).toBe(false);
  });

  it('owns every record as a dependent, seats templated per station', () => {
    expect(infernalAcquireEffect(TEST_SPEC).dependents).toEqual([
      `${SPEC_ID}-occupancy`,
      `${SPEC_ID}-ac-mode`,
      `${SPEC_ID}-fuel`,
      `${SPEC_ID}-boost`,
      `${SPEC_ID}-prone`,
      `${SPEC_ID}-hp-damage`,
      `${SPEC_ID}-hp-heal`,
      `${SPEC_ID}-destroyed`,
      `${SPEC_ID}-seat-helm`,
      `${SPEC_ID}-seat-ballista`,
      `${SPEC_ID}-seat-net`
    ]);
  });
});

describe('factory: seats → offers', () => {
  it('every station gets its TAKE/LEAVE pair with templated ids', () => {
    const ids = offers().map((o) => o.id);
    for (const station of ['helm', 'ballista', 'net']) {
      expect(ids).toContain(`take-${SPEC_ID}-${station}-seat`);
      expect(ids).toContain(`leave-${SPEC_ID}-${station}-seat`);
    }
  });

  it('a seat-CONSUMING station carries the two legs; a capacity-free station the one', () => {
    const consuming = offers().find((o) => o.id === `take-${SPEC_ID}-ballista-seat`)!;
    expect(consuming.legalWhen).toHaveLength(2);
    const free = offers().find((o) => o.id === `take-${SPEC_ID}-net-seat`)!;
    expect(free.legalWhen).toHaveLength(1);
  });

  it('a weapon station adds its FIRE offer with the spec numbers as derives', () => {
    const fire = offers().find((o) => o.id === `fire-${SPEC_ID}-ballista`);
    expect(fire, 'the weapon station carries its attack').toBeDefined();
    const ui = fire!.ui as Record<string, unknown>;
    expect(ui.name).toBe(`${T}.fire-ballista.name`);
    expect(ui.detailKey).toBe('vehicle/infernal-test-ballista');
    expect(ui.primaryControl).toEqual({
      type: 'dice-line',
      dice: [
        { sides: 20, bonus: { var: 'hitBonus' }, purpose: 'to-hit' },
        {
          sides: 8,
          count: 8,
          bonus: { var: 'damageBonus' },
          purpose: 'damage',
          damageType: { string: 'bludgeoning' }
        }
      ]
    });
    expect(fire!.vars).toEqual({
      hitBonus: { capture: true, default: { fact: `${F}.ballista.hitBonus` } },
      damageDie: { default: { number: 8 } },
      damageBonus: { capture: true, default: { fact: `${F}.ballista.damageBonus` } }
    });
  });

  it('the take applies ONE keyed effect writing exactly the station fact', () => {
    const out = evaluate({
      modules: [buildInfernalVehicle(TEST_SPEC)],
      planned: [
        { instanceId: 'i0', ruleId: `acquire-${SPEC_ID}` },
        { instanceId: 'i1', ruleId: `take-${SPEC_ID}-helm-seat` }
      ]
    });
    const seat = out.effects.find((e) => e.id.endsWith(`effect-${SPEC_ID}-seat-helm`));
    expect(seat, 'the fold advertises the templated seat effect').toBeDefined();
    expect(seat!.key).toBe(`${SPEC_ID}-seat-helm`);
    expect(seat!.state).toEqual({ [`${F}.seats.helm`]: 1 });
  });

  it("a station's standing notice is emitted while its seat fact stands", () => {
    const reader: FactReader = {
      num: (n) => (n === `${F}.seats.net` ? 1 : 0),
      has: (n) => n === `${F}.seats.net`
    };
    const annotations = buildInfernalVehicle(TEST_SPEC).annotate?.(reader, []) ?? [];
    expect(annotations.some((a) => a.key === `${T}.net-notice`)).toBe(true);
  });
});

describe('factory: panels declared per subject', () => {
  it('every declaration is stamped with the spec subject and gated on active', () => {
    const panels = buildInfernalVehicle(TEST_SPEC).panels ?? [];
    expect(panels.length).toBeGreaterThan(0);
    for (const p of panels) {
      expect(p.subject).toBe(SUBJECT);
      expect(JSON.stringify(p.gate)).toContain(`${F}.active`);
    }
  });

  it('the top bar reads the spec fact stem (HP pool) and the resources the movement pool', () => {
    const panels = buildInfernalVehicle(TEST_SPEC).panels ?? [];
    const hp = panels.find(
      (p) => p.panel === 'topBar' && JSON.stringify(p.entry).includes(`${F}.hp.max`)
    );
    expect(hp, 'a top-bar HP chip exists').toBeDefined();
    expect((hp!.entry as unknown as Record<string, unknown>).remaining).toBe(`${F}.hp.current`);
    const movement = panels.find(
      (p) => p.panel === 'resources' && JSON.stringify(p.entry).includes(`${F}.movement.total`)
    );
    expect(movement, 'a resources movement row exists').toBeDefined();
  });

  it('the acMode spec adds the derived-AC chip; a flat spec has none', () => {
    const withMode = buildInfernalVehicle(TEST_SPEC).panels ?? [];
    expect(withMode.some((p) => JSON.stringify(p.entry).includes(`${F}.ac.effective`))).toBe(true);
    const flat = buildInfernalVehicle(NO_AC_SPEC).panels ?? [];
    expect(flat.some((p) => JSON.stringify(p.entry).includes(`${F}.ac.effective`))).toBe(false);
  });
});

describe('factory: the flat-AC branch (a spec that sets flatAc, no acMode)', () => {
  it('derives ac.effective at the spec number while acquired, 0 unacquired', () => {
    const out = evaluate({
      modules: [buildInfernalVehicle(FLAT_SPEC)],
      planned: [{ instanceId: 'i0', ruleId: `acquire-${SPEC_ID}` }]
    });
    expect(out.facts[`${F}.ac.effective`]).toBe(19);
    const unacquired = evaluate({ modules: [buildInfernalVehicle(FLAT_SPEC)] });
    expect(unacquired.facts[`${F}.ac.effective`]).toBe(0);
  });

  it('adds the AC chip beside the pool, with no mode machinery anywhere', () => {
    const panels = buildInfernalVehicle(FLAT_SPEC).panels ?? [];
    expect(panels.some((p) => JSON.stringify(p.entry).includes(`${F}.ac.effective`))).toBe(true);
    const acquire = offers(FLAT_SPEC).find((o) => o.id === `acquire-${SPEC_ID}`)!;
    expect((acquire.ui as Record<string, unknown>).secondaryControl).toBeUndefined();
    expect(offers(FLAT_SPEC).some((o) => o.id === `set-${SPEC_ID}-ac-mode`)).toBe(false);
    expect(infernalAcquireEffect(FLAT_SPEC).state?.[`${F}.acMotionless`]).toBeUndefined();
  });

  it('a spec setting BOTH acMode and flatAc fails loud at build time', () => {
    expect(() =>
      buildInfernalVehicle({ ...TEST_SPEC, flatAc: 19 } satisfies InfernalVehicleSpec)
    ).toThrow(/acMode.*flatAc|flatAc.*acMode/);
  });
});

describe('factory: the Reaction optionality (a spec that sets no juke)', () => {
  it('emits no Juke offer at all — a stat block with no Reaction gets none', () => {
    // SECOND_SPEC sets no `juke`: nothing in its catalog, dormant or otherwise.
    expect(offers(SECOND_SPEC).some((o) => o.id === `juke-${SECOND_ID}`)).toBe(false);
    // TEST_SPEC sets one: the offer exists (helm-gated like every station
    // action — the Tormentor corpus pins the surfaced behaviour).
    expect(offers().some((o) => o.id === `juke-${SPEC_ID}`)).toBe(true);
  });
});

describe('factory: diagnostics templated from the id', () => {
  it('the shared seat diagnostics and the wrecked leg carry the spec prefix', () => {
    const consuming = offers().find((o) => o.id === `take-${SPEC_ID}-ballista-seat`)!;
    expect(consuming.legalWhen![0]!.diagnostics).toEqual([
      { code: `${T}.take-seat.already_seated`, severity: 'error' }
    ]);
    expect(consuming.legalWhen![1]!.diagnostics).toEqual([
      { code: `${T}.take-seat.full`, severity: 'error' }
    ]);
    const leave = offers().find((o) => o.id === `leave-${SPEC_ID}-helm-seat`)!;
    expect(leave.legalWhen![0]!.diagnostics).toEqual([
      { code: `${T}.leave-seat.not_seated`, severity: 'error' }
    ]);
    const drive = offers().find((o) => o.id === `drive-${SPEC_ID}`)!;
    expect(drive.legalWhen!.at(-1)!.diagnostics).toEqual([
      { code: `${T}.wrecked`, severity: 'error' }
    ]);
  });

  it('the per-offer legs and the dash risk note interpolate the spec numbers', () => {
    const drive = offers().find((o) => o.id === `drive-${SPEC_ID}`)!;
    expect(drive.legalWhen![0]!.diagnostics).toEqual([
      { code: `${T}.drive.no_action`, severity: 'error' }
    ]);
    const out = evaluate({
      modules: [buildInfernalVehicle(TEST_SPEC)],
      planned: [
        { instanceId: 'i0', ruleId: `acquire-${SPEC_ID}` },
        { instanceId: 'i1', ruleId: `take-${SPEC_ID}-helm-seat` },
        { instanceId: 'i2', ruleId: `dash-${SPEC_ID}` }
      ]
    });
    // The dash risk note: the allowance is the spec base + the spec CON
    // modifier read from the FACTS (3 + 4 = 7 — never a hardcoded total).
    expect(out.planDiagnostics['i2']).toEqual([
      { code: `${T}.dash.no_bonus_action`, severity: 'error' },
      { code: `${T}.dash.risk`, severity: 'notice', params: { allowance: 7 } }
    ]);
  });

  it('the record rollers read the spec abilities (saves shared, checks spec-keyed)', () => {
    const ids = offers().map((o) => o.id);
    expect(ids).toContain(`${SPEC_ID}-save-str`);
    expect(ids).toContain(`${SPEC_ID}-check-con`);
    const check = offers().find((o) => o.id === `${SPEC_ID}-check-con`)!;
    expect((check.ui as Record<string, unknown>).name).toBe(`${T}.check-con.name`);
  });
});

describe('factory: the flat-AC optionality (a spec that sets no acMode)', () => {
  it('carries no mode control on the acquire and no ac-mode record offer', () => {
    const acquire = offers(FLAT_SPEC).find((o) => o.id === `acquire-${SPEC_ID}`);
    expect(acquire, 'the flat vehicle is still acquirable').toBeDefined();
    expect((acquire!.ui as Record<string, unknown>).secondaryControl).toBeUndefined();
    expect(offers(FLAT_SPEC).some((o) => o.id === `set-${SPEC_ID}-ac-mode`)).toBe(false);
  });
});

/**
 * The SHARED movement spend — Demon Grinder PR-2. ONE player-level fact
 * (`companion.vehicle.movement.spent`, the stem chosen because it sits in the
 * companion namespace BESIDE the per-vehicle stems without being owned by any
 * one vehicle's factStem or lifecycle) carries every infernal vehicle's
 * driven feet: each vehicle's Drive writes it, each vehicle's remaining reads
 * its OWN total minus it. Same-turn driving across vehicles therefore draws
 * ONE pool, capped at whichever vehicle you are currently driving — the
 * cross-vehicle cap the Tormentor seats job recorded as the goal.
 */
describe('factory: the movement spend is ONE shared player-level pool', () => {
  const SHARED = 'companion.vehicle.movement.spent';
  const SECOND_F = SECOND_SPEC.factStem;

  /** A committed acquire + helm seat + soul-coin fuel record for one spec. */
  const fuelledHelm = (spec: InfernalVehicleSpec): EffectInstance[] => [
    infernalAcquireEffect(spec),
    {
      id: `effect-${spec.id}-seat-helm`,
      key: `${spec.id}-seat-helm`,
      state: { [`${spec.factStem}.seats.helm`]: 1 },
      expiry: { kind: 'permanent' }
    },
    {
      id: `effect-${spec.id}-fuel`,
      key: `${spec.id}-fuel`,
      state: { [`${spec.factStem}.fuel.recorded`]: 1 },
      expiry: { kind: 'permanent' }
    }
  ];

  it("Drive writes the SHARED fact — never the vehicle's own stem", () => {
    const economy = getModule('action-economy')!;
    const out = evaluate({
      modules: [buildInfernalVehicle(TEST_SPEC), economy],
      committed: fuelledHelm(TEST_SPEC),
      planned: [{ instanceId: 'i0', ruleId: `drive-${SPEC_ID}`, selections: { distance: 25 } }]
    });
    // The one keyless endOfTurn spend (shape unchanged) carries the distance
    // against the SHARED stem; remaining = the vehicle's own total − shared.
    expect(out.facts[SHARED]).toBe(25);
    expect(out.facts[`${F}.movement.spent`]).toBeUndefined();
    expect(out.facts[`${F}.movement.total`]).toBe(60);
    expect(out.facts[`${F}.movement.remaining`]).toBe(35);
  });

  it('same-turn driving across vehicles draws ONE pool: each vehicle caps at its OWN total', () => {
    const economy = getModule('action-economy')!;
    const out = evaluate({
      modules: [buildInfernalVehicle(TEST_SPEC), buildInfernalVehicle(SECOND_SPEC), economy],
      committed: [...fuelledHelm(TEST_SPEC), ...fuelledHelm(SECOND_SPEC)],
      // 25 ft driven at the FIRST vehicle's helm…
      planned: [{ instanceId: 'i0', ruleId: `drive-${SPEC_ID}`, selections: { distance: 25 } }]
    });
    expect(out.facts[SHARED]).toBe(25);
    // …and BOTH pools pay for it: each remaining = its OWN total − the shared
    // spend (60 − 25 and 90 − 25), never its own private ledger.
    expect(out.facts[`${F}.movement.remaining`]).toBe(35);
    expect(out.facts[`${SECOND_F}.movement.total`]).toBe(90);
    expect(out.facts[`${SECOND_F}.movement.remaining`]).toBe(65);
  });

  it('a LEGACY per-vehicle spend effect is inert, tolerated, and still expires', () => {
    const economy = getModule('action-economy')!;
    // The pre-shared shape: a persisted keyless endOfTurn Drive spend under
    // the per-vehicle stem. Nothing derives or reads that name any more, so
    // evaluation must not break and the fact must not reach the arithmetic.
    const legacy: EffectInstance = {
      id: 'effect-drive-cost',
      state: { [`${F}.movement.spent`]: 30 },
      expiry: { kind: 'endOfTurn' }
    };
    const committed = [...fuelledHelm(TEST_SPEC), legacy];
    const out = evaluate({
      modules: [buildInfernalVehicle(TEST_SPEC), economy],
      committed
    });
    expect(out.facts[`${F}.movement.total`]).toBe(60);
    expect(out.facts[`${F}.movement.remaining`]).toBe(60); // NOT 30 — unread
    // The old effect still ages away with the turn, exactly as it did before.
    const aged = endTurn(committed, out.effects, {});
    expect(aged.some((e) => e.id === 'effect-drive-cost')).toBe(false);
    const after = evaluate({
      modules: [buildInfernalVehicle(TEST_SPEC), economy],
      committed: aged
    });
    expect(after.facts[`${F}.movement.remaining`]).toBe(60);
  });

  it('the second vehicle is a TEST-ONLY fixture: never registered, never lazy-loaded', () => {
    expect(isRegistered(SECOND_ID)).toBe(false);
    expect(lazyRuleGroupIds()).not.toContain(SECOND_ID);
  });
});

/**
 * ONE SEAT PER PLAYER, ACROSS ALL VEHICLES — Demon Grinder PR-4. The rule is
 * DATAFLOW through a shared fact, never a list of vehicles: every module the
 * factory builds CONTRIBUTES how many of its seats the player holds to
 * `companion.vehicle.seats.held` (`combine: 'sum'`), the shared
 * `infernal-vehicle` module (vehicle-infernal-shared.ts, which every vehicle
 * rule group requires) derives `companion.vehicle.seated` from that sum, and
 * every take-seat offer's exclusivity leg reads `seated`. So a player holding
 * ANY station of ANY loaded vehicle cannot take a seat on another — the GLOBAL
 * one-seat rule the plan settled beside per-vehicle ownership (owning one of
 * EACH vehicle is legal). A later vehicle is DATA-ONLY here: its contribution
 * joins the sum, and no vehicle list exists anywhere to update. Both fixtures
 * below are deliberately NOT the shipped vehicles (the shipped pair is pinned
 * in demon-grinder-ui.test.ts with the real modules).
 */
describe('factory: one seat per player ACROSS vehicles (the shared seated fact)', () => {
  /** A committed seat effect for a station on a spec (the take's advertise). */
  const heldSeat = (spec: InfernalVehicleSpec, station: string): EffectInstance => ({
    id: `effect-${spec.id}-seat-${station}`,
    key: `${spec.id}-seat-${station}`,
    state: { [`${spec.factStem}.seats.${station}`]: 1 },
    expiry: { kind: 'permanent' }
  });

  it("a seat held on ANOTHER vehicle makes this one's take illegal — the OWN diagnostic", () => {
    // Seated at the SECOND vehicle's helm…
    const out = evaluate({
      modules: [buildInfernalVehicle(TEST_SPEC), buildInfernalVehicle(SECOND_SPEC)],
      committed: [
        infernalAcquireEffect(TEST_SPEC),
        infernalAcquireEffect(SECOND_SPEC),
        heldSeat(SECOND_SPEC, 'helm')
      ]
    });
    // …the FIRST vehicle's helm take is illegal with ITS OWN already-seated
    // leg (the offer's group is where the diagnostic lives — station-generic,
    // vehicle-agnostic wording).
    const take = out.availableRules.find((r) => r.rule.id === `take-${SPEC_ID}-helm-seat`);
    expect(take, 'the cross-vehicle take is still offered (illegal, never hidden)').toBeDefined();
    expect(take!.legal).toBe(false);
    expect(take!.diagnostics).toEqual([
      { code: `${T}.take-seat.already_seated`, severity: 'error' }
    ]);
    // The free-seat leg passes (capacity is per-vehicle): exclusivity alone
    // makes the row illegal.
    expect(out.facts[`${F}.creatureCapacity.used`]).toBe(0);
  });

  it('BOTH directions: seated on the first, the second vehicle’s take is illegal too', () => {
    const out = evaluate({
      modules: [buildInfernalVehicle(TEST_SPEC), buildInfernalVehicle(SECOND_SPEC)],
      committed: [
        infernalAcquireEffect(TEST_SPEC),
        heldSeat(TEST_SPEC, 'ballista'),
        infernalAcquireEffect(SECOND_SPEC)
      ]
    });
    const take = out.availableRules.find((r) => r.rule.id === `take-${SECOND_ID}-helm-seat`);
    expect(take).toBeDefined();
    expect(take!.legal).toBe(false);
    expect(take!.diagnostics).toEqual([
      { code: 'rule.infernal-second.take-seat.already_seated', severity: 'error' }
    ]);
  });

  it('the leg is satisfied only by SEAT facts — a foreign vehicle with none held stays legal', () => {
    // Both vehicles acquired, nobody seated anywhere: the take is legal (the
    // seat-count sum reads 0: an unheld seat contributes nothing).
    const out = evaluate({
      modules: [buildInfernalVehicle(TEST_SPEC), buildInfernalVehicle(SECOND_SPEC)],
      committed: [infernalAcquireEffect(TEST_SPEC), infernalAcquireEffect(SECOND_SPEC)]
    });
    const take = out.availableRules.find((r) => r.rule.id === `take-${SPEC_ID}-helm-seat`);
    expect(take, 'the take is offered').toBeDefined();
    expect(take!.legal).toBe(true);
  });

  it('the override path: a planned-anyway cross-vehicle take still executes, keyed', () => {
    const out = evaluate({
      modules: [buildInfernalVehicle(TEST_SPEC), buildInfernalVehicle(SECOND_SPEC)],
      committed: [
        infernalAcquireEffect(TEST_SPEC),
        infernalAcquireEffect(SECOND_SPEC),
        heldSeat(SECOND_SPEC, 'helm')
      ],
      planned: [{ instanceId: 'i0', ruleId: `take-${SPEC_ID}-helm-seat` }]
    });
    // The row carries its own already-seated diagnostic AND still applies —
    // the ONE keyed seat effect, nothing stacked.
    expect(out.planDiagnostics['i0']).toEqual([
      { code: `${T}.take-seat.already_seated`, severity: 'error' }
    ]);
    const seat = out.effects.find((e) => e.id.endsWith(`effect-${SPEC_ID}-seat-helm`));
    expect(seat).toBeDefined();
    expect(out.facts[`${F}.seats.helm`]).toBe(1);
    // The foreign seat still stands beside it (the projection shows the
    // over-commit the rules would not have allowed).
    expect(out.facts['companion.infernalSecond.seats.helm']).toBe(1);
  });

  it('a spec built LATER joins the enumeration data-only (no list to update)', () => {
    // A third vehicle whose spec is built after the offers under test exist:
    // its stations are enumerated the moment buildInfernalVehicle runs.
    const THIRD: InfernalVehicleSpec = {
      ...SECOND_SPEC,
      id: 'infernal-third',
      subject: 'infernal-third',
      factStem: 'companion.infernalThird'
    };
    const out = evaluate({
      modules: [buildInfernalVehicle(TEST_SPEC), buildInfernalVehicle(THIRD)],
      committed: [
        infernalAcquireEffect(TEST_SPEC),
        infernalAcquireEffect(THIRD),
        {
          id: 'effect-infernal-third-seat-helm',
          key: 'infernal-third-seat-helm',
          state: { 'companion.infernalThird.seats.helm': 1 },
          expiry: { kind: 'permanent' }
        }
      ]
    });
    const take = out.availableRules.find((r) => r.rule.id === `take-${SPEC_ID}-helm-seat`);
    expect(take, 'the take is offered').toBeDefined();
    expect(take!.legal).toBe(false);
  });
});

/**
 * The SEAT-COVER contribution — cover.md PR-2. The seam is generic at the
 * VEHICLE side: a seat's cover degree is SPEC DATA (`SeatSpec.cover`, the
 * cover module's 0-3 ordinal scale), and the factory emits ONE derive onto the
 * shared player-level fact `cover.seat` — the vehicle's best HELD seat, combine
 * `max`, reading the seat facts alone (no acquire gate, no lifecycle wiring:
 * leaving a seat or abandoning the vehicle clears the seat fact, and the
 * contribution follows for free). The player-side cover module maxes its
 * manual record with the FACT in `cover.effective` (pinned in cover.test.ts);
 * a later vehicle (the Demon Grinder's seats) plugs in as pure spec data with
 * no vehicle list anywhere — the engine's max combine enumerates them.
 */
describe('factory: the seat-cover contribution (cover PR-2 seam)', () => {
  const COVER_SEAT = 'cover.seat';

  /**
   * A fixture whose ordinals deliberately SWAP the Tormentor's (helm 1,
   * ballista 2 — the Tormentor prints helm 2, harpoon 1), so a station→degree
   * map that survived the extraction hardcoded fails here even though the
   * Tormentor corpus stays green. The net station carries NO ordinal.
   */
  const COVER_SPEC: InfernalVehicleSpec = {
    ...TEST_SPEC,
    seats: [
      {
        station: 'helm',
        take: { name: `${T}.take-helm-seat.name`, description: `${T}.take-helm-seat.description` },
        leave: {
          name: `${T}.leave-helm-seat.name`,
          description: `${T}.leave-helm-seat.description`
        },
        effectName: `${T}.seat-helm-effect.name`,
        consumesSeat: true,
        cover: 1
      },
      {
        station: 'ballista',
        take: {
          name: `${T}.take-ballista-seat.name`,
          description: `${T}.take-ballista-seat.description`
        },
        leave: {
          name: `${T}.leave-ballista-seat.name`,
          description: `${T}.leave-ballista-seat.description`
        },
        effectName: `${T}.seat-ballista-effect.name`,
        consumesSeat: true,
        cover: 2,
        weapon: {
          fire: { name: `${T}.fire-ballista.name`, description: `${T}.fire-ballista.description` },
          noAction: `${T}.fire-ballista.no_action`,
          detailKey: 'vehicle/infernal-test-ballista',
          hitBonus: 9,
          damageBonus: 4,
          damageDie: 8,
          damageCount: 8,
          damageType: 'bludgeoning'
        }
      },
      {
        station: 'net',
        take: { name: `${T}.take-net-seat.name`, description: `${T}.take-net-seat.description` },
        leave: { name: `${T}.leave-net-seat.name`, description: `${T}.leave-net-seat.description` },
        effectName: `${T}.seat-net-effect.name`,
        consumesSeat: false,
        detailKey: 'vehicle/infernal-test-net',
        notice: { key: `${T}.net-notice`, body: `${T}.net-notice.body` }
      }
    ]
  };

  /** A SECOND cover-carrying vehicle (different id, stem and ordinal again). */
  const COVER_SECOND: InfernalVehicleSpec = {
    ...SECOND_SPEC,
    seats: [{ ...SECOND_SPEC.seats[0]!, cover: 2 }]
  };

  /** A committed seat effect for a station (the shape the take advertises). */
  const seatAt = (spec: InfernalVehicleSpec, station: string): EffectInstance => ({
    id: `effect-${spec.id}-seat-${station}`,
    key: `${spec.id}-seat-${station}`,
    state: { [`${spec.factStem}.seats.${station}`]: 1 },
    expiry: { kind: 'permanent' }
  });

  /** The shared cover.seat fact with the given seats held on the given spec. */
  const coverSeatWith = (spec: InfernalVehicleSpec, ...stations: string[]): number | undefined =>
    evaluate({
      modules: [buildInfernalVehicle(spec)],
      committed: [infernalAcquireEffect(spec), ...stations.map((s) => seatAt(spec, s))]
    }).facts[COVER_SEAT];

  it('each cover seat contributes its SPEC ordinal while held (data, not station name)', () => {
    // The swapped ordinals: helm 1, ballista 2 — not the Tormentor's map.
    expect(coverSeatWith(COVER_SPEC, 'helm')).toBe(1);
    expect(coverSeatWith(COVER_SPEC, 'ballista')).toBe(2);
  });

  it('a seat with NO cover ordinal contributes nothing while held', () => {
    expect(coverSeatWith(COVER_SPEC, 'net')).toBe(0);
  });

  it('two held seats (the planned-anyway state) contribute the more protective degree', () => {
    expect(coverSeatWith(COVER_SPEC, 'helm', 'ballista')).toBe(2);
  });

  it('the contribution reads the SEAT FACT ALONE — no acquire gate to keep in step with the lifecycle', () => {
    // A seat effect without its acquire cannot arise through play (the take
    // offers gate on the acquire and the lifecycle evicts them together); the
    // derive deliberately reads ONLY the seat fact, so the leave/abandon paths
    // need no cover wiring. This pins that minimal input set.
    const out = evaluate({
      modules: [buildInfernalVehicle(COVER_SPEC)],
      committed: [seatAt(COVER_SPEC, 'ballista')]
    });
    expect(out.facts[COVER_SEAT]).toBe(2);
  });

  it('a spec with NO cover seats emits no cover.seat contribution at all', () => {
    // The optionality precedent (juke, acMode): what a stat block does not
    // carry does not exist. SECOND_SPEC sets no cover on any seat.
    const mod = buildInfernalVehicle(SECOND_SPEC);
    expect(mod.derive!({ selections: {} }).some((c) => c.fact === COVER_SEAT)).toBe(false);
    const out = evaluate({
      modules: [mod],
      committed: [infernalAcquireEffect(SECOND_SPEC), seatAt(SECOND_SPEC, 'helm')]
    });
    expect(out.facts[COVER_SEAT]).toBeUndefined();
  });

  it('the emitted derive carries combine max — vehicles CO-WRITE the one fact without a conflict', () => {
    const contribution = buildInfernalVehicle(COVER_SPEC).derive!({ selections: {} }).find(
      (c) => c.fact === COVER_SEAT
    );
    expect(contribution, 'a cover-carrying spec contributes the shared fact').toBeDefined();
    expect(contribution!.combine).toBe('max');
    // Cross-vehicle: a seat held on each vehicle — the more protective degree
    // wins (sum would read 3; override would throw on the second writer).
    const out = evaluate({
      modules: [buildInfernalVehicle(COVER_SPEC), buildInfernalVehicle(COVER_SECOND)],
      committed: [
        infernalAcquireEffect(COVER_SPEC),
        seatAt(COVER_SPEC, 'helm'),
        infernalAcquireEffect(COVER_SECOND),
        seatAt(COVER_SECOND, 'helm')
      ]
    });
    expect(out.facts[COVER_SEAT]).toBe(2);
  });
});

/**
 * The MOVE TRAITS — Demon Grinder PR-7, restructured on the user's review. A
 * stat-block trait that fires on the vehicle's OWN movement (the Crushing
 * Wheels both vehicles roll on; later the Tormentor's Raking Scythes) is SPEC
 * DATA behind TWO surfaces:
 *
 * - a SHORT POINTER note on EVERY planned Drive row (the dash-risk idiom):
 *   creatures passed over must save (DC {{dc}}) or take the wheels' damage —
 *   roll the trait's row. {{dc}} is the ONLY param: the render sites
 *   interpolate params raw ($t(code, params) translates nothing INSIDE
 *   them), so no word crosses the engine boundary in a param (the codex P2
 *   on #501 — the formula and the damage type live on the roll row below,
 *   where the dice-line conventions localize them).
 * - a VEHICLE-level ROLL offer (`<slug>-<id>`, e.g. wheels-tormentor): free
 *   section, NO economy spend (the save/check-recorder precedent — a
 *   consequence of driving, not a choice), no SEAT gate (the wheels roll
 *   whether or not anyone sits at the Helm), a DAMAGE-ONLY dice line built
 *   from the entry's dice and type (the type localizes at the render site
 *   through the damage-type.* keys, exactly like every other dice line),
 *   and ONE legality leg of its own: the vehicle has DRIVEN this turn —
 *   Drive's spend writes a PER-VEHICLE `movement.drove` marker beside the
 *   shared pool, so driving one machine never unlocks another's wheels —
 *   beside the shared wrecked leg. Illegal-but-COMMITTABLE (the engine's
 *   contract), with no apply at all (the recorder shape).
 */
describe('factory: move traits — pointer note on Drive rows + a vehicle-level roll offer', () => {
  /**
   * A MOVE-TRAIT fixture: numbers unlike EITHER shipped vehicle's Crushing
   * Wheels (DC 15/14, 3d8+1 and 2d6 — not 11/4d10 or 13/2d10), and TWO
   * entries — the shape PR-8's Raking Scythes takes when the Tormentor grows
   * a second trait — so a DC, die or type that survived the parameterisation
   * hardcoded fails here even though both vehicles' corpora stay green.
   */
  const WHEELS_ID = 'infernal-wheels';
  const WHEELS_SPEC: InfernalVehicleSpec = {
    ...TEST_SPEC,
    id: WHEELS_ID,
    subject: WHEELS_ID,
    factStem: 'companion.infernalWheels',
    seats: [TEST_SPEC.seats[0]!],
    moveTraits: [
      {
        slug: 'wheels',
        note: 'rule.infernal-wheels.drive.crushing_wheels',
        saveDc: 15,
        damageCount: 3,
        damageDie: 8,
        damageBonus: 1,
        damageType: 'bludgeoning'
      },
      {
        slug: 'scythes',
        note: 'rule.infernal-wheels.drive.raking_scythes',
        saveDc: 14,
        damageCount: 2,
        damageDie: 6,
        damageBonus: 0,
        damageType: 'slashing'
      }
    ]
  };

  /**
   * A SECOND trait-carrying vehicle (different id and stem again): the
   * per-vehicle DROVE marker precision pin — driving one machine must never
   * unlock the other's wheels.
   */
  const WHEELS_SECOND: InfernalVehicleSpec = {
    ...SECOND_SPEC,
    moveTraits: [
      {
        slug: 'wheels',
        note: 'rule.infernal-second.drive.crushing_wheels',
        saveDc: 12,
        damageCount: 2,
        damageDie: 10,
        damageBonus: 0,
        damageType: 'bludgeoning'
      }
    ]
  };

  /** A committed acquire + helm seat + soul-coin fuel record (a legal drive). */
  const fuelledHelm = (spec: InfernalVehicleSpec): EffectInstance[] => [
    infernalAcquireEffect(spec),
    {
      id: `effect-${spec.id}-seat-helm`,
      key: `${spec.id}-seat-helm`,
      state: { [`${spec.factStem}.seats.helm`]: 1 },
      expiry: { kind: 'permanent' }
    },
    {
      id: `effect-${spec.id}-fuel`,
      key: `${spec.id}-fuel`,
      state: { [`${spec.factStem}.fuel.recorded`]: 1 },
      expiry: { kind: 'permanent' }
    }
  ];

  it('each entry is a LINKED annotation on the Drive panel — the note IS the link (user correction)', () => {
    // The user's hands-on correction: the note must LINK to the roll row via
    // the EXISTING annotation-click mechanism (the Extra Attack / Heroic
    // Inspiration / Divine Smite pattern). So the note is no longer a per-row
    // plan diagnostic (which cannot link) — it is an ANNOTATION the Drive
    // panel renders, carrying addsToPlan to the trait's roll row: tap the
    // chip, the roll row joins the plan. The label key is the note key, the
    // DC its interpolation value.
    const mod = buildInfernalVehicle(WHEELS_SPEC);
    const reader: FactReader = {
      num: (n) => (n === 'companion.infernalWheels.active' ? 1 : 0),
      has: (n) => n === 'companion.infernalWheels.active'
    };
    expect(mod.annotate?.(reader, []) ?? []).toEqual([
      {
        key: 'rule.infernal-wheels.drive.crushing_wheels',
        targets: ['move.vehicle.infernal-wheels.companion'],
        values: { dc: 15 },
        addsToPlan: { offer: 'wheels-infernal-wheels' }
      },
      {
        key: 'rule.infernal-wheels.drive.raking_scythes',
        targets: ['move.vehicle.infernal-wheels.companion'],
        values: { dc: 14 },
        addsToPlan: { offer: 'scythes-infernal-wheels' }
      }
    ]);
    // The DRIVE offer declares the label the annotation targets — per-subject,
    // so the Tormentor's chip never lands on the Grinder's drive panel.
    const drive = offers(WHEELS_SPEC).find((o) => o.id === `drive-${WHEELS_ID}`)!;
    expect((drive.ui as Record<string, unknown>).annotationLabels).toEqual([
      'move.vehicle.infernal-wheels.companion'
    ]);
    // And the drive ROW carries no per-row note any more: the plan diagnostic
    // is gone (an error row shows its own error alone — the chip is the note).
    const economy = getModule('action-economy')!;
    const out = evaluate({
      modules: [buildInfernalVehicle(WHEELS_SPEC), economy],
      committed: fuelledHelm(WHEELS_SPEC),
      planned: [
        { instanceId: 'i0', ruleId: `drive-${WHEELS_ID}`, selections: { distance: 20 } },
        { instanceId: 'i1', ruleId: `drive-${WHEELS_ID}`, selections: { distance: 20 } }
      ]
    });
    expect(out.planDiagnostics['i0'] ?? []).toEqual([]);
    expect(out.planDiagnostics['i1']).toEqual([
      { code: `rule.${WHEELS_ID}.drive.no_action`, severity: 'error' }
    ]);
  });

  it("Drive's spend also writes the PER-VEHICLE drove marker (endOfTurn, beside the shared pool)", () => {
    const economy = getModule('action-economy')!;
    const out = evaluate({
      modules: [buildInfernalVehicle(WHEELS_SPEC), economy],
      committed: fuelledHelm(WHEELS_SPEC),
      planned: [{ instanceId: 'i0', ruleId: `drive-${WHEELS_ID}`, selections: { distance: 20 } }]
    });
    // Still ONE keyless endOfTurn effect — now carrying the shared spend AND
    // this vehicle's own drove marker (the wheels' legality gate), which ages
    // away with the turn like every per-turn spend.
    expect(out.effects).toHaveLength(1);
    expect(out.effects[0]!.expiry).toEqual({ kind: 'endOfTurn' });
    expect(out.effects[0]!.state).toEqual({
      'actions.spent': 1,
      'companion.vehicle.movement.spent': 20,
      'companion.infernalWheels.movement.drove': 1
    });
    // A trait is never a DRIVE legality gate: the same three legs as ever
    // (action, out-of-movement, wrecked).
    const drive = offers(WHEELS_SPEC).find((o) => o.id === `drive-${WHEELS_ID}`)!;
    expect(drive.legalWhen).toHaveLength(3);
  });

  it('each entry emits its VEHICLE-level roll offer: free, no seat gate, damage-only dice line', () => {
    const mod = buildInfernalVehicle(WHEELS_SPEC);
    const ids = mod.offer!({ selections: {} }).map((o) => o.id);
    expect(ids).toContain(`wheels-${WHEELS_ID}`);
    expect(ids).toContain(`scythes-${WHEELS_ID}`);
    const wheels = offers(WHEELS_SPEC).find((o) => o.id === `wheels-${WHEELS_ID}`)!;
    // NO SEAT GATE: `when` is the acquire alone — the wheels roll whether or
    // not anyone sits at the Helm (unlike drive/dash/fuel/boost).
    expect(typeof wheels.when).toBe('function');
    expect(
      wheels.when!({
        num: (n) => (n === 'companion.infernalWheels.active' ? 1 : 0),
        has: (n) => n === 'companion.infernalWheels.active'
      })
    ).toBe(true);
    expect(
      wheels.when!({
        num: (n) => (n === 'companion.infernalWheels.seats.helm' ? 1 : 0),
        has: (n) => n === 'companion.infernalWheels.seats.helm'
      }),
      'a seat alone (no acquire) never opens the roll row'
    ).toBe(false);
    // The recorder shape: free section with NO economy cost, filed as an
    // ATTACK with the weapon offers' own bucket (the user's correction — the
    // wheels are in no way a save; the harpoon/bite/swing rows' ATTACK
    // 'weapons' filing is the convention), and a damage-ONLY dice line whose
    // type rides as the IDENTIFIER the render site localizes through
    // damage-type.* (the dice-line convention — never a param, never copy).
    // The bonus appears only when the entry carries one.
    expect(wheels.ui).toEqual({
      section: 'free',
      subject: WHEELS_ID,
      name: 'rule.infernal-wheels.wheels.name',
      description: 'rule.infernal-wheels.wheels.description',
      detailKey: 'vehicle/infernal-test',
      intents: { ATTACK: 'weapons' },
      actionCost: [],
      annotationLabels: ['dice.any.companion'],
      primaryControl: {
        type: 'dice-line',
        dice: [
          {
            sides: 8,
            count: 3,
            bonus: { number: 1 },
            purpose: 'damage',
            damageType: { string: 'bludgeoning' }
          }
        ]
      }
    });
    const scythes = offers(WHEELS_SPEC).find((o) => o.id === `scythes-${WHEELS_ID}`)!;
    expect((scythes.ui as Record<string, unknown>).primaryControl).toEqual({
      type: 'dice-line',
      dice: [
        {
          sides: 6,
          count: 2,
          purpose: 'damage',
          damageType: { string: 'slashing' }
        }
      ]
    });
    // No apply at all — the recorder shape: the row rolls, it commits nothing.
    expect(wheels.apply).toBeUndefined();
    expect(wheels.legalWhen).toHaveLength(2);
    expect(wheels.legalWhen![0]!.diagnostics).toEqual([
      { code: 'rule.infernal-wheels.wheels.not_driven', severity: 'error' }
    ]);
    expect(wheels.legalWhen!.at(-1)!.diagnostics).toEqual([
      { code: 'rule.infernal-wheels.wrecked', severity: 'error' }
    ]);
  });

  it('the roll row is ILLEGAL until the vehicle has driven, then legal in the SAME fold — its own diagnostic', () => {
    const economy = getModule('action-economy')!;
    // Fuelled but not yet driven this turn: the row exists (acquired), is
    // ILLEGAL on its own not-driven leg, and stays committable (the engine's
    // illegal-but-visible contract — no apply means the row commits nothing).
    const before = evaluate({
      modules: [buildInfernalVehicle(WHEELS_SPEC), economy],
      committed: fuelledHelm(WHEELS_SPEC)
    });
    const row = before.availableRules.find((r) => r.rule.id === `wheels-${WHEELS_ID}`);
    expect(row, 'the roll row exists while acquired').toBeDefined();
    expect(row!.legal).toBe(false);
    expect(row!.diagnostics).toEqual([
      { code: 'rule.infernal-wheels.wheels.not_driven', severity: 'error' }
    ]);
    // A planned drive row writes the marker inside the SAME fold: the roll
    // row behind it reads LEGAL — the consequence-of-driving gate in action.
    const after = evaluate({
      modules: [buildInfernalVehicle(WHEELS_SPEC), economy],
      committed: fuelledHelm(WHEELS_SPEC),
      planned: [
        { instanceId: 'i0', ruleId: `drive-${WHEELS_ID}`, selections: { distance: 20 } },
        { instanceId: 'i1', ruleId: `wheels-${WHEELS_ID}` }
      ]
    });
    const driven = after.availableRules.find((r) => r.rule.id === `wheels-${WHEELS_ID}`);
    expect(driven!.legal).toBe(true);
    expect(driven!.diagnostics).toEqual([]);
    expect(after.planDiagnostics['i1'] ?? []).toEqual([]);
  });

  it('the drove marker is PER-VEHICLE: driving one machine never unlocks another’s wheels', () => {
    const economy = getModule('action-economy')!;
    const out = evaluate({
      modules: [buildInfernalVehicle(WHEELS_SPEC), buildInfernalVehicle(WHEELS_SECOND), economy],
      committed: [...fuelledHelm(WHEELS_SPEC), ...fuelledHelm(WHEELS_SECOND)],
      // Drive the FIRST vehicle only.
      planned: [{ instanceId: 'i0', ruleId: `drive-${WHEELS_ID}`, selections: { distance: 20 } }]
    });
    const mine = out.availableRules.find((r) => r.rule.id === `wheels-${WHEELS_ID}`)!;
    expect(mine.legal).toBe(true);
    // The SECOND vehicle shared the SPEND (its pool paid the same feet) but
    // its wheels never turned: its roll row stays illegal on its OWN
    // not-driven leg — the marker is per-vehicle stem, not the shared fact.
    const theirs = out.availableRules.find((r) => r.rule.id === 'wheels-infernal-second')!;
    expect(theirs.legal).toBe(false);
    expect(theirs.diagnostics).toEqual([
      { code: 'rule.infernal-second.wheels.not_driven', severity: 'error' }
    ]);
  });

  it('a spec with NO moveTraits emits nothing — no annotations, no roll offers', () => {
    const economy = getModule('action-economy')!;
    // TEST_SPEC sets no moveTraits (the juke/acMode optionality precedent:
    // what a stat block does not carry does not exist).
    const out = evaluate({
      modules: [buildInfernalVehicle(TEST_SPEC), economy],
      committed: fuelledHelm(TEST_SPEC),
      planned: [{ instanceId: 'i0', ruleId: `drive-${SPEC_ID}`, selections: { distance: 20 } }]
    });
    expect(out.planDiagnostics['i0'] ?? []).toEqual([]);
    expect(out.availableRules.some((r) => r.rule.id.startsWith('wheels-'))).toBe(false);
    expect(out.annotations.some((a) => a.addsToPlan !== undefined)).toBe(false);
  });

  it('the linked note annotation exists ONLY while acquired — never a notice, never a fact', () => {
    // The annotation IS the note now (the user's link correction), gated on
    // the acquire like every vehicle surface: unacquired it emits at all —
    // and it targets the DRIVE panel's label alone, never the notices strip
    // (NOTICE_TARGET) — the chip rides the panel, it is not a standing
    // condition. No fact of any kind backs it.
    const mod = buildInfernalVehicle(WHEELS_SPEC);
    const unacquired: FactReader = { num: () => 0, has: () => false };
    expect(
      mod.annotate?.(unacquired, []) ?? [],
      'an unacquired vehicle emits no trait annotations'
    ).toEqual([]);
    const acquired: FactReader = {
      num: (n) => (n === 'companion.infernalWheels.active' ? 1 : 0),
      has: (n) => n === 'companion.infernalWheels.active'
    };
    for (const a of mod.annotate?.(acquired, []) ?? []) {
      expect(a.targets, 'the trait chip targets its drive panel alone').not.toContain('notice');
      expect(a.targets).toEqual(['move.vehicle.infernal-wheels.companion']);
    }
    const seated = evaluate({ modules: [mod], committed: fuelledHelm(WHEELS_SPEC) });
    expect(seated.availableRules.some((r) => r.rule.id === `drive-${WHEELS_ID}`)).toBe(true);
    expect(Object.keys(seated.facts).some((k) => k.includes('crushing'))).toBe(false);
  });
});

/**
 * The MIGRATION guard: every `rule.*`/`play.*` key the registered Tormentor
 * module EMITS resolves in both locales. The factory builds its keys from spec
 * data, which the static module-i18n-coverage scan cannot expand — this walk
 * restores that guard at the emitted surface (offer ui, legality and plan-row
 * diagnostics, effect chips, annotations, panels, control prefixes).
 */
describe('factory: damage immunities — the recorder panel’s standing note', () => {
  /**
   * An IMMUNITIES fixture: the opt-in spec field both shipped vehicles wire
   * (fire/poison/psychic from each stat block), on a spec whose every other
   * number is TEST_SPEC's — so the emitted note's key, label and type list
   * are all that can differ here.
   */
  const IMMUNE_ID = 'infernal-immune';
  const IMMUNE_SPEC: InfernalVehicleSpec = {
    ...TEST_SPEC,
    id: IMMUNE_ID,
    subject: IMMUNE_ID,
    factStem: 'companion.infernalImmune',
    seats: [TEST_SPEC.seats[0]!],
    immunities: ['fire', 'poison', 'psychic']
  };
  const IMMUNE_NOTE = `rule.${IMMUNE_ID}.record-damage.immunities`;
  const IMMUNE_LABEL = `damage.vehicle.${IMMUNE_ID}.companion`;

  const acquiredReader = (stem: string): FactReader => ({
    num: (n) => (n === `${stem}.active` ? 1 : 0),
    has: (n) => n === `${stem}.active`
  });

  it('a wired spec emits ONE note on the recorder’s own label, types as damageTypes — never params', () => {
    // The note is a STANDING panel annotation (the recorder idiom: the panel
    // the post-hoc reminders ride), not a notice and not a per-row
    // diagnostic. The TYPES ride the damageTypes channel as IDENTIFIERS the
    // render site localizes through damage-type.* — the dice-line convention
    // — so `values` stays ABSENT: no raw English identifier ever crosses
    // into an interpolation param (the PR-7/#501 lesson).
    const annotations =
      buildInfernalVehicle(IMMUNE_SPEC).annotate?.(
        acquiredReader('companion.infernalImmune'),
        []
      ) ?? [];
    const note = annotations.find((a) => a.key === IMMUNE_NOTE);
    expect(note, 'the immunities note is emitted while acquired').toBeDefined();
    expect(note!.targets).toEqual([IMMUNE_LABEL]);
    expect(note!.damageTypes).toEqual(['fire', 'poison', 'psychic']);
    expect(note!.values, 'identifiers never ride interpolation params').toBeUndefined();
    expect(note!.targets).not.toContain('notice');
  });

  it('the DAMAGE offer carries the note’s label — per-subject, and the heal offer carries none', () => {
    const rows = offers(IMMUNE_SPEC);
    const damage = rows.find((o) => o.id === `record-${IMMUNE_ID}-damage`)!;
    expect(damage, 'the damage recorder row exists').toBeDefined();
    expect((damage.ui as Record<string, unknown>).annotationLabels).toEqual([IMMUNE_LABEL]);
    const heal = rows.find((o) => o.id === `record-${IMMUNE_ID}-heal`)!;
    expect(
      (heal.ui as Record<string, unknown>).annotationLabels,
      'repairs have no immunity semantics'
    ).toBeUndefined();
  });

  it('the note exists ONLY while acquired (it rides the panel, and the panel rides the acquire)', () => {
    const mod = buildInfernalVehicle(IMMUNE_SPEC);
    const unacquired: FactReader = { num: () => 0, has: () => false };
    expect(
      mod.annotate?.(unacquired, []) ?? [],
      'an unacquired vehicle emits no immunities note'
    ).toEqual([]);
  });

  it('a spec with NO immunities emits no note and labels no recorder row (opt-in, zero change)', () => {
    // TEST_SPEC wires no immunities — the player/steed shape on a vehicle
    // spec: no annotation, and the damage offer carries no annotationLabels.
    const mod = buildInfernalVehicle(TEST_SPEC);
    expect(
      mod.annotate?.(acquiredReader(F), []) ?? [],
      'no immunities note without the spec field'
    ).toEqual([]);
    const damage = offers(TEST_SPEC).find((o) => o.id === `record-${SPEC_ID}-damage`)!;
    expect((damage.ui as Record<string, unknown>).annotationLabels).toBeUndefined();
  });

  it('the note NEVER gates: an immune-type blow records in full, legal, no diagnostic', () => {
    // 15 fire damage — an immune type, above the fixture's damage threshold:
    // the record lands exactly as ever. Immunity is the GM's call at the
    // table; the recorder stays legal for every type (the notice taxonomy —
    // know BEFORE acting, never a legality gate).
    const out = evaluate({
      modules: [buildInfernalVehicle(IMMUNE_SPEC)],
      committed: [infernalAcquireEffect(IMMUNE_SPEC)],
      planned: [
        { instanceId: 'd1', ruleId: `record-${IMMUNE_ID}-damage`, selections: { amount: 15 } }
      ]
    });
    expect(out.facts['companion.infernalImmune.hp.damageRecorded']).toBe(15);
    expect(out.facts['companion.infernalImmune.hp.current']).toBe(185);
    expect(out.planDiagnostics['d1'] ?? []).toEqual([]);
    expect(out.status.legal).toBe(true);
    // The note still stands beside the planned row — the panel it rides did
    // not move.
    expect(out.annotations.some((a) => a.key === IMMUNE_NOTE)).toBe(true);
  });

  it('the player’s and the steed’s recorders are untouched — no damageTypes anywhere', () => {
    // The option lives on the VEHICLE spec (the factory that owns the
    // annotate share); the shared hpRecorders factory gains nothing
    // unconditional, so the player's and the steed's recorders keep exactly
    // the surfaces they had.
    const player = evaluate({ modules: [coreEvents, hp] });
    expect(player.annotations.every((a) => a.damageTypes === undefined)).toBe(true);
    const playerRow = player.availableRules.find((r) => r.rule.id === 'record-damage')!;
    expect((playerRow.rule.ui as Record<string, unknown>).annotationLabels).toEqual(['damage.any']);
    const steed = evaluate({ modules: [findSteed], committed: [steedEffect(2, 0)] });
    expect(steed.annotations.every((a) => a.damageTypes === undefined)).toBe(true);
    const steedRow = steed.availableRules.find((r) => r.rule.id === 'steed-record-damage')!;
    expect((steedRow.rule.ui as Record<string, unknown>).annotationLabels).toBeUndefined();
  });

  it('both shipped vehicles’ note copy exists in BOTH locales, param-free, leading into the type chips', () => {
    // The label is a lead-in ending in a colon — the localized type chips
    // follow it (the render site composes label + damage-type.* values). NO
    // {{param}} slots: the types never interpolate, so the tlh canary can
    // never leak an English identifier mid-sentence.
    for (const [locale, dict] of [
      ['en', en],
      ['en-x-tlh', tlh]
    ] as const) {
      const rule = dict.rule as unknown as Record<string, Record<string, Record<string, string>>>;
      for (const value of [
        rule.tormentor!['record-damage']!.immunities,
        rule['demon-grinder']!['record-damage']!.immunities
      ]) {
        expect(value, `${locale} immunities note`).toEqual(expect.any(String));
        expect(value!.trim().endsWith(':'), `${locale} note leads into the chips`).toBe(true);
        expect(value, `${locale} note carries no params`).not.toContain('{{');
      }
    }
  });

  it('the types localize at the render site — damage-type.* resolves for every type in BOTH locales', () => {
    // The chips render $t(`damage-type.${type}`) exactly as every dice line
    // does; the note's whole tlh path is the tlh label plus the locale's own
    // damage-type values — nothing hand-embedded, nothing raw.
    for (const [locale, dict] of [
      ['en', en],
      ['en-x-tlh', tlh]
    ] as const) {
      const types = dict['damage-type'] as Record<string, string>;
      for (const type of ['fire', 'poison', 'psychic']) {
        expect(types![type], `${locale} damage-type.${type}`).toEqual(expect.any(String));
        expect(types![type]!.length, `${locale} damage-type.${type} non-empty`).toBeGreaterThan(0);
      }
    }
  });
});

describe('factory: magic weapons — the Magical mark on every fire panel', () => {
  /**
   * A MAGIC-WEAPONS fixture: the opt-in spec field both shipped vehicles wire
   * (each stat block's Magic Weapons trait), on a spec whose every other
   * number is TEST_SPEC's — so the mark's key and label are all that differ.
   */
  const MAGIC_ID = 'infernal-magic';
  const MAGIC_SPEC: InfernalVehicleSpec = {
    ...TEST_SPEC,
    id: MAGIC_ID,
    subject: MAGIC_ID,
    factStem: 'companion.infernalMagic',
    magicWeapons: true
  };
  const MAGIC_MARK = `rule.${MAGIC_ID}.magical`;
  const MAGIC_LABEL = `property.vehicle.${MAGIC_ID}.companion`;

  const acquiredReader: FactReader = {
    num: (n) => (n === 'companion.infernalMagic.active' ? 1 : 0),
    has: (n) => n === 'companion.infernalMagic.active'
  };

  it('a wired spec emits ONE Magical mark on the fire panels’ per-subject label', () => {
    // The Spear +1 shape (a plain mark on a property label), but the label is
    // per-subject and `.companion`-suffixed: the player's own `property.magical`
    // mark can never reach a vehicle's fire panel, nor one vehicle's another's.
    const annotations = buildInfernalVehicle(MAGIC_SPEC).annotate?.(acquiredReader, []) ?? [];
    const marks = annotations.filter((a) => a.key === MAGIC_MARK);
    expect(marks).toHaveLength(1);
    expect(marks[0]!.targets).toEqual([MAGIC_LABEL]);
    expect(marks[0]!.targets).not.toContain('notice');
  });

  it('every weapon station’s fire offer carries the label beside its dice label', () => {
    const fire = offers(MAGIC_SPEC).find((o) => o.id === `fire-${MAGIC_ID}-ballista`)!;
    expect(fire, 'the fire row exists').toBeDefined();
    expect((fire.ui as Record<string, unknown>).annotationLabels).toEqual([
      'dice.any.companion',
      MAGIC_LABEL
    ]);
  });

  it('the mark exists ONLY while acquired', () => {
    const unacquired: FactReader = { num: () => 0, has: () => false };
    expect(
      (buildInfernalVehicle(MAGIC_SPEC).annotate?.(unacquired, []) ?? []).filter(
        (a) => a.key === MAGIC_MARK
      )
    ).toEqual([]);
  });

  it('a spec with NO magicWeapons emits no mark and labels its fire rows with dice only', () => {
    const marks = (buildInfernalVehicle(TEST_SPEC).annotate?.(acquiredReader, []) ?? []).filter(
      (a) => a.key.endsWith('.magical')
    );
    expect(marks).toEqual([]);
    const fire = offers(TEST_SPEC).find((o) => o.id === `fire-${SPEC_ID}-ballista`)!;
    expect((fire.ui as Record<string, unknown>).annotationLabels).toEqual(['dice.any.companion']);
  });

  it('both shipped vehicles’ Magical copy exists in BOTH locales', () => {
    for (const [locale, dict] of [
      ['en', en],
      ['en-x-tlh', tlh]
    ] as const) {
      const rule = dict.rule as unknown as Record<string, Record<string, unknown>>;
      for (const vehicle of ['tormentor', 'demon-grinder'])
        expect(rule[vehicle]!.magical, `${locale} ${vehicle}.magical`).toEqual(expect.any(String));
    }
  });
});

describe('factory: the registered Tormentor module emits only resolvable keys', () => {
  const TORMENTOR = 'tormentor';
  const TF = 'companion.tormentor';

  /** Flatten a locale dict exactly as sveltekit-i18n does (dot-joined leaves). */
  function flatKeys(locale: unknown, prefix: string, out: Set<string>): void {
    if (typeof locale === 'string') {
      out.add(prefix);
      return;
    }
    if (locale && typeof locale === 'object' && !Array.isArray(locale)) {
      for (const [k, v] of Object.entries(locale)) flatKeys(v, prefix ? `${prefix}.${k}` : k, out);
    }
  }

  /** Deep-walk a plain `ui`/effect payload for every i18n-shaped string it carries. */
  function i18nStrings(node: unknown, out: Set<string>): void {
    if (typeof node === 'string') {
      if (/^(rule|play|planner)\.[a-zA-Z0-9._-]+$/.test(node)) out.add(node);
    } else if (node && typeof node === 'object') {
      for (const v of Object.values(node)) i18nStrings(v, out);
    }
  }

  function collectedKeys(): Set<string> {
    const mod = getModule(TORMENTOR)!;
    const keys = new Set<string>();
    // The offer catalog's ui (names, descriptions, control labels/prefixes)…
    for (const offer of mod.offer!({ selections: {} })) {
      i18nStrings(offer.ui, keys);
      // …and every legality leg's diagnostic code.
      for (const leg of offer.legalWhen ?? [])
        for (const d of leg.diagnostics) i18nStrings(d.code, keys);
    }
    // The plan fold: advertised effect chips, per-row diagnostics (the apply
    // re-checks + the bounce/mishap/risk notices), and the final annotations.
    const out = evaluate({
      modules: [mod],
      planned: [
        { instanceId: 'a', ruleId: 'flip-tormentor-upright' },
        { instanceId: 'b', ruleId: 'acquire-tormentor' },
        { instanceId: 'c', ruleId: 'set-tormentor-occupancy', selections: { occupancy: 3 } },
        { instanceId: 'd', ruleId: 'knock-tormentor-prone' },
        { instanceId: 'e', ruleId: 'take-tormentor-passenger-seat' },
        { instanceId: 'f', ruleId: 'take-tormentor-harpoon-seat' },
        { instanceId: 'g', ruleId: 'take-tormentor-clinger-seat' },
        { instanceId: 'h', ruleId: 'take-tormentor-helm-seat' },
        { instanceId: 'i', ruleId: 'set-tormentor-fuel', selections: { fuel: 1 } },
        { instanceId: 'j', ruleId: 'set-tormentor-boost', selections: { boost: 1 } },
        { instanceId: 'k', ruleId: 'record-tormentor-damage', selections: { amount: 5 } },
        { instanceId: 'l', ruleId: 'record-tormentor-damage', selections: { amount: 60 } },
        { instanceId: 'm', ruleId: 'record-tormentor-heal', selections: { amount: 10 } },
        { instanceId: 'n', ruleId: 'drive-tormentor', selections: { distance: 30 } },
        { instanceId: 'o', ruleId: 'dash-tormentor' },
        { instanceId: 'p', ruleId: 'juke-tormentor' },
        { instanceId: 'q', ruleId: 'fire-tormentor-harpoon' }
      ]
    });
    for (const effect of out.effects) if (effect.display) i18nStrings(effect.display, keys);
    for (const diags of Object.values(out.planDiagnostics))
      for (const d of diags) i18nStrings(d.code, keys);
    // The annotate surface, with every standing-notice fact set directly —
    // `active` included, so the acquired-only annotations (the move-trait
    // chips, the PR-9 immunities note) land in the walked key set too.
    const reader: FactReader = {
      num: (n) =>
        n === `${TF}.active` ||
        n === `${TF}.prone` ||
        n === `${TF}.destroyed` ||
        n === `${TF}.seats.clinger`
          ? 1
          : 0,
      has: (n) =>
        n === `${TF}.active` ||
        n === `${TF}.prone` ||
        n === `${TF}.destroyed` ||
        n === `${TF}.seats.clinger`
    };
    for (const a of mod.annotate!(reader, [])) i18nStrings([a.key, a.body, a.source], keys);
    // The declared panels (the label surface the renderer translates).
    for (const p of mod.panels ?? []) i18nStrings(p.entry, keys);
    return keys;
  }

  it('collects a meaningful key set (the walk is not silently broken)', () => {
    expect(collectedKeys().size).toBeGreaterThan(60);
  });

  for (const [locale, dict] of [
    ['en', en],
    ['en-x-tlh', tlh]
  ] as const) {
    it(`every emitted key resolves in ${locale}`, () => {
      const flat = new Set<string>();
      flatKeys(dict, '', flat);
      const missing = [...collectedKeys()].filter((key) => !flat.has(key));
      expect(missing.sort(), `unresolved keys in ${locale}`).toEqual([]);
    });
  }
});

/**
 * The SAME emitted-surface i18n guard, for the registered Demon Grinder module
 * (PR-3 base, PR-4 seats, PR-5 Wrecking Ball, PR-6 Chomper): the factory
 * builds its keys from spec data the static module-i18n-coverage scan cannot
 * expand, so this walk restores the guard at the EMITTED surface — offer ui
 * (the station take/leave pairs, the fire offers, and the helm-gated
 * drive/dash/fuel/boost rows), legality diagnostics, advertised effect chips,
 * plan-row diagnostics (the bounce/mishap notes, the dash risk), annotations,
 * panels.
 */
describe('factory: the registered Demon Grinder module emits only resolvable keys', () => {
  const DG = 'demon-grinder';
  const DGF = 'companion.demonGrinder';

  /** Flatten a locale dict exactly as sveltekit-i18n does (dot-joined leaves). */
  function dgFlatKeys(locale: unknown, prefix: string, out: Set<string>): void {
    if (typeof locale === 'string') {
      out.add(prefix);
      return;
    }
    if (locale && typeof locale === 'object' && !Array.isArray(locale)) {
      for (const [k, v] of Object.entries(locale))
        dgFlatKeys(v, prefix ? `${prefix}.${k}` : k, out);
    }
  }

  /** Deep-walk a plain `ui`/effect payload for every i18n-shaped string it carries. */
  function dgI18nStrings(node: unknown, out: Set<string>): void {
    if (typeof node === 'string') {
      if (/^(rule|play|planner)\.[a-zA-Z0-9._-]+$/.test(node)) out.add(node);
    } else if (node && typeof node === 'object') {
      for (const v of Object.values(node)) dgI18nStrings(v, out);
    }
  }

  function dgCollectedKeys(): Set<string> {
    const registered = getModule(DG);
    if (!registered) throw new Error(`${DG} is not registered in the registry`);
    const mod = registered;
    const keys = new Set<string>();
    // The offer catalog's ui (names, descriptions, control labels/prefixes —
    // the dormant helm-gated offers included)… and every legality leg's code.
    for (const offer of mod.offer!({ selections: {} })) {
      dgI18nStrings(offer.ui, keys);
      for (const leg of offer.legalWhen ?? [])
        for (const d of leg.diagnostics) dgI18nStrings(d.code, keys);
    }
    // The plan fold: effect chips, per-row diagnostics (the re-checks, the
    // bounce and mishap notes, the wrecked leg on a planned-anyway repair).
    const out = evaluate({
      modules: [mod],
      planned: [
        { instanceId: 'a', ruleId: `flip-${DG}-upright` },
        { instanceId: 'b', ruleId: `acquire-${DG}` },
        { instanceId: 'c', ruleId: `set-${DG}-occupancy`, selections: { occupancy: 3 } },
        { instanceId: 'd', ruleId: `knock-${DG}-prone` },
        { instanceId: 'e', ruleId: `record-${DG}-damage`, selections: { amount: 5 } },
        { instanceId: 'f', ruleId: `record-${DG}-damage`, selections: { amount: 200 } },
        { instanceId: 'g', ruleId: `record-${DG}-heal`, selections: { amount: 10 } },
        // PR-4: the stations — the seat chips, the fire row, and the Helm's
        // gated activities (planned-anyway where exclusivity would refuse:
        // the fold still executes every row, collecting its keys). PR-5 adds
        // the Wrecking Ball's and PR-6 the Chomper's rows the same way, each
        // FIRE planned while its seat stands (the take executes before it;
        // the leave after) so the rider notes land in the fold's
        // diagnostics too.
        { instanceId: 'h', ruleId: `take-${DG}-helm-seat` },
        { instanceId: 'i', ruleId: `take-${DG}-harpoon-seat` },
        { instanceId: 'j', ruleId: `leave-${DG}-helm-seat` },
        { instanceId: 'k', ruleId: `fire-${DG}-harpoon` },
        { instanceId: 'l', ruleId: `drive-${DG}`, selections: { distance: 30 } },
        { instanceId: 'm', ruleId: `dash-${DG}` },
        { instanceId: 'n', ruleId: `set-${DG}-fuel`, selections: { fuel: 1 } },
        { instanceId: 'o', ruleId: `set-${DG}-boost`, selections: { boost: 1 } },
        { instanceId: 'p', ruleId: `take-${DG}-wrecking-ball-seat` },
        { instanceId: 'q', ruleId: `fire-${DG}-wrecking-ball` },
        { instanceId: 'r', ruleId: `leave-${DG}-wrecking-ball-seat` },
        { instanceId: 's', ruleId: `take-${DG}-chomper-seat` },
        { instanceId: 't', ruleId: `fire-${DG}-chomper` },
        { instanceId: 'u', ruleId: `leave-${DG}-chomper-seat` }
      ]
    });
    for (const effect of out.effects) if (effect.display) dgI18nStrings(effect.display, keys);
    for (const diags of Object.values(out.planDiagnostics))
      for (const d of diags) dgI18nStrings(d.code, keys);
    // The annotate surface, with every standing-notice fact set directly —
    // `active` included, so the acquired-only annotations (the wheels chip,
    // the PR-9 immunities note) land in the walked key set too.
    const reader: FactReader = {
      num: (n) =>
        n === `${DGF}.active` || n === `${DGF}.prone` || n === `${DGF}.destroyed` ? 1 : 0,
      has: (n) => n === `${DGF}.active` || n === `${DGF}.prone` || n === `${DGF}.destroyed`
    };
    for (const a of mod.annotate!(reader, [])) dgI18nStrings([a.key, a.body, a.source], keys);
    // The declared panels (the label surface the renderer translates).
    for (const p of mod.panels ?? []) dgI18nStrings(p.entry, keys);
    return keys;
  }

  it('collects a meaningful key set (the walk is not silently broken)', () => {
    expect(dgCollectedKeys().size).toBeGreaterThan(50);
  });

  it('collects the station keys — PR-4 helm/flinger, PR-5 wrecking ball, PR-6 chomper', () => {
    const keys = dgCollectedKeys();
    for (const key of [
      `rule.${DG}.take-helm-seat.name`,
      `rule.${DG}.take-helm-seat.description`,
      `rule.${DG}.leave-helm-seat.name`,
      `rule.${DG}.take-harpoon-seat.description`,
      `rule.${DG}.leave-harpoon-seat.name`,
      `rule.${DG}.seat-helm-effect.name`,
      `rule.${DG}.seat-harpoon-effect.name`,
      `rule.${DG}.fire-harpoon.name`,
      `rule.${DG}.fire-harpoon.description`,
      `rule.${DG}.fire-harpoon.no_action`,
      `rule.${DG}.take-chomper-seat.name`,
      `rule.${DG}.take-chomper-seat.description`,
      `rule.${DG}.leave-chomper-seat.name`,
      `rule.${DG}.leave-chomper-seat.description`,
      `rule.${DG}.seat-chomper-effect.name`,
      `rule.${DG}.fire-chomper.name`,
      `rule.${DG}.fire-chomper.description`,
      `rule.${DG}.fire-chomper.no_action`,
      `rule.${DG}.fire-chomper.rider`,
      `rule.${DG}.take-wrecking-ball-seat.name`,
      `rule.${DG}.take-wrecking-ball-seat.description`,
      `rule.${DG}.leave-wrecking-ball-seat.name`,
      `rule.${DG}.leave-wrecking-ball-seat.description`,
      `rule.${DG}.seat-wrecking-ball-effect.name`,
      `rule.${DG}.fire-wrecking-ball.name`,
      `rule.${DG}.fire-wrecking-ball.description`,
      `rule.${DG}.fire-wrecking-ball.no_action`,
      `rule.${DG}.fire-wrecking-ball.rider`,
      `rule.${DG}.take-seat.already_seated`,
      `rule.${DG}.take-seat.full`,
      `rule.${DG}.leave-seat.not_seated`
    ])
      expect(keys, `the walk collected ${key}`).toContain(key);
    // The RIDER note is OPT-IN spec data (the dash-risk idiom on a weapon):
    // the flinger's riders stay detail copy (PR-4's ruling), so its fire
    // rows carry no note — optionality pinned at the emitted surface.
    expect(
      keys.has(`rule.${DG}.fire-harpoon.rider`),
      'the flinger fire row carries no rider note'
    ).toBe(false);
  });

  it('the flat spec walks no mode keys (the absent branch emits none)', () => {
    const keys = dgCollectedKeys();
    expect([...keys].some((k) => k.includes('acMotionless') || k.includes('ac-mode'))).toBe(false);
  });

  for (const [locale, dict] of [
    ['en', en],
    ['en-x-tlh', tlh]
  ] as const) {
    it(`every emitted key resolves in ${locale}`, () => {
      const flat = new Set<string>();
      dgFlatKeys(dict, '', flat);
      const missing = [...dgCollectedKeys()].filter((key) => !flat.has(key));
      expect(missing.sort(), `unresolved keys in ${locale}`).toEqual([]);
    });
  }
});
