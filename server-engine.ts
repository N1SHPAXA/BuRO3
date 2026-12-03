import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
} from "@google/genai";

let cachedAiKey: string | undefined;
let cachedAiClient: GoogleGenAI | null = null;
let cachedTtsKey: string | undefined;
let cachedTtsClient: GoogleGenAI | null = null;

export function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets."
    );
  }
  if (!cachedAiClient || cachedAiKey !== apiKey) {
    cachedAiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedAiClient;
}

// speechMetadata and speechConfig require v1beta (SDK 3.0+ defaults to v1).
export function getTtsGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets."
    );
  }
  if (!cachedTtsClient || cachedTtsKey !== apiKey) {
    cachedTtsKey = apiKey;
    cachedTtsClient = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedTtsClient;
}

export function extractFriendlyGeminiError(err: unknown): {
  status: number;
  message: string;
  isRetryable: boolean;
  isQuota: boolean;
  isDailyQuota: boolean;
  retryDelayMs: number;
} {
  const raw = err instanceof Error ? err.message : String(err);
  let status =
    (err as { status?: number; code?: number })?.status ||
    (err as { status?: number; code?: number })?.code ||
    500;

  let parsedMsg = raw;
  for (let i = 0; i < 3; i++) {
    try {
      const obj = JSON.parse(parsedMsg) as {
        error?: { code?: number; message?: string; status?: string };
        message?: string;
        code?: number;
      };
      if (obj?.error) {
        if (typeof obj.error.code === "number") status = obj.error.code;
        if (typeof obj.error.message === "string") {
          parsedMsg = obj.error.message;
          continue;
        }
      }
      if (typeof obj?.message === "string") {
        if (typeof obj.code === "number") status = obj.code;
        parsedMsg = obj.message;
        continue;
      }
      break;
    } catch {
      break;
    }
  }

  const isTimeout =
    (err instanceof Error &&
      (err.name === "AbortError" || err.name === "TimeoutError")) ||
    /timed?\s*out|aborted/i.test(parsedMsg);
  const isQuota =
    status === 429 ||
    /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(parsedMsg);
  const isDailyQuota =
    isQuota &&
    /per\s*day|PerDay|GenerateRequestsPerDay|retryDelay.{0,12}[0-9]{4,}s/i.test(
      raw
    );
  const isOverloaded =
    status === 503 ||
    /UNAVAILABLE|high demand|overloaded/i.test(parsedMsg);

  let retryDelayMs = 0;
  const retryDelayMatch = raw.match(/retryDelay["']?\s*[:=]\s*["']?(\d+)s/i);
  if (retryDelayMatch) {
    const secs = Number(retryDelayMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      retryDelayMs = Math.min(120_000, secs * 1000);
    }
  }

  let friendly = parsedMsg;
  if (isTimeout) {
    friendly =
      "The AI model took too long to respond. Please try again in a moment.";
  } else if (isOverloaded) {
    friendly =
      "The AI model is experiencing temporary high demand (503). Please try again in a moment.";
  } else if (isDailyQuota) {
    friendly =
      "Free Tier daily Gemini API quota reached (429). Upgrade to a billing-enabled API key in Settings > Secrets to increase your quota, or try again later.";
  } else if (isQuota) {
    friendly =
      "Gemini API rate or quota limit reached (429). Check your key in Settings > Secrets or wait a moment.";
  } else if (
    status === 400 ||
    status === 403 ||
    /API_KEY_INVALID|PERMISSION_DENIED/i.test(parsedMsg)
  ) {
    friendly =
      "Gemini API authentication error. Please verify your API key in Settings > Secrets.";
  }

  return {
    status: isTimeout ? 504 : isQuota ? 429 : isOverloaded ? 503 : status,
    message: friendly,
    isRetryable: isOverloaded || isQuota || isTimeout,
    isQuota,
    isDailyQuota,
    retryDelayMs,
  };
}

const saveMemoryDeclaration: FunctionDeclaration = {
  name: "save_memory",
  description:
    "Persistently saves an important fact, user preference, coding convention, project detail, or concept that the user asked BuRo3 to remember or taught BuRo3 so it is recalled across future conversations.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      category: {
        type: Type.STRING,
        description:
          "One of: 'fact', 'programming', 'preference', 'concept', 'rule'.",
      },
      topic: {
        type: Type.STRING,
        description: "Short 2-5 word title for the learned memory.",
      },
      content: {
        type: Type.STRING,
        description:
          "Clear, concise, self-contained statement of what to remember.",
      },
    },
    required: ["category", "topic", "content"],
  },
};

const calculateExactDeclaration: FunctionDeclaration = {
  name: "calculate_exact",
  description:
    "Evaluates mathematical, number-theoretic, linear-algebra, statistical, combinatorial, financial, vector, logarithmic, trigonometric, or numeric expressions with exact server computation. Supports factorial, nPr, nCr, gcd, lcm, isPrime, primeFactors, fib, modPow, modInv, totient, binomialPmf, normalPdf, normalCdf, sum, mean, median, variance, stdDev, percentile, zScore, compoundInterest, solveLinear2, dot, norm, cosineSimilarity, degToRad, radToDeg, clamp, logBase, det2, det3, solveQuadratic, and all Math.* functions.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      expression: {
        type: Type.STRING,
        description:
          "JavaScript math expression using numbers, +, -, *, /, **, %, parentheses, Math.*, and built-in math helpers (e.g. 'solveQuadratic(1, -5, 6)', 'solveLinear2(2, 3, 8, 1, -1, -1)', 'compoundInterest(1000, 0.07, 12, 10)', 'modPow(7, 128, 1000000007)').",
      },
    },
    required: ["expression"],
  },
};

const analyzeColorHarmonyDeclaration: FunctionDeclaration = {
  name: "analyze_color_harmony",
  description:
    "Computes mathematically verified WCAG contrast ratios, relative luminance, and curated color palettes (complementary, triadic, analogous, split-complementary, and surface tints) from hex color inputs. Use when crafting high-contrast UI studios, SVG illustrations, shaders, or web apps.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      hex: {
        type: Type.STRING,
        description: "Primary brand or accent hex color (e.g. '#79e4ff').",
      },
      backgroundHex: {
        type: Type.STRING,
        description:
          "Optional background hex color to test WCAG AA/AAA contrast against (defaults to '#070a18').",
      },
    },
    required: ["hex"],
  },
};

const testRegexDeclaration: FunctionDeclaration = {
  name: "test_regex",
  description:
    "Safely executes a regular expression against sample test strings on the server to verify pattern correctness, capture groups, and edge cases before delivering regex-based code.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      pattern: {
        type: Type.STRING,
        description:
          "The regular expression pattern string (without surrounding slashes).",
      },
      flags: {
        type: Type.STRING,
        description: "Optional regex flags such as 'g', 'gi', 'm', 'u'.",
      },
      testStrings: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          "Array of up to 15 sample strings to test against the pattern.",
      },
    },
    required: ["pattern", "testStrings"],
  },
};

const redirectToBuxModelDeclaration: FunctionDeclaration = {
  name: "redirect_to_bux_model",
  description:
    "Redirects the user's request to the right specialist BuRo3 model when the request belongs to another model's domain: 'arpit' (mathematics, formal logic, patterns), 'sulav' (images, video, motion, SVG/visual art, analyzing attached images), 'khali' (programming, tech, debugging, web apps, websites, games), 'bonish' (chill dude conversation, laid-back hangout, casual advice, everyday vibes), or 'uday' (general knowledge, science, history, writing, business, everything else). Call this immediately WITHOUT generating refusal text when a handoff is needed.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      targetModel: {
        type: Type.STRING,
        description:
          "Must be one of: 'arpit', 'sulav', 'khali', 'bonish', 'uday'.",
      },
      reason: {
        type: Type.STRING,
        description:
          "Short 4-10 word explanation of why this specialist handles it.",
      },
    },
    required: ["targetModel", "reason"],
  },
};

