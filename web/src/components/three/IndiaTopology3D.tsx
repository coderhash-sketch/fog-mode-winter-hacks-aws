import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Line, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import {
  INDIA_CORRIDORS,
  INDIA_OUTLINE_LON_LAT,
  INDIA_STATIONS,
  projectIndiaCoord,
  type FeaturedIndiaRoute,
  type IndiaCorridor,
  type IndiaStationNode,
} from '../../lib/india-network';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';

export type RouteRiskState = 'normal' | 'warning' | 'critical' | 'alternative';

export const STATE_COLORS: Record<RouteRiskState, string> = {
  normal: '#00F0FF', // Cyan: normal operations
  warning: '#F59E0B', // Amber: potential disruption
  critical: '#FF3B6B', // Red: critical connection risk
  alternative: '#A855F7', // Violet: alternative routes
};

interface Props {
  featuredRoute: FeaturedIndiaRoute;
  riskState: RouteRiskState;
  fogIntensity: number; // 0..1
  delayMin: number;
  showAlternatives: boolean;
  selectedStationCode: string | null;
  selectedTrainId: string | null;
  onSelectStation: (station: IndiaStationNode) => void;
  onSelectTrain: (info: { number: string; name: string; corridor: IndiaCorridor; state: RouteRiskState }) => void;
  heightClass?: string;
}

/** Extruded 3D geographical continent of India with glowing cyan coastline. */
function IndiaLandmass({ fogIntensity }: { fogIntensity: number }) {
  const { geometry, rimPoints } = useMemo(() => {
    const shape = new THREE.Shape();
    const rim: THREE.Vector3[] = [];
    INDIA_OUTLINE_LON_LAT.forEach(([lon, lat], i) => {
      const [x, z] = projectIndiaCoord(lon, lat);
      // Shape lives in XY, rotated -PI/2 around X so +Y becomes -Z
      if (i === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
      rim.push(new THREE.Vector3(x, 0.34, z));
    });
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.32,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    return { geometry: geo, rimPoints: rim };
  }, []);

  return (
    <group position={[0, 0, 0]}>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial
          color="#061124"
          emissive={fogIntensity > 0.5 ? '#2E1065' : '#082F49'}
          emissiveIntensity={0.55 + fogIntensity * 0.25}
          metalness={0.55}
          roughness={0.42}
        />
      </mesh>
      {/* Glowing coastal rim */}
      <Line
        points={rimPoints}
        color={fogIntensity > 0.55 ? '#A855F7' : '#00F0FF'}
        lineWidth={2.0}
        transparent
        opacity={0.78}
      />
      {/* Subtle ocean/command grid plane */}
      <gridHelper args={[72, 40, '#0E3A54', '#081728']} position={[0, -0.05, 0]} />
    </group>
  );
}

/** Articulated physical 3D miniature Indian train gliding along a corridor curve. */
function CorridorTrain({
  curve,
  speed,
  phase,
  reverse,
  type,
  color,
  onClick,
}: {
  curve: THREE.CatmullRomCurve3;
  speed: number;
  phase: number;
  reverse?: boolean;
  type: 'vande-bharat' | 'rajdhani' | 'memu' | 'shatabdi';
  color: string;
  onClick: () => void;
}) {
  const ref = useRef<THREE.Group>(null);
  const tangent = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    if (!ref.current) return;
    let t = (state.clock.elapsedTime * speed + phase) % 1;
    if (reverse) t = 1 - t;
    const pt = curve.getPointAt(t);
    curve.getTangentAt(t, tangent);
    if (reverse) tangent.negate();
    ref.current.position.set(pt.x, pt.y + 0.16, pt.z);
    ref.current.lookAt(pt.x + tangent.x, pt.y + 0.16, pt.z + tangent.z);
  });

  const bodyColor =
    type === 'vande-bharat' ? '#F1F5F9' : type === 'rajdhani' ? '#DC2626' : type === 'memu' ? '#FACC15' : '#2563EB';
  const stripeColor =
    type === 'vande-bharat' ? '#1D4ED8' : type === 'rajdhani' ? '#E2E8F0' : '#1E40AF';

  return (
    <group
      ref={ref}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Lead loco / aerodynamic nose */}
      <mesh position={[0, 0.08, 0.36]}>
        <boxGeometry args={[0.26, 0.2, 0.62]} />
        <meshStandardMaterial color={bodyColor} emissive={color} emissiveIntensity={0.45} metalness={0.6} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.08, 0.7]}>
        <boxGeometry args={[0.22, 0.15, 0.18]} />
        <meshStandardMaterial color={stripeColor} emissive={color} emissiveIntensity={0.8} />
      </mesh>
      {/* Coach 2 */}
      <mesh position={[0, 0.08, -0.32]}>
        <boxGeometry args={[0.24, 0.19, 0.54]} />
        <meshStandardMaterial color={bodyColor} emissive={color} emissiveIntensity={0.22} metalness={0.5} roughness={0.3} />
      </mesh>
      {/* Glowing headlight */}
      <mesh position={[0, 0.09, 0.8]}>
        <sphereGeometry args={[0.06, 8, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <pointLight color={color} intensity={1.1} distance={3.2} />
    </group>
  );
}

