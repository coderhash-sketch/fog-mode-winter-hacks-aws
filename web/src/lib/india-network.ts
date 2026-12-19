/**
 * Accurate simplified India geographical landmass outline & major Indian Railways
 * trunk corridor network for the signature 3D Fog Mode topology experience.
 *
 * NOTE (Blueprint Section 3.2): Indian Railways NTES has no official public
 * developer API. All live movements, schedules, and delays below are clearly
 * labelled SIMULATED data driven by the real @fog-mode/core prediction engine.
 */

export interface IndiaStationNode {
  code: string;
  name: string;
  city: string;
  zone: string;
  lat: number;
  lon: number;
  platforms: number;
  isJunction: boolean;
  isPrimaryHub?: boolean;
  defaultTrains: string[];
}

export interface IndiaCorridor {
  id: string;
  name: string;
  from: string;
  to: string;
  distanceKm: number;
  avgDurationHr: number;
  corridorType: 'trunk' | 'regional' | 'coastal';
  activeTrains: Array<{
    number: string;
    name: string;
    type: 'vande-bharat' | 'rajdhani' | 'memu' | 'shatabdi';
    speedFactor: number;
    phase: number;
    reverse?: boolean;
  }>;
}

/** Simplified recognizable outline of India in [lon, lat] order (clockwise). */
export const INDIA_OUTLINE_LON_LAT: Array<[number, number]> = [
  [74.4, 34.4], [75.8, 35.1], [77.6, 35.4], [79.1, 34.0], [78.9, 32.5],
  [78.5, 31.3], [79.8, 30.2], [80.9, 29.0], [80.1, 28.1], [81.6, 27.9],
  [84.0, 27.4], [86.0, 26.8], [88.1, 27.2], [88.8, 27.8], [89.8, 26.8],
  [91.7, 27.4], [93.8, 28.2], [95.8, 28.9], [97.1, 28.1], [96.2, 27.0],
  [95.0, 26.2], [94.3, 24.8], [93.2, 23.0], [92.6, 22.1], [92.1, 23.8],
  [91.2, 24.3], [90.0, 25.1], [88.8, 24.9], [89.0, 22.0], [88.2, 21.6],
  [86.9, 20.6], [85.8, 19.6], [84.3, 18.4], [82.6, 17.0], [81.0, 15.8],
  [80.3, 14.3], [80.2, 13.0], [79.8, 11.4], [79.6, 10.2], [78.9, 9.2],
  [77.5, 8.1], [76.5, 9.1], [75.8, 11.2], [74.8, 12.9], [73.9, 15.2],
  [73.2, 17.2], [72.8, 19.1], [72.7, 20.8], [71.8, 21.4], [70.2, 20.8],
  [69.0, 22.3], [68.4, 23.6], [69.9, 24.5], [70.4, 26.2], [70.9, 27.8],
  [72.8, 29.0], [74.1, 30.8], [74.5, 32.3], [73.7, 33.4], [74.4, 34.4],
];

/** Project geographic [lon, lat] onto 3D world plane [x, z]. */
export function projectIndiaCoord(lon: number, lat: number): [number, number] {
  const x = (lon - 82.0) * 1.15;
  const z = -(lat - 22.0) * 1.15;
  return [x, z];
}