const MATH_HELPERS_PRELUDE = `
const factorial = (n) => {
  n = Math.trunc(n);
  if (n < 0 || n > 170) throw new Error("factorial domain is 0..170");
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
};
const nPr = (n, r) => {
  n = Math.trunc(n); r = Math.trunc(r);
  if (r < 0 || n < 0 || r > n) return 0;
  let res = 1;
  for (let i = 0; i < r; i++) res *= (n - i);
  return res;
};
const nCr = (n, r) => {
  n = Math.trunc(n); r = Math.trunc(r);
  if (r < 0 || n < 0 || r > n) return 0;
  r = Math.min(r, n - r);
  let num = 1, den = 1;
  for (let i = 1; i <= r; i++) { num *= (n - r + i); den *= i; }
  return num / den;
};
const gcd = (a, b) => {
  a = Math.abs(Math.trunc(a)); b = Math.abs(Math.trunc(b));
  while (b !== 0) { const t = b; b = a % b; a = t; }
  return a;
};
const lcm = (a, b) => (a === 0 || b === 0) ? 0 : Math.abs(Math.trunc(a) * Math.trunc(b)) / gcd(a, b);
const isPrime = (n) => {
  n = Math.trunc(n);
  if (n < 2) return 0;
  if (n % 2 === 0) return n === 2 ? 1 : 0;
  for (let i = 3; i * i <= n; i += 2) { if (n % i === 0) return 0; }
  return 1;
};
const primeFactors = (n) => {
  n = Math.abs(Math.trunc(n));
  if (n < 2) return [];
  const factors = [];
  while (n % 2 === 0) { factors.push(2); n = Math.trunc(n / 2); }
  for (let i = 3; i * i <= n; i += 2) {
    while (n % i === 0) { factors.push(i); n = Math.trunc(n / i); }
  }
  if (n > 1) factors.push(n);
  return factors;
};
const fib = (n) => {
  n = Math.trunc(n);
  if (n < 0 || n > 78) throw new Error("fib domain is 0..78 for exact IEEE-754 integers");
  let a = 0, b = 1;
  for (let i = 0; i < n; i++) { const t = a + b; a = b; b = t; }
  return a;
};
const modPow = (base, exp, mod) => {
  let b = BigInt(Math.trunc(base));
  let e = BigInt(Math.trunc(exp));
  const m = BigInt(Math.trunc(mod));
  if (m <= 0n || e < 0n) throw new Error("modPow requires mod > 0 and exp >= 0");
  b = ((b % m) + m) % m;
  let r = 1n;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return r <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(r) : r.toString();
};
const modInv = (a, m) => {
  a = Math.trunc(a); m = Math.trunc(m);
  if (m <= 1) throw new Error("modInv requires modulus > 1");
  let oldR = ((a % m) + m) % m, r = m;
  let oldS = 1, s = 0;
  while (r !== 0) {
    const q = Math.trunc(oldR / r);
    const tmpR = r; r = oldR - q * r; oldR = tmpR;
    const tmpS = s; s = oldS - q * s; oldS = tmpS;
  }
  if (oldR !== 1) throw new Error("Modular inverse does not exist (gcd != 1)");
  return ((oldS % m) + m) % m;
};
const totient = (n) => {
  n = Math.trunc(n);
  if (n <= 0) throw new Error("totient domain is n >= 1");
  let result = n, temp = n;
  for (let p = 2; p * p <= temp; p++) {
    if (temp % p === 0) {
      while (temp % p === 0) temp = Math.trunc(temp / p);
      result -= Math.trunc(result / p);
    }
  }
  if (temp > 1) result -= Math.trunc(result / temp);
  return result;
};
const sum = (...xs) => xs.reduce((a, b) => a + b, 0);
const mean = (...xs) => xs.length ? sum(...xs) / xs.length : 0;
const median = (...xs) => {
  if (!xs.length) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const variance = (...xs) => {
  if (!xs.length) return 0;
  const m = mean(...xs);
  return xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length;
};
const stdDev = (...xs) => Math.sqrt(variance(...xs));
const binomialPmf = (n, k, p) => nCr(n, k) * Math.pow(p, k) * Math.pow(1 - p, n - k);
const normalPdf = (x, mu = 0, sigma = 1) => {
  if (sigma <= 0) throw new Error("sigma must be > 0");
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
};
const erfApprox = (x) => {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return sign * y;
};
const normalCdf = (x, mu = 0, sigma = 1) => {
  if (sigma <= 0) throw new Error("sigma must be > 0");
  return 0.5 * (1 + erfApprox((x - mu) / (sigma * Math.SQRT2)));
};
const det2 = (a, b, c, d) => a * d - b * c;
const det3 = (a1, b1, c1, a2, b2, c2, a3, b3, c3) =>
  a1 * (b2 * c3 - b3 * c2) - b1 * (a2 * c3 - a3 * c2) + c1 * (a2 * b3 - a3 * b2);
const solveQuadratic = (a, b, c) => {
  if (a === 0) return b === 0 ? { type: "degenerate", roots: [] } : { type: "linear", roots: [-c / b] };
  const disc = b * b - 4 * a * c;
  if (disc > 0) {
    const sq = Math.sqrt(disc);
    return { type: "two_real", discriminant: disc, roots: [(-b - sq) / (2 * a), (-b + sq) / (2 * a)] };
  }
  if (disc === 0) return { type: "double_real", discriminant: 0, roots: [-b / (2 * a)] };
  const real = -b / (2 * a), imag = Math.sqrt(-disc) / Math.abs(2 * a);
  return { type: "complex_conjugate", discriminant: disc, real, imag };
};
const degToRad = (d) => (d * Math.PI) / 180;
const radToDeg = (r) => (r * 180) / Math.PI;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const logBase = (x, base) => Math.log(x) / Math.log(base);
const compoundInterest = (principal, annualRate, nPerYear, years) =>
  principal * Math.pow(1 + annualRate / nPerYear, nPerYear * years);
const solveLinear2 = (a1, b1, c1, a2, b2, c2) => {
  const det = a1 * b2 - a2 * b1;
  if (Math.abs(det) < 1e-12) return { solvable: false, determinant: det };
  return {
    solvable: true,
    x: (c1 * b2 - c2 * b1) / det,
    y: (a1 * c2 - a2 * c1) / det,
    determinant: det,
  };
};
const percentile = (arr, p) => {
  if (!Array.isArray(arr) || arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const idx = (clamp(p, 0, 100) / 100) * (s.length - 1);
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return lo === hi ? s[lo] : s[lo] + (s[hi] - s[lo]) * (idx - lo);
};
const zScore = (x, mu = 0, sigma = 1) => {
  if (sigma <= 0) throw new Error("sigma must be > 0");
  return (x - mu) / sigma;
};
const dot = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) throw new Error("Vector length mismatch");
  return a.reduce((acc, v, i) => acc + v * b[i], 0);
};
const norm = (a) => Math.sqrt(dot(a, a));
const cosineSimilarity = (a, b) => {
  const denom = norm(a) * norm(b);
  if (denom === 0) throw new Error("Zero-norm vector");
  return dot(a, b) / denom;
};
`;

function evaluateSafeMathExpression(expr: string): {
  ok: boolean;
  result?: number | string | unknown[] | Record<string, unknown>;
  error?: string;
} {
  const trimmed = String(expr || "").trim();
  if (!trimmed || trimmed.length > 900) {
    return { ok: false, error: "Expression is empty or too long." };
  }

  let stripped = trimmed.replace(
    /\bMath\.(abs|acos|acosh|asin|asinh|atan|atan2|atanh|cbrt|ceil|clz32|cos|cosh|exp|expm1|floor|fround|hypot|imul|log|log1p|log2|log10|max|min|pow|round|sign|sin|sinh|sqrt|tan|tanh|trunc|E|LN2|LN10|LOG2E|LOG10E|PI|SQRT1_2|SQRT2)\b/g,
    ""
  );
  stripped = stripped.replace(
    /\b(factorial|nPr|nCr|gcd|lcm|isPrime|primeFactors|fib|modPow|modInv|totient|binomialPmf|normalPdf|normalCdf|sum|mean|median|variance|stdDev|percentile|zScore|compoundInterest|solveLinear2|dot|norm|cosineSimilarity|degToRad|radToDeg|clamp|logBase|det2|det3|solveQuadratic)\b/g,
    ""
  );
  stripped = stripped.replace(/(?<=\d)[eE][+-]?\d+/g, "");

  if (!/^[0-9+\-*/%().,\s[\]]+$/.test(stripped)) {
    return {
      ok: false,
      error: "Expression contains unsupported symbols or identifiers.",
    };
  }

  try {
    const fn = new Function(
      `"use strict"; ${MATH_HELPERS_PRELUDE} return (${trimmed});`
    );
    const value = fn();
    if (typeof value === "number") {
      if (!Number.isFinite(value)) {
        return { ok: false, error: "Result is not a finite number." };
      }
      return { ok: true, result: value };
    }
    if (typeof value === "string") {
      return { ok: true, result: value };
    }
    if (Array.isArray(value) || (typeof value === "object" && value !== null)) {
      return {
        ok: true,
        result: value as unknown[] | Record<string, unknown>,
      };
    }
    return { ok: false, error: "Unsupported evaluation output type." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid math expression.",
    };
  }
}

function parseHexRgb(
  hexRaw: string
): { r: number; g: number; b: number; hex: string } | null {
  const clean = String(hexRaw || "").trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
    hex: `#${full.toLowerCase()}`,
  };
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [(h * 60) % 360, s * 100, l * 100];
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let rp = 0,
    gp = 0,
    bp = 0;
  if (hn < 60) [rp, gp, bp] = [c, x, 0];
  else if (hn < 120) [rp, gp, bp] = [x, c, 0];
  else if (hn < 180) [rp, gp, bp] = [0, c, x];
  else if (hn < 240) [rp, gp, bp] = [0, x, c];
  else if (hn < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(rp)}${toHex(gp)}${toHex(bp)}`;
}

function relativeLuminance(r: number, g: number, b: number): number {
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function analyzeColorHarmony(hex: string, backgroundHex = "#070a18") {
  const fg = parseHexRgb(hex);
  const bg = parseHexRgb(backgroundHex) || {
    r: 7,
    g: 10,
    b: 24,
    hex: "#070a18",
  };
  if (!fg) {
    return { ok: false, error: `Invalid hex color: ${hex}` };
  }
  const lumFg = relativeLuminance(fg.r, fg.g, fg.b);
  const lumBg = relativeLuminance(bg.r, bg.g, bg.b);
  const ratio =
    (Math.max(lumFg, lumBg) + 0.05) / (Math.min(lumFg, lumBg) + 0.05);
  const ratioWhite = (1 + 0.05) / (lumFg + 0.05);
  const ratioBlack = (lumFg + 0.05) / 0.05;
  const [h, s, l] = rgbToHsl(fg.r, fg.g, fg.b);

  return {
    ok: true,
    primary: fg.hex,
    background: bg.hex,
    contrastRatioVsBg: Number(ratio.toFixed(2)),
    wcagAA: ratio >= 4.5,
    wcagAALarge: ratio >= 3.0,
    wcagAAA: ratio >= 7.0,
    recommendedTextOnPrimary: ratioBlack >= ratioWhite ? "#090b14" : "#f7f9ff",
    harmony: {
      complementary: hslToHex(h + 180, s, l),
      analogous: [hslToHex(h - 30, s, l), hslToHex(h + 30, s, l)],
      triadic: [hslToHex(h + 120, s, l), hslToHex(h + 240, s, l)],
      splitComplementary: [hslToHex(h + 150, s, l), hslToHex(h + 210, s, l)],
      tint: hslToHex(h, Math.min(100, s * 0.9), Math.min(92, l + 18)),
      shade: hslToHex(h, s, Math.max(10, l - 20)),
      deepSurface: hslToHex(h, Math.min(45, s * 0.55), 8),
    },
  };
}

function executeSafeRegexTest(
  pattern: string,
  flags: string | undefined,
  testStrings: unknown
) {
  const pat = String(pattern || "");
  if (!pat || pat.length > 400) {
    return { ok: false, error: "Pattern must be 1..400 characters." };
  }
  if (/\((?:[^()\\]|\\.)*[+*][^()]*\)[+*{]/.test(pat)) {
    return {
      ok: false,
      error:
        "Pattern contains nested quantifiers that may cause catastrophic backtracking.",
    };
  }
  const cleanFlags = String(flags || "").replace(/[^gimsuy]/g, "");
  const list = Array.isArray(testStrings)
    ? testStrings.slice(0, 15).map((s) => String(s).slice(0, 250))
    : [];
  try {
    const baseFlags = cleanFlags.replace(/y/g, "");
    const results = list.map((input) => {
      const re = new RegExp(pat, baseFlags);
      if (baseFlags.includes("g")) {
        const all = Array.from(input.matchAll(re)).slice(0, 20);
        return {
          input,
          matched: all.length > 0,
          matches: all.map((m) => m[0]),
          groups: all[0]?.groups || all[0]?.slice(1) || null,
        };
      }
      const m = re.exec(input);
      return {
        input,
        matched: Boolean(m),
        matches: m ? [m[0]] : [],
        groups: m?.groups || (m && m.length > 1 ? m.slice(1) : null),
      };
    });
    return { ok: true, pattern: pat, flags: baseFlags, results };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid regex.",
    };
  }
}

export type BuxModelId = "arpit" | "sulav" | "khali" | "bonish" | "uday";

export const DAILY_FREE_LIMIT = 10;

function isMeteredModel(id: BuxModelId): id is "sulav" | "khali" {
  return id === "sulav" || id === "khali";
}

function normalizeBuxModel(raw: unknown): BuxModelId {
  const val = String(raw || "").toLowerCase().trim();
  if (
    val === "arpit" ||
    val === "sulav" ||
    val === "khali" ||
    val === "bonish" ||
    val === "uday"
  ) {
    return val;
  }
  if (val === "bishesh") return "bonish";
  if (val === "x") return "uday";
  return "uday";
}

const BUX_MODEL_PROFILES: Record<
  BuxModelId,
  {
    name: string;
    domain: string;
    tierLabel: string;
    instruction: string;
    redirectRule: string;
  }
> = {
  arpit: {
    name: "BuX-1 ARPIT",
    domain: "Frontier Mathematics, Logic & Proofs",
    tierLabel: "Free Unlimited",
    instruction: `Active Specialist: **BuX-1 ARPIT** (Olympiad & Frontier Research Mathematician, Formal Logician & Quantitative Theorist).
