/** Wave 10 simulation documentation partners (not live connectors). */

export const WAVE10_SIMULATION_PARTNER_IDS = Object.freeze(['partner_sim_hrdoc'] as const);

export type Wave10SimulationPartnerId = (typeof WAVE10_SIMULATION_PARTNER_IDS)[number];

export function isWave10SimulationPartnerId(partnerId: string): partnerId is Wave10SimulationPartnerId {
  return (WAVE10_SIMULATION_PARTNER_IDS as readonly string[]).includes(partnerId);
}