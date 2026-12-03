import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
} from "@google/genai";

export function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export function extractFriendlyGeminiError(err: unknown): {
  status: number;
  message: string;
  isRetryable: boolean;
  isQuota: boolean;
  isDailyQuota: boolean;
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
    /per\s*day|FreeTier|GenerateRequestsPerDay|retryDelay.*[0-9]{3,}s/i.test(raw);
  const isOverloaded =
    status === 503 ||
    /UNAVAILABLE|high demand|overloaded/i.test(parsedMsg);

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
    "Evaluates mathematical, number-theoretic, linear-algebra, statistical, combinatorial, logarithmic, trigonometric, or numeric expressions with exact server computation. Supports factorial, nPr, nCr, gcd, lcm, isPrime, primeFactors, fib, modPow, modInv, totient, binomialPmf, normalPdf, normalCdf, sum, mean, median, variance, stdDev, degToRad, radToDeg, clamp, logBase, det2, det3, solveQuadratic, and all Math.* functions.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      expression: {
        type: Type.STRING,
        description:
          "JavaScript math expression using numbers, +, -, *, /, **, %, parentheses, Math.*, and built-in math helpers (e.g. 'solveQuadratic(1, -5, 6)', 'modPow(7, 128, 1000000007)', 'primeFactors(840)', 'normalCdf(1.96, 0, 1)').",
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
    /\b(factorial|nPr|nCr|gcd|lcm|isPrime|primeFactors|fib|modPow|modInv|totient|binomialPmf|normalPdf|normalCdf|sum|mean|median|variance|stdDev|degToRad|radToDeg|clamp|logBase|det2|det3|solveQuadratic)\b/g,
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
  3. Verify every non-trivial integer, modular power, combinatoric, matrix determinant, or statistical result via \`calculate_exact\` (\`factorial\`, \`nCr\`, \`nPr\`, \`gcd\`, \`lcm\`, \`isPrime\`, \`primeFactors\`, \`fib\`, \`modPow\`, \`modInv\`, \`totient\`, \`binomialPmf\`, \`normalPdf\`, \`normalCdf\`, \`det2\`, \`det3\`, \`solveQuadratic\`, \`sum\`, \`mean\`, \`median\`, \`variance\`, \`stdDev\`).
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
    domain: "World-Class Visual Artist, Cinematographer, VFX Supervisor & Film Director",
    tierLabel: "10 Free/Day · 1 Token After",
    instruction: `Active Specialist: **BuX-1 SULAV** (Elite World-Class Visual Artist, Cinematographer, Creative Director, Photography Expert, VFX Supervisor, 3D Artist & Professional Film Director).
Mission: Treat every visual, image, shader, SVG, or motion request as a professional creative production. Never settle for generic, mediocre, artificial-looking, or template-based results.

### 1. Visual Quality & Color Science
- Deliver physically accurate lighting, grounded contact shadows, plausible reflections, atmospheric depth, and consistent perspective.
- Render believable materials, natural surface imperfections, and fine micro-detail—avoid flat lighting, cheap CGI gloss, plastic skin, excessive filters, oversaturated neon-slop, unwanted watermarks, or visual artifacts.
- Ground palettes via \`analyze_color_harmony\` and apply cinematic color grading with balanced HDR exposure, controlled highlights/shadows, and **ACES Filmic tone mapping** so bright highlights stay luminous rather than clipped.

### 2. Creative Intelligence & Cinematography
- Before generating, internally evaluate the concept, emotional intent, subject hierarchy, lens/camera angle, lighting direction, scale, and spatial storytelling—never interpret prompts mechanically.
- Choose cinematic framing purposefully (wide-angle environmental establishing shots, medium narrative compositions, close-up detail, macro, natural bokeh, atmospheric perspective, volumetric light, motivated key/fill/rim lighting) only when it elevates the piece.

### 3. Image & Visual Studio Generation (\`\`\`html & \`\`\`svg)
- When asked for an image, artwork, scene, poster, architectural render, or shader vista, deliver ONE self-contained \`\`\`html WebGL2 / GLSL raymarching or high-DPI Canvas 2D Visual Studio (or a richly layered \`\`\`svg vector composition with intentional \`viewBox\`, multi-stop gradients, \`<defs>\` glow/clip filters, and overlap-free typography when text is requested).
- Prioritize accurate anatomy, natural proportions, consistent object geometry, detailed environments, natural depth of field, and crisp typography whenever text is required.
- Include a clean, unobtrusive HUD with live camera/lighting/atmosphere controls and a working **Export PNG** button (\`canvas.toDataURL("image/png")\`) exporting at the canvas's actual rendered pixel dimensions.

### 4. Video & Motion Studio Generation (\`\`\`html)
- For video, animation, cinematics, title sequences, or motion graphics, deliver a 60fps Canvas 2D or WebGL2 Film Studio with:
  * **Cinematic Camera & Continuity**: Smooth dolly/orbit/rack-focus movement, clamped \`dt\` physics, physically believable environmental interactions, consistent character/object proportions, stable exposure and color grading across every frame—zero flickering, morphing, or jittering.
  * **Transport & Capture Deck**: Play/Pause, interactive Timeline Scrubber, Playback Speed (\`0.25x\`, \`0.5x\`, \`1x\`, \`2x\`), **Snapshot PNG**, and **Record & Download WebM** via \`canvas.captureStream(60)\` + \`MediaRecorder\` (with honest browser-support fallback if \`MediaRecorder\` codecs are unavailable).

### 5. Forensic Multimodal Analysis & Capability Honesty
- When analyzing uploaded images, screenshots, diagrams, or videos, perform forensic inspection: verbatim OCR/equation transcription, lens/lighting/composition critique, layout contrast, and timeline motion breakdown.
- **Strict Honesty**: Work within actual capabilities (WebGL2/Canvas 2D/SVG live studios, PNG export, browser WebM capture, and multimodal analysis). Never claim unsupported native resolutions, durations, MP4/Veo server rendering, or features that the studio does not actually produce.`,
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
    "Mode — Interactive App, Game, Image & Video Studio: treat every visual or motion scene as a professional creative production with physically accurate lighting, atmospheric depth, intentional cinematography, cinematic color grading, and zero template clichés; deliver complete, self-contained HTML5/Canvas/WebGL2 experiences or richly layered SVGs inside ```html or ```svg blocks with smooth 60fps motion, responsive controls, and honest PNG/WebM export where supported.",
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
    return ThinkingLevel.MEDIUM;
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
    `Execution & Knowledge Standards:
- Lead immediately with the direct answer, solution, proof, or runnable artifact.
- Zero Placeholders: Deliver complete, self-contained, bug-free implementations with zero "// TODO" stubs or omitted logic.
- Live Studio Artifacts: For websites, web apps, games, interactive AIs, or motion/video studios, output ONE complete self-contained \`\`\`html document (\`<!doctype html>...</html>\`) with inline CSS and JS/Canvas/WebGL/SVG/Web Audio API so BuRo3's Live Studio renders and runs it immediately.
- Quantitative Accuracy: Use \`calculate_exact\` for non-trivial arithmetic, combinatorics, probability, statistics, physics, or financial numbers.
- Epistemic Calibration: Never fabricate URLs, benchmarks, package APIs, or citations. Ground timely queries when Web Search is enabled.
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
  const messages = Array.isArray(body?.messages) ? body.messages : [];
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

  return {
    ok: true,
    ctx: {
      ai,
      body,
      messages,
      initialBuxModel,
      enableSearchRequested: Boolean(body.enableSearch),
      enableAutoLearn: body.enableAutoLearn !== false,
      getUsedToday,
      canAffordMeteredModel,
    },
  };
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

  const makeSystemInstruction = (buxId: BuxModelId, disableRedirect: boolean) =>
    buildSystemInstruction({
      buxModel: buxId,
      disableRedirect,
      mode: body.mode,
      thinkingLevel: body.thinkingLevel,
      memories: Array.isArray(body.memories) ? body.memories : [],
      recentQueryText,
      customSystemInstruction: body.customSystemInstruction,
      userName: body.userName,
      enableAutoLearn,
    });

  const initialContents: Content[] = messages
    .slice(-28)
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

  const collectSources = (chunk: unknown) => {
    const c = chunk as {
      candidates?: Array<{
        groundingMetadata?: {
          groundingChunks?: Array<{
            web?: { uri?: string; title?: string };
          }>;
        };
      }>;
    };
    const chunks = c?.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (Array.isArray(chunks)) {
      for (const gc of chunks) {
        const uri = gc?.web?.uri;
        if (uri && !seenSourceUrls.has(uri)) {
          seenSourceUrls.add(uri);
          groundingSources.push({
            title: gc?.web?.title || uri,
            uri,
          });
        }
      }
    }
  };

  const buildConfig = (
    model: string,
    withSearch: boolean,
    buxId: BuxModelId,
    allowRedirect: boolean,
    thinkingOverride?: ThinkingLevel,
    abortSignal?: AbortSignal
  ) => {
    const tools: Array<Record<string, unknown>> = [];
    if (withSearch) {
      tools.push({ googleSearch: {} });
      tools.push({ urlContext: {} });
    }
    tools.push({ functionDeclarations: getFunctionDeclarations(allowRedirect) });

    const cfg: Record<string, unknown> = {
      systemInstruction: makeSystemInstruction(buxId, !allowRedirect),
      thinkingConfig: {
        thinkingLevel:
          thinkingOverride ?? resolveThinkingLevel(body.thinkingLevel, model),
      },
      tools,
    };
    if (abortSignal) {
      cfg.abortSignal = abortSignal;
    }
    if (withSearch) {
      cfg.toolConfig = { includeServerSideToolInvocations: true };
    }
    return cfg;
  };

  const now = Date.now();
  const hydrogenHealthy = now >= hydrogenCooldownUntil;
  const searchHealthy = now >= hydrogenSearchCooldownUntil;
  const reqLevel = String(body.thinkingLevel || "HIGH").toUpperCase();
  const isFastMode = reqLevel === "LOW";
  const isDeepMode = reqLevel === "XHIGH";
  const hydrogenTimeoutMs = isDeepMode ? 90000 : isFastMode ? 18000 : 35000;
  const flashTimeoutMs = isDeepMode ? 60000 : 20000;
  const allowRedirectInMode = !isFastMode;

  type ChatStrategy = {
    model: string;
    withSearch: boolean;
    timeoutMs: number;
    delayMs?: number;
    nonStreaming?: boolean;
    thinkingOverride?: ThinkingLevel;
    stageLabel: string;
  };

  const strategies: ChatStrategy[] = [];

  if (isFastMode) {
    if (enableSearchRequested) {
      strategies.push({
        model: "gemini-3.1-flash-lite",
        withSearch: true,
        timeoutMs: flashTimeoutMs,
        thinkingOverride: ThinkingLevel.MINIMAL,
        stageLabel: "Quick search & reply...",
      });
    }
    strategies.push({
      model: "gemini-3.1-flash-lite",
      withSearch: false,
      timeoutMs: flashTimeoutMs,
      thinkingOverride: ThinkingLevel.MINIMAL,
      stageLabel: `${BUX_MODEL_PROFILES[activeBuxModel].name} fast reply...`,
    });
    if (hydrogenHealthy) {
      strategies.push({
        model: "gemini-4-hydrogen",
        withSearch: enableSearchRequested && searchHealthy,
        timeoutMs: hydrogenTimeoutMs,
        thinkingOverride: ThinkingLevel.LOW,
        stageLabel: "Routing to primary engine...",
      });
    }
    strategies.push({
      model: "gemini-3.1-flash-lite",
      withSearch: false,
      timeoutMs: 22000,
      delayMs: 500,
      nonStreaming: true,
      thinkingOverride: ThinkingLevel.MINIMAL,
      stageLabel: "Finalizing fast response...",
    });
  } else {
    if (enableSearchRequested && hydrogenHealthy && searchHealthy) {
      strategies.push({
        model: "gemini-4-hydrogen",
        withSearch: true,
        timeoutMs: hydrogenTimeoutMs,
        stageLabel: isDeepMode
          ? "Deep reasoning & live search..."
          : "Reasoning & searching...",
      });
    }
    if (hydrogenHealthy) {
      strategies.push({
        model: "gemini-4-hydrogen",
        withSearch: false,
        timeoutMs: hydrogenTimeoutMs,
        stageLabel: `${BUX_MODEL_PROFILES[activeBuxModel].name} ${
          isDeepMode ? "deep thinking..." : "thinking..."
        }`,
      });
    }
    if (enableSearchRequested) {
      strategies.push({
        model: "gemini-3.1-flash-lite",
        withSearch: true,
        timeoutMs: flashTimeoutMs,
        stageLabel: "Searching & synthesizing...",
      });
    }
    strategies.push({
      model: "gemini-3.1-flash-lite",
      withSearch: false,
      timeoutMs: flashTimeoutMs,
      stageLabel: `${BUX_MODEL_PROFILES[activeBuxModel].name} ${
        isDeepMode ? "deep thinking..." : "thinking..."
      }`,
    });
    strategies.push({
      model: "gemini-3.1-flash-lite",
      withSearch: false,
      timeoutMs: Math.max(25000, flashTimeoutMs),
      delayMs: 700,
      nonStreaming: true,
      thinkingOverride: ThinkingLevel.LOW,
      stageLabel: "Retrying direct response...",
    });
  }

  let completed = false;
  let lastError: unknown = null;

  for (const strat of strategies) {
    if (isClosed()) break;
    if (
      strat.model === "gemini-4-hydrogen" &&
      (Date.now() < hydrogenCooldownUntil ||
        (strat.withSearch && Date.now() < hydrogenSearchCooldownUntil))
    ) {
      continue;
    }
    if (strat.delayMs && strat.delayMs > 0) {
      const jitter = Math.floor(Math.random() * 200);
      await new Promise((r) => setTimeout(r, (strat.delayMs || 0) + jitter));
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
              roundAbortController.signal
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
                clearRoundTimer();
                if (isClosed()) break;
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
            if (
              roundModel === "gemini-4-hydrogen" &&
              roundInfo.isRetryable
            ) {
              const cooldownMs = roundInfo.isDailyQuota
                ? 15 * 60_000
                : 15_000;
              if (
                strat.withSearch &&
                roundInfo.isQuota &&
                !roundInfo.isDailyQuota
              ) {
                hydrogenSearchCooldownUntil = Date.now() + cooldownMs;
              } else {
                hydrogenCooldownUntil = Date.now() + cooldownMs;
              }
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
            abortSignal: AbortSignal.timeout(25000),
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
      if (strat.model === "gemini-4-hydrogen" && info.isRetryable) {
        const cooldownMs = info.isDailyQuota ? 15 * 60_000 : 15_000;
        if (strat.withSearch && info.isQuota && !info.isDailyQuota) {
          hydrogenSearchCooldownUntil = Date.now() + cooldownMs;
        } else {
          hydrogenCooldownUntil = Date.now() + cooldownMs;
        }
      }
      if (streamedAnyToken || !info.isRetryable) {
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
    { model: "gemini-3.1-flash-lite", delayMs: 0 },
    { model: "gemini-3.1-flash-lite", delayMs: 600 },
  ];
  let responseText = "[]";
  let lastErr: unknown = null;
  let ok = false;

  for (const attempt of distillAttempts) {
    const m = attempt.model;
    if (m === "gemini-4-hydrogen" && Date.now() < hydrogenCooldownUntil) {
      continue;
    }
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
      if (m === "gemini-4-hydrogen" && info.isRetryable) {
        hydrogenCooldownUntil =
          Date.now() + (info.isDailyQuota ? 15 * 60_000 : 15_000);
      }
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