/** Pulsing shockwave rings radiating outward from disrupted junctions. */
function DisruptionWave({
  position,
  color,
  intensity,
}: {
  position: [number, number, number];
  color: string;
  intensity: number;
}) {
  const r1 = useRef<THREE.Mesh>(null);
  const r2 = useRef<THREE.Mesh>(null);
  const r3 = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    [r1.current, r2.current, r3.current].forEach((m, idx) => {
      if (!m) return;
      const s = 0.6 + (((t * (0.7 + intensity * 0.4)) + idx * 1.1) % 3.6);
      m.scale.set(s, s, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.72 - s * 0.19);
    });
  });

  return (
    <group position={[position[0], position[1] + 0.06, position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh ref={r1}>
        <ringGeometry args={[0.85, 1.0, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={r2}>
        <ringGeometry args={[0.85, 0.98, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.5} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={r3}>
        <ringGeometry args={[0.85, 0.96, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.4} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Atmospheric Northern-India winter fog bank over Indo-Gangetic plain. */
function NorthernFogCloud({ fogIntensity }: { fogIntensity: number }) {
  if (fogIntensity < 0.12) return null;
  const [x, z] = projectIndiaCoord(79.5, 26.8);
  return (
    <group position={[x, 1.2, z]}>
      <Sparkles
        count={Math.round(70 + fogIntensity * 220)}
        scale={[14, 2.2, 6.5]}
        size={2.5 + fogIntensity * 3.5}
        speed={0.22}
        opacity={0.18 + fogIntensity * 0.42}
        color={fogIntensity > 0.6 ? '#E2E8F0' : '#A78BFA'}
      />
    </group>
  );
}

function IndiaScene({
  featuredRoute,
  riskState,
  fogIntensity,
  delayMin,
  showAlternatives,
  selectedStationCode,
  onSelectStation,
  onSelectTrain,
}: Omit<Props, 'heightClass' | 'selectedTrainId'>) {
  const stationMap = useMemo(() => {
    const m = new Map<string, IndiaStationNode>();
    INDIA_STATIONS.forEach((s) => m.set(s.code, s));
    return m;
  }, []);

  const corridorData = useMemo(() => {
    return INDIA_CORRIDORS.map((c) => {
      const a = stationMap.get(c.from)!;
      const b = stationMap.get(c.to)!;
      const [ax, az] = projectIndiaCoord(a.lon, a.lat);
      const [bx, bz] = projectIndiaCoord(b.lon, b.lat);

      const isLeg1 = c.id === featuredRoute.leg1CorridorId;
      const isLeg2 = c.id === featuredRoute.leg2CorridorId;
      const isAlt = showAlternatives && featuredRoute.altCorridorIds.includes(c.id);

      let state: RouteRiskState = 'normal';
      if (isAlt) state = 'alternative';
      else if (isLeg1 || isLeg2) state = riskState;
      else if (fogIntensity > 0.55 && (c.id === 'del-jp' || c.id === 'cnb-lko' || c.id === 'pryj-ddu')) {
        state = 'warning';
      }

      const midX = (ax + bx) / 2;
      const midZ = (az + bz) / 2;
      const archY = isAlt ? 1.85 : isLeg1 || isLeg2 ? 1.05 : 0.62;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ax, 0.42, az),
        new THREE.Vector3(midX, archY, midZ),
        new THREE.Vector3(bx, 0.42, bz),
      ]);

      return { corridor: c, curve, points: curve.getPoints(32), state, isLeg1, isLeg2, isAlt };
    });
  }, [featuredRoute, riskState, fogIntensity, showAlternatives, stationMap]);

  const junctionStation = stationMap.get(featuredRoute.junction)!;
  const [jx, jz] = projectIndiaCoord(junctionStation.lon, junctionStation.lat);

  const originStation = stationMap.get(featuredRoute.origin)!;
  const [ox, oz] = projectIndiaCoord(originStation.lon, originStation.lat);

  return (
    <>
      <color attach="background" args={['#02060F']} />
      <fog attach="fog" args={[riskState === 'critical' ? '#130714' : '#030816', 24, 62 - fogIntensity * 14]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[14, 26, 14]} intensity={1.05} color="#BAE6FD" />
      <pointLight position={[-12, 12, 8]} intensity={1.1} color="#00F0FF" distance={44} />
      <pointLight position={[12, 10, -8]} intensity={1.0} color="#A855F7" distance={44} />

      <IndiaLandmass fogIntensity={fogIntensity} />
      <NorthernFogCloud fogIntensity={fogIntensity} />

      {/* Ambient stars / telemetry particles */}
      <Sparkles count={120} scale={[50, 16, 40]} position={[0, 7, 0]} size={1.2} speed={0.08} opacity={0.35} color="#67E8F9" />

      {/* Railway Corridors & Moving Articulated Trains */}
      {corridorData.map(({ corridor, curve, points, state, isLeg1, isLeg2, isAlt }) => {
        const col = STATE_COLORS[state];
        const width = isLeg1 || isLeg2 ? 4.2 : isAlt ? 3.2 : corridor.corridorType === 'trunk' ? 2.1 : 1.3;
        const speedPenalty = state === 'critical' ? 0.42 : state === 'warning' ? 0.68 : 1.0;

        return (
          <group key={corridor.id}>
            <Line
              points={points}
              color={col}
              lineWidth={width}
              transparent
              opacity={isLeg1 || isLeg2 || isAlt ? 0.98 : 0.48}
              dashed={isAlt}
              dashSize={isAlt ? 0.7 : 1}
              gapSize={isAlt ? 0.35 : 0}
            />
            {corridor.activeTrains.map((tr) => (
              <CorridorTrain
                key={`${corridor.id}-${tr.number}`}
                curve={curve}
                speed={Math.max(0.03, tr.speedFactor * speedPenalty * (1 - fogIntensity * 0.25))}
                phase={tr.phase}
                reverse={tr.reverse}
                type={tr.type}
                color={col}
                onClick={() => onSelectTrain({ number: tr.number, name: tr.name, corridor, state })}
              />
            ))}
          </group>
        );
      })}

      {/* Disruption Propagation Shockwaves */}
      {(riskState === 'critical' || riskState === 'warning') && (
        <DisruptionWave
          position={[jx, 0.4, jz]}
          color={STATE_COLORS[riskState]}
          intensity={riskState === 'critical' ? 1.0 : 0.55}
        />
      )}
      {delayMin >= 7 && (
        <DisruptionWave
          position={[ox, 0.4, oz]}
          color={STATE_COLORS.warning}
          intensity={0.45}
        />
      )}

      {/* Interactive Station Nodes */}
      {INDIA_STATIONS.map((st) => {
        const [sx, sz] = projectIndiaCoord(st.lon, st.lat);
        const isJunction = st.code === featuredRoute.junction;
        const isOrigin = st.code === featuredRoute.origin;
        const isDest = st.code === featuredRoute.destination;
        const isSelected = st.code === selectedStationCode;
        const col = isJunction
          ? STATE_COLORS[riskState]
          : isOrigin || isDest
            ? STATE_COLORS.normal
            : st.isPrimaryHub
              ? '#38BDF8'
              : '#64748B';

        const pylonH = isJunction ? 1.9 : isOrigin || isDest ? 1.35 : st.isPrimaryHub ? 0.95 : 0.55;
        return (
          <group
            key={st.code}
            position={[sx, 0.36, sz]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectStation(st);
            }}
          >
            {/* Glowing pad */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
              <circleGeometry args={[isJunction || isSelected ? 0.72 : st.isPrimaryHub ? 0.44 : 0.28, 24]} />
              <meshBasicMaterial color={col} transparent opacity={isJunction || isSelected ? 0.55 : 0.3} />
            </mesh>
            {/* Vertical beacon */}
            <mesh position={[0, pylonH / 2, 0]}>
              <cylinderGeometry args={[0.06, isJunction ? 0.14 : 0.09, pylonH, 12]} />
              <meshStandardMaterial color={col} emissive={col} emissiveIntensity={isJunction || isSelected ? 2.4 : 1.2} />
            </mesh>
            {/* Top diamond marker */}
            <mesh position={[0, pylonH + 0.16, 0]}>
              <octahedronGeometry args={[isJunction || isSelected ? 0.24 : 0.13, 0]} />
              <meshBasicMaterial color={col} />
            </mesh>

            {(st.isPrimaryHub || isJunction || isOrigin || isDest || isSelected) && (
              <Html
                position={[0, pylonH + 0.62, 0]}
                center
                distanceFactor={26}
                zIndexRange={[1, 10]}
                style={{ pointerEvents: 'none' }}
              >
                <div
                  className={`whitespace-nowrap rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider backdrop-blur-md ${
                    isJunction
                      ? 'border-white/50 bg-[#050B18]/90 text-white shadow-lg'
                      : isSelected
                        ? 'border-cyan-neon bg-cyan-neon/20 text-cyan-neon'
                        : 'border-white/15 bg-[#040914]/75 text-slate-300'
                  }`}
                  style={isJunction ? { borderColor: col, boxShadow: `0 0 12px ${col}66` } : undefined}
                >
                  {st.code}
                  {isJunction && <span className="ml-1 text-[8px] opacity-80">JNC</span>}
                </div>
              </Html>
            )}
          </group>
        );
      })}

      <OrbitControls
        enableDamping
        dampingFactor={0.06}
        maxPolarAngle={Math.PI / 2.2}
        minPolarAngle={Math.PI / 8}
        minDistance={11}
        maxDistance={46}
        autoRotate
        autoRotateSpeed={0.22}
      />
    </>
  );
}

/** 2D SVG Fallback for non-WebGL devices */
function IndiaSvgFallback({ featuredRoute, riskState }: { featuredRoute: FeaturedIndiaRoute; riskState: RouteRiskState }) {
  const mapX = (lon: number) => ((lon - 67) / 32) * 500;
  const mapY = (lat: number) => ((36 - lat) / 29) * 420;
  const outlinePts = INDIA_OUTLINE_LON_LAT.map(([lon, lat]) => `${mapX(lon)},${mapY(lat)}`).join(' ');
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#030712] p-4">
      <svg viewBox="0 0 500 420" className="h-full w-full max-w-lg">
        <polygon points={outlinePts} fill="#071327" stroke="#00F0FF" strokeWidth="1.5" strokeOpacity="0.6" />
        {INDIA_CORRIDORS.map((c) => {
          const a = INDIA_STATIONS.find((s) => s.code === c.from)!;
          const b = INDIA_STATIONS.find((s) => s.code === c.to)!;
          const isMain = c.id === featuredRoute.leg1CorridorId || c.id === featuredRoute.leg2CorridorId;
          return (
            <line
              key={c.id}
              x1={mapX(a.lon)}
              y1={mapY(a.lat)}
              x2={mapX(b.lon)}
              y2={mapY(b.lat)}
              stroke={isMain ? STATE_COLORS[riskState] : '#00F0FF'}
              strokeOpacity={isMain ? 1 : 0.4}
              strokeWidth={isMain ? 3 : 1.2}
            />
          );
        })}
        {INDIA_STATIONS.map((s) => (
          <g key={s.code}>
            <circle cx={mapX(s.lon)} cy={mapY(s.lat)} r={s.isPrimaryHub ? 5 : 3} fill="#00F0FF" />
            {s.isPrimaryHub && (
              <text x={mapX(s.lon) + 7} y={mapY(s.lat) + 3} fill="#E2E8F0" fontSize="10" fontFamily="JetBrains Mono">
                {s.code}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export function IndiaTopology3D(props: Props) {
  const heightClass = props.heightClass ?? 'h-[540px] lg:h-[620px]';
  return (
    <div className={`preserve-dark relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#02060F] ${heightClass}`}>
      <WebGLErrorBoundary fallback={<IndiaSvgFallback featuredRoute={props.featuredRoute} riskState={props.riskState} />}>
        <Canvas camera={{ position: [0, 22, 24], fov: 44 }} dpr={[1, 2]}>
          <IndiaScene
            featuredRoute={props.featuredRoute}
            riskState={props.riskState}
            fogIntensity={props.fogIntensity}
            delayMin={props.delayMin}
            showAlternatives={props.showAlternatives}
            selectedStationCode={props.selectedStationCode}
            onSelectStation={props.onSelectStation}
            onSelectTrain={props.onSelectTrain}
          />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
