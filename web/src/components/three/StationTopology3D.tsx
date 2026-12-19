import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { StationConfig, TransferBreakdown } from '@fog-mode/api-types';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';

interface Props {
  station: StationConfig;
  transfer: TransferBreakdown;
  heightClass?: string;
}

/** Animated glowing walker orb traveling along the active 3D platform transfer arc. */
function TransferPulse({ curve, color }: { curve: THREE.CatmullRomCurve3; color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = (state.clock.elapsedTime * 0.28) % 1;
    ref.current.position.copy(curve.getPointAt(t));
  });
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.32, 16, 16]} />
      <meshBasicMaterial color={color} />
      <pointLight color={color} intensity={2.4} distance={6} />
    </mesh>
  );
}

function StationScene({ station, transfer }: Omit<Props, 'heightClass'>) {
  const fromNode = station.platforms.find((p) => p.id === transfer.fromPlatform) ?? station.platforms[0]!;
  const toNode = station.platforms.find((p) => p.id === transfer.toPlatform) ?? station.platforms[station.platforms.length - 1]!;

  const pathColor = transfer.liftOutageActive
    ? '#FF3B6B'
    : transfer.stepFreeRouteUsed
      ? '#8B5CF6'
      : '#00F0FF';

  const arcCurve = useMemo(() => {
    // If lift is out of order, arc detours wide to represent extended ramp route (S11)
    const detourZ = transfer.liftOutageActive ? 6.2 : (fromNode.z + toNode.z) / 2;
    const midX = (fromNode.x + toNode.x) / 2;
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(fromNode.x, 0.6, fromNode.z),
      new THREE.Vector3(fromNode.x * 0.65, 2.55, fromNode.z * 0.6 + detourZ * 0.4),
      new THREE.Vector3(midX, 2.75, detourZ),
      new THREE.Vector3(toNode.x * 0.65, 2.55, toNode.z * 0.6 + detourZ * 0.4),
      new THREE.Vector3(toNode.x, 0.6, toNode.z),
    ]);
  }, [fromNode, toNode, transfer.liftOutageActive]);

  const arcPoints = useMemo(() => arcCurve.getPoints(44), [arcCurve]);

  return (
    <>
      <color attach="background" args={['#040914']} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[10, 18, 12]} intensity={0.9} color="#E0F2FE" />
      <pointLight position={[0, 6, 0]} intensity={1.4} color={pathColor} distance={28} />

      {/* Ground grid floor */}
      <gridHelper args={[32, 24, '#164E63', '#0F172A']} position={[0, -0.05, 0]} />

      {/* Elevated glass transfer concourse deck */}
      <mesh position={[0, 2.2, 0]}>
        <boxGeometry args={[20, 0.22, 3.2]} />
        <meshStandardMaterial
          color="#0F172A"
          emissive="#1E3A8A"
          emissiveIntensity={0.28}
          transparent
          opacity={0.55}
          metalness={0.8}
          roughness={0.2}
        />
      </mesh>

      {/* Lift towers */}
      {[-4.2, 4.2].map((x, idx) => (
        <group key={x} position={[x, 1.15, 0]}>
          <mesh>
            <boxGeometry args={[0.9, 2.3, 0.9]} />
            <meshStandardMaterial
              color="#0B1325"
              emissive={transfer.liftOutageActive && idx === 0 ? '#FF3B6B' : '#10B981'}
              emissiveIntensity={transfer.liftOutageActive && idx === 0 ? 1.8 : 0.75}
              transparent
              opacity={0.82}
            />
          </mesh>
          <Html position={[0, 1.65, 0]} center distanceFactor={20} zIndexRange={[1, 10]} style={{ pointerEvents: 'none' }}>
            <div
              className={`whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                transfer.liftOutageActive && idx === 0
                  ? 'border-risk/70 bg-risk/25 text-risk'
                  : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {transfer.liftOutageActive && idx === 0 ? 'LIFT FAULT' : `LIFT ${idx + 1}`}
            </div>
          </Html>
        </group>
      ))}

      {/* Platforms */}
      {station.platforms.map((plat) => {
        const isFrom = plat.id === fromNode.id;
        const isTo = plat.id === toNode.id;
        const platColor = isFrom ? '#00F0FF' : isTo ? (transfer.liftOutageActive ? '#FF3B6B' : '#8B5CF6') : '#334155';
        return (
          <group key={plat.id} position={[plat.x, 0.2, plat.z]}>
            <mesh>
              <boxGeometry args={[plat.length * 0.65, 0.32, 1.3]} />
              <meshStandardMaterial
                color="#0C1628"
                emissive={platColor}
                emissiveIntensity={isFrom || isTo ? 0.65 : 0.12}
                metalness={0.6}
                roughness={0.3}
              />
            </mesh>
            {/* Glowing edge strip */}
            <mesh position={[0, 0.18, 0.66]}>
              <boxGeometry args={[plat.length * 0.65, 0.05, 0.06]} />
              <meshBasicMaterial color={platColor} />
            </mesh>
            {/* Docked train car on arrival/departure platforms */}
            {(isFrom || isTo) && (
              <mesh position={[0, 0.56, isFrom ? -0.95 : 0.95]}>
                <boxGeometry args={[plat.length * 0.45, 0.52, 0.72]} />
                <meshStandardMaterial
                  color="#0F172A"
                  emissive={platColor}
                  emissiveIntensity={1.5}
                  metalness={0.85}
                  roughness={0.2}
                />
              </mesh>
            )}
            <Html position={[0, 1.15, 0]} center distanceFactor={22} zIndexRange={[1, 10]} style={{ pointerEvents: 'none' }}>
              <div
                className={`whitespace-nowrap rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-semibold backdrop-blur-md ${
                  isFrom
                    ? 'border-cyan-neon/70 bg-cyan-neon/20 text-cyan-neon'
                    : isTo
                      ? 'border-violet-neon/70 bg-violet-neon/25 text-violet-200'
                      : 'border-white/10 bg-[#060C19]/80 text-slate-400'
                }`}
              >
                {plat.id} {isFrom ? '· ARR' : isTo ? '· DEP' : ''}
              </div>
            </Html>
          </group>
        );
      })}

      {/* Animated Transfer Route Arc */}
      <Line points={arcPoints} color={pathColor} lineWidth={4} transparent opacity={0.95} />
      <TransferPulse curve={arcCurve} color={pathColor} />

      <OrbitControls enableDamping dampingFactor={0.07} maxPolarAngle={Math.PI / 2.15} minDistance={8} maxDistance={28} />
    </>
  );
}

export function StationTopology3D({ station, transfer, heightClass = 'h-[310px]' }: Props) {
  return (
    <div className={`preserve-dark relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#040914] ${heightClass}`}>
      <WebGLErrorBoundary
        fallback={
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-slate-400">
            <p className="font-display text-white">{station.name}</p>
            <p className="mt-1 font-mono text-xs text-cyan-neon">
              {transfer.fromPlatform} → {transfer.toPlatform} · {transfer.distanceM}m · {Math.round(transfer.medianSec / 60)}m median
            </p>
          </div>
        }
      >
        <Canvas camera={{ position: [0, 12, 16], fov: 44 }} dpr={[1, 2]}>
          <StationScene station={station} transfer={transfer} />
        </Canvas>
      </WebGLErrorBoundary>
      <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-white/10 bg-[#050B18]/80 px-2.5 py-1 backdrop-blur-md">
        <div className="font-mono text-[10px] font-semibold text-cyan-neon">
          {transfer.fromPlatform} → {transfer.toPlatform} · {transfer.distanceM}m
        </div>
        <div className="text-[10px] text-slate-400">
          {transfer.liftOutageActive ? 'DETOUR: Lift Out of Order' : transfer.stepFreeRouteUsed ? 'Step-Free Lift Path' : 'Concourse Bridge Path'}
        </div>
      </div>
    </div>
  );
}
