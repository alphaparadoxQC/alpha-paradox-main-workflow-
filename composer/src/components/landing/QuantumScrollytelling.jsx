import React, { useEffect, useRef, useState, useCallback } from "react";

const TOTAL_FRAMES = 299;
const FRAME_PREFIX = "/frames/ezgif-frame-";

const MILESTONES = [
  {
    step: "01",
    side: "right",
    range: [0.0, 0.14],
    title: "Full-Stack Quantum Co-Design Platform",
    subtitle:
      "Alpha Notebook and Composer unify high-level algorithmic circuits with physical cryogenic transmon physics, co-designing QPU topology and multi-qubit Hamiltonian matrices before fabrication.",
  },
  {
    step: "02",
    side: "left",
    range: [0.18, 0.37],
    title: "Silicon EDA to Cleanroom GDSII Tapeout",
    subtitle:
      "Our Silicon EDA 2D/3D Engine translates schematic qubits into sub-micron lithography masks, generating DRC/LVS-verified GDSII layouts for Dolan Josephson junctions and coplanar waveguide resonators.",
  },
  {
    step: "03",
    side: "right",
    range: [0.41, 0.61],
    title: "Microwave Pulse Synthesis & AWG Control",
    subtitle:
      "The Microwave Pulse Engine compiles abstract gate operations into sub-nanosecond DRAG envelopes I(t) and Q(t), directly driving Arbitrary Waveform Generators to suppress state leakage into non-computational manifolds.",
  },
  {
    step: "04",
    side: "left",
    range: [0.65, 0.83],
    title: "Cryogenic Interconnect & 3D Packaging",
    subtitle:
      "Our 3D EM Solver computes high-frequency S-parameters and return loss (S11 < -25 dB) across superconducting coaxial feedlines, preserving microwave phase coherence from 300 K racks down to the 10 mK mixing chamber.",
  },
  {
    step: "05",
    side: "right",
    range: [0.87, 1.0],
    title: "Autonomous Real-Time QLDPC Decoder",
    subtitle:
      "The QLDPC Decoder Engine closes the hardware loop, extracting physical syndrome measurements and executing sub-microsecond BP-OSD correction on Bivariate Bicycle codes (d=16) within physical coherence windows.",
  },
];

