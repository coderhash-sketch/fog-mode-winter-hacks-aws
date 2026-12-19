import type { CorridorId, StationConfig } from '@fog-mode/api-types';

/**
 * Hand-built corridor networks, 3D station platform topologies, and timetable services
 * for the two recommended synthetic scenario packs (Blueprint Section 14.1):
 *   1. UK Thames Corridor (Paddington -> Reading -> Oxford / Didcot / Bristol)
 *   2. Delhi NCR Corridor (New Delhi -> Ghaziabad / Anand Vihar / Nizamuddin / Gurgaon)
 *
 * All timetable and geometry values are synthetic demo fixtures [A].
 */
export interface CorridorStationNode {
  code: string;
  name: string;
  corridor: CorridorId;
  x: number; // 3D world coords for holographic map
  z: number;
  elevation: number;
  lat: number;
  lon: number;
  isInterchange: boolean;
  regionLabel: string;
}

export interface CorridorEdge {
  from: string;
  to: string;
  lineName: string;
  distanceKm: number;
  baseDurationMin: number;
  color: string;
}

export interface TimetableService {
  serviceId: string;
  serviceName: string;
  operator: string;
  corridor: CorridorId;
  from: string;
  to: string;
  interchange: string;
  /** Offset in minutes relative to scenario base time */
  departOffsetMin: number;
  arriveOffsetMin: number;
  platform: string;
  headwayMin: number;
  isLastService: boolean;
  changes: number;
  costDelta: number;
  /** Default delay sensitivity to fog correlation [0, 1] */
  fogExposure: number;
}

export const CORRIDOR_NODES: CorridorStationNode[] = [
  // UK Thames Corridor
  { code: 'PAD', name: 'London Paddington', corridor: 'uk-thames', x: -16, z: 3, elevation: 0.4, lat: 51.5154, lon: -0.1755, isInterchange: true, regionLabel: 'Central London' },
  { code: 'SLO', name: 'Slough', corridor: 'uk-thames', x: -8, z: 2.2, elevation: 0.5, lat: 51.5117, lon: -0.5919, isInterchange: true, regionLabel: 'Berkshire' },
  { code: 'RDG', name: 'Reading', corridor: 'uk-thames', x: 0, z: 0, elevation: 0.7, lat: 51.4586, lon: -0.9718, isInterchange: true, regionLabel: 'Thames Hub' },
  { code: 'DID', name: 'Didcot Parkway', corridor: 'uk-thames', x: 7.5, z: -2.2, elevation: 0.9, lat: 51.6119, lon: -1.2435, isInterchange: true, regionLabel: 'Oxfordshire' },
  { code: 'OXF', name: 'Oxford', corridor: 'uk-thames', x: 10, z: -8.5, elevation: 1.1, lat: 51.7534, lon: -1.27, isInterchange: false, regionLabel: 'North Branch' },
  { code: 'SWI', name: 'Swindon', corridor: 'uk-thames', x: 14.5, z: 2.5, elevation: 1.4, lat: 51.5655, lon: -1.7858, isInterchange: true, regionLabel: 'Wiltshire' },
  { code: 'BRI', name: 'Bristol Temple Meads', corridor: 'uk-thames', x: 20, z: 7.5, elevation: 0.8, lat: 51.449, lon: -2.5811, isInterchange: false, regionLabel: 'West Terminus' },
  { code: 'NWY', name: 'Newbury', corridor: 'uk-thames', x: 3.5, z: 8.5, elevation: 1.0, lat: 51.3982, lon: -1.3212, isInterchange: false, regionLabel: 'Kennet Line' },

  // Delhi NCR Corridor
  { code: 'GGN', name: 'Gurugram', corridor: 'delhi-ncr', x: -15, z: 7, elevation: 0.6, lat: 28.4817, lon: 77.0111, isInterchange: false, regionLabel: 'Haryana West' },
  { code: 'DEC', name: 'Delhi Cantt', corridor: 'delhi-ncr', x: -7.5, z: 3.5, elevation: 0.8, lat: 28.6095, lon: 77.1292, isInterchange: true, regionLabel: 'West Ring' },
  { code: 'NDLS', name: 'New Delhi', corridor: 'delhi-ncr', x: 0, z: 0, elevation: 0.7, lat: 28.6429, lon: 77.2191, isInterchange: true, regionLabel: 'Central Hub' },
  { code: 'NZM', name: 'Hazrat Nizamuddin', corridor: 'delhi-ncr', x: 4.5, z: 6.5, elevation: 0.5, lat: 28.5877, lon: 77.2508, isInterchange: true, regionLabel: 'South Ring' },
  { code: 'ANVT', name: 'Anand Vihar', corridor: 'delhi-ncr', x: 8.5, z: -2.5, elevation: 0.6, lat: 28.6489, lon: 77.3159, isInterchange: true, regionLabel: 'East NCR' },
  { code: 'GZB', name: 'Ghaziabad', corridor: 'delhi-ncr', x: 16, z: -5.5, elevation: 0.7, lat: 28.6502, lon: 77.429, isInterchange: false, regionLabel: 'UP East' },
  { code: 'FDB', name: 'Faridabad', corridor: 'delhi-ncr', x: 11.5, z: 10.5, elevation: 0.5, lat: 28.4089, lon: 77.3178, isInterchange: false, regionLabel: 'South Terminus' },
  { code: 'SZM', name: 'Subzi Mandi', corridor: 'delhi-ncr', x: -3.5, z: -8, elevation: 0.9, lat: 28.6806, lon: 77.1965, isInterchange: false, regionLabel: 'North Branch' },
];

