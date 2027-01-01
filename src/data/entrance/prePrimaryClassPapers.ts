// ═════════════════════════════════════════════════════════════════════════════
// CLASS-WISE PRE-PRIMARY QUESTION PAPERS (NURSERY, LKG, UKG)
// Session 2027-28 · Full Marks: 100 · Time: 1 Hour 30 Minutes
// Offline Crisp SVG Picture Artwork + Kid-Friendly Worksheet Activities
//   - Section A: English (35 Marks)
//   - Section B: हिन्दी (35 Marks)
//   - Section C: Mathematics (30 Marks)
// ═════════════════════════════════════════════════════════════════════════════

export type PrePrimaryClassKey = "NURSERY" | "LKG" | "UKG";

export type PrePrimaryArtKey =
  | "apple"
  | "ball"
  | "cat"
  | "dog"
  | "elephant"
  | "fish"
  | "mango"
  | "kite"
  | "star"
  | "balloon"
  | "sun"
  | "leaf"
  | "flower"
  | "house"
  | "cup"
  | "pencil"
  | "bat"
  | "cap"
  | "hat"
  | "tap"
  | "mat"
  | "pen"
  | "box"
  | "van"
  | "car"
  | "tree"
  | "anar"
  | "aam"
  | "kamal"
  | "gamla"
  | "patang"
  | "machli";

export interface PrePrimaryMissingSeqBlock {
  kind: "missing_seq";
  title: string;
  marks: number;
  tokens: Array<{ value: string; blank?: boolean; answer?: string }>;
  columns?: number;
  fontFamily?: "latin" | "hindi" | "math";
}

export interface PrePrimaryMatchPairsBlock {
  kind: "match_pairs";
  title: string;
  marks: number;
  leftHeader: string;
  rightHeader: string;
  rows: Array<{
    leftText: string;
    leftArt?: PrePrimaryArtKey;
    leftColor?: string;
    rightText: string;
    rightArt?: PrePrimaryArtKey;
    rightColor?: string;
    answerText: string;
  }>;
}

export interface PrePrimaryPicturePromptBlock {
  kind: "picture_prompts";
  title: string;
  marks: number;
  rows: Array<{
    prompt: string;
    art: PrePrimaryArtKey;
    color?: string;
    hint?: string;
    answer: string;
  }>;
  columns?: 1 | 2;
}

export interface PrePrimarySmallCapsBlock {
  kind: "small_caps_map";
  title: string;
  marks: number;
  items: Array<{ capital: string; answer: string }>;
}

export interface PrePrimaryCircleVowelsBlock {
  kind: "circle_vowels";
  title: string;
  marks: number;
  letters: Array<{ letter: string; isVowel: boolean }>;
  answerSummary: string;
}

export interface PrePrimaryJoinWordsBlock {
  kind: "join_words";
  title: string;
  marks: number;
  items: Array<{
    parts: string[];
    art?: PrePrimaryArtKey;
    color?: string;
    answer: string;
  }>;
}

export interface PrePrimaryWordRhymesBlock {
  kind: "rhyming_pair";
  title: string;
  marks: number;
  items: Array<{
    baseWord: string;
    art: PrePrimaryArtKey;
    color?: string;
    answerExamples: string;
  }>;
}

export interface PrePrimaryOppositeMatchBlock {
  kind: "opposite_match";
  title: string;
  marks: number;
  rows: Array<{
    word: string;
    rightWord: string;
    answer: string;
  }>;
}

export interface PrePrimaryCountObjectsBlock {
  kind: "count_objects";
  title: string;
  marks: number;
  items: Array<{
    art: PrePrimaryArtKey;
    color?: string;
    count: number;
    label: string;
  }>;
}

export interface PrePrimaryVisualAddSubBlock {
  kind: "visual_add_sub";
  title: string;
  marks: number;
  items: Array<{
    left: number;
    op: "+" | "-";
    right: number;
    art?: PrePrimaryArtKey;
    color?: string;
    answer: number;
  }>;
}

export interface PrePrimaryBeforeAfterBlock {
  kind: "before_after_between";
  title: string;
  marks: number;
  items: Array<{
    left?: string;
    middle?: string;
    right?: string;
    blankPos: "left" | "middle" | "right";
    answer: string;
  }>;
}

export interface PrePrimaryCompareSignBlock {
  kind: "compare_sign";
  title: string;
  marks: number;
  items: Array<{
    left: number;
    right: number;
    answer: ">" | "<" | "=";
  }>;
}

export interface PrePrimaryMatraWordsBlock {
  kind: "matra_words";
  title: string;
  marks: number;
  items: Array<{
    matraLabel: string;
    art?: PrePrimaryArtKey;
    color?: string;
    sampleAnswer: string;
  }>;
}

export interface PrePrimaryWriteLinesBlock {
  kind: "write_lines";
  title: string;
  marks: number;
  items: Array<{
    prompt: string;
    art?: PrePrimaryArtKey;
    color?: string;
    answer: string;
  }>;
  columns?: 1 | 2;
}

export type PrePrimaryPaperBlock =
  | PrePrimaryMissingSeqBlock
  | PrePrimaryMatchPairsBlock
  | PrePrimaryPicturePromptBlock
  | PrePrimarySmallCapsBlock
  | PrePrimaryCircleVowelsBlock
  | PrePrimaryJoinWordsBlock
  | PrePrimaryWordRhymesBlock
  | PrePrimaryOppositeMatchBlock
  | PrePrimaryCountObjectsBlock
  | PrePrimaryVisualAddSubBlock
  | PrePrimaryBeforeAfterBlock
  | PrePrimaryCompareSignBlock
  | PrePrimaryMatraWordsBlock
  | PrePrimaryWriteLinesBlock;

