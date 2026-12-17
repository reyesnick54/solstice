/**
 * ReyBeam gateway service facade. Thin HTTP transport to ReyBeam domain
 * observability and health surfaces — no business logic or ledger mutation.
 */
export {
  createReyBeamGatewayPlane,
  reybeamGatewayHealth,
  type ReyBeamGatewayPlane,
} from './plane.ts';
export {
  createReyBeamGatewayServer,
  dispatchReyBeamGatewayRequest,
  listenReyBeamGateway,
  type ReyBeamGatewayDispatchResult,
  type ReyBeamGatewayServerOptions,
} from './server.ts';