export const CORRIDOR_EDGES: CorridorEdge[] = [
  // UK Thames
  { from: 'PAD', to: 'SLO', lineName: 'GWML Express', distanceKm: 29.7, baseDurationMin: 16, color: '#00F0FF' },
  { from: 'SLO', to: 'RDG', lineName: 'GWML Express', distanceKm: 28.1, baseDurationMin: 14, color: '#00F0FF' },
  { from: 'RDG', to: 'DID', lineName: 'Thames Main', distanceKm: 27.6, baseDurationMin: 13, color: '#38BDF8' },
  { from: 'DID', to: 'OXF', lineName: 'Cherwell Valley', distanceKm: 16.5, baseDurationMin: 14, color: '#8B5CF6' },
  { from: 'RDG', to: 'OXF', lineName: 'Direct Regional', distanceKm: 44.1, baseDurationMin: 26, color: '#A855F7' },
  { from: 'DID', to: 'SWI', lineName: 'West Express', distanceKm: 39.2, baseDurationMin: 19, color: '#3B82F6' },
  { from: 'SWI', to: 'BRI', lineName: 'Bristol Main', distanceKm: 66.0, baseDurationMin: 28, color: '#06B6D4' },
  { from: 'RDG', to: 'NWY', lineName: 'Berks & Hants', distanceKm: 27.4, baseDurationMin: 20, color: '#22D3EE' },

  // Delhi NCR
  { from: 'GGN', to: 'DEC', lineName: 'Rewari Express', distanceKm: 18.2, baseDurationMin: 22, color: '#00F0FF' },
  { from: 'DEC', to: 'NDLS', lineName: 'Central Link', distanceKm: 12.1, baseDurationMin: 15, color: '#00F0FF' },
  { from: 'NDLS', to: 'ANVT', lineName: 'Yamuna Bridge', distanceKm: 13.4, baseDurationMin: 16, color: '#8B5CF6' },
  { from: 'ANVT', to: 'GZB', lineName: 'Main East', distanceKm: 15.8, baseDurationMin: 18, color: '#38BDF8' },
  { from: 'NDLS', to: 'NZM', lineName: 'South Spine', distanceKm: 7.5, baseDurationMin: 12, color: '#3B82F6' },
  { from: 'NZM', to: 'FDB', lineName: 'Agra Corridor', distanceKm: 21.4, baseDurationMin: 24, color: '#A855F7' },
  { from: 'NDLS', to: 'SZM', lineName: 'Ambala Line', distanceKm: 6.2, baseDurationMin: 11, color: '#22D3EE' },
  { from: 'NZM', to: 'ANVT', lineName: 'Ring Connector', distanceKm: 11.6, baseDurationMin: 17, color: '#06B6D4' },
];