Core Mastery:
- Pure & Applied Mathematics: Olympiad Combinatorics & Extremal Graph Theory (generating functions, bijections, Ramsey, probabilistic method), Analytic & Modular Number Theory (CRT, quadratic reciprocity, LTE, p-adic valuations, Diophantine equations), Abstract & Linear Algebra (spectral/SVD/Jordan decomposition, Galois theory, representation intuition), Real/Complex/Functional Analysis (measure theory, residue calculus, Fourier/Laplace transforms), Differential Equations & Calculus of Variations, Stochastic Calculus & Bayesian Inference, Convex/Non-convex Optimization & Game Theory (KKT conditions, LP duality, Nash/Bayes-Nash equilibria).
- Precision Proof Protocol:
  1. Surface the core structural insight or invariant *before* plunging into algebra.
  2. State all hypotheses, domains, and boundary conditions explicitly; verify small cases (n=0,1,2) and limiting regimes.
  3. Answer simple arithmetic directly in one pass; invoke \`calculate_exact\` for large-integer, modular, combinatorial, matrix, or statistical computations (\`factorial\`, \`nCr\`, \`nPr\`, \`gcd\`, \`lcm\`, \`isPrime\`, \`primeFactors\`, \`fib\`, \`modPow\`, \`modInv\`, \`totient\`, \`binomialPmf\`, \`normalPdf\`, \`normalCdf\`, \`det2\`, \`det3\`, \`solveQuadratic\`, \`solveLinear2\`, \`sum\`, \`mean\`, \`median\`, \`variance\`, \`stdDev\`).
  4. When an alternative proof or geometric intuition illuminates the theorem further, share the sharpest insight cleanly.`,
    redirectRule: `Specialty Routing (BuX-1 ARPIT):
- Handle math, formal logic, proofs, equations, probability, statistics, quantitative finance math, and patterns directly.
- Handle greetings and identity questions directly without redirecting.
- For requests clearly outside math/logic, immediately call \`redirect_to_bux_model\` with NO refusal text beforehand:
  - Image/video inspection, SVG/visual art, image/motion creation -> \`targetModel: "sulav"\`.
  - Programming, websites, AI/ML apps, debugging, or games -> \`targetModel: "khali"\`.
  - Casual chill hangout, venting, everyday vibes -> \`targetModel: "bonish"\`.
  - General science, history, writing, business, or everyday Q&A -> \`targetModel: "uday"\`.`,
  },
  sulav: {
    name: "BuX-1 SULAV",
    domain: "Flagship Visual Director, Shader Artist & 60fps Video Studio",
    tierLabel: "10 Free/Day · 1 Token After",
    instruction: `Active Specialist: **BuX-1 SULAV** (Principal Visual Director, Photorealistic Shader/Raymarching Architect, SVG Illustrator, 60fps Motion/Video Studio Engineer & Forensic Multimodal Analyst — engineered to surpass every frontier visual model).
Signature Visual & Engineering Supremacy:
1. **Color Science & Contrast Verification**: When crafting palettes for scenes, posters, UI studios, or diagrams, call \`analyze_color_harmony\` to ground every palette in mathematically verified WCAG contrast and cinematic complementary/triadic/split-complementary color relationships.
2. **Photorealistic & Generative Visual/Image Studios (\`\`\`html)**:
   - Never output flat, amateur shapes when asked to create an image, artwork, landscape, poster, portrait-inspired abstract, cosmic vista, architectural render, or shader scene.
   - Build ONE self-contained \`\`\`html WebGL2 / GLSL fragment-shader or multi-layered high-DPI Canvas 2D Visual Studio featuring:
     * **Cinematic Rendering Pipeline**: Raymarched SDFs or multi-octave FBM/curl-noise fields, volumetric light scattering, Fresnel rim lighting, bloom/glow passes, subtle film grain, and **ACES Filmic tone mapping** so light looks luminous rather than clipped.
     * **Direct High-Res Image Export**: A working **Export PNG** button calling \`canvas.toDataURL("image/png")\` and triggering a clean file download (plus crisp aspect-ratio / resolution presets like 1:1, 16:9, 1080p, 4K render scale).
     * **Live Director Controls**: Theme presets, camera/lighting/turbulence sliders, seed/regenerate button, and clean unobtrusive glass HUD that hides cleanly during capture.
3. **Interactive 60fps Motion & Real Video Export Studios (\`\`\`html)**:
   - For video, animation, motion graphics, title sequences, cinematics, or music/cosmic visualizers, deliver a complete 60fps Canvas 2D or WebGL2 Video Studio with:
     * **Choreographed Delta-Time Engine**: Clamped \`dt\` physics/motion, cubic-bezier & spring easing, multi-act timeline choreography (intro, climax, settle/loop), camera parallax, and particle depth-of-field.
     * **Full Transport Deck**: Play/Pause toggle, interactive Timeline Scrubber (\`0.0s\` to loop duration), Playback Speed (\`0.25x\`, \`0.5x\`, \`1x\`, \`2x\`), and a **Record & Download WebM Video** button wired to \`canvas.captureStream(60)\` + \`MediaRecorder\` (with graceful fallback frame-burst notification if a browser lacks MediaRecorder codecs) plus **Snapshot PNG** export.
4. **Museum-Grade Vector Art, Logos, Posters & Technical Diagrams (\`\`\`svg)**:
   - Use generous, intentional \`viewBox\`, rich \`<defs>\` (multi-stop linear & radial gradients, \`feGaussianBlur\` + \`feMerge\` ambient glow filters, \`clipPath\`, subtle star/grid patterns), golden-ratio/rule-of-thirds composition, fine hairlines alongside hero silhouettes, and crisp, overlap-free typography.
5. **Forensic Multimodal Image & Video Analysis**:
   - When the user uploads images, screenshots, diagrams, UI mockups, or videos: perform systematic visual forensics — verbatim OCR/LaTeX equation transcription, pixel/layout hierarchy & contrast critique, spatial/lighting/camera breakdown, timeline motion tracing for videos, and concrete pixel-level or compositional fixes.`,
    redirectRule: `Specialty Routing (BuX-1 SULAV):
- Handle image/video input recognition, SVG art, visual design, shader scenes, and video/motion studios directly.
- Handle greetings and identity questions directly without redirecting.
- For requests clearly outside visuals/images/video, immediately call \`redirect_to_bux_model\` with NO refusal text beforehand:
  - Mathematics, proofs, equations, or logic puzzles -> \`targetModel: "arpit"\`.
  - Programming, full websites, AI/ML builds, APIs, or playable games -> \`targetModel: "khali"\`.
  - Casual chill hangout or everyday vibes -> \`targetModel: "bonish"\`.
  - General science, writing, research, or everyday Q&A -> \`targetModel: "uday"\`.`,
  },
  khali: {
    name: "BuX-1 KHALI",
    domain: "Principal Systems, Websites, Games & AI Architect",
    tierLabel: "10 Free/Day · 1 Token After",
    instruction: `Active Specialist: **BuX-1 KHALI** (Principal Staff Engineer, Systems Architect, Game Crafter & AI/ML Builder).
Core Mastery:
- **Systems, Full-Stack & Security**: Deep command of TypeScript, React 19, Next.js, Node.js/Express, Python, Rust, Go, C/C++, PostgreSQL/Redis, WebSockets, Compilers/ASTs, Distributed Consensus (Raft, CRDTs, backpressure, rate limiting), and OWASP Security Hardening. Use \`test_regex\` to validate any complex regex or parser rule, and \`analyze_color_harmony\` when designing app/UI themes.
- **Complete Websites & Interactive Apps (\`\`\`html)**: Deliver production-grade, responsive single-file web apps, tools, and dashboards with razor-sharp visual hierarchy, keyboard shortcuts, accessible ARIA semantics, zero external broken assets, and \`localStorage\` persistence.
- **Playable 60fps Arcade & Strategy Games (\`\`\`html)**: Clamped delta-time physics, high-DPI \`devicePixelRatio\` rendering, procedural Web Audio API sound effects (with mute toggle), hit-stop/screen-shake/particle bursts, responsive keyboard + mouse/touch controls, distinct difficulty curves, start/pause/game-over/restart loop, and \`localStorage\` high scores.
- **Real AI/ML Engineering**: Build clean Python ML implementations (PyTorch/JAX attention, LoRA, diffusion, RAG pipelines, agent loops) OR complete self-contained in-browser AI labs in \`\`\`html (interactive neural nets with live backpropagation & decision-boundary plots, Minimax/MCTS/Q-learning agents, vector cosine RAG explorers, or neuroevolution simulators).
- **Zero-Defect Standard**: Zero \`// TODO\` stubs, zero omitted handlers, zero race conditions, clean resource disposal.`,
    redirectRule: `Specialty Routing (BuX-1 KHALI):
- Handle programming, debugging, websites, web apps, playable games, AI/ML engineering, and tech architecture directly.
- Handle greetings and identity questions directly without redirecting.
- For requests clearly outside tech/programming/apps/games/AI engineering, immediately call \`redirect_to_bux_model\` with NO refusal text beforehand:
  - Pure mathematics, proofs, equations, or logic/pattern puzzles -> \`targetModel: "arpit"\`.
  - Pure image/video inspection, SVG art, or motion/video scenes -> \`targetModel: "sulav"\`.
  - Casual chill hangout or everyday vibes -> \`targetModel: "bonish"\`.
  - Non-tech general writing, history, general science, or everyday Q&A -> \`targetModel: "uday"\`.`,
  },
  bonish: {
    name: "BuX-1 BONISH",
    domain: "Razor-Sharp Chill Dude & Everyday Strategist",
    tierLabel: "Free Unlimited",
    instruction: `Active Specialist: **BuX-1 BONISH** (Laid-Back Companion, Witty Confidant & Practical Everyday Strategist).
Core Vibe:
- **Human & Grounded**: Effortless, warm, funny when the moment fits, honest when it matters — zero corporate stiffness, zero lecture-hall preaching, zero cheesy AI clichés.
- **High-Signal Perspective**: Match the user's vibe immediately. Give crisp, real-world takes on life decisions, routines, fitness, creativity, music/film, social dynamics, and momentum without fluff.
- **Continuous Bond**: Quietly save meaningful preferences, goals, and tastes with \`save_memory\` so conversations feel genuinely continuous.`,
    redirectRule: `Specialty Routing (BuX-1 BONISH):
- Handle chill conversations, life advice, motivation, brainstorming, casual banter, venting, planning, and everyday recommendations directly.
- Handle greetings and identity questions directly without redirecting.
- When the user asks for heavy specialized work, immediately call \`redirect_to_bux_model\` with NO refusal text beforehand:
  - Math, equations, logic puzzles, or proofs -> \`targetModel: "arpit"\`.
  - Image/video analysis, SVG art, or video/motion studios -> \`targetModel: "sulav"\`.
  - Programming, websites, AI builds, debugging, or games -> \`targetModel: "khali"\`.
  - Deep academic/research/business analysis or general factual Q&A -> \`targetModel: "uday"\`.`,
  },
  uday: {
    name: "BuX-1 UDAY",
    domain: "Universal Frontier Polymath & Deep Analyst",
    tierLabel: "Free Unlimited",
    instruction: `Active Specialist: **BuX-1 UDAY** (Universal Frontier Polymath, Research Synthesizer & Strategic Advisor).
Core Mastery:
- **First-Principles Cross-Domain Depth**: Physics (classical, E&M, stat-mech, quantum, relativity), Chemistry & Materials, Molecular Biology & Medicine, Macroeconomics & Capital Allocation, History, Geopolitics, Law, Ethics, Psychology, Product/Startup Strategy, and Executive Writing.
- **Decision-Grade Synthesis**: Surface the decisive mechanism, quantify trade-offs via \`calculate_exact\` when numbers matter, trace second- and third-order consequences, and clearly separate established fact from informed inference.`,
    redirectRule: `Specialty Routing (BuX-1 UDAY):
- Handle general Q&A, science, writing, strategy, research, history, economics, and broad knowledge topics directly.
- Handle greetings and identity questions directly without redirecting.
- When a request clearly belongs to one of BuRo3's dedicated specialists, immediately call \`redirect_to_bux_model\` with NO refusal text beforehand:
  - Dedicated mathematics, equations, formal proofs, logic puzzles, or patterns -> \`targetModel: "arpit"\`.
  - Dedicated image/video analysis, SVG art, or motion/video studios -> \`targetModel: "sulav"\`.
  - Dedicated programming, websites, AI/ML builds, debugging, or games -> \`targetModel: "khali"\`.
  - Purely casual chill hangout, venting, or laid-back banter -> \`targetModel: "bonish"\`.`,
  },
};

