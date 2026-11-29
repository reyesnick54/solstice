import { PQC_LIBRARY_SELECTION } from '@solstice/security';

export const NEXUS_PQ_READINESS = Object.freeze({
  status: 'EVALUATED_NOT_QUALIFIED',
  hybridConstructionRequired: true,
  families: PQC_LIBRARY_SELECTION.families,
  simulationAlgorithmIds: PQC_LIBRARY_SELECTION.simulationAlgorithmIds,
  notes:
    'ML-KEM / ML-DSA may be integrated via hybrid key packages when independently assessed. Simulation PQ IDs are not qualified production cryptography.',
});