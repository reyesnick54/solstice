import type { AirwallexGateway } from './gateway.ts';

export type AirwallexReadinessCheck = { readonly id: string; readonly status: 'PASS' | 'WARN' | 'FAIL'; readonly detail: string };

/** Pre-flight for the company's Airwallex account. Moves no money. */
export async function runAirwallexReadinessCheck(gateway: AirwallexGateway): Promise<{
  readonly ready: boolean;
  readonly checks: readonly AirwallexReadinessCheck[];
}> {
  const checks: AirwallexReadinessCheck[] = [];
  const creds = await gateway.checkCredentials();
  checks.push({ id: 'credentials', status: creds.ok ? 'PASS' : 'FAIL', detail: creds.message });
  const balances = await gateway.balances();
  if ('error' in balances) {
    checks.push({ id: 'balances', status: 'FAIL', detail: balances.error });
  } else {
    checks.push({ id: 'balances', status: 'PASS', detail: `${balances.length} currency balance(s)` });
    // Non-zero check on the decimal text; money is never parsed into a float.
    const funded = balances.some((b) => /^[0-9.]+$/.test(b.amount) && /[1-9]/.test(b.amount));
    checks.push(
      funded
        ? { id: 'funded', status: 'PASS', detail: balances.map((b) => `${b.amount} ${b.currency}`).join(', ') }
        : { id: 'funded', status: 'WARN', detail: 'account has no available funds yet' },
    );
  }
  checks.push({
    id: 'unconfirmed_routes',
    status: 'WARN',
    detail: 'Antigua and Saudi Arabia routes are not confirmed in Airwallex docs; route those team members through Nium until validated',
  });
  return { ready: !checks.some((c) => c.status === 'FAIL'), checks };
}