export const QuantumScrollytelling = () => {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);

  const [loadProgress, setLoadProgress] = useState(0);
  const [isLoaded, setIsLoaded] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const imagesRef = useRef(new Map());
  const currentFrameRef = useRef(1);
  const targetFrameRef = useRef(1);
  const currentShiftRatioRef = useRef(-1);
  const targetShiftRatioRef = useRef(-1);
  const animationFrameIdRef = useRef(null);

  // Calculate target hardware horizontal glide ratio (-1 = left, +1 = right)
  const getHardwareTargetShift = useCallback((p) => {
    const buffer = 0.035;
    if (p <= 0.16 - buffer) return -1;
    if (p < 0.16 + buffer) {
      const t = (p - (0.16 - buffer)) / (2 * buffer);
      return -1 + 2 * t;
    }
    if (p <= 0.39 - buffer) return 1;
    if (p < 0.39 + buffer) {
      const t = (p - (0.39 - buffer)) / (2 * buffer);
      return 1 - 2 * t;
    }
    if (p <= 0.63 - buffer) return -1;
    if (p < 0.63 + buffer) {
      const t = (p - (0.63 - buffer)) / (2 * buffer);
      return -1 + 2 * t;
    }
    if (p <= 0.85 - buffer) return 1;
    if (p < 0.85 + buffer) {
      const t = (p - (0.85 - buffer)) / (2 * buffer);
      return 1 - 2 * t;
    }
    return -1;
  }, []);

  const getFramePath = useCallback((frameIndex) => {
    const padded = String(frameIndex).padStart(3, "0");
    return `${FRAME_PREFIX}${padded}.jpg`;
  }, []);

  // Preload initial frames and stream remaining
  useEffect(() => {
    let isMounted = true;
    let loadedCount = 0;

    const firstImg = new Image();
    firstImg.src = getFramePath(1);
    firstImg.onload = () => {
      if (!isMounted) return;
      imagesRef.current.set(1, firstImg);
      loadedCount++;
      setLoadProgress(Math.round((loadedCount / TOTAL_FRAMES) * 100));
      setIsLoaded(true);
      renderFrame(1, currentShiftRatioRef.current);
    };
    firstImg.onerror = () => {
      if (!isMounted) return;
      setIsLoaded(true);
    };

    const preloadFrames = async () => {
      const priorityFrames = [
        1, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225,
        240, 255, 270, 285, 299,
      ];

      for (const idx of priorityFrames) {
        if (!imagesRef.current.has(idx)) {
          const img = new Image();
          img.src = getFramePath(idx);
          img.onload = () => {
            if (!isMounted) return;
            imagesRef.current.set(idx, img);
            loadedCount++;
            setLoadProgress(Math.round((loadedCount / TOTAL_FRAMES) * 100));
          };
          img.onerror = () => {
            if (!isMounted) return;
            loadedCount++;
            setLoadProgress(Math.round((loadedCount / TOTAL_FRAMES) * 100));
          };
        }
      }

      for (let i = 1; i <= TOTAL_FRAMES; i++) {
        if (!imagesRef.current.has(i)) {
          const img = new Image();
          img.src = getFramePath(i);
          img.onload = () => {
            if (!isMounted) return;
            imagesRef.current.set(i, img);
            loadedCount++;
            setLoadProgress(Math.round((loadedCount / TOTAL_FRAMES) * 100));
          };
          img.onerror = () => {
            if (!isMounted) return;
            loadedCount++;
            setLoadProgress(Math.round((loadedCount / TOTAL_FRAMES) * 100));
          };
          if (i % 25 === 0) {
            await new Promise((resolve) => setTimeout(resolve, 20));
          }
        }
      }
    };

    preloadFrames();

    return () => {
      isMounted = false;
    };
  }, [getFramePath]);

  const renderFrame = useCallback((frameIndex, shiftRatioOverride) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const shiftRatio =
      shiftRatioOverride !== undefined
        ? shiftRatioOverride
        : currentShiftRatioRef.current;

    let img = imagesRef.current.get(frameIndex);
    if (!img) {
      let closestFrame = 1;
      let minDiff = Infinity;
      imagesRef.current.forEach((_, key) => {
        const diff = Math.abs(key - frameIndex);
        if (diff < minDiff) {
          minDiff = diff;
          closestFrame = key;
        }
      });
      img = imagesRef.current.get(closestFrame);
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const displayWidth = canvas.clientWidth;
    const displayHeight = canvas.clientHeight;

    if (
      canvas.width !== displayWidth * dpr ||
      canvas.height !== displayHeight * dpr
    ) {
      canvas.width = displayWidth * dpr;
      canvas.height = displayHeight * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, displayWidth, displayHeight);

    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const imgRatio = img.naturalWidth / img.naturalHeight;
      const canvasRatio = displayWidth / displayHeight;

      let drawW;
      let drawH;

      if (canvasRatio > imgRatio) {
        drawH = displayHeight * 0.80;
        drawW = drawH * imgRatio;
      } else {
        drawW = displayWidth * 0.88;
        drawH = drawW / imgRatio;
      }

      const isDesktop = displayWidth >= 1024;
      const isTablet = displayWidth >= 768 && displayWidth < 1024;
      const maxShift = isDesktop
        ? displayWidth * 0.16
        : isTablet
        ? displayWidth * 0.09
        : 0;
      const shiftX = shiftRatio * maxShift;

      const drawX = (displayWidth - drawW) / 2 + shiftX;
      const drawY = (displayHeight - drawH) / 2;

      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    }

    ctx.restore();
  }, []);

  // Smooth lerp render loop for both frame rotation and horizontal hardware glide
  useEffect(() => {
    const loop = () => {
      const frameDiff = targetFrameRef.current - currentFrameRef.current;
      const shiftDiff = targetShiftRatioRef.current - currentShiftRatioRef.current;

      let shouldRender = false;

      if (Math.abs(frameDiff) > 0.05) {
        currentFrameRef.current += frameDiff * 0.22;
        shouldRender = true;
      }
      if (Math.abs(shiftDiff) > 0.005) {
        currentShiftRatioRef.current += shiftDiff * 0.15;
        shouldRender = true;
      }

      if (shouldRender) {
        const targetRender = Math.max(
          1,
          Math.min(TOTAL_FRAMES, Math.round(currentFrameRef.current))
        );
        renderFrame(targetRender, currentShiftRatioRef.current);
      }
      animationFrameIdRef.current = requestAnimationFrame(loop);
    };

    animationFrameIdRef.current = requestAnimationFrame(loop);

    return () => {
      if (animationFrameIdRef.current) {
        cancelAnimationFrame(animationFrameIdRef.current);
      }
    };
  }, [renderFrame]);

  // Scroll listener tracking progress through the container
  useEffect(() => {
    const handleScroll = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const containerHeight = containerRef.current.offsetHeight;
      const viewportHeight = window.innerHeight;

      const scrolledPastTop = -rect.top;
      const totalScrollable = containerHeight - viewportHeight;

      if (totalScrollable <= 0) return;

      const progress = Math.max(0, Math.min(1, scrolledPastTop / totalScrollable));
      setScrollProgress(progress);

      targetShiftRatioRef.current = getHardwareTargetShift(progress);

      const targetFrame = Math.max(
        1,
        Math.min(TOTAL_FRAMES, Math.round(progress * (TOTAL_FRAMES - 1)) + 1)
      );
      targetFrameRef.current = targetFrame;
    };

    const handleResize = () => {
      renderFrame(Math.round(currentFrameRef.current), currentShiftRatioRef.current);
      handleScroll();
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleResize);

    handleScroll();

    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleResize);
    };
  }, [renderFrame, getHardwareTargetShift]);

  // Non-overlapping stage crossfade calculation
  const calculateStageOpacity = useCallback(
    (start, end, isFirst, isLast) => {
      const buffer = 0.02;

      if (!isFirst && scrollProgress < start - buffer) return 0;
      if (!isLast && scrollProgress > end + buffer) return 0;

      if (isFirst && scrollProgress <= start + buffer) return 1;
      if (isLast && scrollProgress >= end - buffer) return 1;

      if (!isFirst && scrollProgress < start + buffer) {
        return Math.max(
          0,
          Math.min(1, (scrollProgress - (start - buffer)) / (2 * buffer))
        );
      }
      if (!isLast && scrollProgress > end - buffer) {
        return Math.max(
          0,
          Math.min(1, (end + buffer - scrollProgress) / (2 * buffer))
        );
      }

      return 1;
    },
    [scrollProgress]
  );

  return (
    <div
      ref={containerRef}
      id="quantum-hardware"
      className="relative w-full text-white"
      style={{
        height: "450vh",
        background:
          "radial-gradient(ellipse 80% 70% at 18% 48%, rgba(8, 52, 62, 0.55) 0%, transparent 62%), radial-gradient(ellipse 75% 80% at 88% 42%, rgba(59, 10, 107, 0.48) 0%, transparent 58%), radial-gradient(ellipse 50% 50% at 50% 58%, rgba(123, 31, 162, 0.16) 0%, transparent 55%), #050505",
      }}
    >
      {/* Sticky Fullscreen Canvas Viewport */}
      <div
        className="sticky top-0 h-screen w-full overflow-hidden flex items-center justify-center"
        style={{
          position: "sticky",
          top: 0,
          height: "100vh",
          width: "100%",
          zIndex: 1,
          background:
            "radial-gradient(ellipse 80% 70% at 18% 48%, rgba(8, 52, 62, 0.55) 0%, transparent 62%), radial-gradient(ellipse 75% 80% at 88% 42%, rgba(59, 10, 107, 0.48) 0%, transparent 58%), radial-gradient(ellipse 50% 50% at 50% 58%, rgba(123, 31, 162, 0.16) 0%, transparent 55%), #050505",
        }}
      >
        {/* Ambient background matching the deep luxury teal/amethyst */}
        <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
          <div className="absolute top-[48%] left-[16%] -translate-x-1/2 -translate-y-1/2 w-[70vw] h-[70vw] max-w-[900px] max-h-[900px] bg-[#0A3A44]/45 rounded-full blur-[140px]" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[85vw] h-[85vw] max-w-[1100px] max-h-[1100px] bg-[#3B0A6B]/28 rounded-full blur-[160px] animate-pulse-glow" />
          <div className="absolute top-[38%] left-[82%] -translate-x-1/2 -translate-y-1/2 w-[55vw] h-[55vw] max-w-[720px] max-h-[720px] bg-[#3B0A6B]/40 rounded-full blur-[150px]" />
          <div className="absolute top-[32%] left-[22%] -translate-x-1/2 -translate-y-1/2 w-[48vw] h-[48vw] max-w-[620px] max-h-[620px] bg-[#00E5FF]/14 rounded-full blur-[140px]" />
          <div className="absolute top-[68%] left-[45%] -translate-x-1/2 -translate-y-1/2 w-[40vw] h-[40vw] max-w-[500px] max-h-[500px] bg-[#7B1FA2]/20 rounded-full blur-[120px]" />
        </div>

        {/* Hardware frames: lighten drops the JPEG black into the site atmosphere */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full block z-[1]"
          style={{ mixBlendMode: "lighten" }}
        />

        {/* Loading Overlay */}
        {!isLoaded && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 flex items-center space-x-3 px-4 py-2 rounded-full bg-[#050505]/80 backdrop-blur-md border border-[#3B0A6B]/40 text-xs text-white/80 shadow-[0_0_20px_rgba(59,10,107,0.4)]">
            <div className="w-2.5 h-2.5 rounded-full border-2 border-[#00E5FF] border-t-transparent animate-spin" />
            <span className="font-mono tracking-wider">Initializing Quantum Stream {loadProgress}%</span>
          </div>
        )}

        {/* Scroll Progress Bar at the Top */}
        <div className="fixed top-14 left-0 right-0 h-[2px] bg-white/[0.04] z-40 pointer-events-none">
          <div
            className="h-full bg-gradient-to-r from-royal-amethyst via-[#7B1FA2] to-electric-cyan transition-all duration-75 shadow-[0_0_8px_#00E5FF]"
            style={{ width: `${scrollProgress * 100}%` }}
          />
        </div>

        {/* Floating Alternating Typography Overlays matching Alpha ParadoxQC Portal */}
        {MILESTONES.map((milestone, idx) => {
          const isFirst = idx === 0;
          const isLast = idx === MILESTONES.length - 1;
          const opacity = calculateStageOpacity(
            milestone.range[0],
            milestone.range[1],
            isFirst,
            isLast
          );
          if (opacity <= 0.001) return null;

          const isRight = milestone.side === "right";
          const translateY =
            (1 - opacity) * (scrollProgress < milestone.range[0] ? 16 : -16);

          return (
            <div
              key={milestone.step}
              className="pointer-events-none"
              style={{
                position: "absolute",
                zIndex: 20,
                top: "50%",
                right: isRight ? "clamp(1.25rem, 6vw, 6rem)" : "auto",
                left: !isRight ? "clamp(1.25rem, 6vw, 6rem)" : "auto",
                maxWidth: "min(480px, 88vw)",
                textAlign: isRight ? "right" : "left",
                display: "flex",
                flexDirection: "column",
                alignItems: isRight ? "flex-end" : "flex-start",
                opacity,
                transform: `perspective(1000px) rotateY(${
                  isRight ? -4 : 4
                }deg) translateY(calc(-50% + ${translateY}px))`,
                transformOrigin: isRight ? "right center" : "left center",
                transition: "opacity 0.15s ease",
              }}
            >
              <h2
                style={{
                  fontFamily:
                    "'Dancing Script', 'Caveat', 'Snell Roundhand', 'Brush Script MT', 'Apple Chancery', cursive",
                  fontSize: "clamp(2.25rem, 4.3vw, 3.85rem)",
                  fontWeight: 700,
                  lineHeight: 1.2,
                  margin: 0,
                  background:
                    "linear-gradient(95deg, #4F75FF 0%, #9B51E0 50%, #EC4899 100%)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                {milestone.title}
              </h2>
              <p
                style={{
                  marginTop: "1.1rem",
                  fontSize: "clamp(0.9rem, 1.15vw, 1.1rem)",
                  color: "#d4d4d8",
                  fontWeight: 400,
                  lineHeight: 1.65,
                  maxWidth: "28rem",
                  marginLeft: isRight ? "auto" : 0,
                  marginRight: !isRight ? "auto" : 0,
                }}
              >
                {milestone.subtitle}
              </p>
            </div>
          );
        })}

        {/* Bottom subtle scroll helper cue (visible on initial stage) */}
        {scrollProgress < 0.08 && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none opacity-60">
            <span className="text-[10px] uppercase font-mono tracking-[0.3em] text-white/60 mb-2">Scroll To Explore</span>
            <div className="w-4 h-7 rounded-full border border-white/20 flex justify-center p-1">
              <div className="w-1 h-2 bg-[#00E5FF] rounded-full animate-bounce" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
export default QuantumScrollytelling;
