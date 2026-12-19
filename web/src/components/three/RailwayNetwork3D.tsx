import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Line, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { CorridorId, JourneyRecord } from '@fog-mode/api-types';
import { getCorridorEdges, getCorridorNodes } from '@fog-mode/core';
import { statusColor } from '../../lib/format';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';

interface Props {
  corridor: CorridorId;
  activeJourney?: JourneyRecord | null;
  fogIntensity?: number; // 0..1
  feedHealthy?: boolean;
  onSelectStation?: (code: string) => void;
  heightClass?: string;
}

/** Procedural holographic topographic terrain mesh inspired by 2050 aerospace command decks. */
function HolographicTerrain({ fogIntensity = 0.25 }: { fogIntensity: number }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(76, 50, 56, 36);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const ridge =
        Math.sin(x * 0.12) * Math.cos(y * 0.15) * 1.45 +
        Math.sin(x * 0.28 + y * 0.18) * 0.55 -
        Math.exp(-(x * x + y * y) / 140) * 0.85;
      pos.setZ(i, ridge - 1.3);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.04) * 0.008;
    }
  });

  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[2, -0.8, 0]}>
      <mesh geometry={geometry} ref={meshRef}>
        <meshStandardMaterial
          color="#040B1A"
          emissive={fogIntensity > 0.5 ? '#312E81' : '#082F49'}
          emissiveIntensity={0.45 + fogIntensity * 0.3}
          roughness={0.85}
          metalness={0.25}
          transparent
          opacity={0.92}
        />
      </mesh>
      <mesh geometry={geometry} position={[0, 0, 0.03]}>
        <meshBasicMaterial
          color={fogIntensity > 0.5 ? '#8B5CF6' : '#00F0FF'}
          wireframe
          transparent
          opacity={0.11 + fogIntensity * 0.04}
        />
      </mesh>
    </group>
  );
}

