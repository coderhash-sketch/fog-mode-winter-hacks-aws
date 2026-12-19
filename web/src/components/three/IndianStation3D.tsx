import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { STATE_COLORS, type RouteRiskState } from './IndiaTopology3D';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';

export type StationCameraPreset = 'hero' | 'platform' | 'aerial' | 'orbit';

interface Props {
  stationName: string;
  stationCode: string;
  riskState: RouteRiskState;
  fogIntensity: number; // 0..1
  delayMin: number;
  liftOutage: boolean;
  showAlternative: boolean;
  transferMin: number;
  pSurvivePct: number;
  cameraPreset: StationCameraPreset;
  heightClass?: string;
}

/** Smoothly lerps camera between iconic Indian railway station angles. */
function CameraRig({ preset }: { preset: StationCameraPreset }) {
  const { camera } = useThree();
  const targetPos = useMemo(() => {
    switch (preset) {
      case 'hero':
        // Matches uploaded Photo 1: dramatic trackside angle framing both PF1 Vande Bharat & PF2 Rajdhani + MEMU!
        return new THREE.Vector3(0.6, 3.25, 24.5);
      case 'platform':
        // Matches uploaded Photo 2: immersive platform walk under blue canopy beside yellow tactile strip!
        return new THREE.Vector3(-5.5, 2.3, 24.5);
      case 'aerial':
        return new THREE.Vector3(17.5, 16.0, 25.0);
      default:
        return null;
    }
  }, [preset]);

  useFrame((_, delta) => {
    if (!targetPos) return;
    camera.position.lerp(targetPos, Math.min(1, delta * 2.8));
  });

  return (
    <OrbitControls
      enableDamping
      dampingFactor={0.07}
      target={preset === 'platform' ? [-2.2, 1.8, -6] : [0.5, 1.6, -2]}
      maxPolarAngle={Math.PI / 2.02}
      minDistance={5}
      maxDistance={46}
    />
  );
}

