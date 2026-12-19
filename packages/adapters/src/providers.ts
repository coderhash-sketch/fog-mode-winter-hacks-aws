/**
 * Normalized RailwayDataProvider Architecture (Transformation Part 4.2).
 *
 * Clearly distinguishes:
 *  - OfficialRailwayProvider (requires authorized government/agency agreement)
 *  - AuthorizedThirdPartyProvider (requires valid commercial API key)
 *  - HistoricalDataProvider (recorded replay datasets for temporal validation)
 *  - SyntheticSimulationProvider (primary zero-dependency demo source)
 *
 * Every timestamp is normalized to UTC ISO-8601.
 * Source timestamps (`sourceTs`) are ALWAYS kept distinct from ingestion timestamps (`ingestedAt`).
 */

export type VerificationStatus = 'verified' | 'estimated' | 'unverified' | 'simulated';

export interface NormalizedRailwayRecord {
  trainId: string;
  stationCode: string;
  scheduledTs: string; // UTC ISO
  estimatedTs?: string; // UTC ISO
  actualTs?: string; // UTC ISO
  delaySec: number;
  platform?: string;
  platformVerified: boolean;
  cancelled: boolean;
  sourceId: string;
  sourceTs: string; // UTC ISO — when source observed it
  ingestedAt: string; // UTC ISO — when Fog Mode ingested it
  freshnessSec: number;
  confidence: number; // [0, 1]
  verificationStatus: VerificationStatus;
}

export interface RailwayDataProvider {
  readonly providerId: string;
  readonly verificationStatus: VerificationStatus;
  readonly requiresCredentials: boolean;
  healthCheck(): { configured: boolean; connected: boolean; statusMessage: string };
  fetchUpdates(trainIds: string[]): Promise<NormalizedRailwayRecord[]>;
}

/** Official agency provider stub (e.g., CRIS/NTES or UK RDM Darwin). Zero invented endpoints! */
export class OfficialRailwayProvider implements RailwayDataProvider {
  readonly providerId = 'official-railway-agency';
  readonly verificationStatus: VerificationStatus = 'verified';
  readonly requiresCredentials = true;

  constructor(private readonly credentialsConfigured = false) {}

  healthCheck() {
    if (!this.credentialsConfigured) {
      return {
        configured: false,
        connected: false,
        statusMessage: 'Not connected: Indian Railways NTES has no public developer API. Requires official CRIS licensing agreement.',
      };
    }
    return {
      configured: true,
      connected: false,
      statusMessage: 'Credentials configured — awaiting authorized agency gateway handshake.',
    };
  }

  async fetchUpdates(): Promise<NormalizedRailwayRecord[]> {
    // Intentionally returns [] until an authorized agency endpoint is supplied.
    return [];
  }
}

/** Commercial authorized third-party API adapter stub. */
export class AuthorizedThirdPartyProvider implements RailwayDataProvider {
  readonly providerId = 'authorized-third-party';
  readonly verificationStatus: VerificationStatus = 'estimated';
  readonly requiresCredentials = true;

  constructor(private readonly apiKey?: string) {}

  healthCheck() {
    return {
      configured: Boolean(this.apiKey),
      connected: false,
      statusMessage: this.apiKey
        ? 'API key set — live provider validation required before production routing.'
        : 'Disabled: No authorized third-party rail API key configured.',
    };
  }

  async fetchUpdates(): Promise<NormalizedRailwayRecord[]> {
    return [];
  }
}

/** Historical recorded-feed provider for temporal backtesting. */
export class HistoricalDataProvider implements RailwayDataProvider {
  readonly providerId = 'historical-dataset';
  readonly verificationStatus: VerificationStatus = 'unverified';
  readonly requiresCredentials = false;

  constructor(private readonly records: NormalizedRailwayRecord[] = []) {}

  healthCheck() {
    return {
      configured: this.records.length > 0,
      connected: this.records.length > 0,
      statusMessage:
        this.records.length > 0
          ? `Loaded ${this.records.length} historical observations.`
          : 'No real-world historical ground-truth dataset loaded yet (synthetic validation active).',
    };
  }

  async fetchUpdates(trainIds: string[]): Promise<NormalizedRailwayRecord[]> {
    const set = new Set(trainIds);
    return this.records.filter((r) => set.has(r.trainId));
  }
}

/** Synthetic simulator provider — clearly labelled SIMULATED, always available. */
export class SyntheticSimulationProvider implements RailwayDataProvider {
  readonly providerId = 'fog-mode-synthetic-sim';
  readonly verificationStatus: VerificationStatus = 'simulated';
  readonly requiresCredentials = false;

  healthCheck() {
    return {
      configured: true,
      connected: true,
      statusMessage: 'Simulated local telemetry stream operational (zero live feed dependency).',
    };
  }

  async fetchUpdates(trainIds: string[]): Promise<NormalizedRailwayRecord[]> {
    const now = new Date().toISOString();
    return trainIds.map((trainId) => ({
      trainId,
      stationCode: 'PRYJ',
      scheduledTs: now,
      estimatedTs: now,
      delaySec: 0,
      platform: 'P4',
      platformVerified: false,
      cancelled: false,
      sourceId: this.providerId,
      sourceTs: now,
      ingestedAt: now,
      freshnessSec: 0,
      confidence: 0.85,
      verificationStatus: 'simulated',
    }));
  }
}