/** Pulsing disruption shockwave ring radiating from an affected interchange. */
function DisruptionRing({
  position,
  color,
  active,
}: {
  position: [number, number, number];
  color: string;
  active: boolean;
}) {
  const ring1 = useRef<THREE.Mesh>(null);
  const ring2 = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (ring1.current) {
      const s = 1 + ((t * 0.9) % 3.4);
      ring1.current.scale.set(s, s, 1);
      (ring1.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.65 - s * 0.18);
    }
    if (ring2.current) {
      const s = 1 + (((t * 0.9) + 1.7) % 3.4);
      ring2.current.scale.set(s, s, 1);
      (ring2.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.55 - s * 0.16);
    }
  });

  if (!active) return null;

  return (
    <group position={[position[0], position[1] + 0.12, position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh ref={ring1}>
        <ringGeometry args={[0.9, 1.08, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.5} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={ring2}>
        <ringGeometry args={[0.9, 1.04, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.4} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Animated glowing 3D train pod gliding along a spline corridor. */
function GlidingTrain({
  curve,
  speed,
  offset,
  color,
  isPrimary,
}: {
  curve: THREE.CatmullRomCurve3;
  speed: number;
  offset: number;
  color: string;
  isPrimary?: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  const tangent = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    if (!ref.current) return;
    const t = (state.clock.elapsedTime * speed + offset) % 1;
    const pt = curve.getPointAt(t);
    curve.getTangentAt(t, tangent);
    ref.current.position.copy(pt);
    ref.current.position.y += 0.18;
    ref.current.lookAt(pt.x + tangent.x, pt.y + 0.18, pt.z + tangent.z);
  });

  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[isPrimary ? 0.42 : 0.28, isPrimary ? 0.22 : 0.15, isPrimary ? 1.55 : 1.05]} />
        <meshStandardMaterial
          color="#0F172A"
          emissive={color}
          emissiveIntensity={isPrimary ? 2.4 : 1.4}
          roughness={0.2}
          metalness={0.85}
        />
      </mesh>
      <mesh position={[0, -0.08, -1.0]}>
        <boxGeometry args={[isPrimary ? 0.18 : 0.12, 0.04, isPrimary ? 1.6 : 0.9]} />
        <meshBasicMaterial color={color} transparent opacity={0.45} />
      </mesh>
      <pointLight color={color} intensity={isPrimary ? 2.2 : 1.0} distance={5.5} />
    </group>
  );
}

function NetworkScene({
  corridor,
  activeJourney,
  fogIntensity = 0.25,
  feedHealthy = true,
  onSelectStation,
}: Omit<Props, 'heightClass'>) {
  const nodes = useMemo(() => getCorridorNodes(corridor), [corridor]);
  const edges = useMemo(() => getCorridorEdges(corridor), [corridor]);

  const nodeMap = useMemo(() => {
    const m = new Map<string, (typeof nodes)[number]>();
    nodes.forEach((n) => m.set(n.code, n));
    return m;
  }, [nodes]);

  const activeLeg1 = activeJourney?.legs[0];
  const activeLeg2 = activeJourney?.legs[1];
  const verdictHex = !feedHealthy
    ? '#64748B'
    : activeJourney
      ? statusColor(activeJourney.status).hex
      : '#00F0FF';

  const edgeCurves = useMemo(() => {
    return edges
      .map((edge) => {
        const a = nodeMap.get(edge.from);
        const b = nodeMap.get(edge.to);
        if (!a || !b) return null;
        const midX = (a.x + b.x) / 2;
        const midZ = (a.z + b.z) / 2 + (a.x < b.x ? -0.9 : 0.9);
        const midY = Math.max(a.elevation, b.elevation) + 0.32;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(a.x, a.elevation, a.z),
          new THREE.Vector3(midX, midY, midZ),
          new THREE.Vector3(b.x, b.elevation, b.z),
        ]);
        const points = curve.getPoints(32);
        const isLeg1 =
          activeLeg1 &&
          ((edge.from === activeLeg1.from && edge.to === activeLeg1.to) ||
            (activeLeg1.from === 'PAD' && activeLeg1.to === 'RDG' && (edge.from === 'PAD' || edge.to === 'RDG')) ||
            (activeLeg1.from === 'GGN' && activeLeg1.to === 'NDLS' && (edge.from === 'GGN' || edge.to === 'NDLS')));
        const isLeg2 =
          activeLeg2 &&
          ((edge.from === activeLeg2.from && edge.to === activeLeg2.to) ||
            (activeLeg2.from === 'RDG' && activeLeg2.to === 'OXF' && edge.from === 'RDG' && edge.to === 'OXF') ||
            (activeLeg2.from === 'NDLS' && activeLeg2.to === 'GZB' && (edge.from === 'NDLS' || edge.to === 'GZB')));
        return { edge, curve, points, isLeg1, isLeg2 };
      })
      .filter(Boolean) as Array<{
      edge: (typeof edges)[number];
      curve: THREE.CatmullRomCurve3;
      points: THREE.Vector3[];
      isLeg1: boolean;
      isLeg2: boolean;
    }>;
  }, [edges, nodeMap, activeLeg1, activeLeg2]);

  const interchangeNode = nodeMap.get(activeJourney?.interchange ?? (corridor === 'uk-thames' ? 'RDG' : 'NDLS'));
  const isDisrupted =
    !feedHealthy ||
    activeJourney?.status === 'AtRisk' ||
    activeJourney?.status === 'WillMiss' ||
    fogIntensity > 0.55;

  return (
    <>
      <color attach="background" args={['#03060D']} />
      <fog attach="fog" args={[fogIntensity > 0.5 ? '#121226' : '#030815', 22, 58 - fogIntensity * 14]} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[12, 22, 10]} intensity={0.9} color="#BAE6FD" />
      <pointLight position={[-10, 8, 6]} intensity={1.1} color="#00F0FF" distance={40} />
      <pointLight position={[12, 9, -8]} intensity={0.9} color="#8B5CF6" distance={40} />

      <HolographicTerrain fogIntensity={fogIntensity} />

      {/* Volumetric drifting fog particles */}
      <Sparkles
        count={Math.round(90 + fogIntensity * 220)}
        scale={[46, 8, 30]}
        position={[2, 2.2, 0]}
        size={fogIntensity > 0.45 ? 3.8 : 2.1}
        speed={0.18 + fogIntensity * 0.25}
        opacity={0.22 + fogIntensity * 0.42}
        color={fogIntensity > 0.5 ? '#C4B5FD' : '#67E8F9'}
      />

      {/* Rail corridor splines */}
      {edgeCurves.map(({ edge, curve, points, isLeg1, isLeg2 }, i) => {
        const lineColor = isLeg1
          ? '#00F0FF'
          : isLeg2
            ? verdictHex
            : edge.color;
        return (
          <group key={`${edge.from}-${edge.to}`}>
            <Line
              points={points}
              color={lineColor}
              lineWidth={isLeg1 || isLeg2 ? 3.6 : 1.7}
              transparent
              opacity={isLeg1 || isLeg2 ? 0.96 : 0.45}
            />
            <GlidingTrain
              curve={curve}
              speed={Math.max(0.04, 0.14 - fogIntensity * 0.06 - (i % 3) * 0.015)}
              offset={(i * 0.27) % 1}
              color={lineColor}
              isPrimary={isLeg1 || isLeg2}
            />
          </group>
        );
      })}

      {/* Station beacon pylons */}
      {nodes.map((node) => {
        const isInterchange = node.code === interchangeNode?.code;
        const beaconColor = isInterchange ? verdictHex : node.isInterchange ? '#00F0FF' : '#8B5CF6';
        return (
          <group
            key={node.code}
            position={[node.x, node.elevation, node.z]}
            onClick={() => onSelectStation?.(node.code)}
          >
            {/* Glowing base disc */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
              <circleGeometry args={[isInterchange ? 0.85 : 0.42, 32]} />
              <meshBasicMaterial color={beaconColor} transparent opacity={isInterchange ? 0.42 : 0.28} />
            </mesh>
            {/* Vertical hologram spire */}
            <mesh position={[0, isInterchange ? 1.1 : 0.55, 0]}>
              <cylinderGeometry args={[isInterchange ? 0.1 : 0.055, isInterchange ? 0.18 : 0.09, isInterchange ? 2.2 : 1.1, 16]} />
              <meshStandardMaterial
                color={beaconColor}
                emissive={beaconColor}
                emissiveIntensity={isInterchange ? 2.6 : 1.6}
              />
            </mesh>
            <mesh position={[0, isInterchange ? 2.3 : 1.2, 0]}>
              <octahedronGeometry args={[isInterchange ? 0.28 : 0.14, 0]} />
              <meshBasicMaterial color={beaconColor} />
            </mesh>
            <Html
              position={[0, isInterchange ? 2.85 : 1.65, 0]}
              center
              distanceFactor={24}
              zIndexRange={[1, 10]}
              style={{ pointerEvents: 'none' }}
            >
              <div
                className={`whitespace-nowrap rounded-lg border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider backdrop-blur-md ${
                  isInterchange
                    ? 'border-cyan-neon/60 bg-[#050B18]/90 text-white shadow-cyan'
                    : 'border-white/15 bg-[#050B18]/75 text-slate-300'
                }`}
              >
                {node.code}
                {isInterchange && <span className="ml-1.5 text-[9px] text-cyan-neon">HUB</span>}
              </div>
            </Html>
          </group>
        );
      })}

      {interchangeNode && (
        <DisruptionRing
          position={[interchangeNode.x, interchangeNode.elevation, interchangeNode.z]}
          color={verdictHex}
          active={isDisrupted}
        />
      )}

      <OrbitControls
        enablePan={true}
        enableDamping
        dampingFactor={0.06}
        maxPolarAngle={Math.PI / 2.25}
        minPolarAngle={Math.PI / 6}
        minDistance={10}
        maxDistance={42}
        autoRotate
        autoRotateSpeed={0.35}
      />
    </>
  );
}