export interface PrePrimaryPaperSection {
  key: "english" | "hindi" | "math";
  title: string;
  marks: number;
  blocks: PrePrimaryPaperBlock[];
}

export interface PrePrimaryClassPaper {
  classKey: PrePrimaryClassKey;
  classLabel: string;
  examTitle: string;
  session: string;
  timeAllowed: string;
  fullMarks: number;
  sections: PrePrimaryPaperSection[];
}

// ── Crisp Self-Contained Kid-Friendly Vector Artwork (100% Offline SVG) ──────
export function renderPrePrimaryArtSvg(
  art: PrePrimaryArtKey,
  options?: { size?: number; color?: string; bw?: boolean }
): string {
  const size = options?.size ?? 32;
  const bw = Boolean(options?.bw);
  const stroke = "#0f172a";
  const c = (hex: string, bwGray = "#e2e8f0") => (bw ? bwGray : options?.color || hex);

  switch (art) {
    case "apple":
    case "anar":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><path d="M18 9 C18 5, 21 3, 24 3" stroke="${stroke}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M18 8 C22 4, 27 5, 25 9 C22 10, 19 9, 18 8 Z" fill="${bw ? "#cbd5e1" : "#22c55e"}" stroke="${stroke}" stroke-width="1.4"/><path d="M18 10 C11 8, 6 14, 7 21 C8 28, 13 32, 17 31 C18 30.6, 18 30.6, 19 31 C23 32, 28 28, 29 21 C30 14, 25 8, 18 10 Z" fill="${c("#ef4444")}" stroke="${stroke}" stroke-width="1.8"/><path d="M12 16 C11 19, 11 22, 13 24" stroke="#ffffff" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.7"/></svg>`;
    case "mango":
    case "aam":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><path d="M19 6 L21 2" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/><path d="M19 6 C23 3, 27 5, 25 8 C22 9, 20 8, 19 6 Z" fill="${bw ? "#cbd5e1" : "#22c55e"}" stroke="${stroke}" stroke-width="1.3"/><path d="M18 7 C26 7, 29 14, 26 23 C23 30, 14 33, 10 28 C7 25, 11 21, 11 16 C11 11, 13 7, 18 7 Z" fill="${c("#f59e0b")}" stroke="${stroke}" stroke-width="1.8"/></svg>`;
    case "ball":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><circle cx="18" cy="18" r="13.5" fill="${c("#38bdf8")}" stroke="${stroke}" stroke-width="1.8"/><path d="M6 14 Q18 20 30 14" fill="none" stroke="${stroke}" stroke-width="1.5"/><path d="M6 22 Q18 16 30 22" fill="none" stroke="${stroke}" stroke-width="1.5"/><line x1="18" y1="4.5" x2="18" y2="31.5" stroke="${stroke}" stroke-width="1.5"/></svg>`;
    case "cat":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><polygon points="8,14 10,5 16,10" fill="${c("#fb923c")}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/><polygon points="28,14 26,5 20,10" fill="${c("#fb923c")}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/><circle cx="18" cy="20" r="11" fill="${c("#fed7aa", "#f1f5f9")}" stroke="${stroke}" stroke-width="1.8"/><circle cx="14" cy="18" r="1.7" fill="${stroke}"/><circle cx="22" cy="18" r="1.7" fill="${stroke}"/><polygon points="18,20 16,22.5 20,22.5" fill="#ec4899"/><path d="M15 24 Q18 26.5 21 24" fill="none" stroke="${stroke}" stroke-width="1.4" stroke-linecap="round"/><line x1="6" y1="20" x2="11" y2="20.5" stroke="${stroke}" stroke-width="1.2"/><line x1="6" y1="23" x2="11" y2="22" stroke="${stroke}" stroke-width="1.2"/><line x1="25" y1="20.5" x2="30" y2="20" stroke="${stroke}" stroke-width="1.2"/><line x1="25" y1="22" x2="30" y2="23" stroke="${stroke}" stroke-width="1.2"/></svg>`;
    case "dog":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><ellipse cx="8" cy="18" rx="4" ry="8" fill="${bw ? "#94a3b8" : "#92400e"}" stroke="${stroke}" stroke-width="1.6"/><ellipse cx="28" cy="18" rx="4" ry="8" fill="${bw ? "#94a3b8" : "#92400e"}" stroke="${stroke}" stroke-width="1.6"/><circle cx="18" cy="19" r="10.5" fill="${c("#d97706", "#e2e8f0")}" stroke="${stroke}" stroke-width="1.8"/><circle cx="14" cy="17" r="1.7" fill="${stroke}"/><circle cx="22" cy="17" r="1.7" fill="${stroke}"/><ellipse cx="18" cy="21" rx="2.6" ry="2" fill="${stroke}"/><path d="M15 25 Q18 27 21 25" fill="none" stroke="${stroke}" stroke-width="1.4" stroke-linecap="round"/></svg>`;
    case "elephant":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><ellipse cx="8" cy="17" rx="5.5" ry="8" fill="${bw ? "#cbd5e1" : "#94a3b8"}" stroke="${stroke}" stroke-width="1.6"/><ellipse cx="28" cy="17" rx="5.5" ry="8" fill="${bw ? "#cbd5e1" : "#94a3b8"}" stroke="${stroke}" stroke-width="1.6"/><circle cx="18" cy="17" r="9.5" fill="${bw ? "#e2e8f0" : "#cbd5e1"}" stroke="${stroke}" stroke-width="1.8"/><path d="M16 22 C16 28, 20 31, 24 29 C25 28.5, 25 26.5, 23 26.5 C21 26.5, 20 24, 20 21" fill="${bw ? "#e2e8f0" : "#cbd5e1"}" stroke="${stroke}" stroke-width="1.7" stroke-linecap="round"/><circle cx="14.5" cy="15.5" r="1.6" fill="${stroke}"/><circle cx="21.5" cy="15.5" r="1.6" fill="${stroke}"/></svg>`;
    case "fish":
    case "machli":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><path d="M4 18 C9 9, 21 9, 26 18 C21 27, 9 27, 4 18 Z" fill="${c("#0ea5e9")}" stroke="${stroke}" stroke-width="1.8"/><polygon points="25,18 33,11 33,25" fill="${c("#38bdf8")}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="11" cy="16" r="1.8" fill="${stroke}"/><path d="M15 13 Q17 18 15 23" fill="none" stroke="#ffffff" stroke-width="1.4"/></svg>`;
    case "kite":
    case "patang":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><polygon points="18,3 30,15 18,28 6,15" fill="${c("#f97316")}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/><line x1="18" y1="3" x2="18" y2="28" stroke="${stroke}" stroke-width="1.4"/><line x1="6" y1="15" x2="30" y2="15" stroke="${stroke}" stroke-width="1.4"/><path d="M18 28 Q14 32 21 34" fill="none" stroke="${stroke}" stroke-width="1.6"/></svg>`;
    case "star":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><polygon points="18,3 22.5,12.5 33,14 25.5,21.5 27.5,32 18,27 8.5,32 10.5,21.5 3,14 13.5,12.5" fill="${c("#facc15")}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
    case "balloon":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><ellipse cx="18" cy="14" rx="9.5" ry="11.5" fill="${c("#a855f7")}" stroke="${stroke}" stroke-width="1.8"/><polygon points="15.5,25.5 20.5,25.5 18,28.5" fill="${c("#a855f7")}" stroke="${stroke}" stroke-width="1.3"/><path d="M18 28.5 Q15 32 19 35" fill="none" stroke="${stroke}" stroke-width="1.5"/></svg>`;
    case "sun":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><circle cx="18" cy="18" r="8" fill="${c("#facc15")}" stroke="${stroke}" stroke-width="1.8"/><g stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"><line x1="18" y1="2" x2="18" y2="6"/><line x1="18" y1="30" x2="18" y2="34"/><line x1="2" y1="18" x2="6" y2="18"/><line x1="30" y1="18" x2="34" y2="18"/><line x1="6.5" y1="6.5" x2="9.5" y2="9.5"/><line x1="26.5" y1="26.5" x2="29.5" y2="29.5"/><line x1="29.5" y1="6.5" x2="26.5" y2="9.5"/><line x1="9.5" y1="26.5" x2="6.5" y2="29.5"/></g></svg>`;
    case "leaf":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><path d="M7 29 C7 13, 16 6, 29 7 C29 20, 22 29, 7 29 Z" fill="${c("#22c55e")}" stroke="${stroke}" stroke-width="1.8"/><path d="M6 30 L24 12" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    case "flower":
    case "kamal":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><circle cx="18" cy="9" r="5" fill="${c("#ec4899")}" stroke="${stroke}" stroke-width="1.5"/><circle cx="27" cy="18" r="5" fill="${c("#ec4899")}" stroke="${stroke}" stroke-width="1.5"/><circle cx="18" cy="27" r="5" fill="${c("#ec4899")}" stroke="${stroke}" stroke-width="1.5"/><circle cx="9" cy="18" r="5" fill="${c("#ec4899")}" stroke="${stroke}" stroke-width="1.5"/><circle cx="18" cy="18" r="4.5" fill="${bw ? "#94a3b8" : "#facc15"}" stroke="${stroke}" stroke-width="1.6"/></svg>`;
    case "house":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><polygon points="4,17 18,5 32,17" fill="${bw ? "#cbd5e1" : "#fb923c"}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/><rect x="8" y="17" width="20" height="14" fill="${c("#fef3c7", "#f8fafc")}" stroke="${stroke}" stroke-width="1.8"/><rect x="15" y="22" width="6" height="9" fill="${bw ? "#94a3b8" : "#78350f"}" stroke="${stroke}" stroke-width="1.5"/></svg>`;
    case "cup":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><path d="M7 11 H25 V23 C25 29, 7 29, 7 23 Z" fill="${c("#f43f5e")}" stroke="${stroke}" stroke-width="1.8"/><path d="M25 13 H28.5 C31 13, 31 21, 28.5 21 H25" fill="none" stroke="${stroke}" stroke-width="1.8"/></svg>`;
    case "pencil":
    case "pen":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><polygon points="6,30 8.5,21.5 24,6 30,12 14.5,27.5" fill="${c("#eab308")}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/><line x1="21" y1="9" x2="27" y2="15" stroke="${stroke}" stroke-width="1.6"/></svg>`;
    case "bat":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><rect x="16" y="4" width="4" height="9" rx="1.5" fill="${stroke}"/><rect x="13" y="12" width="10" height="20" rx="3" fill="${c("#d97706")}" stroke="${stroke}" stroke-width="1.8"/></svg>`;
    case "cap":
    case "hat":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><path d="M8 22 C8 13, 13 9, 18 9 C23 9, 28 13, 28 22 Z" fill="${c("#3b82f6")}" stroke="${stroke}" stroke-width="1.8"/><path d="M5 22 H33 C33 25, 29 26, 25 25 H5 Z" fill="${c("#1d4ed8", "#cbd5e1")}" stroke="${stroke}" stroke-width="1.6"/></svg>`;
    case "tap":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><path d="M6 16 H22 V21 H14 V24 H10 V20 H6 Z" fill="${c("#94a3b8")}" stroke="${stroke}" stroke-width="1.7" stroke-linejoin="round"/><line x1="15" y1="10" x2="15" y2="16" stroke="${stroke}" stroke-width="2"/><line x1="10" y1="10" x2="20" y2="10" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/><path d="M12 27 C12 27, 9.5 31, 12 32.5 C14.5 31, 12 27, 12 27 Z" fill="${bw ? "#cbd5e1" : "#38bdf8"}" stroke="${stroke}" stroke-width="1.2"/></svg>`;
    case "mat":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><polygon points="6,24 12,12 30,12 24,24" fill="${c("#f97316")}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/><line x1="10" y1="16" x2="28" y2="16" stroke="#fff" stroke-width="1.2"/><line x1="8" y1="20" x2="26" y2="20" stroke="#fff" stroke-width="1.2"/></svg>`;
    case "box":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><polygon points="18,5 30,11 18,17 6,11" fill="${c("#fcd34d")}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/><polygon points="6,11 18,17 18,31 6,25" fill="${c("#f59e0b")}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/><polygon points="30,11 18,17 18,31 30,25" fill="${c("#d97706")}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
    case "van":
    case "car":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><path d="M5 19 L9 11 H26 L31 19 V26 H5 Z" fill="${c("#3b82f6")}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/><rect x="10" y="13" width="6" height="5" fill="#fff" stroke="${stroke}" stroke-width="1.2"/><rect x="18" y="13" width="7" height="5" fill="#fff" stroke="${stroke}" stroke-width="1.2"/><circle cx="11" cy="27" r="3.2" fill="${stroke}"/><circle cx="25" cy="27" r="3.2" fill="${stroke}"/></svg>`;
    case "tree":
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><rect x="15" y="21" width="6" height="11" fill="${bw ? "#94a3b8" : "#78350f"}" stroke="${stroke}" stroke-width="1.5"/><circle cx="18" cy="14" r="9" fill="${c("#22c55e")}" stroke="${stroke}" stroke-width="1.8"/><circle cx="12" cy="16" r="6" fill="${c("#22c55e")}" stroke="${stroke}" stroke-width="1.6"/><circle cx="24" cy="16" r="6" fill="${c("#22c55e")}" stroke="${stroke}" stroke-width="1.6"/></svg>`;
    case "gamla":
    default:
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><polygon points="10,18 26,18 23,31 13,31" fill="${c("#ea580c")}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/><rect x="8" y="15" width="20" height="4" rx="1" fill="${c("#c2410c", "#cbd5e1")}" stroke="${stroke}" stroke-width="1.5"/><path d="M18 15 V7 M18 12 C13 10, 12 7, 16 7 M18 11 C23 9, 24 6, 20 6" stroke="${bw ? "#475569" : "#16a34a"}" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>`;
  }
}

