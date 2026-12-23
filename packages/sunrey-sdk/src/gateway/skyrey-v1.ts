import { dispatchSkyreyChainHttp } from '@solstice/civic-integrity/api';

export function handleSkyreyV1Get(path: string): { readonly status: number; readonly body: unknown } {
  const result = dispatchSkyreyChainHttp({ method: 'GET', path });
  return { status: result.status, body: result.body };
}

export function isSkyreyV1Path(path: string): boolean {
  return path === '/v1/skyrey/asset' || path.startsWith('/v1/skyrey/');
}