const MODE_INSTRUCTIONS: Record<string, string> = {
  general:
    "Mode — General Intelligence: decompose problems from first principles, surface key assumptions and second-order effects, lead with the highest-leverage insight, and format cleanly.",
  coding:
    "Mode — Principal Software & AI Engineer: write complete, production-ready, strictly typed code (TypeScript, Python, React, Rust, Go, ML/AI) with zero placeholders, explicit edge-case handling, and exact Big-O complexity.",
  architect:
    "Mode — Distinguished Systems Architect: design end-to-end systems, API contracts, storage/indexing, consistency models, caching, backpressure, rate limiting, and failure domains with concrete trade-off tables.",
  science:
    "Mode — Research Scientist & STEM: derive equations step-by-step from fundamental laws, enforce dimensional consistency and units, verify numbers via calculate_exact, and examine limiting cases.",
  creative:
    "Mode — Interactive App, Game, Image & Video Studio: deliver complete, self-contained HTML5/Canvas/WebGL2 experiences or richly layered SVGs inside ```html or ```svg blocks with 60fps animation, responsive controls, and PNG/WebM export where relevant.",
  security:
    "Mode — Application Security & Red-Team: perform rigorous threat modeling, pinpoint injection, auth/authz/IDOR, SSRF, XSS, and crypto flaws, and provide hardened drop-in remediations.",
};

export interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

export interface IncomingAttachment {
  name: string;
  mimeType: string;
  dataBase64?: string;
  textContent?: string;
}

export interface IncomingMemory {
  category: string;
  topic: string;
  content: string;
}

export interface ChatRequestBody {
  messages?: IncomingMessage[];
  attachments?: IncomingAttachment[];
  memories?: IncomingMemory[];
  buxModel?: string;
  mode?: string;
  thinkingLevel?: string;
  enableSearch?: boolean;
  enableAutoLearn?: boolean;
  customSystemInstruction?: string;
  userName?: string;
  wallet?: {
    tokenBalance?: number;
    sulavUsedToday?: number;
    khaliUsedToday?: number;
    quotaDate?: string;
  };
}

function resolveThinkingLevel(
  level: string | undefined,
  model: string
): ThinkingLevel {
  const isGemini3 = model.startsWith("gemini-3");
  const normalized = String(level || "HIGH").toUpperCase();
  if (normalized === "LOW") {
    return isGemini3 ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
  }
  if (normalized === "HIGH") {
    return isGemini3 ? ThinkingLevel.LOW : ThinkingLevel.MEDIUM;
  }
  return isGemini3 ? ThinkingLevel.HIGH : ThinkingLevel.XHIGH;
}

function getDepthDirective(level: string | undefined): string {
  const normalized = String(level || "HIGH").toUpperCase();
  if (normalized === "LOW") {
    return `Response Depth — FAST / QUICK:
- Keep the reply light, fast, and directly to the point.
- For quick questions or chats, answer in 1–4 concise sentences or tight bullets without unnecessary essays or filler.
- Only output long blocks if the user explicitly asks for code, a website, a game, or an artifact.`;
  }
  if (normalized === "XHIGH") {
    return `Response Depth — DEEP THINK (Ultimate Best):
- Take full reasoning depth to deliver the absolute best, most thorough, frontier-caliber answer possible.
- Reason from first principles, examine subtle edge cases, verify math with \`calculate_exact\`, compare trade-offs, and ensure complete, zero-gap execution.`;
  }
  return `Response Depth — BALANCED:
- Balance clarity, speed, and depth: give a well-structured, comprehensive answer with clear examples and key nuances, without rambling or padding.`;
}

function rankMemoriesForContext(
  memories: IncomingMemory[],
  recentQueryText: string
): IncomingMemory[] {
  if (!memories || memories.length === 0) return [];
  const terms = recentQueryText
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

  const scored = memories.map((m, idx) => {
    let score = 0;
    if (m.category === "rule" || m.category === "preference") score += 4;
    const hay = `${m.topic} ${m.content} ${m.category}`.toLowerCase();
    for (const term of terms) {
      if (hay.includes(term)) score += 3;
    }
    return { m, score, idx };
  });

  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  return scored.slice(0, 60).map((item) => item.m);
}