export const INDIA_STATIONS: IndiaStationNode[] = [
  { code: 'NDLS', name: 'New Delhi Junction', city: 'Delhi', zone: 'NR', lat: 28.6429, lon: 77.2191, platforms: 16, isJunction: true, isPrimaryHub: true, defaultTrains: ['22436 Vande Bharat', '12952 Rajdhani', '12302 Howrah Rajdhani'] },
  { code: 'ASR', name: 'Amritsar Junction', city: 'Amritsar', zone: 'NR', lat: 31.634, lon: 74.8723, platforms: 7, isJunction: false, defaultTrains: ['12014 Shatabdi', '12904 Golden Temple'] },
  { code: 'JP', name: 'Jaipur Junction', city: 'Jaipur', zone: 'NWR', lat: 26.9196, lon: 75.7878, platforms: 7, isJunction: true, defaultTrains: ['20978 Ajmer Vande Bharat', '12015 Ajmer Shatabdi'] },
  { code: 'LKO', name: 'Lucknow Charbagh', city: 'Lucknow', zone: 'NR', lat: 26.8318, lon: 80.9191, platforms: 9, isJunction: true, defaultTrains: ['82501 Tejas Exp', '12004 Swarna Shatabdi'] },
  { code: 'CNB', name: 'Kanpur Central', city: 'Kanpur', zone: 'NCR', lat: 26.4539, lon: 80.3514, platforms: 10, isJunction: true, defaultTrains: ['22436 Vande Bharat', '12452 Shram Shakti'] },
  { code: 'PRYJ', name: 'Prayagraj Junction', city: 'Prayagraj', zone: 'NCR', lat: 25.4448, lon: 81.8303, platforms: 10, isJunction: true, defaultTrains: ['22436 Vande Bharat', '12418 Prayagraj Exp'] },
  { code: 'DDU', name: 'Pt. DD Upadhyaya Jn', city: 'Mughalsarai', zone: 'ECR', lat: 25.2768, lon: 83.1202, platforms: 8, isJunction: true, defaultTrains: ['12302 Rajdhani', '12314 Sealdah Rajdhani'] },
  { code: 'HWH', name: 'Howrah Junction', city: 'Kolkata', zone: 'ER', lat: 22.5839, lon: 88.3426, platforms: 23, isJunction: true, isPrimaryHub: true, defaultTrains: ['12302 Rajdhani', '22301 NJP Vande Bharat'] },
  { code: 'GHY', name: 'Guwahati', city: 'Guwahati', zone: 'NFR', lat: 26.1813, lon: 91.7506, platforms: 7, isJunction: false, defaultTrains: ['20503 Rajdhani', '22227 Vande Bharat'] },
  { code: 'KOTA', name: 'Kota Junction', city: 'Kota', zone: 'WCR', lat: 25.2237, lon: 75.8812, platforms: 4, isJunction: true, defaultTrains: ['12952 Mumbai Rajdhani', '12954 August Kranti'] },
  { code: 'ADI', name: 'Ahmedabad Junction', city: 'Ahmedabad', zone: 'WR', lat: 23.0262, lon: 72.6012, platforms: 12, isJunction: true, defaultTrains: ['20901 Vande Bharat', '12958 Swarna Jayanti'] },
  { code: 'BPL', name: 'Bhopal Junction', city: 'Bhopal', zone: 'WCR', lat: 23.267, lon: 77.4126, platforms: 6, isJunction: true, defaultTrains: ['20171 Rani Kamlapati VB', '12002 Shatabdi'] },
  { code: 'CSMT', name: 'Mumbai CSMT', city: 'Mumbai', zone: 'CR', lat: 18.9398, lon: 72.8355, platforms: 18, isJunction: true, isPrimaryHub: true, defaultTrains: ['22225 Solapur VB', '12951 Mumbai Rajdhani'] },
  { code: 'PUNE', name: 'Pune Junction', city: 'Pune', zone: 'CR', lat: 18.5289, lon: 73.8744, platforms: 6, isJunction: true, defaultTrains: ['12124 Deccan Queen', '22225 Vande Bharat'] },
  { code: 'NGP', name: 'Nagpur Junction', city: 'Nagpur', zone: 'CR', lat: 21.152, lon: 79.0886, platforms: 8, isJunction: true, isPrimaryHub: true, defaultTrains: ['20825 Bilaspur VB', '12622 Tamil Nadu Exp'] },
  { code: 'SC', name: 'Secunderabad Junction', city: 'Hyderabad', zone: 'SCR', lat: 17.4344, lon: 78.5013, platforms: 10, isJunction: true, defaultTrains: ['20707 Vande Bharat', '12723 Telangana Exp'] },
  { code: 'VSKP', name: 'Visakhapatnam', city: 'Visakhapatnam', zone: 'ECoR', lat: 17.7219, lon: 83.2896, platforms: 8, isJunction: false, defaultTrains: ['20833 Vande Bharat', '12841 Coromandel Exp'] },
  { code: 'SBC', name: 'KSR Bengaluru', city: 'Bengaluru', zone: 'SWR', lat: 12.9781, lon: 77.5695, platforms: 10, isJunction: true, isPrimaryHub: true, defaultTrains: ['20607 Chennai VB', '22691 SBC Rajdhani'] },
  { code: 'MAS', name: 'MGR Chennai Central', city: 'Chennai', zone: 'SR', lat: 13.0827, lon: 80.275, platforms: 17, isJunction: true, isPrimaryHub: true, defaultTrains: ['20607 Mysuru VB', '12621 Tamil Nadu Exp'] },
  { code: 'ERS', name: 'Ernakulam Junction', city: 'Kochi', zone: 'SR', lat: 9.9698, lon: 76.2907, platforms: 6, isJunction: false, defaultTrains: ['20634 Trivandrum VB', '12626 Kerala Exp'] },
];

