import { useId } from "react";

interface DragonEmblemProps {
  className?: string;
}

export function DragonEmblem({ className = "w-9 h-9" }: DragonEmblemProps) {
  const uid = useId().replace(/:/g, "");
  const metalId = `dragonMetal_${uid}`;
  const shadowId = `dragonShadow_${uid}`;
  const glowId = `dragonGlow_${uid}`;

  return (
    <svg
      className={className}
      viewBox="0 0 128 128"
      role="img"
      aria-label="BuRo3 emblem"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient
          id={metalId}
          x1="18"
          y1="12"
          x2="108"
          y2="116"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#F4E9FF" />
          <stop offset="0.42" stopColor="#B99AFF" />
          <stop offset="0.76" stopColor="#72DFFF" />
          <stop offset="1" stopColor="#3979C9" />
        </linearGradient>
        <linearGradient
          id={shadowId}
          x1="30"
          y1="30"
          x2="100"
          y2="100"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#24204C" />
          <stop offset="1" stopColor="#080D24" />
        </linearGradient>
        <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path
        d="M23 103 34 82 19 72 39 68 30 48 49 55 53 25 68 43 88 18 88 49 111 43 98 62 116 74 91 78 91 99 72 88 58 111 51 88Z"
        fill={`url(#${metalId})`}
        opacity="0.22"
      />
      <path
        d="M31 91 42 71 31 59 51 61 49 39 65 53 83 29 82 54 105 52 91 68 108 78 84 82 78 103 63 87 48 103 51 82Z"
        fill={`url(#${metalId})`}
        stroke="#D9CBFF"
        strokeWidth="2.4"
        strokeLinejoin="round"
        filter={`url(#${glowId})`}
      />
      <path
        d="M49 62 59 47 74 54 91 52 82 64 97 73 79 76 73 91 62 79 49 84 56 72Z"
        fill={`url(#${shadowId})`}
        stroke="#9FEAFF"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M58 55 52 32 70 48 81 28 82 53"
        fill="none"
        stroke={`url(#${metalId})`}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M76 60 94 58 84 68 99 75 79 76"
        fill="none"
        stroke="#E9E0FF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M79 63 85 61"
        stroke="#7CF0FF"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        d="M57 75 45 91 65 84 73 99"
        fill="none"
        stroke="#8FE8FF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 105 43 96 54 108 68 95 82 105 102 94"
        fill="none"
        stroke={`url(#${metalId})`}
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.9"
      />
      <circle cx="85" cy="62" r="2.1" fill="#FFFFFF" />
    </svg>
  );
}