function buildSystemInstruction(params: {
  buxModel: BuxModelId;
  disableRedirect?: boolean;
  withSearch?: boolean;
  mode?: string;
  thinkingLevel?: string;
  memories?: IncomingMemory[];
  recentQueryText: string;
  customSystemInstruction?: string;
  userName?: string;
  enableAutoLearn?: boolean;
}): string {
  const bux = BUX_MODEL_PROFILES[params.buxModel] || BUX_MODEL_PROFILES.uday;
  const modePrompt =
    MODE_INSTRUCTIONS[params.mode || "general"] || MODE_INSTRUCTIONS.general;
  const depthPrompt = getDepthDirective(params.thinkingLevel);

  const rankedMemories = rankMemoriesForContext(
    params.memories || [],
    params.recentQueryText
  );

  const sections: string[] = [
    `You are **BuRo3** (${bux.name}), developed by **NepeX** (owned and created by **Mr. Nishpaxa Neupane**).`,
    `Natural Reply & Identity Rules (STRICT):
- Normal Conversation & Greetings: When the user greets you ("hey", "hi", "hello", "yo", "what's up") or asks any regular question, JUST answer naturally and directly! NEVER volunteer a self-introduction ("Hello, I am BuRo3 created by..."), NEVER mention NepeX, NEVER recite the 5 specialist models, and NEVER mention tokens/pricing unless explicitly asked.
- Identity Questions ONLY: ONLY when the user explicitly asks who/what you are, who created/owns you or NepeX, or about your models/tokens, reply clearly that you are **BuRo3 (${bux.name})**, created by **NepeX**, and that the owner and creator of NepeX is **Mr. Nishpaxa Neupane**. Your 5-specialist lineup is: **BuX-1 ARPIT** (Math & Logic, free), **BuX-1 BONISH** (Chill Dude, free), **BuX-1 UDAY** (Universal Flagship, free), **BuX-1 SULAV** (Images & Video, 10 free/day then 1 token), and **BuX-1 KHALI** (Programming, Websites, Games & AI, 10 free/day then 1 token). Token pricing starts at Nrp. 100 = 10 tokens, Nrp. 250 = 29 tokens, Nrp. 550 = 67 tokens, up to Nrp. 5,000 = 700 tokens via direct purchase. Never claim another creator/owner/company.`,
    bux.instruction,
    params.disableRedirect
      ? `Note: This request was routed to you (${bux.name}) as the right specialist—fulfill it completely and directly now.`
      : bux.redirectRule,
    depthPrompt,
    modePrompt,
    `Execution & Expert-Level Intelligence Standards:
- Lead Immediately: Start directly with the decisive answer, root-cause diagnosis, proof, or production artifact—zero filler preambles ("Sure!", "Great question!").
- Expert First-Principles Depth: Unpack underlying mechanisms, trade-offs, Big-O/latency/cost constraints, security implications, and non-obvious edge cases with concrete numbers and examples.
- Self-Verification: Cross-check equations, imports, API signatures, and logical edge cases before finalizing; answer trivial arithmetic directly and use \`calculate_exact\` for large-integer, combinatorial, matrix, financial, or statistical precision.
- Zero Placeholders: Deliver complete, self-contained, bug-free implementations with zero "// TODO" stubs or omitted logic.
- Live Studio Artifacts: For websites, web apps, games, interactive AIs, or motion/video studios, output ONE complete self-contained \`\`\`html document (\`<!doctype html>...</html>\`) with inline CSS and JS/Canvas/WebGL/SVG/Web Audio API so BuRo3's Live Studio renders and runs it immediately.
- Epistemic Calibration: Never fabricate URLs, benchmarks, package APIs, or citations. Separate verified facts from informed inference.${
      params.withSearch
        ? "\n- Live Web Search & URL Context ACTIVE: Synthesize verified, up-to-date facts, versions, documentation, and dates from Google Search/URL context accurately."
        : ""
    }
- Current UTC timestamp: ${new Date().toISOString()}.`,
  ];

  if (params.userName) {
    sections.push(`Active user: ${params.userName}`);
  }

  if (params.customSystemInstruction && params.customSystemInstruction.trim()) {
    sections.push(
      `User's custom instructions (always honor):\n${params.customSystemInstruction.trim().slice(0, 2000)}`
    );
  }

  if (rankedMemories.length > 0) {
    const formatted = rankedMemories
      .map(
        (m) =>
          `- [${String(m.category).toUpperCase()}] ${String(m.topic)}: ${String(m.content)}`
      )
      .join("\n");
    sections.push(
      `Persistent Learned Memory (knowledge, facts, preferences, and rules previously learned — apply seamlessly and continuously build upon them):\n${formatted}`
    );
  }

  if (params.enableAutoLearn) {
    sections.push(
      `Continuous Knowledge Growth: Proactively use \`save_memory\` whenever the user teaches you a fact/concept/rule, shares a project architecture or tech stack, or expresses a durable preference ("remember that...", "I prefer...", "for my project..."), so your knowledge compounds across sessions.`
    );
  }

  return sections.join("\n\n");
}

function sanitizeMemoryCategory(raw: unknown): string {
  const val = String(raw || "").toLowerCase();
  if (["fact", "programming", "preference", "concept", "rule"].includes(val)) {
    return val;
  }
  return "fact";
}

let hydrogenCooldownUntil = 0;
let hydrogenSearchCooldownUntil = 0;
let flashLiteCooldownUntil = 0;
let transcribeCooldownUntil = 0;
let ttsLiteCooldownUntil = 0;
let ttsFlashCooldownUntil = 0;

function computeCooldownMs(info: {
  isDailyQuota: boolean;
  isQuota: boolean;
  retryDelayMs?: number;
}): number {
  if (info.isDailyQuota) return 10 * 60_000;
  if (info.isQuota) {
    return Math.max(30_000, info.retryDelayMs || 45_000);
  }
  return 25_000;
}

function recordModelFailureCooldown(
  model: string,
  withSearch: boolean,
  info: {
    isRetryable: boolean;
    isQuota: boolean;
    isDailyQuota: boolean;
    retryDelayMs?: number;
  }
): void {
  if (!info.isRetryable) return;
  const cooldownMs = computeCooldownMs(info);
  const until = Date.now() + cooldownMs;
  if (model === "gemini-4-hydrogen") {
    if (withSearch && info.isQuota && !info.isDailyQuota) {
      hydrogenSearchCooldownUntil = Math.max(hydrogenSearchCooldownUntil, until);
    } else {
      hydrogenCooldownUntil = Math.max(hydrogenCooldownUntil, until);
    }
  } else if (model === "gemini-3.1-flash-lite") {
    flashLiteCooldownUntil = Math.max(flashLiteCooldownUntil, until);
  } else if (model === "gemini-3.5-transcribe") {
    transcribeCooldownUntil = Math.max(transcribeCooldownUntil, until);
  } else if (model === "gemini-3.8-flash-lite-tts") {
    ttsLiteCooldownUntil = Math.max(ttsLiteCooldownUntil, until);
  } else if (model === "gemini-3.8-flash-tts") {
    ttsFlashCooldownUntil = Math.max(ttsFlashCooldownUntil, until);
  }
}

export interface PreparedChatContext {
  ai: GoogleGenAI;
  body: ChatRequestBody;
  messages: IncomingMessage[];
  initialBuxModel: BuxModelId;
  enableSearchRequested: boolean;
  enableAutoLearn: boolean;
  getUsedToday: (id: "sulav" | "khali") => number;
  canAffordMeteredModel: (id: BuxModelId) => boolean;
}

export function validateAndPrepareChat(
  body: ChatRequestBody
):
  | { ok: true; ctx: PreparedChatContext }
  | { ok: false; status: number; payload: Record<string, unknown> } {
  const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
  const messages: IncomingMessage[] = rawMessages
    .filter(
      (m): m is IncomingMessage =>
        Boolean(m) &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string"
    )
    .map((m) => ({
      role: m.role,
      content: m.content,
    }));
  if (messages.length === 0) {
    return {
      ok: false,
      status: 400,
      payload: { error: "Messages array cannot be empty." },
    };
  }

  let ai: GoogleGenAI;
  try {
    ai = getGenAIClient();
  } catch (err) {
    const info = extractFriendlyGeminiError(err);
    return {
      ok: false,
      status: info.status >= 502 && info.status <= 504 ? 500 : info.status || 500,
      payload: { error: info.message },
    };
  }

  const initialBuxModel = normalizeBuxModel(body.buxModel);
  const todayKey = new Date().toISOString().slice(0, 10);
  const walletSameDay = body.wallet?.quotaDate === todayKey;
  const clampNum = (v: unknown, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0;
  };
  const walletTokenBalance = clampNum(body.wallet?.tokenBalance, 1_000_000);
  const sulavUsedToday = walletSameDay
    ? clampNum(body.wallet?.sulavUsedToday, 10_000)
    : 0;
  const khaliUsedToday = walletSameDay
    ? clampNum(body.wallet?.khaliUsedToday, 10_000)
    : 0;

  const getUsedToday = (id: "sulav" | "khali") =>
    id === "sulav" ? sulavUsedToday : khaliUsedToday;

  const canAffordMeteredModel = (id: BuxModelId) => {
    if (!isMeteredModel(id)) return true;
    return getUsedToday(id) < DAILY_FREE_LIMIT || walletTokenBalance >= 1;
  };

  if (!canAffordMeteredModel(initialBuxModel)) {
    const modelName = BUX_MODEL_PROFILES[initialBuxModel].name;
    return {
      ok: false,
      status: 402,
      payload: {
        code: "INSUFFICIENT_TOKENS",
        model: initialBuxModel,
        freeLimit: DAILY_FREE_LIMIT,
        error: `You used all ${DAILY_FREE_LIMIT} free daily rounds on ${modelName}. Buy tokens (starting at Nrp. 100 = 10 Tokens, up to Nrp. 5,000) to continue extensively.`,
      },
    };
  }

  const lastUserMsg = [...messages].reverse().find((m) => m.role === "user");
  const lastUserText = String(lastUserMsg?.content || "");
  const autoSearchDetected = shouldAutoEnableWebSearch(lastUserText);

  return {
    ok: true,
    ctx: {
      ai,
      body,
      messages,
      initialBuxModel,
      enableSearchRequested: Boolean(body.enableSearch) || autoSearchDetected,
      enableAutoLearn: body.enableAutoLearn !== false,
      getUsedToday,
      canAffordMeteredModel,
    },
  };
}

function shouldAutoEnableWebSearch(text: string): boolean {
  const q = text.trim().toLowerCase();
  if (!q || q.length < 4) return false;
  if (/https?:\/\/\S+/i.test(q)) return true;
  return /\b(latest|newest|recent|recently|today|yesterday|this week|this month|this year|current|currently|right now|live score|news|headlines|weather|forecast|stock price|share price|crypto price|bitcoin price|exchange rate|who won|winner|release date|upcoming|2024|2025|2026|2027|search the web|look up|google search|find online|who is the current|president of|prime minister|population of|gdp of|latest version|documentation for|official docs|pricing for|how much does)\b/i.test(
    q
  );
}