// ── Section Header Decorative Corner Artwork (Caterpillar / Inkpot / Balloons) ─
export function renderPrePrimarySectionCornerArtSvg(
  sectionKey: "english" | "hindi" | "math",
  options?: { bw?: boolean }
): string {
  const bw = Boolean(options?.bw);
  const stroke = "#0f172a";
  if (sectionKey === "english") {
    return `<svg width="96" height="30" viewBox="0 0 96 30" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="5" width="12" height="12" rx="2" fill="${bw ? "#e2e8f0" : "#fde047"}" stroke="${stroke}" stroke-width="1.2"/>
      <text x="10" y="14" font-size="8.5" font-weight="900" text-anchor="middle" fill="${stroke}">A</text>
      <rect x="18" y="3" width="12" height="12" rx="2" fill="${bw ? "#cbd5e1" : "#93c5fd"}" stroke="${stroke}" stroke-width="1.2"/>
      <text x="24" y="12" font-size="8.5" font-weight="900" text-anchor="middle" fill="${stroke}">B</text>
      <rect x="32" y="6" width="12" height="12" rx="2" fill="${bw ? "#f1f5f9" : "#f9a8d4"}" stroke="${stroke}" stroke-width="1.2"/>
      <text x="38" y="15" font-size="8.5" font-weight="900" text-anchor="middle" fill="${stroke}">C</text>
      <circle cx="56" cy="20" r="5" fill="${bw ? "#cbd5e1" : "#4ade80"}" stroke="${stroke}" stroke-width="1.2"/>
      <circle cx="65" cy="19" r="5" fill="${bw ? "#e2e8f0" : "#22c55e"}" stroke="${stroke}" stroke-width="1.2"/>
      <circle cx="74" cy="20" r="5" fill="${bw ? "#cbd5e1" : "#4ade80"}" stroke="${stroke}" stroke-width="1.2"/>
      <circle cx="84" cy="17" r="6" fill="${bw ? "#f1f5f9" : "#facc15"}" stroke="${stroke}" stroke-width="1.3"/>
      <circle cx="86" cy="16" r="1.1" fill="${stroke}"/>
      <path d="M83 11 L81 7 M86 11 L89 7" stroke="${stroke}" stroke-width="1.1" stroke-linecap="round"/>
    </svg>`;
  }
  if (sectionKey === "hindi") {
    return `<svg width="88" height="30" viewBox="0 0 88 30" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="13" width="16" height="13" rx="2.5" fill="${bw ? "#e2e8f0" : "#38bdf8"}" stroke="${stroke}" stroke-width="1.3"/>
      <rect x="11" y="9" width="10" height="4" rx="1" fill="${bw ? "#cbd5e1" : "#1d4ed8"}" stroke="${stroke}" stroke-width="1.2"/>
      <path d="M18 11 L30 3 L32 6 L20 14 Z" fill="${bw ? "#cbd5e1" : "#facc15"}" stroke="${stroke}" stroke-width="1.2"/>
      <text x="50" y="21" font-size="14" font-weight="900" fill="${bw ? "#1e293b" : "#b91c1c"}">अ</text>
      <polygon points="73,6 75,11 80,11.5 76,15 77.5,20 73,17.5 68.5,20 70,15 66,11.5 71,11" fill="${bw ? "#cbd5e1" : "#facc15"}" stroke="${stroke}" stroke-width="1.1"/>
    </svg>`;
  }
  return `<svg width="88" height="30" viewBox="0 0 88 30" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="14" cy="11" rx="6.5" ry="8" fill="${bw ? "#e2e8f0" : "#f87171"}" stroke="${stroke}" stroke-width="1.2"/>
    <path d="M14 19 Q12 24 15 28" fill="none" stroke="${stroke}" stroke-width="1.1"/>
    <ellipse cx="29" cy="9" rx="6.5" ry="8" fill="${bw ? "#cbd5e1" : "#60a5fa"}" stroke="${stroke}" stroke-width="1.2"/>
    <path d="M29 17 Q27 22 30 27" fill="none" stroke="${stroke}" stroke-width="1.1"/>
    <ellipse cx="44" cy="12" rx="6" ry="7.5" fill="${bw ? "#f1f5f9" : "#4ade80"}" stroke="${stroke}" stroke-width="1.2"/>
    <path d="M44 19.5 Q42 24 45 28" fill="none" stroke="${stroke}" stroke-width="1.1"/>
    <text x="64" y="20" font-size="12" font-weight="900" fill="${bw ? "#1e293b" : "#4f46e5"}">123</text>
  </svg>`;
}