/** Full-length ballast bed + 3 steel railway tracks with concrete sleepers & safety pipe railings. */
function TracksAndRailings() {
  const trackXs = [-2.2, 1.4, 4.6];
  const sleepers = useMemo(() => {
    const arr: number[] = [];
    for (let z = -68; z <= 68; z += 1.4) arr.push(z);
    return arr;
  }, []);
  const railingPosts = useMemo(() => {
    const arr: number[] = [];
    for (let z = -42; z <= 42; z += 3.5) arr.push(z);
    return arr;
  }, []);

  return (
    <group>
      {/* Gravel ballast bed */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.2, 0.0, 0]} receiveShadow>
        <planeGeometry args={[14.5, 150]} />
        <meshStandardMaterial color="#3B3530" roughness={0.96} metalness={0.05} />
      </mesh>
      {/* Surrounding earth ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} receiveShadow>
        <planeGeometry args={[120, 180]} />
        <meshStandardMaterial color="#181F26" roughness={0.98} />
      </mesh>

      {trackXs.map((tx) => (
        <group key={tx} position={[tx, 0, 0]}>
          {/* Steel rails */}
          {[-0.78, 0.78].map((rx) => (
            <mesh key={rx} position={[rx, 0.14, 0]}>
              <boxGeometry args={[0.1, 0.16, 148]} />
              <meshStandardMaterial color="#94A3B8" metalness={0.85} roughness={0.28} />
            </mesh>
          ))}
          {/* Concrete sleepers */}
          {sleepers.map((z) => (
            <mesh key={z} position={[0, 0.04, z]}>
              <boxGeometry args={[2.35, 0.08, 0.28]} />
              <meshStandardMaterial color="#64748B" roughness={0.92} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Iconic blue/grey trackside safety pipe railing between Track 1 and Track 2 (Photo 1) */}
      <group position={[-0.4, 0, 0]}>
        <mesh position={[0, 0.95, 0]}>
          <boxGeometry args={[0.07, 0.07, 86]} />
          <meshStandardMaterial color="#38BDF8" metalness={0.55} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.55, 0]}>
          <boxGeometry args={[0.05, 0.05, 86]} />
          <meshStandardMaterial color="#64748B" metalness={0.5} roughness={0.5} />
        </mesh>
        {railingPosts.map((z) => (
          <mesh key={z} position={[0, 0.52, z]}>
            <cylinderGeometry args={[0.04, 0.04, 1.04, 8]} />
            <meshStandardMaterial color={z % 7 === 0 ? '#EAB308' : '#334155'} roughness={0.55} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Overhead OHE electric catenary portals, masts, and sagging contact wires. */
function OverheadCatenary() {
  const portalZs = [-48, -32, -16, 0, 16, 32, 48];
  const trackXs = [-2.2, 1.4, 4.6];

  return (
    <group>
      {portalZs.map((z) => (
        <group key={z} position={[0, 0, z]}>
          {/* Left & Right lattice masts */}
          <mesh position={[-4.2, 3.6, 0]}>
            <boxGeometry args={[0.24, 7.2, 0.24]} />
            <meshStandardMaterial color="#64748B" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh position={[6.5, 3.6, 0]}>
            <boxGeometry args={[0.24, 7.2, 0.24]} />
            <meshStandardMaterial color="#64748B" metalness={0.7} roughness={0.4} />
          </mesh>
          {/* Crossbar steel gantry */}
          <mesh position={[1.15, 6.45, 0]}>
            <boxGeometry args={[11.2, 0.22, 0.22]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.75} roughness={0.35} />
          </mesh>
          {/* Top truss bar */}
          <mesh position={[1.15, 6.85, 0]}>
            <boxGeometry args={[11.2, 0.12, 0.12]} />
            <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.4} />
          </mesh>
          {/* Insulator drop arms */}
          {trackXs.map((tx) => (
            <mesh key={tx} position={[tx, 5.85, 0]}>
              <cylinderGeometry args={[0.04, 0.04, 1.15, 8]} />
              <meshStandardMaterial color="#334155" />
            </mesh>
          ))}
        </group>
      ))}
      {/* Continuous OHE contact & catenary wires above each track */}
      {trackXs.map((tx) => (
        <group key={tx}>
          <mesh position={[tx, 5.25, 0]}>
            <boxGeometry args={[0.025, 0.025, 130]} />
            <meshBasicMaterial color="#94A3B8" />
          </mesh>
          <mesh position={[tx, 6.05, 0]}>
            <boxGeometry args={[0.02, 0.02, 130]} />
            <meshBasicMaterial color="#64748B" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Iconic spinning Indian Railways platform ceiling fan. */
function CeilingFan({ position }: { position: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, d) => {
    if (ref.current) ref.current.rotation.y += d * 6.5;
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.6, 6]} />
        <meshStandardMaterial color="#94A3B8" />
      </mesh>
      <group ref={ref}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} rotation={[0, (i * Math.PI * 2) / 3, 0]} position={[0, 0, 0]}>
            <boxGeometry args={[1.05, 0.02, 0.14]} />
            <meshStandardMaterial color="#E2E8F0" />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Full physical Indian Railways platform with blue corrugated roof, yellow tactile strip, hanging boards & lights. */
function StationPlatform({
  side,
  stationName,
  stationCode,
  pfLabel,
  trainBoardText,
  riskColor,
}: {
  side: 'left' | 'right';
  stationName: string;
  stationCode: string;
  pfLabel: string;
  trainBoardText: string;
  riskColor: string;
}) {
  const xBase = side === 'left' ? -6.4 : 8.8;
  const edgeOffset = side === 'left' ? 2.48 : -2.48;
  const pillars = [-30, -20, -10, 0, 10, 20, 30];

  return (
    <group position={[xBase, 0, 0]}>
      {/* Concrete platform deck */}
      <mesh position={[0, 0.55, 0]} receiveShadow castShadow>
        <boxGeometry args={[5.4, 1.1, 76]} />
        <meshStandardMaterial color="#475569" roughness={0.85} />
      </mesh>
      {/* Classic terracotta/pink brick platform side wall */}
      <mesh position={[edgeOffset, 0.45, 0]}>
        <boxGeometry args={[0.18, 0.9, 76]} />
        <meshStandardMaterial color="#9A3412" roughness={0.9} />
      </mesh>
      {/* Yellow tactile edge warning strip (Photo 2!) */}
      <mesh position={[edgeOffset * 0.86, 1.11, 0]}>
        <boxGeometry args={[0.38, 0.025, 76]} />
        <meshStandardMaterial color="#FACC15" emissive="#CA8A04" emissiveIntensity={0.22} roughness={0.6} />
      </mesh>
      {/* Subtle live risk edge glow strip */}
      <mesh position={[edgeOffset * 0.99, 1.09, 0]}>
        <boxGeometry args={[0.06, 0.04, 76]} />
        <meshBasicMaterial color={riskColor} />
      </mesh>

      {/* Blue corrugated canopy roof (iconic in BOTH uploaded photos!) */}
      <group position={[0, 4.75, 0]}>
        <mesh rotation={[0, 0, side === 'left' ? -0.14 : 0.14]} castShadow>
          <boxGeometry args={[6.1, 0.16, 70]} />
          <meshStandardMaterial color="#0284C7" emissive="#0369A1" emissiveIntensity={0.22} roughness={0.48} metalness={0.35} />
        </mesh>
        {/* Front fascia valence in signature Indian Railways sky-blue */}
        <mesh position={[side === 'left' ? 2.95 : -2.95, -0.35, 0]}>
          <boxGeometry args={[0.14, 0.72, 70]} />
          <meshStandardMaterial color="#38BDF8" roughness={0.42} metalness={0.3} />
        </mesh>
      </group>

      {/* Steel roof columns, fluorescent tubes & ceiling fans */}
      {pillars.map((z, idx) => (
        <group key={z} position={[side === 'left' ? -0.9 : 0.9, 0, z]}>
          <mesh position={[0, 2.85, 0]}>
            <cylinderGeometry args={[0.12, 0.14, 3.6, 10]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.7} roughness={0.35} />
          </mesh>
          {/* Steel truss crossbar */}
          <mesh position={[side === 'left' ? 0.9 : -0.9, 4.45, 0]}>
            <boxGeometry args={[4.8, 0.14, 0.14]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.7} roughness={0.35} />
          </mesh>
          {/* Fluorescent light tube */}
          <mesh position={[side === 'left' ? 1.5 : -1.5, 4.3, 0]}>
            <boxGeometry args={[0.12, 0.06, 2.8]} />
            <meshBasicMaterial color="#FEF9C3" />
          </mesh>
          <pointLight
            position={[side === 'left' ? 1.4 : -1.4, 4.0, 0]}
            color="#FEF3C7"
            intensity={idx % 2 === 0 ? 1.6 : 0.6}
            distance={11}
          />
          {idx % 2 === 0 && <CeilingFan position={[side === 'left' ? 0.6 : -0.6, 3.9, 4]} />}
        </group>
      ))}

      {/* Classic hanging yellow/black LED train display board (Photo 2!) */}
      <group position={[side === 'left' ? 1.15 : -1.15, 3.7, 9]}>
        <mesh>
          <boxGeometry args={[1.65, 0.62, 0.12]} />
          <meshStandardMaterial color="#0F172A" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.065]}>
          <boxGeometry args={[1.52, 0.5, 0.02]} />
          <meshStandardMaterial color="#F59E0B" emissive="#F59E0B" emissiveIntensity={0.45} />
        </mesh>
        <Html position={[0, 0, 0.14]} center distanceFactor={16} zIndexRange={[1, 8]} style={{ pointerEvents: 'none' }}>
          <div className="whitespace-nowrap rounded border border-amber-500/80 bg-[#1A1204]/95 px-2 py-0.5 text-center font-mono leading-tight text-amber-300 shadow">
            <div className="text-[9px] font-bold">{pfLabel}</div>
            <div className="text-[7px] text-amber-200">{trainBoardText}</div>
          </div>
        </Html>
      </group>

      {/* Vintage blue station nameboard */}
      <group position={[side === 'left' ? -1.4 : 1.4, 2.55, 13]}>
        <mesh>
          <boxGeometry args={[2.2, 0.68, 0.1]} />
          <meshStandardMaterial color="#1D4ED8" roughness={0.4} />
        </mesh>
        <Html position={[0, 0, 0.12]} center distanceFactor={18} zIndexRange={[1, 8]} style={{ pointerEvents: 'none' }}>
          <div className="whitespace-nowrap rounded border border-white/60 bg-[#1D4ED8] px-2 py-0.5 text-center font-display text-[9px] font-bold uppercase tracking-wider text-white">
            {stationName} ({stationCode})
          </div>
        </Html>
      </group>

      {/* Platform benches */}
      {[-12, -2, 8, 18].map((z) => (
        <group key={z} position={[side === 'left' ? -1.2 : 1.2, 1.32, z]}>
          <mesh>
            <boxGeometry args={[0.65, 0.09, 2.1]} />
            <meshStandardMaterial color="#B45309" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.18, -0.8]}>
            <boxGeometry args={[0.55, 0.35, 0.1]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
          <mesh position={[0, -0.18, 0.8]}>
            <boxGeometry args={[0.55, 0.35, 0.1]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Elevated Foot Overbridge (FOB) + glass Lift Towers (turns RED on S11 lift outage!). */
function FootOverbridge({ liftOutage, riskColor }: { liftOutage: boolean; riskColor: string }) {
  return (
    <group position={[1.2, 0, -4]}>
      {/* Main overhead walkway deck */}
      <mesh position={[0, 6.2, 0]} castShadow>
        <boxGeometry args={[18.8, 0.36, 3.2]} />
        <meshStandardMaterial color="#1E293B" emissive="#0F172A" metalness={0.7} roughness={0.35} />
      </mesh>
      {/* Glass side railings */}
      {[-1.55, 1.55].map((z) => (
        <mesh key={z} position={[0, 7.05, z]}>
          <boxGeometry args={[18.8, 1.35, 0.08]} />
          <meshStandardMaterial color="#38BDF8" transparent opacity={0.28} metalness={0.6} roughness={0.1} />
        </mesh>
      ))}
      {/* Overhead bridge roof */}
      <mesh position={[0, 8.2, 0]}>
        <boxGeometry args={[19.2, 0.18, 3.8]} />
        <meshStandardMaterial color="#0284C7" roughness={0.45} metalness={0.4} />
      </mesh>
      {/* Left & Right Lift Towers */}
      {[-7.2, 7.2].map((x, idx) => {
        const isBroken = liftOutage && idx === 0;
        const col = isBroken ? '#FF3B6B' : '#10B981';
        return (
          <group key={x} position={[x, 3.6, 0]}>
            <mesh>
              <boxGeometry args={[1.65, 5.4, 1.65]} />
              <meshStandardMaterial
                color="#0F172A"
                emissive={col}
                emissiveIntensity={isBroken ? 1.45 : 0.45}
                transparent
                opacity={0.78}
              />
            </mesh>
            <Html position={[0, 3.3, 0]} center distanceFactor={20} zIndexRange={[1, 8]} style={{ pointerEvents: 'none' }}>
              <div
                className={`whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[8px] font-bold ${
                  isBroken
                    ? 'animate-pulse border-risk bg-risk/30 text-rose-100'
                    : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                }`}
              >
                {isBroken ? 'LIFT OUT OF ORDER' : `STEP-FREE LIFT ${idx + 1}`}
              </div>
            </Html>
          </group>
        );
      })}
      {/* Risk beacon on FOB edge */}
      <mesh position={[0, 6.22, 1.65]}>
        <boxGeometry args={[18.8, 0.1, 0.08]} />
        <meshBasicMaterial color={riskColor} />
      </mesh>
    </group>
  );
}

/**
 * Physical 3D Vande Bharat Express (white & royal-blue aerodynamic nose, dark wrap windshield,
 * twin glowing LED headlights, panoramic tinted windows, raised pantograph!).
 * Smoothly arrives, pauses at PF 1, and departs!
 */
function VandeBharatTrain({ trackX, delayMin, riskColor }: { trackX: number; delayMin: number; riskColor: string }) {
  const ref = useRef<THREE.Group>(null);
  const headLightRef = useRef<THREE.PointLight>(null);

  useFrame((state) => {
    if (!ref.current) return;
    // Periodic station arrival -> smooth brake -> boarding stop -> depart cycle
    const cycleSec = 26 + delayMin * 0.8;
    const t = (state.clock.elapsedTime % cycleSec) / cycleSec;
    let z = 0;
    if (t < 0.34) {
      // Arriving from far distance (-64 -> +2) with smooth ease-out braking
      const u = t / 0.34;
      const eased = 1 - Math.pow(1 - u, 3);
      z = -64 + eased * 66;
    } else if (t < 0.68) {
      // Docked at Platform 1 for boarding
      z = 2;
    } else {
      // Accelerating out toward camera/horizon (+2 -> +68)
      const u = (t - 0.68) / 0.32;
      const eased = Math.pow(u, 2.3);
      z = 2 + eased * 66;
    }
    ref.current.position.set(trackX, 0.25, z);
    if (headLightRef.current) {
      headLightRef.current.intensity = t >= 0.34 && t < 0.68 ? 2.5 : 4.2;
    }
  });

  const coaches = [0, -7.8, -15.6, -23.4];

  return (
    <group ref={ref}>
      {/* Aerodynamic White & Royal-Blue Nose Cone (Photo 1 signature!) */}
      <group position={[0, 1.38, 3.6]}>
        <mesh rotation={[0.42, 0, 0]} position={[0, -0.1, 0.45]} castShadow>
          <boxGeometry args={[2.18, 1.48, 2.1]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.18} metalness={0.35} />
        </mesh>
        {/* Dark wrap-around cockpit windshield */}
        <mesh rotation={[0.42, 0, 0]} position={[0, 0.28, 1.24]}>
          <boxGeometry args={[1.82, 0.72, 0.4]} />
          <meshStandardMaterial color="#090D16" roughness={0.08} metalness={0.95} />
        </mesh>
        {/* Royal-blue chevron side sweep */}
        {[-1.08, 1.08].map((sx) => (
          <mesh key={sx} rotation={[0.38, 0, 0]} position={[sx, -0.25, 0.38]}>
            <boxGeometry args={[0.08, 0.85, 2.2]} />
            <meshStandardMaterial color="#1D4ED8" roughness={0.22} metalness={0.45} />
          </mesh>
        ))}
        {/* Front black cowcatcher skirt */}
        <mesh position={[0, -0.88, 0.82]}>
          <boxGeometry args={[2.08, 0.42, 0.9]} />
          <meshStandardMaterial color="#0F172A" roughness={0.6} />
        </mesh>
        {/* Dual glowing LED headlights */}
        {[-0.68, 0.68].map((hx) => (
          <mesh key={hx} position={[hx, -0.26, 1.48]}>
            <boxGeometry args={[0.36, 0.14, 0.08]} />
            <meshBasicMaterial color="#FEFCE8" />
          </mesh>
        ))}
        {/* Top center LED headlight */}
        <mesh position={[0, 0.72, 0.82]}>
          <sphereGeometry args={[0.12, 10, 10]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>
        <pointLight ref={headLightRef} position={[0, 0.1, 2.5]} color="#FEF9C3" intensity={4} distance={18} />
        {/* Risk status nose indicator bar */}
        <mesh position={[0, -0.62, 1.38]}>
          <boxGeometry args={[1.2, 0.06, 0.08]} />
          <meshBasicMaterial color={riskColor} />
        </mesh>
      </group>

      {/* Articulated Passenger Coaches */}
      {coaches.map((cz, i) => (
        <group key={i} position={[0, 1.45, cz]}>
          {/* Coach body shell */}
          <mesh castShadow receiveShadow>
            <boxGeometry args={[2.24, 2.15, 7.3]} />
            <meshStandardMaterial color="#F1F5F9" roughness={0.22} metalness={0.3} />
          </mesh>
          {/* Roof dome */}
          <mesh position={[0, 1.15, 0]}>
            <boxGeometry args={[2.05, 0.22, 7.25]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.35} metalness={0.4} />
          </mesh>
          {/* Signature royal-blue Vande Bharat stripe & tinted continuous window band */}
          {[-1.13, 1.13].map((sx) => (
            <group key={sx}>
              <mesh position={[sx, 0.24, 0]}>
                <boxGeometry args={[0.04, 0.66, 6.9]} />
                <meshStandardMaterial color="#0F172A" roughness={0.08} metalness={0.92} />
              </mesh>
              <mesh position={[sx, -0.35, 0]}>
                <boxGeometry args={[0.05, 0.26, 7.28]} />
                <meshStandardMaterial color="#1D4ED8" roughness={0.25} />
              </mesh>
            </group>
          ))}
          {/* Bogies / Wheels */}
          {[-2.2, 2.2].map((bz) => (
            <mesh key={bz} position={[0, -1.18, bz]}>
              <boxGeometry args={[1.95, 0.34, 1.3]} />
              <meshStandardMaterial color="#1E293B" roughness={0.8} />
            </mesh>
          ))}
          {/* Raised pantograph touching OHE wire on coach 2 */}
          {i === 1 && (
            <group position={[0, 1.3, 0]}>
              <mesh rotation={[0.45, 0, 0]} position={[0, 0.6, -0.4]}>
                <boxGeometry args={[0.08, 1.3, 0.08]} />
                <meshStandardMaterial color="#475569" metalness={0.8} />
              </mesh>
              <mesh rotation={[-0.45, 0, 0]} position={[0, 1.55, -0.1]}>
                <boxGeometry args={[0.08, 1.3, 0.08]} />
                <meshStandardMaterial color="#475569" metalness={0.8} />
              </mesh>
              <mesh position={[0, 2.22, 0.1]}>
                <boxGeometry args={[1.3, 0.06, 0.12]} />
                <meshStandardMaterial color="#E2E8F0" metalness={0.9} />
              </mesh>
            </group>
          )}
        </group>
      ))}
    </group>
  );
}

/** Iconic Yellow & Blue Indian Railways MEMU/EMU Shuttle arriving from the opposite direction (Photo 1 right!). */
function YellowMemuTrain({ trackX }: { trackX: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const cycle = (state.clock.elapsedTime % 22) / 22;
    // Glides from +60 -> -65
    const z = 58 - cycle * 124;
    ref.current.position.set(trackX, 0.25, z);
  });

  return (
    <group ref={ref}>
      {[0, 7.6, 15.2].map((cz, idx) => (
        <group key={idx} position={[0, 1.48, cz]}>
          {/* Classic yellow front / upper cab + royal blue band */}
          <mesh castShadow>
            <boxGeometry args={[2.2, 2.15, 7.1]} />
            <meshStandardMaterial color={idx === 0 ? '#FACC15' : '#EAB308'} roughness={0.35} metalness={0.25} />
          </mesh>
          <mesh position={[0, -0.45, 0]}>
            <boxGeometry args={[2.24, 0.62, 7.14]} />
            <meshStandardMaterial color="#1D4ED8" roughness={0.3} />
          </mesh>
          {/* Front cab windshield & bright yellow headlamp (Photo 1 right!) */}
          {idx === 0 && (
            <>
              <mesh position={[0, 0.36, -3.57]}>
                <boxGeometry args={[1.7, 0.62, 0.08]} />
                <meshStandardMaterial color="#0F172A" roughness={0.1} metalness={0.9} />
              </mesh>
              <mesh position={[0, 0.92, -3.58]}>
                <sphereGeometry args={[0.18, 10, 10]} />
                <meshBasicMaterial color="#FEF08A" />
              </mesh>
              <pointLight position={[0, 0.85, -4.5]} color="#FEF08A" intensity={3.8} distance={16} />
            </>
          )}
        </group>
      ))}
    </group>
  );
}

/** Crimson-Red Indian Railways LHB / Rajdhani Express on Platform 2 (Alternative / Connecting Train!). */
function RajdhaniExpress({ trackX, showAlternative }: { trackX: number; showAlternative: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    // Gently pulls in and waits at Platform 2
    const t = (state.clock.elapsedTime % 32) / 32;
    let z = -6;
    if (t < 0.25) z = -54 + (t / 0.25) * 48;
    else if (t < 0.78) z = -6;
    else z = -6 + ((t - 0.78) / 0.22) * 58;
    ref.current.position.set(trackX, 0.25, z);
  });

  const accent = showAlternative ? '#A855F7' : '#DC2626';

  return (
    <group ref={ref}>
      {[-14, -6.4, 1.2, 8.8].map((cz, i) => (
        <group key={i} position={[0, 1.46, cz]}>
          <mesh castShadow>
            <boxGeometry args={[2.22, 2.15, 7.1]} />
            <meshStandardMaterial color="#B91C1C" emissive={showAlternative ? '#581C87' : '#450A0A'} emissiveIntensity={showAlternative ? 0.45 : 0.1} roughness={0.28} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <boxGeometry args={[2.26, 0.52, 7.12]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.25} metalness={0.5} />
          </mesh>
          <mesh position={[0, -0.9, 0]}>
            <boxGeometry args={[2.25, 0.08, 7.12]} />
            <meshBasicMaterial color={accent} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Stylized Indian Railways passengers walking & waiting on Platform 1 & 2 (Photo 2 vibrancy!). */
function PlatformPassengers() {
  const walkers = useRef<THREE.Group>(null);
  const crowd = useMemo(
    () => [
      { x: -5.4, z: 14, color: '#F97316', walking: false },
      { x: -7.1, z: 11, color: '#EC4899', walking: false },
      { x: -5.9, z: 7.5, color: '#38BDF8', walking: true, speed: 0.7 },
      { x: -6.8, z: 3, color: '#FACC15', walking: false },
      { x: -5.2, z: -1, color: '#E2E8F0', walking: true, speed: -0.6 },
      { x: -7.2, z: -7, color: '#A855F7', walking: false },
      { x: -5.6, z: -12, color: '#10B981', walking: true, speed: 0.55 },
      { x: 7.6, z: 10, color: '#F97316', walking: false },
      { x: 8.4, z: 4, color: '#38BDF8', walking: true, speed: -0.5 },
      { x: 7.2, z: -3, color: '#F43F5E', walking: false },
    ],
    []
  );

  useFrame((state) => {
    if (!walkers.current) return;
    const t = state.clock.elapsedTime;
    walkers.current.children.forEach((child, idx) => {
      const p = crowd[idx];
      if (!p || !p.walking) return;
      child.position.z = p.z + Math.sin(t * 0.45 + idx) * 4.2;
    });
  });

  return (
    <group ref={walkers}>
      {crowd.map((p, i) => (
        <group key={i} position={[p.x, 1.1, p.z]}>
          {/* Body */}
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.16, 0.2, 0.85, 8]} />
            <meshStandardMaterial color={p.color} roughness={0.7} />
          </mesh>
          {/* Head */}
          <mesh position={[0, 1.12, 0]}>
            <sphereGeometry args={[0.15, 10, 10]} />
            <meshStandardMaterial color="#D69E72" roughness={0.6} />
          </mesh>
          {/* Occasional suitcase */}
          {i % 3 === 0 && (
            <mesh position={[0.26, 0.22, 0]}>
              <boxGeometry args={[0.22, 0.44, 0.32]} />
              <meshStandardMaterial color="#1E293B" />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

/** Glowing animated transfer arc connecting arriving Vande Bharat (PF 1) to connecting Rajdhani (PF 2). */
function TransferGuidanceArc({
  riskState,
  liftOutage,
  showAlternative,
}: {
  riskState: RouteRiskState;
  liftOutage: boolean;
  showAlternative: boolean;
}) {
  const pulseRef = useRef<THREE.Mesh>(null);
  const color = showAlternative ? '#A855F7' : STATE_COLORS[riskState];

  const curve = useMemo(() => {
    const zShift = liftOutage ? 3.5 : -4;
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.2, 1.7, 2.5),
      new THREE.Vector3(-6.0, 6.6, zShift),
      new THREE.Vector3(1.2, 6.75, zShift),
      new THREE.Vector3(7.4, 6.6, zShift),
      new THREE.Vector3(6.2, 1.7, 1.5),
    ]);
  }, [liftOutage]);

  const points = useMemo(() => curve.getPoints(48), [curve]);

  useFrame((state) => {
    if (!pulseRef.current) return;
    const t = (state.clock.elapsedTime * 0.26) % 1;
    pulseRef.current.position.copy(curve.getPointAt(t));
  });

  return (
    <group>
      <Line points={points} color={color} lineWidth={4} transparent opacity={0.92} />
      <mesh ref={pulseRef}>
        <sphereGeometry args={[0.28, 12, 12]} />
        <meshBasicMaterial color={color} />
        <pointLight color={color} intensity={2.2} distance={5} />
      </mesh>
    </group>
  );
}

/** Live 3D Track Signal changing aspect color with live Fog Mode risk state! */
function TrackSignal({ position, riskState }: { position: [number, number, number]; riskState: RouteRiskState }) {
  const aspectColor =
    riskState === 'critical' ? '#FF3B6B' : riskState === 'warning' ? '#F59E0B' : '#10B981';

  return (
    <group position={position}>
      <mesh position={[0, 2.2, 0]}>
        <cylinderGeometry args={[0.09, 0.11, 4.4, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.7} />
      </mesh>
      <mesh position={[0, 4.2, 0]}>
        <boxGeometry args={[0.42, 1.15, 0.3]} />
        <meshStandardMaterial color="#0F172A" />
      </mesh>
      <mesh position={[0, 4.45, 0.16]}>
        <sphereGeometry args={[0.13, 10, 10]} />
        <meshBasicMaterial color={riskState === 'critical' ? aspectColor : '#1E293B'} />
      </mesh>
      <mesh position={[0, 4.15, 0.16]}>
        <sphereGeometry args={[0.13, 10, 10]} />
        <meshBasicMaterial color={riskState === 'warning' ? aspectColor : '#1E293B'} />
      </mesh>
      <mesh position={[0, 3.85, 0.16]}>
        <sphereGeometry args={[0.13, 10, 10]} />
        <meshBasicMaterial color={riskState === 'normal' ? aspectColor : '#1E293B'} />
      </mesh>
      <pointLight position={[0, 4.2, 0.6]} color={aspectColor} intensity={2.0} distance={7} />
    </group>
  );
}

function StationWorld(props: Omit<Props, 'heightClass'>) {
  const riskColor = props.showAlternative ? STATE_COLORS.alternative : STATE_COLORS[props.riskState];
  const fogHex = props.fogIntensity > 0.55 ? '#94A3B8' : '#1E293B';

  return (
    <>
      <color attach="background" args={[props.fogIntensity > 0.5 ? '#334155' : '#172033']} />
      <fogExp2 attach="fog" args={[fogHex, 0.008 + props.fogIntensity * 0.024]} />

      <ambientLight intensity={0.68} color="#E2E8F0" />
      <hemisphereLight args={['#BAE6FD', '#334155', 0.7]} />
      <directionalLight position={[18, 28, 20]} intensity={1.35} color="#FEF9C3" castShadow />

      <TracksAndRailings />
      <OverheadCatenary />

      <StationPlatform
        side="left"
        stationName={props.stationName}
        stationCode={props.stationCode}
        pfLabel="PF 1 · ARRIVAL"
        trainBoardText={`22436 VB · +${props.delayMin}m`}
        riskColor={riskColor}
      />
      <StationPlatform
        side="right"
        stationName={props.stationName}
        stationCode={props.stationCode}
        pfLabel="PF 2 · CONNECTING"
        trainBoardText={props.showAlternative ? 'ALT RAJDHANI' : `12302 · ${props.pSurvivePct}%`}
        riskColor={props.showAlternative ? STATE_COLORS.alternative : riskColor}
      />

      <FootOverbridge liftOutage={props.liftOutage} riskColor={riskColor} />
      <PlatformPassengers />

      {/* Three REAL Physical Moving Indian Trains! */}
      <VandeBharatTrain trackX={-2.2} delayMin={props.delayMin} riskColor={riskColor} />
      <YellowMemuTrain trackX={1.4} />
      <RajdhaniExpress trackX={4.6} showAlternative={props.showAlternative} />

      <TransferGuidanceArc
        riskState={props.riskState}
        liftOutage={props.liftOutage}
        showAlternative={props.showAlternative}
      />

      <TrackSignal position={[-3.95, 0, -14]} riskState={props.riskState} />
      <TrackSignal position={[6.15, 0, 14]} riskState={props.riskState} />

      {/* Dynamic atmospheric drifting mist particles */}
      <Sparkles
        count={Math.round(40 + props.fogIntensity * 260)}
        scale={[30, 8, 56]}
        position={[0, 3.2, 0]}
        size={props.fogIntensity > 0.5 ? 6.5 : 3.2}
        speed={0.22}
        opacity={0.14 + props.fogIntensity * 0.42}
        color="#E2E8F0"
      />

      <CameraRig preset={props.cameraPreset} />
    </>
  );
}

export function IndianStation3D(props: Props) {
  const heightClass = props.heightClass ?? 'h-[540px] lg:h-[620px]';
  return (
    <div className={`preserve-dark relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0B1120] ${heightClass}`}>
      <WebGLErrorBoundary
        fallback={
          <div className="flex h-full flex-col items-center justify-center p-8 text-center">
            <p className="font-display text-lg font-bold text-white">{props.stationName} ({props.stationCode})</p>
            <p className="mt-1 font-mono text-xs text-cyan-neon">
              PF 1 (Vande Bharat 22436) → FOB → PF 2 (Rajdhani 12302) · Transfer {props.transferMin.toFixed(1)}m · {props.pSurvivePct}% survival
            </p>
          </div>
        }
      >
        <Canvas shadows camera={{ position: [0.6, 3.25, 24.5], fov: 48 }} dpr={[1, 2]}>
          <StationWorld {...props} />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