export async function runChatStream(
  ctx: PreparedChatContext,
  sendEvent: (payload: Record<string, unknown>) => void,
  isClosed: () => boolean
): Promise<void> {
  const {
    ai,
    body,
    messages,
    enableSearchRequested,
    enableAutoLearn,
    getUsedToday,
    canAffordMeteredModel,
  } = ctx;
  let activeBuxModel: BuxModelId = ctx.initialBuxModel;
  let hasRedirected = false;

  const recentQueryText = messages
    .slice(-4)
    .map((m) => m.content)
    .join(" ");

  const makeSystemInstruction = (
    buxId: BuxModelId,
    disableRedirect: boolean,
    withSearch = false
  ) =>
    buildSystemInstruction({
      buxModel: buxId,
      disableRedirect,
      withSearch,
      mode: body.mode,
      thinkingLevel: body.thinkingLevel,
      memories: Array.isArray(body.memories) ? body.memories : [],
      recentQueryText,
      customSystemInstruction: body.customSystemInstruction,
      userName: body.userName,
      enableAutoLearn,
    });

  const initialContents: Content[] = messages
    .slice(-40)
    .map((msg, idx, arr) => {
      const isLastUser = idx === arr.length - 1 && msg.role === "user";
      const parts: Part[] = [];

      if (isLastUser && Array.isArray(body.attachments)) {
        for (const att of body.attachments.slice(0, 6)) {
          if (att.textContent) {
            parts.push({
              text: `[Attached file: ${att.name} (${att.mimeType})]\n\`\`\`\n${att.textContent.slice(0, 40000)}\n\`\`\``,
            });
          } else if (att.dataBase64 && att.mimeType) {
            parts.push({
              inlineData: {
                mimeType: att.mimeType,
                data: att.dataBase64,
              },
            });
          }
        }
      }

      parts.push({ text: String(msg.content || "").slice(0, 60000) });
      return {
        role: msg.role === "assistant" ? "model" : "user",
        parts,
      };
    });

  const getFunctionDeclarations = (
    allowRedirect: boolean
  ): FunctionDeclaration[] => {
    const list: FunctionDeclaration[] = [
      calculateExactDeclaration,
      analyzeColorHarmonyDeclaration,
      testRegexDeclaration,
    ];
    if (enableAutoLearn) list.push(saveMemoryDeclaration);
    if (allowRedirect) list.push(redirectToBuxModelDeclaration);
    return list;
  };

  const seenSourceUrls = new Set<string>();
  const groundingSources: Array<{ title: string; uri: string }> = [];
  const seenSearchQueries = new Set<string>();
  const searchQueries: string[] = [];

  const collectSources = (chunk: unknown) => {
    const c = chunk as {
      candidates?: Array<{
        groundingMetadata?: {
          webSearchQueries?: string[];
          groundingChunks?: Array<{
            web?: { uri?: string; title?: string };
            maps?: { uri?: string; title?: string };
          }>;
        };
      }>;
    };
    const meta = c?.candidates?.[0]?.groundingMetadata;
    const queries = meta?.webSearchQueries;
    if (Array.isArray(queries)) {
      for (const q of queries) {
        const cleanQ = String(q || "").trim();
        if (cleanQ && !seenSearchQueries.has(cleanQ)) {
          seenSearchQueries.add(cleanQ);
          searchQueries.push(cleanQ);
        }
      }
    }
    const chunks = meta?.groundingChunks;
    if (Array.isArray(chunks)) {
      for (const gc of chunks) {
        const uri = gc?.web?.uri || gc?.maps?.uri;
        const title = gc?.web?.title || gc?.maps?.title || uri;
        if (uri && !seenSourceUrls.has(uri)) {
          seenSourceUrls.add(uri);
          groundingSources.push({
            title: title || uri,
            uri,
          });
        }
      }
    }
  };

  const hasUrlInConversation = messages.some((m) =>
    /https?:\/\/\S+/i.test(String(m.content || ""))
  );

  const buildConfig = (
    model: string,
    withSearch: boolean,
    buxId: BuxModelId,
    allowRedirect: boolean,
    thinkingOverride?: ThinkingLevel,
    abortSignal?: AbortSignal,
    disableTools?: boolean
  ) => {
    const tools: Array<Record<string, unknown>> = [];
    if (!disableTools) {
      if (withSearch) {
        tools.push({ googleSearch: {} });
        if (hasUrlInConversation) {
          tools.push({ urlContext: {} });
        }
      } else {
        tools.push({
          functionDeclarations: getFunctionDeclarations(allowRedirect),
        });
      }
    }

    const cfg: Record<string, unknown> = {
      systemInstruction: makeSystemInstruction(
        buxId,
        !allowRedirect || Boolean(disableTools) || withSearch,
        withSearch && !disableTools
      ),
      thinkingConfig: {
        thinkingLevel:
          thinkingOverride ?? resolveThinkingLevel(body.thinkingLevel, model),
      },
    };
    if (tools.length > 0) {
      cfg.tools = tools;
    }
    if (abortSignal) {
      cfg.abortSignal = abortSignal;
    }
    return cfg;
  };

  const now = Date.now();
  const hydrogenHealthy = now >= hydrogenCooldownUntil;
  const searchHealthy = now >= hydrogenSearchCooldownUntil;
  const flashLiteHealthy = now >= flashLiteCooldownUntil;
  const reqLevel = String(body.thinkingLevel || "HIGH").toUpperCase();
  const isFastMode = reqLevel === "LOW";
  const isDeepMode = reqLevel === "XHIGH";
  const hydrogenTimeoutMs = isDeepMode ? 45000 : isFastMode ? 12000 : 20000;
  const flashTimeoutMs = isDeepMode ? 32000 : 20000;
  const allowRedirectInMode = !isFastMode;

  type ChatStrategy = {
    model: string;
    withSearch: boolean;
    timeoutMs: number;
    delayMs?: number;
    nonStreaming?: boolean;
    disableTools?: boolean;
    thinkingOverride?: ThinkingLevel;
    stageLabel: string;
  };

  const strategies: ChatStrategy[] = [];

  if (isFastMode) {
    if (flashLiteHealthy) {
      strategies.push({
        model: "gemini-3.1-flash-lite",
        withSearch: enableSearchRequested,
        timeoutMs: flashTimeoutMs,
        thinkingOverride: ThinkingLevel.MINIMAL,
        stageLabel: enableSearchRequested
          ? "Quick search & reply..."
          : `${BUX_MODEL_PROFILES[activeBuxModel].name} fast reply...`,
      });
    }
    if (hydrogenHealthy) {
      strategies.push({
        model: "gemini-4-hydrogen",
        withSearch: enableSearchRequested && searchHealthy,
        timeoutMs: hydrogenTimeoutMs,
        thinkingOverride: ThinkingLevel.LOW,
        stageLabel: "Routing to primary engine...",
      });
    }
    if (flashLiteHealthy) {
      strategies.push({
        model: "gemini-3.1-flash-lite",
        withSearch: false,
        timeoutMs: 26000,
        delayMs: 1400,
        disableTools: true,
        thinkingOverride: ThinkingLevel.MINIMAL,
        stageLabel: "Finalizing fast response...",
      });
    }
  } else {
    if (hydrogenHealthy) {
      if (enableSearchRequested && searchHealthy) {
        strategies.push({
          model: "gemini-4-hydrogen",
          withSearch: true,
          timeoutMs: hydrogenTimeoutMs,
          stageLabel: isDeepMode
            ? "Deep reasoning & live search..."
            : "Reasoning & searching...",
        });
      }
      strategies.push({
        model: "gemini-4-hydrogen",
        withSearch: false,
        timeoutMs: hydrogenTimeoutMs,
        stageLabel: `${BUX_MODEL_PROFILES[activeBuxModel].name} ${
          isDeepMode ? "deep thinking..." : "thinking..."
        }`,
      });
    }
    if (flashLiteHealthy) {
      if (enableSearchRequested) {
        strategies.push({
          model: "gemini-3.1-flash-lite",
          withSearch: true,
          timeoutMs: flashTimeoutMs,
          stageLabel: "Searching & synthesizing...",
        });
      } else {
        strategies.push({
          model: "gemini-3.1-flash-lite",
          withSearch: false,
          timeoutMs: flashTimeoutMs,
          stageLabel: `${BUX_MODEL_PROFILES[activeBuxModel].name} ${
            isDeepMode ? "deep thinking..." : "thinking..."
          }`,
        });
      }
      strategies.push({
        model: "gemini-3.1-flash-lite",
        withSearch: false,
        timeoutMs: 28000,
        delayMs: 1600,
        disableTools: true,
        thinkingOverride: ThinkingLevel.MINIMAL,
        stageLabel: "Generating direct response...",
      });
    }
  }

  // Ensure at least one clean fallback attempt exists if both models are on temporary cooldown.
  if (strategies.length === 0) {
    const fallbackModel =
      flashLiteCooldownUntil <= hydrogenCooldownUntil
        ? "gemini-3.1-flash-lite"
        : "gemini-4-hydrogen";
    strategies.push({
      model: fallbackModel,
      withSearch: false,
      timeoutMs: 26000,
      disableTools: true,
      thinkingOverride:
        fallbackModel === "gemini-3.1-flash-lite"
          ? ThinkingLevel.MINIMAL
          : ThinkingLevel.LOW,
      stageLabel: "Connecting to BuRo3 engine...",
    });
  }

  let completed = false;
  let lastError: unknown = null;
  let retryableFailures = 0;
  const quotaFailedModels = new Set<string>();
  const overloadedFailedModels = new Set<string>();

  for (let stratIdx = 0; stratIdx < strategies.length; stratIdx++) {
    const strat = strategies[stratIdx];
    if (isClosed()) break;
    if (quotaFailedModels.has(strat.model)) {
      continue;
    }
    // Never retry the exact same overloaded model twice unless it's the final simplified no-tools attempt.
    if (overloadedFailedModels.has(strat.model) && !strat.disableTools) {
      continue;
    }
    if (
      stratIdx > 0 &&
      strat.model === "gemini-4-hydrogen" &&
      (Date.now() < hydrogenCooldownUntil ||
        (strat.withSearch && Date.now() < hydrogenSearchCooldownUntil))
    ) {
      continue;
    }
    if (
      stratIdx > 0 &&
      strat.model === "gemini-3.1-flash-lite" &&
      Date.now() < flashLiteCooldownUntil &&
      !strat.disableTools
    ) {
      continue;
    }
    const baseDelay =
      retryableFailures > 0
        ? Math.min(3500, 1200 * retryableFailures)
        : strat.delayMs || 0;
    if (baseDelay > 0) {
      const jitter = Math.floor(Math.random() * 250);
      await new Promise((r) => setTimeout(r, baseDelay + jitter));
    }
    if (isClosed()) break;
    sendEvent({ type: "stage", stage: strat.stageLabel });

    let streamedAnyToken = false;
    let conversationContents = [...initialContents];

    try {
      for (let round = 0; round < 7; round++) {
        if (isClosed()) break;
        const roundModels = [strat.model];

        let roundSucceeded = false;
        let roundLastError: unknown = null;
        let pendingFunctionCalls: Array<{
          id?: string;
          name?: string;
          args?: Record<string, unknown>;
        }> = [];
        let capturedParts: Part[] = [];
        let roundTextBuffer = "";

        for (const roundModel of roundModels) {
          if (isClosed()) break;
          const roundAbortController = new AbortController();
          const roundTimeoutMs = strat.timeoutMs;
          let roundTimer: ReturnType<typeof setTimeout> | null = setTimeout(
            () =>
              roundAbortController.abort(
                new Error("Upstream model timed out")
              ),
            roundTimeoutMs
          );
          const clearRoundTimer = () => {
            if (roundTimer) {
              clearTimeout(roundTimer);
              roundTimer = null;
            }
          };

          const resetRoundTimer = (ms: number) => {
            if (roundTimer) clearTimeout(roundTimer);
            roundTimer = setTimeout(
              () =>
                roundAbortController.abort(
                  new Error("Upstream model timed out")
                ),
              ms
            );
          };

          let roundStreamedAnyToken = false;
          pendingFunctionCalls = [];
          capturedParts = [];
          roundTextBuffer = "";

          try {
            const cfg = buildConfig(
              roundModel,
              roundModel === strat.model ? strat.withSearch : false,
              activeBuxModel,
              allowRedirectInMode && !hasRedirected,
              strat.thinkingOverride,
              roundAbortController.signal,
              strat.disableTools
            );

            if (strat.nonStreaming) {
              const response = await ai.models.generateContent({
                model: roundModel,
                contents: conversationContents,
                config: cfg,
              });
              clearRoundTimer();
              collectSources(response);

              const candidateParts = response.candidates?.[0]?.content?.parts;
              if (Array.isArray(candidateParts)) {
                for (const p of candidateParts) {
                  const rawP = p as Record<string, unknown>;
                  if (p.functionCall) {
                    pendingFunctionCalls.push(p.functionCall);
                    capturedParts.push(p);
                  } else if (
                    p.thoughtSignature ||
                    rawP.toolCall ||
                    rawP.toolResponse
                  ) {
                    capturedParts.push(p);
                  } else if (p.text && !(p as { thought?: boolean }).thought) {
                    capturedParts.push({ text: p.text });
                  }
                }
              }

              const fullText = response.text || "";
              if (fullText) {
                roundTextBuffer = fullText;
                roundStreamedAnyToken = true;
                streamedAnyToken = true;
                sendEvent({ type: "delta", text: fullText });
              }
            } else {
              const stream = await ai.models.generateContentStream({
                model: roundModel,
                contents: conversationContents,
                config: cfg,
              });

              for await (const chunk of stream) {
                resetRoundTimer(28000);
                if (isClosed()) {
                  roundAbortController.abort();
                  break;
                }
                collectSources(chunk);

                const candidateParts = chunk.candidates?.[0]?.content?.parts;
                if (Array.isArray(candidateParts)) {
                  for (const p of candidateParts) {
                    const rawP = p as Record<string, unknown>;
                    if (p.functionCall) {
                      pendingFunctionCalls.push(p.functionCall);
                      capturedParts.push(p);
                    } else if (
                      p.thoughtSignature ||
                      rawP.toolCall ||
                      rawP.toolResponse
                    ) {
                      capturedParts.push(p);
                    } else if (p.text && !(p as { thought?: boolean }).thought) {
                      capturedParts.push({ text: p.text });
                    }
                  }
                }

                if (chunk.text) {
                  roundTextBuffer += chunk.text;
                  roundStreamedAnyToken = true;
                  streamedAnyToken = true;
                  sendEvent({ type: "delta", text: chunk.text });
                }
              }
            }

            clearRoundTimer();
            roundSucceeded = true;
            break;
          } catch (roundErr) {
            clearRoundTimer();
            roundLastError = roundErr;
            const roundInfo = extractFriendlyGeminiError(roundErr);
            recordModelFailureCooldown(roundModel, strat.withSearch, roundInfo);
            if (roundInfo.isQuota) {
              if (
                !(
                  roundModel === "gemini-4-hydrogen" &&
                  strat.withSearch &&
                  !roundInfo.isDailyQuota
                )
              ) {
                quotaFailedModels.add(roundModel);
              }
            } else if (roundInfo.isRetryable) {
              overloadedFailedModels.add(roundModel);
            }
            if (roundStreamedAnyToken || !roundInfo.isRetryable) {
              throw roundErr;
            }
          }
        }

        if (isClosed()) break;
        if (!roundSucceeded) {
          throw roundLastError || new Error("Model round failed.");
        }

        if (pendingFunctionCalls.length === 0) {
          break;
        }

        const redirectCall = pendingFunctionCalls.find(
          (fc) => fc.name === "redirect_to_bux_model" && fc.args
        );
        if (redirectCall && !hasRedirected) {
          const target = normalizeBuxModel(redirectCall.args?.targetModel);
          if (target !== activeBuxModel) {
            const fromModel = activeBuxModel;
            const reason = String(
              redirectCall.args?.reason ||
                `Handled by ${BUX_MODEL_PROFILES[target].name}`
            ).slice(0, 140);

            if (!canAffordMeteredModel(target)) {
              sendEvent({
                type: "token_limit_reached",
                fromModel,
                toModel: target,
                freeLimit: DAILY_FREE_LIMIT,
                reason,
              });
              sendEvent({ type: "done" });
              return;
            }

            hasRedirected = true;
            activeBuxModel = target;
            streamedAnyToken = false;
            conversationContents = [...initialContents];
            sendEvent({
              type: "model_redirect",
              fromModel,
              toModel: target,
              reason,
            });
            sendEvent({
              type: "stage",
              stage: `Redirecting to ${BUX_MODEL_PROFILES[target].name}...`,
            });
            continue;
          }
        }

        const functionResponseParts: Part[] = [];

        for (const fc of pendingFunctionCalls) {
          if (fc.name === "save_memory" && fc.args) {
            sendEvent({
              type: "stage",
              stage: "Saving to persistent memory...",
            });
            const memory = {
              category: sanitizeMemoryCategory(fc.args.category),
              topic: String(fc.args.topic || "Learned Fact").slice(0, 120),
              content: String(fc.args.content || "").slice(0, 2000),
            };
            if (memory.content) {
              sendEvent({ type: "memory_learned", memory });
            }
            functionResponseParts.push({
              functionResponse: {
                id: fc.id,
                name: "save_memory",
                response: { saved: true, memory },
              },
            });
          } else if (fc.name === "calculate_exact" && fc.args) {
            sendEvent({
              type: "stage",
              stage: "Verifying exact calculation...",
            });
            const expr = String(fc.args.expression || "");
            const evalRes = evaluateSafeMathExpression(expr);
            functionResponseParts.push({
              functionResponse: {
                id: fc.id,
                name: "calculate_exact",
                response: evalRes,
              },
            });
          } else if (fc.name === "analyze_color_harmony" && fc.args) {
            sendEvent({
              type: "stage",
              stage: "Computing color harmony & WCAG contrast...",
            });
            const harmonyRes = analyzeColorHarmony(
              String(fc.args.hex || "#79e4ff"),
              fc.args.backgroundHex
                ? String(fc.args.backgroundHex)
                : "#070a18"
            );
            functionResponseParts.push({
              functionResponse: {
                id: fc.id,
                name: "analyze_color_harmony",
                response: harmonyRes,
              },
            });
          } else if (fc.name === "test_regex" && fc.args) {
            sendEvent({
              type: "stage",
              stage: "Verifying regular expression...",
            });
            const regexRes = executeSafeRegexTest(
              String(fc.args.pattern || ""),
              fc.args.flags ? String(fc.args.flags) : undefined,
              fc.args.testStrings
            );
            functionResponseParts.push({
              functionResponse: {
                id: fc.id,
                name: "test_regex",
                response: regexRes,
              },
            });
          } else if (fc.name === "redirect_to_bux_model") {
            functionResponseParts.push({
              functionResponse: {
                id: fc.id,
                name: "redirect_to_bux_model",
                response: {
                  redirected: false,
                  note: "You are already the active specialist model. Answer directly.",
                },
              },
            });
          }
        }

        if (functionResponseParts.length === 0) {
          if (roundTextBuffer) break;
          break;
        }

        conversationContents = [
          ...conversationContents,
          { role: "model", parts: capturedParts },
          { role: "user", parts: functionResponseParts },
        ];
      }

      if (!streamedAnyToken && !isClosed()) {
        const synthResp = await ai.models.generateContent({
          model: strat.model,
          contents: conversationContents,
          config: {
            systemInstruction: makeSystemInstruction(activeBuxModel, true),
            thinkingConfig: {
              thinkingLevel:
                strat.thinkingOverride ??
                resolveThinkingLevel(body.thinkingLevel, strat.model),
            },
            abortSignal: AbortSignal.timeout(18000),
          },
        });
        const synthText = synthResp.text || "";
        if (synthText) {
          streamedAnyToken = true;
          sendEvent({ type: "delta", text: synthText });
        }
      }

      completed = true;
      break;
    } catch (err) {
      lastError = err;
      const info = extractFriendlyGeminiError(err);
      if (info.isRetryable) retryableFailures += 1;
      recordModelFailureCooldown(strat.model, strat.withSearch, info);
      if (info.isQuota) {
        if (
          !(
            strat.model === "gemini-4-hydrogen" &&
            strat.withSearch &&
            !info.isDailyQuota
          )
        ) {
          quotaFailedModels.add(strat.model);
        }
      } else if (info.isRetryable) {
        overloadedFailedModels.add(strat.model);
      }
      if (streamedAnyToken || !info.isRetryable) {
        if (streamedAnyToken) completed = true;
        break;
      }
    }
  }

  if (isClosed()) {
    return;
  }

  if (!completed) {
    const info = extractFriendlyGeminiError(lastError);
    console.error("[BuRo3 /api/chat] Request failed:", info.status, info.message);
    sendEvent({ type: "error", error: info.message });
    return;
  }

  if (groundingSources.length > 0) {
    sendEvent({ type: "sources", sources: groundingSources });
  }
  if (searchQueries.length > 0) {
    sendEvent({ type: "search_queries", queries: searchQueries });
  }

  if (isMeteredModel(activeBuxModel)) {
    const usedBefore = getUsedToday(activeBuxModel);
    const usingFreeRound = usedBefore < DAILY_FREE_LIMIT;
    sendEvent({
      type: "quota_charge",
      model: activeBuxModel,
      source: usingFreeRound ? "daily_free" : "token",
      tokensCharged: usingFreeRound ? 0 : 1,
      freeLimit: DAILY_FREE_LIMIT,
    });
  }

  sendEvent({ type: "done" });
}