export const STATION_CONFIGS: Record<string, StationConfig> = {
  RDG: {
    code: 'RDG',
    name: 'Reading Interchange',
    corridor: 'uk-thames',
    lat: 51.4586,
    lon: -0.9718,
    defaultCrowdFactor: 1.15,
    defaultHoldProbability: 0.25,
    defaultHoldMaxSec: 180,
    liftOutOfOrder: false,
    minPublishedTransferSec: 420,
    platforms: [
      { id: 'P1', label: 'Platform 1 (Branch)', level: 0, x: -7, z: -4.2, length: 12, corridor: 'uk-thames', hasLift: true, hasEscalator: true },
      { id: 'P4', label: 'Platform 4 (Down Local)', level: 0, x: -7, z: -1.4, length: 14, corridor: 'uk-thames', hasLift: true, hasEscalator: true },
      { id: 'P7', label: 'Platform 7 (Up Fast)', level: 0, x: -7, z: 1.4, length: 16, corridor: 'uk-thames', hasLift: true, hasEscalator: true },
      { id: 'P8', label: 'Platform 8 (Down Fast)', level: 0, x: -7, z: 4.2, length: 16, corridor: 'uk-thames', hasLift: true, hasEscalator: true },
      { id: 'P9', label: 'Platform 9 (West Main)', level: 0, x: 7, z: -3.2, length: 16, corridor: 'uk-thames', hasLift: true, hasEscalator: true },
      { id: 'P12', label: 'Platform 12 (Oxford)', level: 0, x: 7, z: 0, length: 14, corridor: 'uk-thames', hasLift: true, hasEscalator: false },
      { id: 'P15', label: 'Platform 15 (Far North)', level: 0, x: 7, z: 3.6, length: 12, corridor: 'uk-thames', hasLift: true, hasEscalator: false },
    ],
    edges: [
      { from: 'P7', to: 'P8', distanceM: 38, stairs: 0, requiresLift: false, baseFindSec: 25, crowdingFactor: 1.05 },
      { from: 'P7', to: 'P9', distanceM: 145, stairs: 2, requiresLift: true, baseFindSec: 45, crowdingFactor: 1.18 },
      { from: 'P7', to: 'P12', distanceM: 195, stairs: 2, requiresLift: true, baseFindSec: 55, crowdingFactor: 1.2 },
      { from: 'P7', to: 'P15', distanceM: 340, stairs: 3, requiresLift: true, baseFindSec: 85, crowdingFactor: 1.28 },
      { from: 'P8', to: 'P9', distanceM: 165, stairs: 2, requiresLift: true, baseFindSec: 45, crowdingFactor: 1.16 },
      { from: 'P8', to: 'P12', distanceM: 210, stairs: 2, requiresLift: true, baseFindSec: 55, crowdingFactor: 1.22 },
      { from: 'P8', to: 'P15', distanceM: 365, stairs: 3, requiresLift: true, baseFindSec: 90, crowdingFactor: 1.3 },
      { from: 'P4', to: 'P12', distanceM: 185, stairs: 2, requiresLift: true, baseFindSec: 50, crowdingFactor: 1.15 },
      { from: 'P4', to: 'P15', distanceM: 330, stairs: 3, requiresLift: true, baseFindSec: 85, crowdingFactor: 1.25 },
      { from: 'P1', to: 'P7', distanceM: 125, stairs: 2, requiresLift: true, baseFindSec: 40, crowdingFactor: 1.1 },
      { from: 'P1', to: 'P12', distanceM: 260, stairs: 2, requiresLift: true, baseFindSec: 65, crowdingFactor: 1.22 },
    ],
  },
  DID: {
    code: 'DID',
    name: 'Didcot Parkway',
    corridor: 'uk-thames',
    lat: 51.6119,
    lon: -1.2435,
    defaultCrowdFactor: 1.05,
    defaultHoldProbability: 0.35,
    defaultHoldMaxSec: 180,
    liftOutOfOrder: false,
    minPublishedTransferSec: 300,
    platforms: [
      { id: 'P1', label: 'Platform 1 (West)', level: 0, x: -5, z: -2.2, length: 14, corridor: 'uk-thames', hasLift: true, hasEscalator: false },
      { id: 'P3', label: 'Platform 3 (Oxford)', level: 0, x: 5, z: -0.5, length: 12, corridor: 'uk-thames', hasLift: true, hasEscalator: false },
      { id: 'P4', label: 'Platform 4 (Branch)', level: 0, x: 5, z: 2.5, length: 12, corridor: 'uk-thames', hasLift: true, hasEscalator: false },
    ],
    edges: [
      { from: 'P1', to: 'P3', distanceM: 110, stairs: 2, requiresLift: true, baseFindSec: 35, crowdingFactor: 1.05 },
      { from: 'P1', to: 'P4', distanceM: 155, stairs: 2, requiresLift: true, baseFindSec: 45, crowdingFactor: 1.08 },
    ],
  },
  NDLS: {
    code: 'NDLS',
    name: 'New Delhi Central Hub',
    corridor: 'delhi-ncr',
    lat: 28.6429,
    lon: 77.2191,
    defaultCrowdFactor: 1.38,
    defaultHoldProbability: 0.15,
    defaultHoldMaxSec: 120,
    liftOutOfOrder: false,
    minPublishedTransferSec: 600,
    platforms: [
      { id: 'P1', label: 'Platform 1 (Paharganj)', level: 0, x: -7.5, z: -4, length: 16, corridor: 'delhi-ncr', hasLift: true, hasEscalator: true },
      { id: 'P4', label: 'Platform 4 (Main West)', level: 0, x: -7.5, z: 0, length: 16, corridor: 'delhi-ncr', hasLift: true, hasEscalator: true },
      { id: 'P8', label: 'Platform 8 (Central)', level: 0, x: 0, z: 3.5, length: 16, corridor: 'delhi-ncr', hasLift: true, hasEscalator: true },
      { id: 'P12', label: 'Platform 12 (East Exp)', level: 0, x: 7.5, z: -1.5, length: 16, corridor: 'delhi-ncr', hasLift: true, hasEscalator: false },
      { id: 'P16', label: 'Platform 16 (Ajmeri Gate)', level: 0, x: 7.5, z: 3.5, length: 16, corridor: 'delhi-ncr', hasLift: true, hasEscalator: true },
    ],
    edges: [
      { from: 'P1', to: 'P4', distanceM: 120, stairs: 2, requiresLift: true, baseFindSec: 50, crowdingFactor: 1.32 },
      { from: 'P4', to: 'P8', distanceM: 175, stairs: 2, requiresLift: true, baseFindSec: 60, crowdingFactor: 1.38 },
      { from: 'P4', to: 'P12', distanceM: 280, stairs: 2, requiresLift: true, baseFindSec: 80, crowdingFactor: 1.44 },
      { from: 'P4', to: 'P16', distanceM: 420, stairs: 3, requiresLift: true, baseFindSec: 110, crowdingFactor: 1.5 },
      { from: 'P8', to: 'P12', distanceM: 165, stairs: 2, requiresLift: true, baseFindSec: 60, crowdingFactor: 1.36 },
      { from: 'P8', to: 'P16', distanceM: 265, stairs: 2, requiresLift: true, baseFindSec: 75, crowdingFactor: 1.42 },
      { from: 'P12', to: 'P16', distanceM: 140, stairs: 2, requiresLift: true, baseFindSec: 55, crowdingFactor: 1.32 },
    ],
  },
  NZM: {
    code: 'NZM',
    name: 'Hazrat Nizamuddin',
    corridor: 'delhi-ncr',
    lat: 28.5877,
    lon: 77.2508,
    defaultCrowdFactor: 1.25,
    defaultHoldProbability: 0.2,
    defaultHoldMaxSec: 150,
    liftOutOfOrder: false,
    minPublishedTransferSec: 480,
    platforms: [
      { id: 'P1', label: 'Platform 1 (Sarai Kale)', level: 0, x: -5, z: -2, length: 14, corridor: 'delhi-ncr', hasLift: true, hasEscalator: true },
      { id: 'P5', label: 'Platform 5 (South Exp)', level: 0, x: 5, z: 2, length: 14, corridor: 'delhi-ncr', hasLift: true, hasEscalator: false },
    ],
    edges: [
      { from: 'P1', to: 'P5', distanceM: 190, stairs: 2, requiresLift: true, baseFindSec: 55, crowdingFactor: 1.28 },
    ],
  },
  PRYJ: {
    code: 'PRYJ',
    name: 'Prayagraj Junction',
    corridor: 'delhi-ncr',
    lat: 25.4448,
    lon: 81.8303,
    defaultCrowdFactor: 1.32,
    defaultHoldProbability: 0.22,
    defaultHoldMaxSec: 240,
    liftOutOfOrder: false,
    minPublishedTransferSec: 600,
    platforms: [
      { id: 'P1', label: 'Platform 1 (Civil Lines)', level: 0, x: -7, z: -3.5, length: 16, corridor: 'delhi-ncr', hasLift: true, hasEscalator: true },
      { id: 'P4', label: 'Platform 4 (Main Up)', level: 0, x: -7, z: 0.5, length: 16, corridor: 'delhi-ncr', hasLift: true, hasEscalator: true },
      { id: 'P7', label: 'Platform 7 (Central)', level: 0, x: 0, z: 2.5, length: 16, corridor: 'delhi-ncr', hasLift: true, hasEscalator: false },
      { id: 'P10', label: 'Platform 10 (City Side)', level: 0, x: 7, z: -1, length: 16, corridor: 'delhi-ncr', hasLift: true, hasEscalator: true },
    ],
    edges: [
      { from: 'P1', to: 'P4', distanceM: 130, stairs: 2, requiresLift: true, baseFindSec: 45, crowdingFactor: 1.28 },
      { from: 'P4', to: 'P7', distanceM: 185, stairs: 2, requiresLift: true, baseFindSec: 60, crowdingFactor: 1.34 },
      { from: 'P4', to: 'P10', distanceM: 295, stairs: 2, requiresLift: true, baseFindSec: 80, crowdingFactor: 1.38 },
      { from: 'P7', to: 'P10', distanceM: 155, stairs: 2, requiresLift: true, baseFindSec: 55, crowdingFactor: 1.3 },
    ],
  },
  CNB: {
    code: 'CNB',
    name: 'Kanpur Central',
    corridor: 'delhi-ncr',
    lat: 26.4539,
    lon: 80.3514,
    defaultCrowdFactor: 1.35,
    defaultHoldProbability: 0.2,
    defaultHoldMaxSec: 180,
    liftOutOfOrder: false,
    minPublishedTransferSec: 540,
    platforms: [
      { id: 'P1', label: 'Platform 1 (Cantt)', level: 0, x: -7, z: -3, length: 16, corridor: 'delhi-ncr', hasLift: true, hasEscalator: true },
      { id: 'P4', label: 'Platform 4 (Main)', level: 0, x: -2, z: 0.5, length: 16, corridor: 'delhi-ncr', hasLift: true, hasEscalator: true },
      { id: 'P9', label: 'Platform 9 (East)', level: 0, x: 7, z: 2.5, length: 16, corridor: 'delhi-ncr', hasLift: true, hasEscalator: false },
    ],
    edges: [
      { from: 'P1', to: 'P4', distanceM: 150, stairs: 2, requiresLift: true, baseFindSec: 50, crowdingFactor: 1.32 },
      { from: 'P4', to: 'P9', distanceM: 245, stairs: 2, requiresLift: true, baseFindSec: 70, crowdingFactor: 1.38 },
    ],
  },
};