export const INDIA_CORRIDORS: IndiaCorridor[] = [
  {
    id: 'del-asr',
    name: 'Delhi – Amritsar',
    from: 'NDLS',
    to: 'ASR',
    distanceKm: 448,
    avgDurationHr: 6.2,
    corridorType: 'regional',
    activeTrains: [{ number: '12014', name: 'Amritsar Shatabdi', type: 'shatabdi', speedFactor: 0.11, phase: 0.1 }],
  },
  {
    id: 'del-cnb',
    name: 'Delhi – Kanpur (Fog Zone)',
    from: 'NDLS',
    to: 'CNB',
    distanceKm: 440,
    avgDurationHr: 4.5,
    corridorType: 'trunk',
    activeTrains: [
      { number: '22436', name: 'Vande Bharat Exp', type: 'vande-bharat', speedFactor: 0.14, phase: 0.2 },
      { number: '12452', name: 'Shram Shakti', type: 'rajdhani', speedFactor: 0.1, phase: 0.72, reverse: true },
    ],
  },
  {
    id: 'cnb-lko',
    name: 'Kanpur – Lucknow',
    from: 'CNB',
    to: 'LKO',
    distanceKm: 74,
    avgDurationHr: 1.2,
    corridorType: 'regional',
    activeTrains: [{ number: '82501', name: 'Tejas Express', type: 'vande-bharat', speedFactor: 0.16, phase: 0.35 }],
  },
  {
    id: 'cnb-pryj',
    name: 'Kanpur – Prayagraj',
    from: 'CNB',
    to: 'PRYJ',
    distanceKm: 194,
    avgDurationHr: 2.1,
    corridorType: 'trunk',
    activeTrains: [{ number: '22436', name: 'Vande Bharat Exp', type: 'vande-bharat', speedFactor: 0.14, phase: 0.5 }],
  },
  {
    id: 'pryj-ddu',
    name: 'Prayagraj – DDU',
    from: 'PRYJ',
    to: 'DDU',
    distanceKm: 152,
    avgDurationHr: 2.0,
    corridorType: 'trunk',
    activeTrains: [{ number: '12302', name: 'Howrah Rajdhani', type: 'rajdhani', speedFactor: 0.13, phase: 0.18 }],
  },
  {
    id: 'ddu-hwh',
    name: 'DDU – Howrah Main',
    from: 'DDU',
    to: 'HWH',
    distanceKm: 672,
    avgDurationHr: 8.5,
    corridorType: 'trunk',
    activeTrains: [
      { number: '12302', name: 'Howrah Rajdhani', type: 'rajdhani', speedFactor: 0.12, phase: 0.4 },
      { number: '12314', name: 'Sealdah Rajdhani', type: 'rajdhani', speedFactor: 0.1, phase: 0.8, reverse: true },
    ],
  },
  {
    id: 'hwh-ghy',
    name: 'Howrah – Guwahati',
    from: 'HWH',
    to: 'GHY',
    distanceKm: 985,
    avgDurationHr: 16.0,
    corridorType: 'regional',
    activeTrains: [{ number: '22227', name: 'NE Vande Bharat', type: 'vande-bharat', speedFactor: 0.09, phase: 0.55 }],
  },
  {
    id: 'del-jp',
    name: 'Delhi – Jaipur',
    from: 'NDLS',
    to: 'JP',
    distanceKm: 303,
    avgDurationHr: 4.1,
    corridorType: 'regional',
    activeTrains: [{ number: '20978', name: 'Ajmer Vande Bharat', type: 'vande-bharat', speedFactor: 0.13, phase: 0.6 }],
  },
  {
    id: 'jp-adi',
    name: 'Jaipur – Ahmedabad',
    from: 'JP',
    to: 'ADI',
    distanceKm: 670,
    avgDurationHr: 9.5,
    corridorType: 'regional',
    activeTrains: [{ number: '12958', name: 'Swarna Jayanti', type: 'rajdhani', speedFactor: 0.1, phase: 0.25 }],
  },
  {
    id: 'del-kota',
    name: 'Delhi – Kota (WR Trunk)',
    from: 'NDLS',
    to: 'KOTA',
    distanceKm: 465,
    avgDurationHr: 5.0,
    corridorType: 'trunk',
    activeTrains: [{ number: '12952', name: 'Mumbai Rajdhani', type: 'rajdhani', speedFactor: 0.13, phase: 0.3 }],
  },
  {
    id: 'kota-adi',
    name: 'Kota – Ahmedabad',
    from: 'KOTA',
    to: 'ADI',
    distanceKm: 560,
    avgDurationHr: 8.2,
    corridorType: 'regional',
    activeTrains: [{ number: '12956', name: 'JP–MMCT Superfast', type: 'memu', speedFactor: 0.1, phase: 0.7 }],
  },
  {
    id: 'adi-csmt',
    name: 'Ahmedabad – Mumbai',
    from: 'ADI',
    to: 'CSMT',
    distanceKm: 493,
    avgDurationHr: 5.5,
    corridorType: 'coastal',
    activeTrains: [
      { number: '20901', name: 'Gandhinagar VB', type: 'vande-bharat', speedFactor: 0.15, phase: 0.45 },
      { number: '12951', name: 'Tejas Rajdhani', type: 'rajdhani', speedFactor: 0.12, phase: 0.85, reverse: true },
    ],
  },
  {
    id: 'del-bpl',
    name: 'Delhi – Bhopal (GT Route)',
    from: 'NDLS',
    to: 'BPL',
    distanceKm: 707,
    avgDurationHr: 7.5,
    corridorType: 'trunk',
    activeTrains: [{ number: '20171', name: 'Rani Kamlapati VB', type: 'vande-bharat', speedFactor: 0.13, phase: 0.15 }],
  },
  {
    id: 'bpl-ngp',
    name: 'Bhopal – Nagpur',
    from: 'BPL',
    to: 'NGP',
    distanceKm: 390,
    avgDurationHr: 5.5,
    corridorType: 'trunk',
    activeTrains: [{ number: '12622', name: 'Tamil Nadu Exp', type: 'rajdhani', speedFactor: 0.11, phase: 0.62 }],
  },
  {
    id: 'ngp-sc',
    name: 'Nagpur – Secunderabad',
    from: 'NGP',
    to: 'SC',
    distanceKm: 575,
    avgDurationHr: 7.8,
    corridorType: 'trunk',
    activeTrains: [{ number: '12723', name: 'Telangana Exp', type: 'rajdhani', speedFactor: 0.1, phase: 0.4 }],
  },
  {
    id: 'csmt-pune',
    name: 'Mumbai – Pune',
    from: 'CSMT',
    to: 'PUNE',
    distanceKm: 192,
    avgDurationHr: 3.1,
    corridorType: 'coastal',
    activeTrains: [{ number: '12124', name: 'Deccan Queen', type: 'shatabdi', speedFactor: 0.16, phase: 0.5 }],
  },
  {
    id: 'pune-sbc',
    name: 'Pune – Bengaluru',
    from: 'PUNE',
    to: 'SBC',
    distanceKm: 840,
    avgDurationHr: 15.5,
    corridorType: 'regional',
    activeTrains: [{ number: '16531', name: 'Garib Nawaz', type: 'memu', speedFactor: 0.08, phase: 0.2 }],
  },
  {
    id: 'sc-sbc',
    name: 'Secunderabad – Bengaluru',
    from: 'SC',
    to: 'SBC',
    distanceKm: 570,
    avgDurationHr: 8.5,
    corridorType: 'trunk',
    activeTrains: [{ number: '20703', name: 'Kacheguda–YPR VB', type: 'vande-bharat', speedFactor: 0.12, phase: 0.72 }],
  },
  {
    id: 'sc-vskp',
    name: 'Secunderabad – Vizag',
    from: 'SC',
    to: 'VSKP',
    distanceKm: 700,
    avgDurationHr: 8.5,
    corridorType: 'coastal',
    activeTrains: [{ number: '20833', name: 'Vande Bharat', type: 'vande-bharat', speedFactor: 0.11, phase: 0.35 }],
  },
  {
    id: 'hwh-vskp',
    name: 'Howrah – Visakhapatnam',
    from: 'HWH',
    to: 'VSKP',
    distanceKm: 882,
    avgDurationHr: 12.2,
    corridorType: 'coastal',
    activeTrains: [{ number: '12841', name: 'Coromandel Exp', type: 'rajdhani', speedFactor: 0.09, phase: 0.6 }],
  },
  {
    id: 'vskp-mas',
    name: 'Visakhapatnam – Chennai',
    from: 'VSKP',
    to: 'MAS',
    distanceKm: 785,
    avgDurationHr: 11.4,
    corridorType: 'coastal',
    activeTrains: [{ number: '12839', name: 'Howrah Mail', type: 'rajdhani', speedFactor: 0.1, phase: 0.18 }],
  },
  {
    id: 'sbc-mas',
    name: 'Bengaluru – Chennai',
    from: 'SBC',
    to: 'MAS',
    distanceKm: 362,
    avgDurationHr: 4.3,
    corridorType: 'trunk',
    activeTrains: [
      { number: '20607', name: 'Chennai VB', type: 'vande-bharat', speedFactor: 0.15, phase: 0.3 },
      { number: '12007', name: 'Shatabdi Exp', type: 'shatabdi', speedFactor: 0.12, phase: 0.85, reverse: true },
    ],
  },
  {
    id: 'sbc-ers',
    name: 'Bengaluru – Kochi',
    from: 'SBC',
    to: 'ERS',
    distanceKm: 590,
    avgDurationHr: 9.2,
    corridorType: 'coastal',
    activeTrains: [{ number: '12677', name: 'Ernakulam Exp', type: 'memu', speedFactor: 0.1, phase: 0.5 }],
  },
  {
    id: 'csmt-ngp',
    name: 'Mumbai – Nagpur',
    from: 'CSMT',
    to: 'NGP',
    distanceKm: 837,
    avgDurationHr: 11.0,
    corridorType: 'trunk',
    activeTrains: [{ number: '12289', name: 'CSMT Duronto', type: 'rajdhani', speedFactor: 0.1, phase: 0.65 }],
  },
];

