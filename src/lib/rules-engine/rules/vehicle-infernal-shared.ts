import type { RuleModule } from '../builder';

/**
 * The SHARED infernal-vehicle rule group — what every infernal vehicle has in
 * common at the PLAYER level, as opposed to what each vehicle owns under its
 * own stem. Each vehicle rule group (`tormentor`, `demon-grinder`, …) is
 * built by the factory in rules/infernal-vehicle.ts and `requires` this one,
 * so a character that adds any vehicle carries it, and the load-time requires
 * self-heal delivers it to characters that had a vehicle before it existed.
 *
 * It owns the ONE-SEAT-PER-PLAYER rule across vehicles. Every loaded vehicle
 * CONTRIBUTES how many of its seats the player holds to
 * `companion.vehicle.seats.held` (`combine: 'sum'` — the factory's seat-count
 * contribution, the same no-vehicle-list shape as `cover.seat`); this module
 * derives the boolean the vehicles' take-seat legality reads. Seated anywhere
 * means no seat may be taken anywhere — on this vehicle or any other — while
 * owning one of each vehicle stays legal.
 *
 * Facts live in the `companion.vehicle.*` namespace beside the per-vehicle
 * stems (`companion.tormentor.*`, …) and the shared movement spend
 * (`companion.vehicle.movement.spent`). Spelled as literals here and in the
 * factory on purpose: a rule module importing another's chunk would break
 * code-splitting (the verify-chunks guard).
 */
const SEATS_HELD = 'companion.vehicle.seats.held';
const SEATED = 'companion.vehicle.seated';

const infernalVehicleShared: RuleModule = {
  id: 'infernal-vehicle',
  derive: () => [{ fact: SEATED, value: (f) => (f.num(SEATS_HELD) > 0 ? 1 : 0) }]
};

export default infernalVehicleShared;