/**
 * Candidate recovery timetables anchored to baseTime (offset in minutes).
 */
export const TIMETABLE_SERVICES: TimetableService[] = [
  // UK Thames: Leg 2 options from Reading (RDG) to Oxford (OXF)
  { serviceId: 'GW201', serviceName: 'GWR Regional 18:42', operator: 'GWR', corridor: 'uk-thames', from: 'RDG', to: 'OXF', interchange: 'RDG', departOffsetMin: 42, arriveOffsetMin: 68, platform: 'P12', headwayMin: 30, isLastService: false, changes: 0, costDelta: 0, fogExposure: 0.72 },
  { serviceId: 'GW205', serviceName: 'GWR Regional 19:02', operator: 'GWR', corridor: 'uk-thames', from: 'RDG', to: 'OXF', interchange: 'RDG', departOffsetMin: 62, arriveOffsetMin: 89, platform: 'P12', headwayMin: 30, isLastService: false, changes: 0, costDelta: 0, fogExposure: 0.76 },
  { serviceId: 'XC408', serviceName: 'CrossCountry Fast 19:16', operator: 'CrossCountry', corridor: 'uk-thames', from: 'RDG', to: 'OXF', interchange: 'RDG', departOffsetMin: 76, arriveOffsetMin: 100, platform: 'P9', headwayMin: 60, isLastService: false, changes: 0, costDelta: 6.5, fogExposure: 0.65 },
  { serviceId: 'GW211', serviceName: 'GWR Night Owl 19:45', operator: 'GWR', corridor: 'uk-thames', from: 'RDG', to: 'OXF', interchange: 'RDG', departOffsetMin: 105, arriveOffsetMin: 133, platform: 'P15', headwayMin: 60, isLastService: true, changes: 0, costDelta: 0, fogExposure: 0.85 },
  { serviceId: 'DID-ALT1', serviceName: 'Via Didcot Parkway Express', operator: 'GWR', corridor: 'uk-thames', from: 'DID', to: 'OXF', interchange: 'DID', departOffsetMin: 68, arriveOffsetMin: 94, platform: 'P3', headwayMin: 30, isLastService: false, changes: 1, costDelta: 0, fogExposure: 0.52 },
  { serviceId: 'GW-BRI1', serviceName: 'West Express to Bristol', operator: 'GWR', corridor: 'uk-thames', from: 'RDG', to: 'BRI', interchange: 'RDG', departOffsetMin: 50, arriveOffsetMin: 108, platform: 'P9', headwayMin: 30, isLastService: false, changes: 0, costDelta: 0, fogExposure: 0.6 },
  { serviceId: 'GW-BRI2', serviceName: 'West Express 19:20', operator: 'GWR', corridor: 'uk-thames', from: 'RDG', to: 'BRI', interchange: 'RDG', departOffsetMin: 80, arriveOffsetMin: 138, platform: 'P9', headwayMin: 30, isLastService: false, changes: 0, costDelta: 0, fogExposure: 0.68 },

  // Delhi NCR: Leg 2 options from New Delhi (NDLS) to Ghaziabad / Anand Vihar / Faridabad
  { serviceId: 'NR241', serviceName: 'NCR Rapid 18:45', operator: 'NR', corridor: 'delhi-ncr', from: 'NDLS', to: 'GZB', interchange: 'NDLS', departOffsetMin: 45, arriveOffsetMin: 78, platform: 'P12', headwayMin: 35, isLastService: false, changes: 0, costDelta: 0, fogExposure: 0.8 },
  { serviceId: 'NR247', serviceName: 'Gomti Express 19:12', operator: 'NR', corridor: 'delhi-ncr', from: 'NDLS', to: 'GZB', interchange: 'NDLS', departOffsetMin: 72, arriveOffsetMin: 103, platform: 'P16', headwayMin: 45, isLastService: false, changes: 0, costDelta: 4, fogExposure: 0.84 },
  { serviceId: 'NR255', serviceName: 'Eastbound EMU 19:35', operator: 'NR', corridor: 'delhi-ncr', from: 'NDLS', to: 'GZB', interchange: 'NDLS', departOffsetMin: 95, arriveOffsetMin: 131, platform: 'P12', headwayMin: 60, isLastService: true, changes: 0, costDelta: 0, fogExposure: 0.88 },
  { serviceId: 'NZM-ALT1', serviceName: 'Via Nizamuddin Ring', operator: 'NR', corridor: 'delhi-ncr', from: 'NZM', to: 'GZB', interchange: 'NZM', departOffsetMin: 69, arriveOffsetMin: 106, platform: 'P5', headwayMin: 40, isLastService: false, changes: 1, costDelta: 0, fogExposure: 0.58 },

  // Primary Acceptance Scenario: Prayagraj (PRYJ) -> Kanpur Central (CNB) onward recovery options (SIMULATED schedule offsets)
  { serviceId: '12417-ALT', serviceName: 'Prayagraj–Kanpur Express (Sim)', operator: 'NCR', corridor: 'delhi-ncr', from: 'PRYJ', to: 'CNB', interchange: 'PRYJ', departOffsetMin: 145, arriveOffsetMin: 270, platform: 'P7', headwayMin: 45, isLastService: false, changes: 0, costDelta: 0, fogExposure: 0.62 },
  { serviceId: '12301-ALT', serviceName: 'Howrah–Kanpur Rajdhani Link (Sim)', operator: 'ER', corridor: 'delhi-ncr', from: 'PRYJ', to: 'CNB', interchange: 'PRYJ', departOffsetMin: 175, arriveOffsetMin: 290, platform: 'P4', headwayMin: 60, isLastService: false, changes: 0, costDelta: 8, fogExposure: 0.55 },
  { serviceId: '12801-ALT', serviceName: 'Purushottam–Kanpur Night Link (Sim)', operator: 'ECoR', corridor: 'delhi-ncr', from: 'PRYJ', to: 'CNB', interchange: 'PRYJ', departOffsetMin: 220, arriveOffsetMin: 350, platform: 'P10', headwayMin: 60, isLastService: true, changes: 0, costDelta: 0, fogExposure: 0.72 },
];

export function getStationConfig(code: string): StationConfig {
  const found = STATION_CONFIGS[code.toUpperCase()];
  if (found) return found;
  // Safe fallback for arbitrary station codes entered by users
  return STATION_CONFIGS.RDG!;
}

export function getCorridorNodes(corridor: CorridorId): CorridorStationNode[] {
  return CORRIDOR_NODES.filter((n) => n.corridor === corridor);
}

export function getCorridorEdges(corridor: CorridorId): CorridorEdge[] {
  const codes = new Set(getCorridorNodes(corridor).map((n) => n.code));
  return CORRIDOR_EDGES.filter((e) => codes.has(e.from) && codes.has(e.to));
}