/** Pre-configured featured two-leg Indian journeys wired into @fog-mode/core! */
export interface FeaturedIndiaRoute {
  id: string;
  label: string;
  leg1CorridorId: string;
  leg2CorridorId: string;
  altCorridorIds: string[];
  origin: string;
  junction: string;
  destination: string;
  leg1Service: string;
  leg1Name: string;
  leg2Service: string;
  leg2Name: string;
  slackMin: number;
  headwayMin: number;
  isLastService: boolean;
  defaultFog: number;
  defaultDelayMin: number;
}

export const FEATURED_INDIA_ROUTES: FeaturedIndiaRoute[] = [
  {
    id: 'del-cnb-hwh',
    label: 'Delhi → Kanpur → Howrah',
    leg1CorridorId: 'del-cnb',
    leg2CorridorId: 'cnb-pryj',
    altCorridorIds: ['cnb-lko', 'del-bpl', 'bpl-ngp'],
    origin: 'NDLS',
    junction: 'CNB',
    destination: 'PRYJ',
    leg1Service: '22436',
    leg1Name: 'Vande Bharat Express',
    leg2Service: '12302',
    leg2Name: 'Howrah Rajdhani',
    slackMin: 11,
    headwayMin: 60,
    isLastService: true,
    defaultFog: 0.68,
    defaultDelayMin: 6,
  },
  {
    id: 'del-bpl-sc',
    label: 'Delhi → Bhopal → Nagpur',
    leg1CorridorId: 'del-bpl',
    leg2CorridorId: 'bpl-ngp',
    altCorridorIds: ['del-kota', 'csmt-ngp'],
    origin: 'NDLS',
    junction: 'BPL',
    destination: 'NGP',
    leg1Service: '20171',
    leg1Name: 'Rani Kamlapati VB',
    leg2Service: '12622',
    leg2Name: 'Tamil Nadu Express',
    slackMin: 13,
    headwayMin: 45,
    isLastService: false,
    defaultFog: 0.35,
    defaultDelayMin: 4,
  },
  {
    id: 'adi-csmt-pune',
    label: 'Ahmedabad → Mumbai → Pune',
    leg1CorridorId: 'adi-csmt',
    leg2CorridorId: 'csmt-pune',
    altCorridorIds: ['pune-sbc', 'csmt-ngp'],
    origin: 'ADI',
    junction: 'CSMT',
    destination: 'PUNE',
    leg1Service: '20901',
    leg1Name: 'Gandhinagar VB',
    leg2Service: '12124',
    leg2Name: 'Deccan Queen',
    slackMin: 10,
    headwayMin: 30,
    isLastService: false,
    defaultFog: 0.15,
    defaultDelayMin: 3,
  },
  {
    id: 'sc-sbc-mas',
    label: 'Hyderabad → Bengaluru → Chennai',
    leg1CorridorId: 'sc-sbc',
    leg2CorridorId: 'sbc-mas',
    altCorridorIds: ['sc-vskp', 'vskp-mas'],
    origin: 'SC',
    junction: 'SBC',
    destination: 'MAS',
    leg1Service: '20703',
    leg1Name: 'Kacheguda–YPR VB',
    leg2Service: '20607',
    leg2Name: 'Chennai Vande Bharat',
    slackMin: 12,
    headwayMin: 60,
    isLastService: false,
    defaultFog: 0.2,
    defaultDelayMin: 2,
  },
];
