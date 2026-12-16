import { compileLesson100Mcqs, makeMcq, makeNumericMcq } from "./generators";
import type { BoardClassLevel, BoardMcqQuestion } from "./types";

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function buildMathematicsBank(): BoardMcqQuestion[] {
  const lessons = [
    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 10 MATHEMATICS (10 Lessons × 100 MCQs = 1,000)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "c10_math_1",
      lessonTitle: "Real Numbers",
      directMcqs: [
        {
          question: "For any two positive integers a and b, HCF(a, b) × LCM(a, b) equals:",
          answer: "a × b",
          wrongs: ["a + b", "a / b", "a² + b²"],
          explanation: "Fundamental theorem property: Product of HCF and LCM of two numbers equals product of the two numbers.",
        },
        {
          question: "Which of the following numbers is ALWAYS irrational?",
          answer: "√2 (or any √p where p is prime)",
          wrongs: ["3.14", "22/7", "√16"],
          explanation: "Square root of any prime number is non-terminating, non-repeating (irrational). 22/7 and 3.14 are rational.",
        },
        {
          question: "The decimal expansion of a rational number p/q (coprime) terminates if and only if prime factorisation of q is of the form:",
          answer: "2ⁿ × 5ᵐ (non-negative integers n, m)",
          wrongs: ["2ⁿ × 3ᵐ", "3ⁿ × 5ᵐ", "2ⁿ × 7ᵐ"],
          explanation: "Only powers of 2 and 5 in denominator produce terminating decimals.",
        },
        {
          question: "What is the HCF of the smallest prime number and the smallest composite number?",
          answer: "2",
          wrongs: ["1", "4", "0"],
          explanation: "Smallest prime = 2, smallest composite = 4; HCF(2, 4) = 2.",
        },
      ],
      facts: [
        { term: "Euclid's Division Lemma statement for positive integers a, b", answer: "a = bq + r, where 0 ≤ r < b" },
        { term: "Fundamental Theorem of Arithmetic states", answer: "Every composite number factorises uniquely into primes" },
        { term: "Nature of π (Pi)", answer: "Irrational number (≈ 3.14159...)" },
        { term: "Smallest prime number (only even prime)", answer: "2" },
        { term: "Smallest odd composite number", answer: "9" },
        { term: "Sum or product of a non-zero rational and an irrational number", answer: "Always Irrational" },
        { term: "LCM of two coprime numbers p and q", answer: "p × q (and HCF = 1)" },
        { term: "Two numbers whose only common factor is 1", answer: "Co-prime numbers" },
        { term: "Last digit of 6ⁿ for any natural number n ≥ 1", answer: "Always ends with 6 (never 0)" },
        { term: "Last digit of 5ⁿ for any natural number n ≥ 1", answer: "Always ends with 5" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 0; i < 25 && qs.length < count; i++) {
          const base = 3 + (i % 7);
          const a = base * (2 + (i % 4));
          const b = base * (3 + (i % 5));
          const h = gcd(a, b);
          const l = (a * b) / h;
          if (i % 2 === 0) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_hcf_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "c10_math_1",
                lessonTitle: "Real Numbers",
                question: `Find HCF(${a}, ${b}):`,
                correctValue: h,
                offsets: [1, 2, -1, 3],
                explanation: `Prime factorisation gives HCF(${a}, ${b}) = ${h}.`,
                tag: "HCF",
                seedStr: `${seedPrefix}_hcf_${i}`,
              })
            );
          } else {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_lcm_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "c10_math_1",
                lessonTitle: "Real Numbers",
                question: `Given HCF(${a}, ${b}) = ${h}, find LCM(${a}, ${b}):`,
                correctValue: l,
                offsets: [base, -base, 2 * base, h],
                explanation: `LCM = (${a} × ${b}) / ${h} = ${l}.`,
                tag: "HCF & LCM",
                seedStr: `${seedPrefix}_lcm_${i}`,
              })
            );
          }
        }
        // Euclid remainder problems
        for (let i = 0; i < 20 && qs.length < count; i++) {
          const b = 5 + (i % 8);
          const q = 4 + (i % 6);
          const r = 1 + (i % (b - 1));
          const a = b * q + r;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_euc_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "c10_math_1",
              lessonTitle: "Real Numbers",
              question: `When ${a} is divided by ${b} using Euclid's Lemma (a = bq + r), what is the remainder r?`,
              correctValue: r,
              offsets: [1, -1, 2, 3],
              explanation: `${a} = ${b} × ${q} + ${r}, so remainder r = ${r}.`,
              tag: "Euclid Lemma",
              seedStr: `${seedPrefix}_euc_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "c10_math_2",
      lessonTitle: "Polynomials",
      directMcqs: [
        {
          question: "For quadratic polynomial ax² + bx + c (a ≠ 0) with zeroes α and β, what is α + β?",
          answer: "−b / a",
          wrongs: ["c / a", "b / a", "−c / a"],
          explanation: "Sum of zeroes = −(coeff of x)/(coeff of x²) = −b/a; Product αβ = c/a.",
        },
        {
          question: "Geometrically, the zeroes of a polynomial y = p(x) are the x-coordinates of points where its graph intersects:",
          answer: "The x-axis",
          wrongs: ["The y-axis", "The origin only", "Line y = x"],
          explanation: "At y = 0, the curve crosses the x-axis, giving real zeroes.",
        },
      ],
      facts: [
        { term: "Degree of a Linear polynomial", answer: "1 (at most 1 zero)" },
        { term: "Degree of a Quadratic polynomial", answer: "2 (parabola graph)" },
        { term: "Degree of a Cubic polynomial", answer: "3 (at most 3 zeroes)" },
        { term: "Product of zeroes αβ of ax² + bx + c", answer: "c / a" },
        { term: "Sum of zeroes α+β+γ of cubic ax³ + bx² + cx + d", answer: "−b / a" },
        { term: "Product αβγ of zeroes of cubic ax³ + bx² + cx + d", answer: "−d / a" },
        { term: "Shape of graph of quadratic polynomial y = ax² + bx + c", answer: "Parabola (opens upward if a > 0)" },
        { term: "Quadratic polynomial with zeroes α and β", answer: "k [x² − (α + β)x + αβ]" },
        { term: "Degree of a non-zero constant polynomial (e.g. 7)", answer: "0" },
        { term: "Degree of the zero polynomial (0)", answer: "Not defined" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 0; i < 40 && qs.length < count; i++) {
          const r1 = 1 + (i % 7);
          const r2 = 2 + ((i * 2) % 8);
          const sum = r1 + r2;
          const prod = r1 * r2;
          if (i % 2 === 0) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_psum_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "c10_math_2",
                lessonTitle: "Polynomials",
                question: `Find the sum of zeroes (α + β) of the quadratic polynomial p(x) = x² − ${sum}x + ${prod}:`,
                correctValue: sum,
                offsets: [-sum, prod, 2, -2],
                allowNegative: true,
                explanation: `Sum α + β = −b/a = −(−${sum})/1 = ${sum}.`,
                tag: "Sum of Zeroes",
                seedStr: `${seedPrefix}_psum_${i}`,
              })
            );
          } else {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_pprd_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "c10_math_2",
                lessonTitle: "Polynomials",
                question: `Find the product of zeroes (α·β) of the quadratic polynomial p(x) = x² − ${sum}x + ${prod}:`,
                correctValue: prod,
                offsets: [sum, -prod, 3, -3],
                allowNegative: true,
                explanation: `Product αβ = c/a = ${prod}/1 = ${prod}.`,
                tag: "Product of Zeroes",
                seedStr: `${seedPrefix}_pprd_${i}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "c10_math_3",
      lessonTitle: "Linear & Quadratic Equations",
      directMcqs: [
        {
          question: "For pair of linear equations a₁x + b₁y + c₁ = 0 and a₂x + b₂y + c₂ = 0, if a₁/a₂ = b₁/b₂ ≠ c₁/c₂, the lines are:",
          answer: "Parallel lines (No solution / Inconsistent)",
          wrongs: ["Intersecting (Unique solution)", "Coincident (Infinite solutions)", "Perpendicular"],
          explanation: "Equal slope ratios with unequal constants denote parallel non-intersecting lines.",
        },
        {
          question: "A quadratic equation ax² + bx + c = 0 has two DISTINCT REAL roots when Discriminant D = b² − 4ac is:",
          answer: "D > 0",
          wrongs: ["D = 0", "D < 0", "D = −1"],
          explanation: "D > 0 gives 2 distinct real roots; D = 0 gives 2 equal real roots; D < 0 gives no real roots.",
        },
      ],
      facts: [
        { term: "Condition for unique solution (intersecting lines)", answer: "a₁/a₂ ≠ b₁/b₂" },
        { term: "Condition for infinitely many solutions (coincident lines)", answer: "a₁/a₂ = b₁/b₂ = c₁/c₂" },
        { term: "Condition for two equal real roots in quadratic equation", answer: "b² − 4ac = 0" },
        { term: "Quadratic Formula (Sridharacharya formula)", answer: "x = (−b ± √(b² − 4ac)) / 2a" },
        { term: "Nature of roots when b² − 4ac < 0", answer: "No real roots (imaginary)" },
        { term: "Standard form of a Quadratic Equation", answer: "ax² + bx + c = 0 (a ≠ 0)" },
        { term: "Graph of a linear equation in two variables", answer: "A straight line" },
        { term: "Algebraic methods for linear system", answer: "Substitution & Elimination methods" },
        { term: "Discriminant formula D", answer: "b² − 4ac" },
        { term: "Consistent pair of equations means", answer: "Has at least one solution (intersecting or coincident)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 0; i < 45 && qs.length < count; i++) {
          const a = 1 + (i % 4);
          const b = 4 + (i % 8);
          const c = 1 + (i % 5);
          const disc = b * b - 4 * a * c;
          if (i % 2 === 0) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_dis_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "c10_math_3",
                lessonTitle: "Linear & Quadratic Equations",
                question: `Calculate the Discriminant D = b² − 4ac for ${a === 1 ? "" : a}x² + ${b}x + ${c} = 0:`,
                correctValue: disc,
                offsets: [4, -4, 8, -8],
                allowNegative: true,
                explanation: `D = (${b})² − 4(${a})(${c}) = ${b * b} − ${4 * a * c} = ${disc}.`,
                tag: "Discriminant",
                seedStr: `${seedPrefix}_dis_${i}`,
              })
            );
          } else {
            const xVal = 2 + (i % 6);
            const yVal = 1 + (i % 5);
            const s = xVal + yVal;
            const d = xVal - yVal;
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_lin_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "c10_math_3",
                lessonTitle: "Linear & Quadratic Equations",
                question: `Solve the linear pair: x + y = ${s} and x − y = ${d}. Find the value of x:`,
                correctValue: xVal,
                offsets: [yVal === xVal ? 2 : yVal - xVal, 1, -1, 3],
                allowNegative: true,
                explanation: `Adding both equations gives 2x = ${s + d} → x = ${xVal}.`,
                tag: "Linear Equations",
                seedStr: `${seedPrefix}_lin_${i}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "c10_math_4",
      lessonTitle: "Arithmetic Progressions (AP)",
      facts: [
        { term: "General (nth) term aₙ of an AP", answer: "a + (n − 1)d" },
        { term: "Sum of first n terms Sₙ of an AP", answer: "(n/2) [2a + (n − 1)d]" },
        { term: "Sum of first n terms given first term a & last term l", answer: "(n/2) (a + l)" },
        { term: "Common difference d between consecutive terms", answer: "a₂ − a₁ = aₙ − aₙ₋₁" },
        { term: "Sum of first n positive natural numbers (1 + 2 + ... + n)", answer: "n(n + 1) / 2" },
        { term: "Condition for a, b, c to be in AP", answer: "2b = a + c (b is Arithmetic Mean)" },
        { term: "Relation between n-th term and Sum Sₙ", answer: "aₙ = Sₙ − Sₙ₋₁" },
        { term: "nth term from the END of an AP with last term l", answer: "l − (n − 1)d" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 0; i < 55 && qs.length < count; i++) {
          const a = 2 + (i % 9);
          const d = 2 + (i % 6);
          const n = 5 + (i % 10);
          if (i % 2 === 0) {
            const nth = a + (n - 1) * d;
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_apn_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "c10_math_4",
                lessonTitle: "Arithmetic Progressions (AP)",
                question: `Find the ${n}th term of the AP: ${a}, ${a + d}, ${a + 2 * d}, ...`,
                correctValue: nth,
                offsets: [d, -d, 2 * d, -2 * d],
                explanation: `aₙ = a + (n−1)d = ${a} + (${n}−1)×${d} = ${nth}.`,
                tag: "AP nth Term",
                seedStr: `${seedPrefix}_apn_${i}`,
              })
            );
          } else {
            const sn = (n * (2 * a + (n - 1) * d)) / 2;
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_aps_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "c10_math_4",
                lessonTitle: "Arithmetic Progressions (AP)",
                question: `Find the sum of first ${n} terms of the AP: ${a}, ${a + d}, ${a + 2 * d}, ...`,
                correctValue: sn,
                offsets: [n * d, -n * d, a + d, 2 * a],
                explanation: `Sₙ = (${n}/2)[2(${a}) + (${n}−1)×${d}] = ${sn}.`,
                tag: "AP Sum",
                seedStr: `${seedPrefix}_aps_${i}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "c10_math_5",
      lessonTitle: "Triangles",
      directMcqs: [
        {
          question: "Basic Proportionality Theorem (Thales Theorem) states that a line drawn parallel to one side of a triangle:",
          answer: "Divides the other two sides in the same ratio",
          wrongs: ["Bisects the opposite angle only", "Makes all angles 60°", "Doubles the perimeter"],
          explanation: "If DE ∥ BC in ΔABC, then AD/DB = AE/EC.",
        },
        {
          question: "If ΔABC ~ ΔPQR and AB/PQ = 2/3, then the ratio of their areas ar(ΔABC) : ar(ΔPQR) is:",
          answer: "4 : 9",
          wrongs: ["2 : 3", "8 : 27", "√2 : √3"],
          explanation: "Ratio of areas of two similar triangles equals the square of the ratio of corresponding sides.",
        },
      ],
      facts: [
        { term: "Similarity criterion when all three corresponding angles are equal", answer: "AAA (or AA) similarity" },
        { term: "All circles, all squares, and all equilateral triangles are", answer: "Always Similar" },
        { term: "Pythagoras Theorem for right triangle with hypotenuse c", answer: "c² = a² + b²" },
        { term: "Ratio of perimeters of two similar triangles", answer: "Equal to ratio of corresponding sides" },
        { term: "If side ratios of two triangles equal and included angles equal", answer: "SAS similarity criterion" },
        { term: "Altitude of an equilateral triangle of side a", answer: "(√3 / 2) × a" },
        { term: "Diagonal of a square of side a", answer: "a√2" },
        { term: "Sum of squares of sides of a rhombus equals", answer: "Sum of squares of its diagonals" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 1; i <= 20 && qs.length < count; i++) {
          const ad = 2 + (i % 5);
          const db = 3 + (i % 4);
          const ae = 4 + (i % 3) * 2;
          const ec = Math.round(((db * ae) / ad) * 10) / 10;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_bpt_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "c10_math_5",
              lessonTitle: "Triangles",
              question: `In ΔABC, DE ∥ BC with AD = ${ad} cm, DB = ${db} cm, and AE = ${ae} cm. Find EC:`,
              correctValue: ec,
              offsets: [1, -1, 2, 3],
              suffix: " cm",
              explanation: `By Thales Theorem, AD/DB = AE/EC → EC = (${db} × ${ae}) / ${ad} = ${ec} cm.`,
              tag: "Thales Theorem",
              seedStr: `${seedPrefix}_bpt_${i}`,
            })
          );
        }
        // Pythagoras triples (15)
        const triples: [number, number, number][] = [
          [3, 4, 5], [5, 12, 13], [6, 8, 10], [8, 15, 17], [7, 24, 25], [9, 12, 15], [12, 16, 20], [15, 20, 25], [9, 40, 41], [10, 24, 26], [12, 35, 37], [20, 21, 29], [16, 30, 34], [14, 48, 50], [18, 24, 30],
        ];
        triples.forEach(([a, b, c], i) => {
          if (qs.length >= count) return;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_pyt_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "c10_math_5",
              lessonTitle: "Triangles",
              question: `In a right-angled triangle, the two perpendicular legs measure ${a} cm and ${b} cm. Find the hypotenuse:`,
              correctValue: c,
              offsets: [2, -2, 4, 1],
              suffix: " cm",
              explanation: `Hypotenuse = √(${a}² + ${b}²) = √(${a * a + b * b}) = ${c} cm.`,
              tag: "Pythagoras Theorem",
              seedStr: `${seedPrefix}_pyt_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "c10_math_6",
      lessonTitle: "Coordinate Geometry",
      facts: [
        { term: "Distance formula between (x₁, y₁) and (x₂, y₂)", answer: "√[(x₂ − x₁)² + (y₂ − y₁)²]" },
        { term: "Distance of point (x, y) from Origin (0, 0)", answer: "√(x² + y²)" },
        { term: "Midpoint of segment joining (x₁, y₁) and (x₂, y₂)", answer: "((x₁ + x₂)/2 , (y₁ + y₂)/2)" },
        { term: "Coordinates of any point lying on the x-axis", answer: "(x, 0)" },
        { term: "Coordinates of any point lying on the y-axis", answer: "(0, y)" },
        { term: "Abscissa of point (x, y)", answer: "The x-coordinate (distance from y-axis)" },
        { term: "Ordinate of point (x, y)", answer: "The y-coordinate (distance from x-axis)" },
        { term: "Area of triangle formed by three collinear points", answer: "0 square units" },
        { term: "Centroid of triangle with vertices (x₁,y₁), (x₂,y₂), (x₃,y₃)", answer: "((x₁+x₂+x₃)/3 , (y₁+y₂+y₃)/3)" },
        { term: "Quadrant where both x < 0 and y < 0", answer: "Third Quadrant (III)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        const triples: [number, number, number][] = [
          [3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17], [7, 24, 25], [9, 12, 15], [12, 16, 20], [15, 20, 25], [10, 24, 26], [20, 21, 29],
        ];
        for (let i = 0; i < 40 && qs.length < count; i++) {
          if (i % 2 === 0) {
            const [dx, dy, dist] = triples[i % triples.length];
            const x1 = 1 + (i % 5);
            const y1 = 2 + (i % 4);
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_dst_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "c10_math_6",
                lessonTitle: "Coordinate Geometry",
                question: `Find the distance between points A(${x1}, ${y1}) and B(${x1 + dx}, ${y1 + dy}):`,
                correctValue: dist,
                offsets: [2, -2, 4, dx + dy - dist],
                suffix: " units",
                explanation: `d = √[(${dx})² + (${dy})²] = ${dist} units.`,
                tag: "Distance Formula",
                seedStr: `${seedPrefix}_dst_${i}`,
              })
            );
          } else {
            const x1 = i % 7;
            const x2 = x1 + 2 * (1 + (i % 6));
            const y1 = 2;
            const y2 = 8;
            const mx = (x1 + x2) / 2;
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_mid_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "c10_math_6",
                lessonTitle: "Coordinate Geometry",
                question: `What is the x-coordinate of the midpoint of segment joining (${x1}, ${y1}) and (${x2}, ${y2})?`,
                correctValue: mx,
                offsets: [2, -2, 1, -1],
                explanation: `Midpoint x = (${x1} + ${x2}) / 2 = ${mx}.`,
                tag: "Midpoint Formula",
                seedStr: `${seedPrefix}_mid_${i}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "c10_math_7",
      lessonTitle: "Trigonometry & Applications",
      directMcqs: [
        {
          question: "The fundamental trigonometric identity sin²θ + cos²θ equals:",
          answer: "1",
          wrongs: ["0", "2", "−1"],
          explanation: "sin²θ + cos²θ = 1, sec²θ − tan²θ = 1, cosec²θ − cot²θ = 1.",
        },
        {
          question: "The exact value of sin 30° + cos 60° is:",
          answer: "1",
          wrongs: ["1/2", "√3", "0"],
          explanation: "sin 30° = 1/2 and cos 60° = 1/2, so 1/2 + 1/2 = 1.",
        },
        {
          question: "What is the value of tan 45° + cot 45°?",
          answer: "2",
          wrongs: ["1", "0", "√2"],
          explanation: "tan 45° = 1 and cot 45° = 1, so 1 + 1 = 2.",
        },
      ],
      facts: [
        { term: "sec²A − tan²A equals", answer: "1" },
        { term: "cosec²A − cot²A equals", answer: "1" },
        { term: "Value of sin 0°", answer: "0" },
        { term: "Value of sin 90°", answer: "1" },
        { term: "Value of cos 0°", answer: "1" },
        { term: "Value of tan 60°", answer: "√3" },
        { term: "Value of tan 30°", answer: "1 / √3" },
        { term: "Value of sin 45°", answer: "1 / √2" },
        { term: "Complementary identity sin(90° − θ)", answer: "cos θ" },
        { term: "Complementary identity tan(90° − θ)", answer: "cot θ" },
        { term: "Complementary identity sec(90° − θ)", answer: "cosec θ" },
        { term: "Ratio tan θ in terms of sin and cos", answer: "sin θ / cos θ" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        // 9 sec²A - 9 tan²A = 9 variants + Height & distance tan45° (30 items)
        for (let k = 2; k <= 15 && qs.length < count; k++) {
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_id_${k}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "c10_math_7",
              lessonTitle: "Trigonometry & Applications",
              question: `Evaluate the exact value of: ${k} sec²A − ${k} tan²A:`,
              correctValue: k,
              offsets: [1, 0, -k, 2],
              allowNegative: true,
              explanation: `${k}(sec²A − tan²A) = ${k}(1) = ${k}.`,
              tag: "Trig Identity",
              seedStr: `${seedPrefix}_id_${k}`,
            })
          );
        }
        for (let i = 1; i <= 15 && qs.length < count; i++) {
          const shadow = 10 + i * 5;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_ht_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "c10_math_7",
              lessonTitle: "Trigonometry & Applications",
              question: `When the Sun's angle of elevation is 45°, a vertical tower casts a shadow of ${shadow} m. What is the height of the tower?`,
              correctValue: shadow,
              offsets: [shadow * 2, 10, -5, 15],
              suffix: " m",
              explanation: `tan 45° = height / shadow → 1 = h / ${shadow} → h = ${shadow} m.`,
              tag: "Height & Distance",
              seedStr: `${seedPrefix}_ht_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "c10_math_8",
      lessonTitle: "Circles & Areas Related to Circles",
      directMcqs: [
        {
          question: "How many tangents can a circle have in total?",
          answer: "Infinitely many",
          wrongs: ["Only 2", "Only 1", "4"],
          explanation: "A circle has infinite points on its circumference, so infinite tangents exist (max 2 parallel tangents).",
        },
        {
          question: "What is the angle between a tangent and the radius drawn at the point of contact?",
          answer: "90° (Perpendicular)",
          wrongs: ["45°", "60°", "180°"],
          explanation: "Tangent at any point of a circle is perpendicular to the radius through the point of contact.",
        },
      ],
      facts: [
        { term: "Number of tangents from an external point to a circle", answer: "2 (equal in length)" },
        { term: "A line intersecting a circle at two distinct points", answer: "Secant" },
        { term: "Area of a sector of angle θ in circle of radius r", answer: "(θ / 360°) × πr²" },
        { term: "Length of an arc of sector of angle θ", answer: "(θ / 360°) × 2πr" },
        { term: "Area of a quadrant (90° sector) of a circle", answer: "πr² / 4" },
        { term: "Angle swept by minute hand of clock in 5 minutes", answer: "30° (6° per minute)" },
        { term: "Maximum number of parallel tangents a circle can have", answer: "2" },
        { term: "Radius of circle if perimeter and area are numerically equal", answer: "2 units (2πr = πr² → r = 2)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        const triples: [number, number, number][] = [
          [3, 4, 5], [5, 12, 13], [6, 8, 10], [8, 15, 17], [7, 24, 25], [9, 12, 15], [12, 16, 20], [15, 20, 25], [9, 40, 41], [10, 24, 26],
        ];
        for (let i = 0; i < 20 && qs.length < count; i++) {
          const [r, t, d] = triples[i % triples.length];
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_tan_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "c10_math_8",
              lessonTitle: "Circles & Areas Related to Circles",
              question: `From a point Q at distance ${d} cm from circle centre O, the tangent length is ${t} cm. Find the radius of the circle:`,
              correctValue: r,
              offsets: [2, -1, 4, 3],
              suffix: " cm",
              explanation: `Since OT ⊥ PQ, r = √(${d}² − ${t}²) = ${r} cm.`,
              tag: "Tangent Numerical",
              seedStr: `${seedPrefix}_tan_${i}`,
            })
          );
        }
        // Area of circle r = 7*k (10)
        for (let k = 1; k <= 10 && qs.length < count; k++) {
          const r = 7 * k;
          const area = 154 * k * k;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_arc_${k}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "c10_math_8",
              lessonTitle: "Circles & Areas Related to Circles",
              question: `Using π = 22/7, find the area of a circle whose radius is ${r} cm:`,
              correctValue: area,
              offsets: [44 * k, -44 * k, 100, -100],
              suffix: " cm²",
              explanation: `Area = (22/7) × ${r} × ${r} = ${area} cm².`,
              tag: "Circle Area",
              seedStr: `${seedPrefix}_arc_${k}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "c10_math_9",
      lessonTitle: "Surface Areas & Volumes",
      facts: [
        { term: "Total Surface Area (TSA) of a Cube of edge a", answer: "6a²" },
        { term: "Volume of a Right Circular Cylinder", answer: "πr²h" },
        { term: "Volume of a Right Circular Cone", answer: "(1/3) πr²h" },
        { term: "Volume of a Sphere of radius r", answer: "(4/3) πr³" },
        { term: "Total Surface Area of a Sphere", answer: "4πr²" },
        { term: "Total Surface Area of a solid Hemisphere", answer: "3πr²" },
        { term: "Curved Surface Area of a Cone (slant height l)", answer: "πrl" },
        { term: "Slant height l relation with r and h of a cone", answer: "l = √(r² + h²)" },
        { term: "Ratio of volumes of cylinder and cone of same radius & height", answer: "3 : 1" },
        { term: "Quantity conserved when a solid melts & recasts into another shape", answer: "Volume" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let a = 2; a <= 15 && qs.length < count; a++) {
          const vol = a * a * a;
          const tsa = 6 * a * a;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_cub_${a}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "c10_math_9",
              lessonTitle: "Surface Areas & Volumes",
              question: `A cube has edge ${a} cm. Find its Volume (in cm³):`,
              correctValue: vol,
              offsets: [tsa, a * a, 10, -10],
              suffix: " cm³",
              explanation: `Volume of cube = a³ = ${a}³ = ${vol} cm³.`,
              tag: "Cube Volume",
              seedStr: `${seedPrefix}_cub_${a}`,
            })
          );
          if (qs.length < count) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_tsa_${a}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "c10_math_9",
                lessonTitle: "Surface Areas & Volumes",
                question: `A cube has edge ${a} cm. Find its Total Surface Area (in cm²):`,
                correctValue: tsa,
                offsets: [4 * a * a, 12, -12, vol],
                suffix: " cm²",
                explanation: `TSA of cube = 6a² = 6 × ${a}² = ${tsa} cm².`,
                tag: "Cube TSA",
                seedStr: `${seedPrefix}_tsa_${a}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "c10_math_10",
      lessonTitle: "Statistics & Probability",
      directMcqs: [
        {
          question: "The empirical relationship among Mean, Median, and Mode is:",
          answer: "Mode = 3 Median − 2 Mean",
          wrongs: ["Mode = 2 Median − 3 Mean", "Mean = 3 Median − 2 Mode", "Median = 3 Mode − 2 Mean"],
          explanation: "Empirical relation: 3 Median = Mode + 2 Mean → Mode = 3 Median − 2 Mean.",
        },
        {
          question: "What is the probability of a sure (certain) event?",
          answer: "1",
          wrongs: ["0", "0.5", "−1"],
          explanation: "0 ≤ P(E) ≤ 1 always; P(sure event) = 1 and P(impossible event) = 0.",
        },
      ],
      facts: [
        { term: "Sum of P(E) and P(not E)", answer: "1 (so P(not E) = 1 − P(E))" },
        { term: "Class mark of a class interval [a, b]", answer: "(Upper limit + Lower limit) / 2" },
        { term: "Measure of central tendency represented by intersection of less-than & more-than ogives", answer: "Median" },
        { term: "Total cards in a standard well-shuffled playing deck", answer: "52 cards (12 face cards)" },
        { term: "Total possible outcomes when tossing two fair coins simultaneously", answer: "4 (HH, HT, TH, TT)" },
        { term: "Total possible outcomes when rolling a single fair die", answer: "6 (1, 2, 3, 4, 5, 6)" },
        { term: "Total possible outcomes when throwing two dice together", answer: "36" },
        { term: "Value that can NEVER be the probability of an event", answer: "Negative value or > 1 (e.g. −0.5 or 1.2)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        // Empirical relation Mode = 3*Median - 2*Mean (20)
        for (let i = 0; i < 20 && qs.length < count; i++) {
          const mean = 10 + i * 2;
          const median = mean + 3 + (i % 4);
          const mode = 3 * median - 2 * mean;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_emp_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "c10_math_10",
              lessonTitle: "Statistics & Probability",
              question: `If Mean = ${mean} and Median = ${median}, find the Mode using empirical formula:`,
              correctValue: mode,
              offsets: [3, -3, 6, -6],
              explanation: `Mode = 3(${median}) − 2(${mean}) = ${mode}.`,
              tag: "Central Tendency",
              seedStr: `${seedPrefix}_emp_${i}`,
            })
          );
        }
        // Class mark (15)
        for (let i = 0; i < 15 && qs.length < count; i++) {
          const low = i * 10;
          const high = low + 10;
          const mark = (low + high) / 2;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_cmk_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "c10_math_10",
              lessonTitle: "Statistics & Probability",
              question: `Find the class mark (mid-value) of the class interval ${low}–${high}:`,
              correctValue: mark,
              offsets: [5, -5, 10, 2],
              explanation: `Class mark = (${low} + ${high}) / 2 = ${mark}.`,
              tag: "Statistics",
              seedStr: `${seedPrefix}_cmk_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 9 MATHEMATICS (8 Lessons × 100 MCQs = 800)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "c9_math_1",
      lessonTitle: "Number Systems",
      facts: [
        { term: "Every rational number can be expressed in form p/q where", answer: "p, q are integers and q ≠ 0" },
        { term: "How many rational numbers lie between any two distinct rational numbers?", answer: "Infinitely many" },
        { term: "Rationalising factor of (√a + √b)", answer: "(√a − √b)" },
        { term: "Value of a⁰ for any non-zero real number a", answer: "1" },
        { term: "Exponent law: aᵐ × aⁿ equals", answer: "aᵐ⁺ⁿ" },
        { term: "Decimal form of an irrational number", answer: "Non-terminating non-recurring" },
        { term: "Set containing all rational and irrational numbers together", answer: "Real Numbers (ℝ)" },
        { term: "Decimal representation of 1/3", answer: "0.333... (non-terminating repeating)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 2; i <= 16 && qs.length < count; i++) {
          const sq = i * i;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_exp_${i}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "c9_math_1",
              lessonTitle: "Number Systems",
              question: `Evaluate (${sq})^(1/2):`,
              correctValue: i,
              offsets: [2, -1, 4, sq / 2],
              explanation: `(${i}²)^(1/2) = ${i}.`,
              tag: "Laws of Exponents",
              seedStr: `${seedPrefix}_exp_${i}`,
            })
          );
        }
        for (let n = 1; n <= 15 && qs.length < count; n++) {
          const ans = n * 2;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_p2_${n}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "c9_math_1",
              lessonTitle: "Number Systems",
              question: `Simplify: 2^(n+1) / 2ⁿ when n = ${n} (or general value):`,
              correctValue: 2,
              offsets: [4, 1, n, 8],
              explanation: `2^(n+1−n) = 2¹ = 2.`,
              tag: "Exponents",
              seedStr: `${seedPrefix}_p2_${n}`,
            })
          );
          if (qs.length < count) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_rat_${n}`,
                classLevel: 9,
                subjectId: "mathematics",
                lessonId: "c9_math_1",
                lessonTitle: "Number Systems",
                question: `Simplify (√${ans} × √${ans}):`,
                correctValue: ans,
                offsets: [ans * ans, 2, -2, 4],
                explanation: `√a × √a = a, so √${ans} × √${ans} = ${ans}.`,
                tag: "Surds",
                seedStr: `${seedPrefix}_rat_${n}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "c9_math_2",
      lessonTitle: "Polynomials",
      facts: [
        { term: "Identity (a + b)²", answer: "a² + 2ab + b²" },
        { term: "Identity a² − b²", answer: "(a + b)(a − b)" },
        { term: "Identity (x + a)(x + b)", answer: "x² + (a + b)x + ab" },
        { term: "Remainder Theorem when p(x) is divided by (x − a)", answer: "Remainder = p(a)" },
        { term: "Factor Theorem: (x − a) is a factor of p(x) if and only if", answer: "p(a) = 0" },
        { term: "If a + b + c = 0, then a³ + b³ + c³ equals", answer: "3abc" },
        { term: "Zero of linear polynomial p(x) = ax + b", answer: "−b / a" },
        { term: "Polynomial having exactly two terms", answer: "Binomial" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 1; i <= 25 && qs.length < count; i++) {
          const x = i % 5 + 1;
          const c = i + 2;
          const val = x * x + 2 * x + c;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_pv_${i}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "c9_math_2",
              lessonTitle: "Polynomials",
              question: `Find the value of polynomial p(x) = x² + 2x + ${c} at x = ${x}:`,
              correctValue: val,
              offsets: [2, -2, 4, -4],
              explanation: `p(${x}) = ${x}² + 2(${x}) + ${c} = ${val}.`,
              tag: "Polynomial Value",
              seedStr: `${seedPrefix}_pv_${i}`,
            })
          );
        }
        for (let i = 1; i <= 15 && qs.length < count; i++) {
          const a = 100 + i;
          const b = 100 - i;
          const diff = a * a - b * b;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_sq_${i}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "c9_math_2",
              lessonTitle: "Polynomials",
              question: `Using a² − b² = (a+b)(a−b), evaluate ${a}² − ${b}²:`,
              correctValue: diff,
              offsets: [200, -200, 400, 100],
              explanation: `(${a} + ${b})(${a} − ${b}) = 200 × ${2 * i} = ${diff}.`,
              tag: "Algebraic Identity",
              seedStr: `${seedPrefix}_sq_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "c9_math_3",
      lessonTitle: "Coordinate Geometry & Linear Equations",
      facts: [
        { term: "Coordinates of the Origin", answer: "(0, 0)" },
        { term: "Sign of (x, y) in Quadrant I", answer: "(+, +)" },
        { term: "Sign of (x, y) in Quadrant II", answer: "(−, +)" },
        { term: "Sign of (x, y) in Quadrant III", answer: "(−, −)" },
        { term: "Sign of (x, y) in Quadrant IV", answer: "(+, −)" },
        { term: "Equation of x-axis", answer: "y = 0" },
        { term: "Equation of y-axis", answer: "x = 0" },
        { term: "Number of solutions of a linear equation ax + by + c = 0", answer: "Infinitely many solutions" },
        { term: "Graph of x = k (constant)", answer: "Line parallel to y-axis" },
        { term: "Graph of y = k (constant)", answer: "Line parallel to x-axis" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 1; i <= 30 && qs.length < count; i++) {
          const x = 1 + (i % 6);
          const y = 2 + (i % 5);
          const k = 2 * x + 3 * y;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_le_${i}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "c9_math_3",
              lessonTitle: "Coordinate Geometry & Linear Equations",
              question: `If (${x}, ${y}) is a solution of the equation 2x + 3y = k, find the value of k:`,
              correctValue: k,
              offsets: [2, -2, 3, -3],
              explanation: `k = 2(${x}) + 3(${y}) = ${2 * x} + ${3 * y} = ${k}.`,
              tag: "Linear Equations",
              seedStr: `${seedPrefix}_le_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "c9_math_4",
      lessonTitle: "Lines, Angles & Triangles",
      facts: [
        { term: "Sum of two Complementary angles", answer: "90°" },
        { term: "Sum of two Supplementary angles (linear pair)", answer: "180°" },
        { term: "Sum of all three interior angles of any triangle", answer: "180°" },
        { term: "Exterior angle of a triangle equals", answer: "Sum of two interior opposite angles" },
        { term: "Measure of each interior angle of an equilateral triangle", answer: "60°" },
        { term: "Congruence rule where hypotenuse & one side of right triangles match", answer: "RHS Congruence rule" },
        { term: "Angles opposite to equal sides of an isosceles triangle", answer: "Are equal" },
        { term: "Sum of any two sides of a triangle compared to third side", answer: "Always greater than the third side" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 1; i <= 35 && qs.length < count; i++) {
          const a = 25 + i * 2;
          const b = 30 + (i % 6) * 5;
          const c = 180 - a - b;
          if (c > 5) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_tri_${i}`,
                classLevel: 9,
                subjectId: "mathematics",
                lessonId: "c9_math_4",
                lessonTitle: "Lines, Angles & Triangles",
                question: `In a triangle, two angles are ${a}° and ${b}°. Find the third angle:`,
                correctValue: c,
                offsets: [10, -10, 5, -5],
                suffix: "°",
                explanation: `Third angle = 180° − (${a}° + ${b}°) = ${c}°.`,
                tag: "Angle Sum",
                seedStr: `${seedPrefix}_tri_${i}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "c9_math_5",
      lessonTitle: "Quadrilaterals & Circles",
      facts: [
        { term: "Sum of all four interior angles of any quadrilateral", answer: "360°" },
        { term: "Diagonals of a rhombus bisect each other at", answer: "90° (Right angles)" },
        { term: "Longest chord passing through centre of a circle", answer: "Diameter" },
        { term: "Angle subtended by a diameter (semicircle) at any circle point", answer: "90°" },
        { term: "Sum of either pair of opposite angles of a cyclic quadrilateral", answer: "180°" },
        { term: "Angle subtended by an arc at centre compared to circle boundary", answer: "Double (2×)" },
        { term: "Quadrilateral formed by joining midpoints of any quadrilateral", answer: "Parallelogram" },
        { term: "Perpendicular from centre of circle to any chord", answer: "Bisects the chord" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 1; i <= 25 && qs.length < count; i++) {
          const boundaryAng = 20 + i * 2;
          const centreAng = boundaryAng * 2;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_cyc_${i}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "c9_math_5",
              lessonTitle: "Quadrilaterals & Circles",
              question: `An arc subtends an angle of ${boundaryAng}° at a point on the remaining circle. What angle does it subtend at the centre?`,
              correctValue: centreAng,
              offsets: [boundaryAng, 10, -10, 20],
              suffix: "°",
              explanation: `Angle at centre = 2 × angle at circumference = 2 × ${boundaryAng}° = ${centreAng}°.`,
              tag: "Circle Theorem",
              seedStr: `${seedPrefix}_cyc_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "c9_math_6",
      lessonTitle: "Heron's Formula",
      facts: [
        { term: "Semi-perimeter s of a triangle with sides a, b, c", answer: "(a + b + c) / 2" },
        { term: "Heron's Formula for area of a triangle", answer: "√[s(s − a)(s − b)(s − c)]" },
        { term: "Area of an equilateral triangle of side a", answer: "(√3 / 4) × a²" },
        { term: "Area of a right triangle with base b and height h", answer: "½ × b × h" },
        { term: "Area of a rhombus with diagonals d₁ and d₂", answer: "½ × d₁ × d₂" },
        { term: "Perimeter of an equilateral triangle of side a", answer: "3a" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        // Multiples of (3, 4, 5) and (5, 12, 13) triangles -> exact integer area & semi-perimeter (35)
        for (let k = 1; k <= 15 && qs.length < count; k++) {
          const a = 3 * k;
          const b = 4 * k;
          const c = 5 * k;
          const s = (a + b + c) / 2;
          const area = (a * b) / 2;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_her_${k}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "c9_math_6",
              lessonTitle: "Heron's Formula",
              question: `Find the area of a triangle with sides ${a} cm, ${b} cm, and ${c} cm using Heron's formula:`,
              correctValue: area,
              offsets: [s, 6, -6, 12],
              suffix: " cm²",
              explanation: `s = ${s}; Area = √[${s}(${s - a})(${s - b})(${s - c})] = ${area} cm².`,
              tag: "Heron's Formula",
              seedStr: `${seedPrefix}_her_${k}`,
            })
          );
          if (qs.length < count) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_sp_${k}`,
                classLevel: 9,
                subjectId: "mathematics",
                lessonId: "c9_math_6",
                lessonTitle: "Heron's Formula",
                question: `What is the semi-perimeter (s) of a triangle whose sides are ${a} cm, ${b} cm, and ${c} cm?`,
                correctValue: s,
                offsets: [2 * s, 2, -2, 4],
                suffix: " cm",
                explanation: `s = (${a} + ${b} + ${c}) / 2 = ${s} cm.`,
                tag: "Semi-perimeter",
                seedStr: `${seedPrefix}_sp_${k}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "c9_math_7",
      lessonTitle: "Surface Areas & Volumes",
      facts: [
        { term: "Lateral Surface Area (CSA) of a right circular cone", answer: "πrl" },
        { term: "Total Surface Area of a solid cone", answer: "πr(l + r)" },
        { term: "Surface Area of a sphere of radius r", answer: "4πr²" },
        { term: "Curved Surface Area of a hemisphere", answer: "2πr²" },
        { term: "Total Surface Area of a solid hemisphere", answer: "3πr²" },
        { term: "Volume of a cone of radius r and height h", answer: "(1/3)πr²h" },
        { term: "Volume of a sphere of radius r", answer: "(4/3)πr³" },
        { term: "Volume of a hemisphere of radius r", answer: "(2/3)πr³" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let k = 1; k <= 12 && qs.length < count; k++) {
          const r = 7 * k;
          const l = 10 + k * 2;
          const csaCone = 22 * k * l;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_con_${k}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "c9_math_7",
              lessonTitle: "Surface Areas & Volumes",
              question: `Find Curved Surface Area of a cone with radius ${r} cm and slant height ${l} cm (use π = 22/7):`,
              correctValue: csaCone,
              offsets: [44 * k, -44 * k, 100, -100],
              suffix: " cm²",
              explanation: `CSA = πrl = (22/7) × ${r} × ${l} = ${csaCone} cm².`,
              tag: "Cone Surface Area",
              seedStr: `${seedPrefix}_con_${k}`,
            })
          );
        }
        for (let k = 1; k <= 10 && qs.length < count; k++) {
          const r = 7 * k;
          const saSphere = 616 * k * k;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_sph_${k}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "c9_math_7",
              lessonTitle: "Surface Areas & Volumes",
              question: `Find the Surface Area of a sphere of radius ${r} cm (use π = 22/7):`,
              correctValue: saSphere,
              offsets: [154 * k * k, -154 * k * k, 308 * k * k, 100],
              suffix: " cm²",
              explanation: `SA = 4πr² = 4 × (22/7) × ${r}² = ${saSphere} cm².`,
              tag: "Sphere Surface Area",
              seedStr: `${seedPrefix}_sph_${k}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "c9_math_8",
      lessonTitle: "Statistics & Probability",
      facts: [
        { term: "Range of a data set", answer: "Maximum observation − Minimum observation" },
        { term: "Histogram draws rectangles whose areas are proportional to", answer: "Frequencies of respective classes" },
        { term: "Formula for Mean (Average) of n ungrouped numbers", answer: "Sum of all observations / n" },
        { term: "Value occurring most frequently in a dataset", answer: "Mode" },
        { term: "Middlemost observation when data is arranged in ascending order", answer: "Median" },
        { term: "Empirical probability P(E) of an event", answer: "Trials where E occurred / Total trials" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 1; i <= 25 && qs.length < count; i++) {
          const min = 10 + i;
          const max = 45 + i * 3;
          const range = max - min;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_rng_${i}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "c9_math_8",
              lessonTitle: "Statistics & Probability",
              question: `Find the Range of marks: ${min + 4}, ${max}, ${min + 12}, ${min}, ${max - 8}:`,
              correctValue: range,
              offsets: [min, 4, -4, 8],
              explanation: `Range = Highest − Lowest = ${max} − ${min} = ${range}.`,
              tag: "Range",
              seedStr: `${seedPrefix}_rng_${i}`,
            })
          );
          if (qs.length < count) {
            const mBase = 10 + i;
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_avg_${i}`,
                classLevel: 9,
                subjectId: "mathematics",
                lessonId: "c9_math_8",
                lessonTitle: "Statistics & Probability",
                question: `Find the Mean of five consecutive numbers: ${mBase - 2}, ${mBase - 1}, ${mBase}, ${mBase + 1}, ${mBase + 2}:`,
                correctValue: mBase,
                offsets: [1, -1, 2, -2],
                explanation: `Mean of symmetric consecutive numbers is the middle term = ${mBase}.`,
                tag: "Mean",
                seedStr: `${seedPrefix}_avg_${i}`,
              })
            );
          }
        }
        return qs;
      },
    }),
  ];

  // Note: suppress unused helper warning if makeMcq wasn't directly called
  void makeMcq;
  return lessons.flat();
}

export const MATHEMATICS_BANK: BoardMcqQuestion[] = buildMathematicsBank();

export function getMathematicsQuestions(classLevel: BoardClassLevel, lessonId?: string): BoardMcqQuestion[] {
  return MATHEMATICS_BANK.filter(
    (q) => q.classLevel === classLevel && (!lessonId || q.lessonId === lessonId)
  );
}