// ═════════════════════════════════════════════════════════════════════════════
// 3 COMPLETE 100-MARK ILLUSTRATED CLASS PAPERS (NURSERY · LKG · UKG)
// ═════════════════════════════════════════════════════════════════════════════

export const NURSERY_CLASS_PAPER: PrePrimaryClassPaper = {
  classKey: "NURSERY",
  classLabel: "Nursery",
  examTitle: "Entrance / Assessment Examination — Session 2027–28",
  session: "2027-28",
  timeAllowed: "1 Hour 30 Minutes",
  fullMarks: 100,
  sections: [
    {
      key: "english",
      title: "Section A: English",
      marks: 35,
      blocks: [
        {
          kind: "missing_seq",
          title: "1. Write the missing capital letters (A to Z):",
          marks: 15,
          fontFamily: "latin",
          tokens: [
            { value: "A" },
            { value: "", blank: true, answer: "B" },
            { value: "C" },
            { value: "", blank: true, answer: "D" },
            { value: "E" },
            { value: "", blank: true, answer: "F" },
            { value: "G" },
            { value: "", blank: true, answer: "H" },
            { value: "I" },
            { value: "", blank: true, answer: "J" },
            { value: "K" },
            { value: "", blank: true, answer: "L" },
            { value: "M" },
            { value: "", blank: true, answer: "N" },
            { value: "O" },
            { value: "", blank: true, answer: "P" },
            { value: "Q" },
            { value: "", blank: true, answer: "R" },
            { value: "S" },
            { value: "", blank: true, answer: "T" },
            { value: "U" },
            { value: "", blank: true, answer: "V" },
            { value: "W" },
            { value: "", blank: true, answer: "X" },
            { value: "Y" },
            { value: "", blank: true, answer: "Z" },
          ],
        },
        {
          kind: "match_pairs",
          title: "2. Match the capital letter with the same letter:",
          marks: 10,
          leftHeader: "Column A",
          rightHeader: "Column B",
          rows: [
            { leftText: "B", rightText: "M", answerText: "B → B" },
            { leftText: "D", rightText: "R", answerText: "D → D" },
            { leftText: "M", rightText: "B", answerText: "M → M" },
            { leftText: "P", rightText: "D", answerText: "P → P" },
            { leftText: "R", rightText: "P", answerText: "R → R" },
          ],
        },
        {
          kind: "picture_prompts",
          title: "3. Oral / Picture Recognition (Teacher will ask / Identify & Say):",
          marks: 10,
          columns: 1,
          rows: [
            { prompt: "A for", art: "apple", color: "#ef4444", answer: "Apple" },
            { prompt: "B for", art: "ball", color: "#3b82f6", answer: "Ball" },
            { prompt: "C for", art: "cat", color: "#fb923c", answer: "Cat" },
            { prompt: "D for", art: "dog", color: "#d97706", answer: "Dog" },
            { prompt: "E for", art: "elephant", color: "#94a3b8", answer: "Elephant" },
          ],
        },
      ],
    },
    {
      key: "hindi",
      title: "Section B: हिन्दी",
      marks: 35,
      blocks: [
        {
          kind: "missing_seq",
          title: "1. खाली स्थान भरें (अ से अः तक):",
          marks: 15,
          fontFamily: "hindi",
          tokens: [
            { value: "अ" },
            { value: "", blank: true, answer: "आ" },
            { value: "इ" },
            { value: "", blank: true, answer: "ई" },
            { value: "उ" },
            { value: "", blank: true, answer: "ऊ" },
            { value: "ऋ" },
            { value: "ए" },
            { value: "", blank: true, answer: "ऐ" },
            { value: "ओ" },
            { value: "", blank: true, answer: "औ" },
            { value: "अं" },
            { value: "", blank: true, answer: "अः" },
          ],
        },
        {
          kind: "match_pairs",
          title: "2. सही अक्षर का मिलान करें:",
          marks: 10,
          leftHeader: "स्तम्भ 'क'",
          rightHeader: "स्तम्भ 'ख'",
          rows: [
            { leftText: "अ", rightText: "उ", answerText: "अ → अ" },
            { leftText: "आ", rightText: "ए", answerText: "आ → आ" },
            { leftText: "इ", rightText: "आ", answerText: "इ → इ" },
            { leftText: "उ", rightText: "अ", answerText: "उ → उ" },
            { leftText: "ए", rightText: "इ", answerText: "ए → ए" },
          ],
        },
        {
          kind: "picture_prompts",
          title: "3. मौखिक / चित्र पहचान (शिक्षक पूछेंगे):",
          marks: 10,
          columns: 1,
          rows: [
            { prompt: "अ से", art: "anar", color: "#ef4444", answer: "अनार" },
            { prompt: "आ से", art: "aam", color: "#f59e0b", answer: "आम" },
            { prompt: "क से", art: "kamal", color: "#ec4899", answer: "कमल" },
            { prompt: "ग से", art: "gamla", color: "#ea580c", answer: "गमला" },
            { prompt: "प से", art: "patang", color: "#f97316", answer: "पतंग" },
          ],
        },
      ],
    },
    {
      key: "math",
      title: "Section C: Mathematics",
      marks: 30,
      blocks: [
        {
          kind: "missing_seq",
          title: "1. Write the missing numbers (1 to 20):",
          marks: 15,
          fontFamily: "math",
          tokens: [
            { value: "1" },
            { value: "", blank: true, answer: "2" },
            { value: "3" },
            { value: "", blank: true, answer: "4" },
            { value: "5" },
            { value: "", blank: true, answer: "6" },
            { value: "7" },
            { value: "", blank: true, answer: "8" },
            { value: "9" },
            { value: "", blank: true, answer: "10" },
            { value: "11" },
            { value: "", blank: true, answer: "12" },
            { value: "13" },
            { value: "", blank: true, answer: "14" },
            { value: "15" },
            { value: "", blank: true, answer: "16" },
            { value: "17" },
            { value: "", blank: true, answer: "18" },
            { value: "19" },
            { value: "", blank: true, answer: "20" },
          ],
        },
        {
          kind: "count_objects",
          title: "2. Count the objects and write the number in the box:",
          marks: 10,
          items: [
            { art: "apple", color: "#ef4444", count: 3, label: "Apples" },
            { art: "star", color: "#facc15", count: 5, label: "Stars" },
            { art: "balloon", color: "#a855f7", count: 2, label: "Balloons" },
            { art: "fish", color: "#0ea5e9", count: 4, label: "Fish" },
            { art: "ball", color: "#3b82f6", count: 1, label: "Ball" },
          ],
        },
        {
          kind: "match_pairs",
          title: "3. Match the same numbers:",
          marks: 5,
          leftHeader: "Column A",
          rightHeader: "Column B",
          rows: [
            { leftText: "3", rightText: "7", answerText: "3 → 3" },
            { leftText: "5", rightText: "3", answerText: "5 → 5" },
            { leftText: "7", rightText: "9", answerText: "7 → 7" },
            { leftText: "8", rightText: "5", answerText: "8 → 8" },
            { leftText: "9", rightText: "8", answerText: "9 → 9" },
          ],
        },
      ],
    },
  ],
};

