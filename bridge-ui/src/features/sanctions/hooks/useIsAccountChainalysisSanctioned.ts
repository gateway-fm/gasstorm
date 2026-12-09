import { useEthereumAccount } from '@hyperlane-xyz/widgets';
import { useQuery } from '@tanstack/react-query';
import { isAddress } from 'viem';
import { useMultiProvider } from '../../chains/hooks';

// Replaces the retired Chainalysis on-chain Sanctions Oracle (0x40C5...C8fb),
// which stopped receiving updates in March 2026.
// Keyless simple CORS GET (10 official lists): https://eaglevirtual.com/api#chainalysis-migration
const SANCTIONS_CHECK_BASE = 'https://eaglevirtual.com/v1/check';

async function fetchIsSanctioned(address: string, signal?: AbortSignal): Promise<boolean> {
  const res = await fetch(`${SANCTIONS_CHECK_BASE}/${encodeURIComponent(address)}?only=sanctions`, {
    signal,
  });
  if (!res.ok) throw new Error(`Sanctions check failed (HTTP ${res.status})`);
  const payload: unknown = await res.json();
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Unexpected sanctions response');
  }
  const sanctions = (payload as Record<string, unknown>).sanctions;
  if (!sanctions || typeof sanctions !== 'object' || Array.isArray(sanctions)) {
    throw new Error('Missing sanctions payload');
  }
  const { complete, status } = sanctions as Record<string, unknown>;
  if (complete !== true) throw new Error('Sanctions status incomplete');
  if (status === 'SANCTIONED') return true;
  if (status === 'NONE' || status === 'UNSANCTIONED') return false;
  throw new Error('Unexpected sanctions status');
}

export function useIsAccountChainalysisSanctioned() {
  const multiProvider = useMultiProvider();
  const evmAddress = useEthereumAccount(multiProvider).addresses[0]?.address;
  const validAddress = evmAddress && isAddress(evmAddress) ? evmAddress : undefined;

  const sanctioned = useQuery({
    queryKey: ['sanctions', 'eagle-virtual', validAddress],
    queryFn: ({ signal }) => (validAddress ? fetchIsSanctioned(validAddress, signal) : Promise.resolve(false)),
    enabled: !!validAddress,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });

  return !!sanctioned.data;
}