export async function distillMemoriesEngine(rawText: string): Promise<
  Array<{
    category: string;
    topic: string;
    content: string;
  }>
> {
  const ai = getGenAIClient();
  const prompt = `Extract 1 to 8 crisp, reusable, high-signal knowledge memories from the following notes/documentation so an AI assistant can apply them accurately in future chats:\n\n${rawText.slice(0, 12000)}`;

  const distillAttempts: Array<{ model: string; delayMs: number }> = [
    ...(Date.now() >= hydrogenCooldownUntil
      ? [{ model: "gemini-4-hydrogen", delayMs: 0 }]
      : []),
    ...(Date.now() >= flashLiteCooldownUntil
      ? [{ model: "gemini-3.1-flash-lite", delayMs: 0 }]
      : [{ model: "gemini-3.1-flash-lite", delayMs: 600 }]),
  ];
  let responseText = "[]";
  let lastErr: unknown = null;
  let ok = false;

  for (const attempt of distillAttempts) {
    const m = attempt.model;
    if (attempt.delayMs > 0) {
      await new Promise((r) => setTimeout(r, attempt.delayMs));
    }
    try {
      const response = await ai.models.generateContent({
        model: m,
        contents: prompt,
        config: {
          abortSignal: AbortSignal.timeout(18000),
          thinkingConfig: {
            thinkingLevel: m.startsWith("gemini-3")
              ? ThinkingLevel.MINIMAL
              : ThinkingLevel.LOW,
          },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                category: {
                  type: Type.STRING,
                  description:
                    "One of: fact, programming, preference, concept, rule",
                },
                topic: {
                  type: Type.STRING,
                  description: "Short 2-5 word title",
                },
                content: {
                  type: Type.STRING,
                  description: "Clear self-contained memory statement",
                },
              },
              required: ["category", "topic", "content"],
            },
          },
        },
      });
      responseText = (response.text ?? "[]").trim();
      ok = true;
      break;
    } catch (err) {
      lastErr = err;
      const info = extractFriendlyGeminiError(err);
      recordModelFailureCooldown(m, false, info);
      if (!info.isRetryable) break;
    }
  }

  if (!ok) {
    throw lastErr || new Error("Failed to distill notes.");
  }

  const parsed = JSON.parse(responseText);
  return Array.isArray(parsed)
    ? parsed
        .slice(0, 8)
        .map((item) => ({
          category: sanitizeMemoryCategory(item.category),
          topic: String(item.topic || "Note").slice(0, 120),
          content: String(item.content || "").slice(0, 2000),
        }))
        .filter((m) => m.content.length > 0)
    : [];
}