export const LKG_CLASS_PAPER: PrePrimaryClassPaper = {
  classKey: "LKG",
  classLabel: "LKG",
  examTitle: "Entrance / Assessment Examination — Session 2027–28",
  session: "2027-28",
  timeAllowed: "1 Hour 30 Minutes",
  fullMarks: 100,
  sections: [
    {
      key: "english",
      title: "Section A: English",
      marks: 35,
      blocks: [
        {
          kind: "missing_seq",
          title: "1. Write the missing letters (A to Z):",
          marks: 10,
          fontFamily: "latin",
          tokens: [
            { value: "A" },
            { value: "", blank: true, answer: "B" },
            { value: "C" },
            { value: "", blank: true, answer: "D" },
            { value: "E" },
            { value: "F" },
            { value: "", blank: true, answer: "G" },
            { value: "H" },
            { value: "I" },
            { value: "", blank: true, answer: "J" },
            { value: "K" },
            { value: "L" },
            { value: "", blank: true, answer: "M" },
            { value: "N" },
            { value: "O" },
            { value: "", blank: true, answer: "P" },
            { value: "Q" },
            { value: "R" },
            { value: "", blank: true, answer: "S" },
            { value: "T" },
            { value: "U" },
            { value: "", blank: true, answer: "V" },
            { value: "W" },
            { value: "", blank: true, answer: "X" },
            { value: "Y" },
            { value: "", blank: true, answer: "Z" },
          ],
        },
        {
          kind: "small_caps_map",
          title: "2. Write the small letter for each capital letter:",
          marks: 10,
          items: [
            { capital: "A", answer: "a" },
            { capital: "B", answer: "b" },
            { capital: "D", answer: "d" },
            { capital: "G", answer: "g" },
            { capital: "M", answer: "m" },
          ],
        },
        {
          kind: "match_pairs",
          title: "3. Match the letter with the correct picture & word:",
          marks: 10,
          leftHeader: "Letter",
          rightHeader: "Picture & Word",
          rows: [
            { leftText: "C", rightText: "Mango", rightArt: "mango", rightColor: "#f59e0b", answerText: "C → Cat" },
            { leftText: "F", rightText: "Sun", rightArt: "sun", rightColor: "#facc15", answerText: "F → Fish" },
            { leftText: "K", rightText: "Cat", rightArt: "cat", rightColor: "#fb923c", answerText: "K → Kite" },
            { leftText: "M", rightText: "Fish", rightArt: "fish", rightColor: "#0ea5e9", answerText: "M → Mango" },
            { leftText: "S", rightText: "Kite", rightArt: "kite", rightColor: "#f97316", answerText: "S → Sun" },
          ],
        },
        {
          kind: "circle_vowels",
          title: "4. Circle the vowel letters (a, e, i, o, u):",
          marks: 5,
          letters: [
            { letter: "a", isVowel: true },
            { letter: "b", isVowel: false },
            { letter: "e", isVowel: true },
            { letter: "f", isVowel: false },
            { letter: "i", isVowel: true },
            { letter: "m", isVowel: false },
            { letter: "o", isVowel: true },
            { letter: "p", isVowel: false },
            { letter: "u", isVowel: true },
            { letter: "z", isVowel: false },
          ],
          answerSummary: "Vowels: a, e, i, o, u",
        },
      ],
    },
    {
      key: "hindi",
      title: "Section B: हिन्दी",
      marks: 35,
      blocks: [
        {
          kind: "missing_seq",
          title: "1. खाली स्थान भरें (क से ण तक):",
          marks: 10,
          fontFamily: "hindi",
          tokens: [
            { value: "क" },
            { value: "", blank: true, answer: "ख" },
            { value: "ग" },
            { value: "", blank: true, answer: "घ" },
            { value: "ङ" },
            { value: "च" },
            { value: "", blank: true, answer: "छ" },
            { value: "ज" },
            { value: "", blank: true, answer: "झ" },
            { value: "ञ" },
            { value: "ट" },
            { value: "", blank: true, answer: "ठ" },
            { value: "ड" },
            { value: "", blank: true, answer: "ढ" },
            { value: "ण" },
          ],
        },
        {
          kind: "join_words",
          title: "2. दो अक्षरों को मिलाकर शब्द बनाएँ:",
          marks: 15,
          items: [
            { parts: ["ज", "ल"], art: "tap", color: "#38bdf8", answer: "जल" },
            { parts: ["फ", "ल"], art: "apple", color: "#ef4444", answer: "फल" },
            { parts: ["न", "ल"], art: "tap", color: "#0ea5e9", answer: "नल" },
            { parts: ["घ", "र"], art: "house", color: "#fb923c", answer: "घर" },
            { parts: ["ब", "स"], art: "van", color: "#3b82f6", answer: "बस" },
          ],
        },
        {
          kind: "match_pairs",
          title: "3. सही चित्र व शब्द का मिलान करें:",
          marks: 10,
          leftHeader: "अक्षर",
          rightHeader: "चित्र एवं शब्द",
          rows: [
            { leftText: "क", rightText: "आम", rightArt: "aam", rightColor: "#f59e0b", answerText: "क → कमल" },
            { leftText: "फ", rightText: "मछली", rightArt: "machli", rightColor: "#0ea5e9", answerText: "फ → फूल" },
            { leftText: "आ", rightText: "कमल", rightArt: "kamal", rightColor: "#ec4899", answerText: "आ → आम" },
            { leftText: "प", rightText: "फूल", rightArt: "flower", rightColor: "#ec4899", answerText: "प → पतंग" },
            { leftText: "म", rightText: "पतंग", rightArt: "patang", rightColor: "#f97316", answerText: "म → मछली" },
          ],
        },
      ],
    },
    {
      key: "math",
      title: "Section C: Mathematics",
      marks: 30,
      blocks: [
        {
          kind: "before_after_between",
          title: "1. Write After / Before / Between numbers:",
          marks: 10,
          items: [
            { left: "14", blankPos: "right", answer: "15" },
            { left: "29", blankPos: "right", answer: "30" },
            { right: "10", blankPos: "left", answer: "9" },
            { right: "20", blankPos: "left", answer: "19" },
            { left: "11", right: "13", blankPos: "middle", answer: "12" },
          ],
        },
        {
          kind: "count_objects",
          title: "2. Count the objects and write the number in the box:",
          marks: 10,
          items: [
            { art: "mango", color: "#f59e0b", count: 4, label: "Mangoes" },
            { art: "flower", color: "#ec4899", count: 6, label: "Flowers" },
            { art: "kite", color: "#f97316", count: 3, label: "Kites" },
            { art: "star", color: "#facc15", count: 7, label: "Stars" },
          ],
        },
        {
          kind: "visual_add_sub",
          title: "3. Add the pictures & numbers:",
          marks: 10,
          items: [
            { left: 2, op: "+", right: 1, art: "apple", color: "#ef4444", answer: 3 },
            { left: 3, op: "+", right: 2, art: "ball", color: "#3b82f6", answer: 5 },
            { left: 4, op: "+", right: 3, art: "star", color: "#facc15", answer: 7 },
            { left: 5, op: "+", right: 1, art: "balloon", color: "#a855f7", answer: 6 },
            { left: 4, op: "+", right: 4, art: "leaf", color: "#22c55e", answer: 8 },
          ],
        },
      ],
    },
  ],
};

