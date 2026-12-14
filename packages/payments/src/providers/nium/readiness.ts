import type { NiumGateway } from './gateway.ts';

export type NiumReadinessCheck = { readonly id: string; readonly status: 'PASS' | 'WARN' | 'FAIL'; readonly detail: string };

/**
 * Pre-flight for the company's Nium account. Moves no money.
 * Confirms credentials, the client, the company wallet, and that the wallet
 * response parses, which also confirms the balance-shape assumption.
 */
export async function runNiumReadinessCheck(gateway: NiumGateway): Promise<{
  readonly ready: boolean;
  readonly checks: readonly NiumReadinessCheck[];
}> {
  const checks: NiumReadinessCheck[] = [];
  const client = await gateway.clientDetails();
  checks.push(
    client.ok
      ? { id: 'credentials', status: 'PASS', detail: `Nium client answered${client.name ? ` (${client.name})` : ''}` }
      : { id: 'credentials', status: 'FAIL', detail: client.message },
  );
  const balances = await gateway.balances();
  if ('error' in balances) {
    checks.push({ id: 'wallet', status: 'FAIL', detail: balances.error });
  } else {
    checks.push({ id: 'wallet', status: 'PASS', detail: `wallet reachable, ${balances.length} currency balance(s)` });
    // Non-zero check on the decimal text itself; money is never parsed into a float.
    const funded = balances.some((b) => /^[0-9.]+$/.test(b.amount) && /[1-9]/.test(b.amount));
    checks.push(
      funded
        ? { id: 'funded', status: 'PASS', detail: balances.map((b) => `${b.amount} ${b.currency}`).join(', ') }
        : { id: 'funded', status: 'WARN', detail: 'company wallet has no funds yet' },
    );
  }
  return { ready: !checks.some((c) => c.status === 'FAIL'), checks };
}