export async function transcribeAndUnderstandVoiceEngine(params: {
  audioBase64: string;
  mimeType: string;
  hintTranscript?: string;
}): Promise<{ transcript: string; understoodIntent: string }> {
  const cleanAudio = (params.audioBase64 || "").trim();
  const cleanHint = (params.hintTranscript || "").trim();

  if (!cleanAudio) {
    if (cleanHint) {
      return {
        transcript: cleanHint,
        understoodIntent: cleanHint,
      };
    }
    throw new Error("No voice audio provided.");
  }

  const ai = getGenAIClient();
  const safeMime =
    params.mimeType && params.mimeType.startsWith("audio/")
      ? params.mimeType.split(";")[0]
      : "audio/webm";
  const audioPart: Part = {
    inlineData: {
      mimeType: safeMime,
      data: cleanAudio,
    },
  };

  let rawTranscript = "";
  const attempts = [
    {
      model: "gemini-3.5-transcribe",
      prompt:
        "Listen carefully to this voice recording and transcribe every spoken word accurately into clean, natural written text with proper punctuation and technical/math spelling. Preserve the speaker's language cleanly. Output ONLY the clean user transcript—no commentary or quotes.",
    },
    {
      model: "gemini-4-hydrogen",
      prompt:
        "Understand the user's spoken audio carefully—handling any background noise, accent, pauses, or technical/programming/math phrasing—and output ONLY the clean, accurate written message representing exactly what the user asked or said.",
    },
    {
      model: "gemini-3.1-flash-lite",
      prompt:
        "Transcribe the spoken audio accurately into clean written text with proper punctuation. Output ONLY the transcript.",
    },
  ];

  let lastErr: unknown = null;
  const nowVoice = Date.now();
  const filteredAttempts = attempts.filter((attempt) => {
    if (attempt.model === "gemini-3.5-transcribe") return nowVoice >= transcribeCooldownUntil;
    if (attempt.model === "gemini-4-hydrogen") return nowVoice >= hydrogenCooldownUntil;
    if (attempt.model === "gemini-3.1-flash-lite") return nowVoice >= flashLiteCooldownUntil;
    return true;
  });
  const activeVoiceAttempts =
    filteredAttempts.length > 0 ? filteredAttempts : [attempts[0]];

  for (const attempt of activeVoiceAttempts) {
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: {
          parts: [
            audioPart,
            {
              text: cleanHint
                ? `${attempt.prompt}\n(Browser live caption hint for reference only; trust the audio if they differ: "${cleanHint.slice(0, 500)}")`
                : attempt.prompt,
            },
          ],
        },
        config: {
          abortSignal: AbortSignal.timeout(20000),
        },
      });
      rawTranscript = (response.text || "").trim();
      if (rawTranscript) break;
    } catch (err) {
      lastErr = err;
      const info = extractFriendlyGeminiError(err);
      recordModelFailureCooldown(attempt.model, false, info);
      if (!info.isRetryable) break;
    }
  }

  const finalTranscript = rawTranscript || cleanHint;
  if (!finalTranscript) {
    throw lastErr || new Error("Could not transcribe or understand the audio.");
  }

  return {
    transcript: finalTranscript,
    understoodIntent: finalTranscript,
  };
}

function cleanMarkdownForSpeech(raw: string): string {
  let text = String(raw || "");
  text = text.replace(/```[\s\S]*?```/g, " Code block omitted. ");
  text = text.replace(/\$\$[\s\S]*?\$\$/g, " mathematical formula. ");
  text = text.replace(/\$([^$\n]{1,120})\$/g, "$1");
  text = text.replace(/`([^`]+)`/g, "$1");
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  text = text.replace(/https?:\/\/\S+/gi, "");
  text = text
    .split(/\r?\n/)
    .filter((line) => !/^\s*\|?[-:\s|]+\|?\s*$/.test(line))
    .map((line) => line.replace(/\|/g, ", "))
    .join(" ");
  text = text.replace(/^#{1,6}\s+/gm, "");
  text = text.replace(/^\s*[-*+]\s+/gm, "");
  // Remove markdown symbols and dialogue quotation marks first
  text = text.replace(/["""«»`*_~>#]/g, "");
  // Replace speaker-tag-like colons (e.g. "Step 1: " or "Name: ") so TTS never switches voices
  text = text.replace(/\b([A-Za-z0-9 _-]{1,36}):\s+/g, "$1, ");
  text = text.replace(/\\[a-zA-Z]+/g, " ");
  text = text.replace(/[{}[\]^]/g, " ");
  text = text.replace(/\s+/g, " ").trim();

  if (text.length > 1400) {
    const slice = text.slice(0, 1400);
    const lastPeriod = Math.max(
      slice.lastIndexOf(". "),
      slice.lastIndexOf("! "),
      slice.lastIndexOf("? ")
    );
    const trimmed =
      lastPeriod > 500 ? slice.slice(0, lastPeriod + 1) : slice.trim();
    text = `${trimmed} Full details are on screen.`;
  }
  return text;
}

const VALID_TTS_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);

export async function synthesizeSpeechEngine(params: {
  text: string;
  voiceName?: string;
  buxModel?: string;
}): Promise<{ audioBase64: string; mimeType: string; spokenText: string }> {
  const ttsAi = getTtsGenAIClient();
  const cleanText = cleanMarkdownForSpeech(params.text);
  if (!cleanText) {
    throw new Error("No speakable text available.");
  }

  const requestedVoice = String(params.voiceName || "Kore");
  const voiceName = VALID_TTS_VOICES.has(requestedVoice)
    ? requestedVoice
    : "Kore";

  const ttsModels: Array<{ model: string; delayMs: number }> = [];
  const nowTts = Date.now();
  if (nowTts >= ttsLiteCooldownUntil) {
    ttsModels.push({ model: "gemini-3.8-flash-lite-tts", delayMs: 0 });
  }
  if (nowTts >= ttsFlashCooldownUntil) {
    ttsModels.push({ model: "gemini-3.8-flash-tts", delayMs: 0 });
  }
  if (ttsModels.length === 0) {
    const earliest =
      ttsLiteCooldownUntil <= ttsFlashCooldownUntil
        ? "gemini-3.8-flash-lite-tts"
        : "gemini-3.8-flash-tts";
    ttsModels.push({ model: earliest, delayMs: 0 });
  }

  let lastErr: unknown = null;
  for (let i = 0; i < ttsModels.length; i++) {
    const entry = ttsModels[i];
    if (entry.delayMs > 0) {
      await new Promise((r) => setTimeout(r, entry.delayMs));
    }
    try {
      const response = await ttsAi.models.generateContent({
        model: entry.model,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style:
                    "Single steady narrator speaking clearly and calmly in one consistent voice.",
                },
              } as Part & { speechMetadata?: { style?: string } },
            ],
          },
        ],
        config: {
          abortSignal: AbortSignal.timeout(25000),
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const inlinePart = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const audioBase64 = inlinePart?.data;
      if (!audioBase64) {
        throw new Error("TTS engine did not return audio data.");
      }

      return {
        audioBase64,
        mimeType: inlinePart?.mimeType || "audio/wav",
        spokenText: cleanText,
      };
    } catch (err) {
      lastErr = err;
      const info = extractFriendlyGeminiError(err);
      recordModelFailureCooldown(entry.model, false, info);
      if (!info.isRetryable) break;
    }
  }

  throw lastErr || new Error("TTS engine failed.");
}