export const UKG_CLASS_PAPER: PrePrimaryClassPaper = {
  classKey: "UKG",
  classLabel: "UKG",
  examTitle: "Entrance / Assessment Examination — Session 2027–28",
  session: "2027-28",
  timeAllowed: "1 Hour 30 Minutes",
  fullMarks: 100,
  sections: [
    {
      key: "english",
      title: "Section A: English",
      marks: 35,
      blocks: [
        {
          kind: "join_words",
          title: "1. Join the letters to make 3-letter words (Look at the picture):",
          marks: 10,
          items: [
            { parts: ["C", "A", "T"], art: "cat", color: "#fb923c", answer: "CAT" },
            { parts: ["B", "A", "T"], art: "bat", color: "#d97706", answer: "BAT" },
            { parts: ["S", "U", "N"], art: "sun", color: "#facc15", answer: "SUN" },
            { parts: ["C", "U", "P"], art: "cup", color: "#f43f5e", answer: "CUP" },
            { parts: ["V", "A", "N"], art: "van", color: "#3b82f6", answer: "VAN" },
          ],
        },
        {
          kind: "rhyming_pair",
          title: "2. Write 2 rhyming words for each picture word:",
          marks: 10,
          items: [
            { baseWord: "CAT", art: "cat", color: "#fb923c", answerExamples: "BAT, MAT, HAT" },
            { baseWord: "PEN", art: "pen", color: "#eab308", answerExamples: "HEN, TEN, MEN" },
            { baseWord: "CAP", art: "cap", color: "#3b82f6", answerExamples: "TAP, MAP, NAP" },
            { baseWord: "SUN", art: "sun", color: "#facc15", answerExamples: "BUN, FUN, RUN" },
          ],
        },
        {
          kind: "opposite_match",
          title: "3. Match the opposite words:",
          marks: 10,
          rows: [
            { word: "BIG", rightWord: "NIGHT", answer: "BIG ↔ SMALL" },
            { word: "HOT", rightWord: "SMALL", answer: "HOT ↔ COLD" },
            { word: "DAY", rightWord: "SAD", answer: "DAY ↔ NIGHT" },
            { word: "HAPPY", rightWord: "DOWN", answer: "HAPPY ↔ SAD" },
            { word: "UP", rightWord: "COLD", answer: "UP ↔ DOWN" },
          ],
        },
        {
          kind: "write_lines",
          title: "4. Look at the picture and write its English name:",
          marks: 5,
          columns: 2,
          items: [
            { prompt: "Picture 1:", art: "tree", color: "#22c55e", answer: "TREE" },
            { prompt: "Picture 2:", art: "house", color: "#fb923c", answer: "HOUSE" },
            { prompt: "Picture 3:", art: "fish", color: "#0ea5e9", answer: "FISH" },
            { prompt: "Picture 4:", art: "kite", color: "#f97316", answer: "KITE" },
            { prompt: "Picture 5:", art: "star", color: "#facc15", answer: "STAR" },
          ],
        },
      ],
    },
    {
      key: "hindi",
      title: "Section B: हिन्दी",
      marks: 35,
      blocks: [
        {
          kind: "join_words",
          title: "1. तीन अक्षरों को जोड़कर शब्द लिखें:",
          marks: 15,
          items: [
            { parts: ["क", "म", "ल"], art: "kamal", color: "#ec4899", answer: "कमल" },
            { parts: ["क", "ल", "म"], art: "pencil", color: "#eab308", answer: "कलम" },
            { parts: ["म", "ग", "र"], answer: "मगर" },
            { parts: ["ब", "त", "ख"], answer: "बतख" },
            { parts: ["न", "म", "क"], answer: "नमक" },
          ],
        },
        {
          kind: "matra_words",
          title: "2. मात्रा वाले एक-एक शब्द चित्र देखकर लिखें:",
          marks: 10,
          items: [
            { matraLabel: "आ (ा) की मात्रा", art: "aam", color: "#f59e0b", sampleAnswer: "आम / राजा" },
            { matraLabel: "इ (ि) की मात्रा", art: "kite", color: "#f97316", sampleAnswer: "किताब / दिन" },
            { matraLabel: "ई (ी) की मात्रा", art: "machli", color: "#0ea5e9", sampleAnswer: "मछली / हाथी" },
            { matraLabel: "उ (ु) की मात्रा", art: "flower", color: "#ec4899", sampleAnswer: "गुलाब / पुल" },
            { matraLabel: "ऊ (ू) की मात्रा", art: "sun", color: "#facc15", sampleAnswer: "फूल / सूरज" },
          ],
        },
        {
          kind: "write_lines",
          title: "3. चित्र देखकर हिन्दी नाम लिखें (या दो फलों के नाम):",
          marks: 10,
          columns: 1,
          items: [
            { prompt: "1.", art: "anar", color: "#ef4444", answer: "अनार" },
            { prompt: "2.", art: "aam", color: "#f59e0b", answer: "आम" },
            { prompt: "3.", art: "gamla", color: "#ea580c", answer: "गमला" },
            { prompt: "4.", art: "patang", color: "#f97316", answer: "पतंग" },
            { prompt: "5.", art: "machli", color: "#0ea5e9", answer: "मछली" },
          ],
        },
      ],
    },
    {
      key: "math",
      title: "Section C: Mathematics",
      marks: 30,
      blocks: [
        {
          kind: "visual_add_sub",
          title: "1. Simple Addition & Subtraction (चित्र व संख्या जोड़/घटाव):",
          marks: 10,
          items: [
            { left: 6, op: "+", right: 3, art: "apple", color: "#ef4444", answer: 9 },
            { left: 8, op: "+", right: 4, art: "star", color: "#facc15", answer: 12 },
            { left: 9, op: "-", right: 4, art: "balloon", color: "#a855f7", answer: 5 },
            { left: 7, op: "-", right: 2, art: "ball", color: "#3b82f6", answer: 5 },
            { left: 10, op: "+", right: 5, answer: 15 },
          ],
        },
        {
          kind: "compare_sign",
          title: "2. Put the correct sign ( >, < or = ) in the box:",
          marks: 10,
          items: [
            { left: 15, right: 12, answer: ">" },
            { left: 8, right: 19, answer: "<" },
            { left: 24, right: 24, answer: "=" },
            { left: 37, right: 29, answer: ">" },
            { left: 41, right: 45, answer: "<" },
          ],
        },
        {
          kind: "before_after_between",
          title: "3. Write Before / After / Between (51 to 100) & Number Names:",
          marks: 10,
          items: [
            { left: "58", blankPos: "right", answer: "59" },
            { right: "70", blankPos: "left", answer: "69" },
            { left: "84", right: "86", blankPos: "middle", answer: "85" },
            { left: "91", blankPos: "right", answer: "92" },
            { right: "100", blankPos: "left", answer: "99" },
          ],
        },
      ],
    },
  ],
};

export function getPrePrimaryClassPaper(classKey: PrePrimaryClassKey): PrePrimaryClassPaper {
  if (classKey === "LKG") return LKG_CLASS_PAPER;
  if (classKey === "UKG") return UKG_CLASS_PAPER;
  return NURSERY_CLASS_PAPER;
}

export function entranceClassNumberToPrePrimaryKey(classLevel: number): PrePrimaryClassKey {
  if (classLevel === -1) return "LKG";
  if (classLevel === 0) return "UKG";
  return "NURSERY";
}
