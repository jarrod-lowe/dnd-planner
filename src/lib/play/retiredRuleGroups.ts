/**
 * Rule-group ids that no longer exist in the catalog, unassigned from a
 * character the next time it loads (playStore.loadRuleGroups).
 *
 * Deleting a group from data/rule-groups removes it from the catalog at the
 * next sync, but each character's assignment record to it lingers: the
 * engine skips an id with no module, and Manage Rules lists only catalog
 * groups, so the player can neither see nor remove it. Listing the id here
 * is how a retirement reaches existing characters.
 *
 * An explicit list, never "whatever the catalog didn't return": a transient
 * catalog miss must not strip a character's real groups. Add an id here in
 * the same change that removes its group; entries can stay indefinitely
 * (unassigning an id a character does not hold is never attempted).
 */
export const RETIRED_RULE_GROUP_IDS: ReadonlySet<string> = new Set([
  // Feature-level detail groups folded into their parent group's `details`
  // list — a rule group is the whole vehicle or spell a player adds, never
  // one feature of it.
  'tormentor-prone-detail',
  'tormentor-damage-detail',
  'tormentor-harpoon-detail',
  'tormentor-helm-detail',
  'tormentor-fuel-detail',
  'tormentor-clinger-detail',
  'demon-grinder-prone-detail',
  'demon-grinder-damage-detail',
  'demon-grinder-helm-detail',
  'demon-grinder-harpoon-detail',
  'demon-grinder-wrecking-ball-detail',
  'demon-grinder-chomper-detail',
  'demon-grinder-fuel-detail',
  'otherworldly-slam-detail',
  'healing-touch-detail',
  'fey-step-detail',
  'fell-glare-detail',
  // The Tormentor's damage-control seat group, retired when acquiring became
  // equipping the vehicle.
  'vehicle-tormentor-damage-control'
]);
