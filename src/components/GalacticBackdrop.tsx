import { useEffect, useRef } from "react";

interface Star {
  x: number;
  y: number;
  r: number;
  alpha: number;
  speed: number;
  hue: string;
}

export function GalacticBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const FRAME_INTERVAL_MS = 42; // ~24fps calm star drift to keep device cool
    let animId = 0;
    let lastFrameTime = 0;
    let width = 0;
    let height = 0;
    let stars: Star[] = [];

    const initStars = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(96, Math.floor((width * height) / 14500));
      const palette = [
        "244, 243, 255",
        "185, 225, 255",
        "198, 178, 255",
        "121, 228, 255",
      ];
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 1.35 + 0.35,
        alpha: Math.random() * 0.65 + 0.2,
        speed: Math.random() * 0.28 + 0.06,
        hue: palette[Math.floor(Math.random() * palette.length)],
      }));
    };

    const renderFrame = (t: number) => {
      ctx.clearRect(0, 0, width, height);

      for (const s of stars) {
        if (!reducedMotion) {
          s.y -= s.speed;
          if (s.y < -4) {
            s.y = height + 4;
            s.x = Math.random() * width;
          }
        }
        const twinkle = reducedMotion
          ? 1
          : 0.78 + 0.22 * Math.sin(t * 0.0014 + s.x * 0.05);
        ctx.fillStyle = `rgba(${s.hue}, ${(s.alpha * twinkle).toFixed(3)})`;
        if (s.r < 0.85) {
          const size = s.r * 2;
          ctx.fillRect(s.x - s.r, s.y - s.r, size, size);
        } else {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const draw = (t: number) => {
      if (document.hidden) {
        animId = 0;
        return;
      }
      if (lastFrameTime === 0 || t - lastFrameTime >= FRAME_INTERVAL_MS) {
        lastFrameTime = t;
        renderFrame(t);
      }
      if (!reducedMotion) {
        animId = window.requestAnimationFrame(draw);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (animId) {
          window.cancelAnimationFrame(animId);
          animId = 0;
        }
      } else if (!reducedMotion && !animId) {
        lastFrameTime = 0;
        animId = window.requestAnimationFrame(draw);
      }
    };

    initStars();
    if (reducedMotion) {
      renderFrame(0);
    } else if (!document.hidden) {
      animId = window.requestAnimationFrame(draw);
    }

    window.addEventListener("resize", initStars);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("resize", initStars);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Deep Space Observatory Radial Nebula */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 68% 48% at 52% 0%, rgba(56, 189, 248, 0.10), transparent 62%), radial-gradient(ellipse 55% 45% at 82% 85%, rgba(124, 58, 237, 0.11), transparent 60%), radial-gradient(ellipse 50% 45% at 15% 88%, rgba(14, 165, 233, 0.08), transparent 58%), #03050d",
        }}
      />

      {/* Subtle Celestial Coordinate Horizon */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.07]"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <circle
          cx="720"
          cy="450"
          r="340"
          fill="none"
          stroke="#79e4ff"
          strokeWidth="0.8"
          strokeDasharray="3 8"
        />
        <circle
          cx="720"
          cy="450"
          r="520"
          fill="none"
          stroke="#a98bff"
          strokeWidth="0.7"
        />
      </svg>

      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

export function GalacticAstrolabe({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28">
      <svg
        className="galactic-ring-slow absolute inset-0 h-full w-full text-[#79e4ff]/30"
        viewBox="0 0 140 140"
        aria-hidden="true"
      >
        <circle
          cx="70"
          cy="70"
          r="64"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="2 6"
        />
        <circle
          cx="70"
          cy="70"
          r="54"
          fill="none"
          stroke="rgba(169, 139, 255, 0.3)"
          strokeWidth="1"
        />
        <circle cx="70" cy="6" r="2" fill="#79e4ff" />
        <circle cx="124" cy="70" r="1.8" fill="#a98bff" />
      </svg>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
