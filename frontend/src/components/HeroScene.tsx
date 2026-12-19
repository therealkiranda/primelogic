import { Suspense, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, MeshDistortMaterial, Sphere, Torus, Stars } from "@react-three/drei";
import { useReducedMotion } from "framer-motion";
import type { Group } from "three";

function CoreObject({ activeIndex = 0 }: { activeIndex?: number }) {
  const group = useRef<Group>(null);
  useFrame((state, delta) => {
    if (!group.current) return;
    group.current.rotation.y += delta * 0.12;
    group.current.rotation.x = state.pointer.y * 0.12 + activeIndex * 0.035;
    group.current.rotation.z = state.pointer.x * 0.12;
  });
  return (
    <group ref={group}>
      <Float speed={1.25} rotationIntensity={0.32} floatIntensity={0.6}>
        <Sphere args={[1.28, 96, 96]} scale={[1, 1, 0.88]}>
          <MeshDistortMaterial color="#2563eb" roughness={0.18} metalness={0.72} distort={0.34} speed={1.6 + activeIndex * 0.08} />
        </Sphere>
        <Torus args={[1.72, 0.018, 16, 180]} rotation={[1.12, 0.18, 0.3]}>
          <meshStandardMaterial color="#93c5fd" metalness={0.85} roughness={0.2} />
        </Torus>
        <Torus args={[2.05, 0.009, 12, 180]} rotation={[0.42, 1.1, -0.35]}>
          <meshStandardMaterial color="#3b82f6" metalness={0.8} roughness={0.25} />
        </Torus>
      </Float>
    </group>
  );
}

export default function HeroScene({ activeIndex = 0, className = "hero-scene" }: { activeIndex?: number; className?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={`${className} scene-fallback`} aria-hidden="true"><div className="fallback-orb" /></div>;
  return (
    <div className={className} aria-hidden="true">
      <Canvas camera={{ position: [0, 0, 5.8], fov: 42 }} dpr={[1, 1.5]} gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}>
        <Suspense fallback={null}>
          <ambientLight intensity={0.85} />
          <pointLight position={[4, 3, 4]} intensity={24} color="#60a5fa" />
          <pointLight position={[-4, -2, 1]} intensity={12} color="#2563eb" />
          <Stars radius={45} depth={35} count={650} factor={2.2} saturation={0} fade speed={0.4} />
          <CoreObject activeIndex={activeIndex} />
        </Suspense>
      </Canvas>
    </div>
  );
}