/** Crisp 2D SVG Fallback if WebGL is unavailable or fails. */
function NetworkSvgFallback({ corridor, activeJourney }: { corridor: CorridorId; activeJourney?: JourneyRecord | null }) {
  const nodes = getCorridorNodes(corridor);
  const edges = getCorridorEdges(corridor);
  const mapX = (x: number) => ((x + 22) / 48) * 600;
  const mapY = (z: number) => ((z + 14) / 28) * 300;
  const verdictHex = activeJourney ? statusColor(activeJourney.status).hex : '#00F0FF';

  return (
    <div className="flex h-full w-full items-center justify-center bg-[#040914] p-4">
      <svg viewBox="0 0 600 300" className="h-full w-full">
        {edges.map((e) => {
          const a = nodes.find((n) => n.code === e.from);
          const b = nodes.find((n) => n.code === e.to);
          if (!a || !b) return null;
          return (
            <line
              key={`${e.from}-${e.to}`}
              x1={mapX(a.x)}
              y1={mapY(a.z)}
              x2={mapX(b.x)}
              y2={mapY(b.z)}
              stroke={e.color}
              strokeOpacity="0.65"
              strokeWidth="2.5"
            />
          );
        })}
        {nodes.map((n) => {
          const isHub = n.code === activeJourney?.interchange;
          return (
            <g key={n.code}>
              <circle cx={mapX(n.x)} cy={mapY(n.z)} r={isHub ? 9 : 5} fill={isHub ? verdictHex : '#00F0FF'} />
              <text x={mapX(n.x)} y={mapY(n.z) - 12} textAnchor="middle" fill="#E2E8F0" fontSize="11" fontFamily="JetBrains Mono">
                {n.code}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function RailwayNetwork3D({
  corridor,
  activeJourney,
  fogIntensity = 0.25,
  feedHealthy = true,
  onSelectStation,
  heightClass = 'h-[420px] md:h-[500px]',
}: Props) {
  return (
    <div className={`preserve-dark relative w-full overflow-hidden rounded-2xl border border-white/10 bg-void ${heightClass}`}>
      <WebGLErrorBoundary fallback={<NetworkSvgFallback corridor={corridor} activeJourney={activeJourney} />}>
        <Canvas camera={{ position: [2, 16, 26], fov: 44 }} dpr={[1, 2]}>
          <NetworkScene
            corridor={corridor}
            activeJourney={activeJourney}
            fogIntensity={fogIntensity}
            feedHealthy={feedHealthy}
            onSelectStation={onSelectStation}
          />
        </Canvas>
      </WebGLErrorBoundary>
      {/* Subtle holographic corner frame */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-neon/40 to-transparent" />
      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-lg border border-white/10 bg-[#050B18]/75 px-2.5 py-1 font-mono text-[10px] text-slate-400 backdrop-blur-md">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-neon" />
        DRAG TO ORBIT · SCROLL TO ZOOM · {corridor === 'uk-thames' ? 'UK THAMES VALLEY' : 'DELHI NCR RING'}
      </div>
    </div>
  );
}
