import { compileLesson100Mcqs, makeMcq, makeNumericMcq } from "./generators";
import type { BoardClassLevel, BoardMcqQuestion } from "./types";

function buildPhysicsBank(): BoardMcqQuestion[] {
  const lessons = [
    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 10 PHYSICS (5 Lessons × 100 MCQs = 500)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "physics",
      lessonId: "c10_phy_1",
      lessonTitle: "Light: Reflection & Refraction",
      directMcqs: [
        {
          question: "Which mirror is always used as a rear-view (side) mirror in vehicles?",
          answer: "Convex mirror",
          wrongs: ["Concave mirror", "Plane mirror", "Cylindrical mirror"],
          explanation: "Convex mirrors always form erect, diminished images and give a wider field of view.",
        },
        {
          question: "Which mirror is used by dentists to see a magnified image of teeth?",
          answer: "Concave mirror",
          wrongs: ["Convex mirror", "Plane mirror", "Parabolic diverging mirror"],
          explanation: "When an object is between Pole (P) and Focus (F) of a concave mirror, it forms a virtual, erect, and magnified image.",
        },
        {
          question: "The SI unit of power of a lens is:",
          answer: "Dioptre (D)",
          wrongs: ["Watt (W)", "Joule (J)", "Candela (cd)"],
          explanation: "Power P = 1 / f (where f is in metres), and its SI unit is Dioptre (m⁻¹).",
        },
        {
          question: "Speed of light in vacuum is approximately:",
          answer: "3 × 10⁸ m/s",
          wrongs: ["3 × 10⁶ m/s", "3 × 10⁵ m/s", "3 × 10¹⁰ m/s"],
          explanation: "Light travels fastest in vacuum at c ≈ 3 × 10⁸ m/s.",
        },
        {
          question: "Which lens always forms a virtual, erect and diminished image irrespective of object position?",
          answer: "Concave lens",
          wrongs: ["Convex lens", "Plano-convex lens", "Meniscus converging lens"],
          explanation: "A concave (diverging) lens always produces a virtual, erect, and smaller image on the same side.",
        },
        {
          question: "Where should an object be placed in front of a convex lens to get a real image of the exact same size?",
          answer: "At 2F₁ (twice the focal length)",
          wrongs: ["At Focus F₁", "Between F₁ and Optical Centre", "At Infinity"],
          explanation: "At 2F₁, a convex lens forms a real, inverted image of the same size at 2F₂.",
        },
        {
          question: "Snell's Law of Refraction states that for a given pair of media:",
          answer: "sin i / sin r = constant (n₂₁)",
          wrongs: ["sin i × sin r = constant", "sin i + sin r = 90°", "cos i / cos r = constant"],
          explanation: "Snell's Law states that the ratio of sine of angle of incidence to sine of angle of refraction is constant.",
        },
        {
          question: "The refractive index of diamond (highest among natural transparent media) is approximately:",
          answer: "2.42",
          wrongs: ["1.33", "1.50", "1.00"],
          explanation: "Diamond has a very high refractive index of 2.42, while water is 1.33 and crown glass is ~1.52.",
        },
        {
          question: "Mirror formula connecting object distance (u), image distance (v), and focal length (f) is:",
          answer: "1/v + 1/u = 1/f",
          wrongs: ["1/v − 1/u = 1/f", "1/u − 1/v = 1/f", "v + u = f"],
          explanation: "For spherical mirrors: 1/v + 1/u = 1/f; whereas for lenses: 1/v − 1/u = 1/f.",
        },
        {
          question: "A ray of light passing through the optical centre of a thin lens:",
          answer: "Emerges without any deviation",
          wrongs: ["Bends towards the normal", "Reflects back on the same path", "Becomes parallel to principal axis"],
          explanation: "Any ray passing through the optical centre O of a thin lens goes straight undeviated.",
        },
      ],
      facts: [
        { term: "Focal length and Radius of curvature relation", answer: "f = R / 2" },
        { term: "Lens formula", answer: "1/v − 1/u = 1/f" },
        { term: "Magnification of a spherical mirror", answer: "m = −v / u" },
        { term: "Magnification of a lens", answer: "m = +v / u" },
        { term: "Focal length of a plane mirror", answer: "Infinity (∞)" },
        { term: "Power of a convex (converging) lens", answer: "Positive (+ve)" },
        { term: "Power of a concave (diverging) lens", answer: "Negative (−ve)" },
        { term: "Refractive index of water", answer: "1.33" },
        { term: "Refractive index of air", answer: "1.0003" },
        { term: "Angle of incidence equals angle of reflection", answer: "First law of reflection (∠i = ∠r)" },
        { term: "Bending of light when entering denser medium", answer: "Bends towards the normal" },
        { term: "Bending of light when entering rarer medium", answer: "Bends away from the normal" },
        { term: "Mirror used in solar cookers & car headlights", answer: "Concave mirror" },
        { term: "Nature of image formed by a plane mirror", answer: "Virtual, erect & laterally inverted" },
        { term: "Image position when object is at Focus (F) of concave mirror", answer: "At Infinity (highly enlarged)" },
        { term: "Absolute refractive index formula", answer: "n = c / v (speed in vacuum / speed in medium)" },
        { term: "Net power of two thin lenses kept in contact", answer: "P = P₁ + P₂" },
        { term: "Sign of object distance (u) in New Cartesian sign convention", answer: "Always Negative (−)" },
        { term: "Refractive index of crown glass", answer: "1.52" },
        { term: "Lateral displacement depends directly on", answer: "Thickness of glass slab & angle of incidence" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        // Set A: Focal length from Radius of curvature (15 items)
        for (let i = 0; i < 15 && qs.length < count; i++) {
          const R = 12 + i * 4;
          const f = R / 2;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_rf_${i}`,
              classLevel: 10,
              subjectId: "physics",
              lessonId: "c10_phy_1",
              lessonTitle: "Light: Reflection & Refraction",
              question: `The radius of curvature of a spherical mirror is ${R} cm. What is its focal length?`,
              correctValue: f,
              offsets: [R - f, -2, 4, 6],
              suffix: " cm",
              explanation: `Using f = R / 2 = ${R} / 2 = ${f} cm.`,
              tag: "Mirror Numerical",
              seedStr: `${seedPrefix}_rf_${i}`,
            })
          );
        }
        // Set B: Power of lens P = 100 / f(cm) (15 items)
        const focalList = [10, 20, 25, 40, 50, -10, -20, -25, -40, -50, 5, -5, 100, -100, 200];
        for (let i = 0; i < focalList.length && qs.length < count; i++) {
          const fcm = focalList[i];
          const p = Math.round((100 / fcm) * 100) / 100;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_pw_${i}`,
              classLevel: 10,
              subjectId: "physics",
              lessonId: "c10_phy_1",
              lessonTitle: "Light: Reflection & Refraction",
              question: `A lens has focal length f = ${fcm > 0 ? `+${fcm}` : fcm} cm. Find its optical power in Dioptre (D):`,
              correctValue: p,
              offsets: [-p, 1, -1, 2],
              suffix: " D",
              allowNegative: true,
              explanation: `P = 1 / f(m) = 100 / ${fcm} = ${p > 0 ? `+${p}` : p} D.`,
              tag: "Lens Power Numerical",
              seedStr: `${seedPrefix}_pw_${i}`,
            })
          );
        }
        // Set C: Magnification m = -v/u or h'/h (15 items)
        for (let i = 0; i < 15 && qs.length < count; i++) {
          const u = 10 + i * 2;
          const v = u * (1 + (i % 3));
          const mag = Math.round((v / u) * 10) / 10;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_mg_${i}`,
              classLevel: 10,
              subjectId: "physics",
              lessonId: "c10_phy_1",
              lessonTitle: "Light: Reflection & Refraction",
              question: `A concave mirror produces a real image at ${v} cm in front of it when the object is placed at ${u} cm in front. Find the magnitude of magnification |m|:`,
              correctValue: mag,
              offsets: [1, 2, -0.5, 3],
              explanation: `|m| = v / u = ${v} / ${u} = ${mag}.`,
              tag: "Magnification Numerical",
              seedStr: `${seedPrefix}_mg_${i}`,
            })
          );
        }
        // Set D: Speed of light in medium v = c / n (10 items)
        const nList: [string, number, number][] = [
          ["glass (n = 1.5)", 1.5, 2.0],
          ["medium A (n = 2.0)", 2.0, 1.5],
          ["medium B (n = 1.25)", 1.25, 2.4],
          ["medium C (n = 3.0)", 3.0, 1.0],
          ["medium D (n = 2.5)", 2.5, 1.2],
          ["glycerine (n = 1.5)", 1.5, 2.0],
          ["dense flint (n = 1.6)", 1.6, 1.88],
          ["quartz (n = 1.5)", 1.5, 2.0],
          ["medium E (n = 1.2)", 1.2, 2.5],
          ["medium F (n = 2.4)", 2.4, 1.25],
        ];
        nList.forEach(([label, n, speed], i) => {
          if (qs.length >= count) return;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_sp_${i}`,
              classLevel: 10,
              subjectId: "physics",
              lessonId: "c10_phy_1",
              lessonTitle: "Light: Reflection & Refraction",
              question: `Speed of light in vacuum is 3 × 10⁸ m/s. Find speed of light in ${label} (in × 10⁸ m/s):`,
              correctValue: speed,
              offsets: [0.5, -0.5, 1.0, 1.5],
              suffix: " × 10⁸ m/s",
              explanation: `v = c / n = 3 / ${n} = ${speed} × 10⁸ m/s.`,
              tag: "Refractive Index Numerical",
              seedStr: `${seedPrefix}_sp_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "physics",
      lessonId: "c10_phy_2",
      lessonTitle: "The Human Eye & Colourful World",
      directMcqs: [
        {
          question: "The least distance of distinct vision (near point) for a young adult with normal vision is:",
          answer: "25 cm",
          wrongs: ["25 m", "2.5 cm", "Infinity"],
          explanation: "A healthy human eye can see clearly from 25 cm (near point) to infinity (far point).",
        },
        {
          question: "Which lens is used to correct Myopia (near-sightedness)?",
          answer: "Concave lens of suitable power",
          wrongs: ["Convex lens", "Cylindrical lens", "Bifocal lens"],
          explanation: "In myopia, the image forms in front of the retina; a concave lens diverges light onto the retina.",
        },
        {
          question: "Which lens is used to correct Hypermetropia (far-sightedness)?",
          answer: "Convex lens of suitable power",
          wrongs: ["Concave lens", "Plane glass", "Cylindrical lens"],
          explanation: "In hypermetropia, the image focuses behind the retina; a convex lens converges light onto the retina.",
        },
        {
          question: "The sky appears blue during clear daytime mainly due to:",
          answer: "Scattering of short-wavelength blue light (Rayleigh scattering)",
          wrongs: ["Dispersion of sunlight", "Total internal reflection", "Refraction by clouds"],
          explanation: "Fine atmospheric particles scatter shorter wavelengths (blue/violet) strongly compared to red.",
        },
        {
          question: "Which colour of light bends the LEAST while passing through a glass prism?",
          answer: "Red",
          wrongs: ["Violet", "Indigo", "Blue"],
          explanation: "Red light has the longest wavelength (~700 nm) and highest speed in glass, so it deviates the least.",
        },
        {
          question: "Twinkling of stars is caused by:",
          answer: "Atmospheric refraction of starlight",
          wrongs: ["Scattering of light by dust", "Dispersion of light", "Reflection from moon"],
          explanation: "Changing refractive index of atmospheric layers bends starlight continuously, causing twinkling.",
        },
        {
          question: "The image of an object is formed by the human eye on the:",
          answer: "Retina",
          wrongs: ["Cornea", "Iris", "Pupil"],
          explanation: "The eye lens forms a real and inverted image on the light-sensitive retina.",
        },
        {
          question: "Presbyopia (loss of accommodation in old age) is usually corrected using:",
          answer: "Bifocal lens",
          wrongs: ["Concave lens only", "Simple plane glass", "Red-tinted lens"],
          explanation: "Bifocal lenses have upper concave part for distant vision and lower convex part for near reading.",
        },
        {
          question: "How much extra daylight do we get daily because of advanced sunrise and delayed sunset?",
          answer: "4 minutes (2 min early + 2 min late)",
          wrongs: ["10 minutes", "1 minute", "30 seconds"],
          explanation: "Atmospheric refraction makes the Sun visible 2 minutes before sunrise and 2 minutes after sunset.",
        },
        {
          question: "The muscular diaphragm that controls the size of the pupil is:",
          answer: "Iris",
          wrongs: ["Ciliary muscles", "Optic nerve", "Vitreous humour"],
          explanation: "Iris regulates the amount of light entering the eye by adjusting the pupil's diameter.",
        },
      ],
      facts: [
        { term: "Far point of a normal human eye", answer: "Infinity (∞)" },
        { term: "Part through which maximum refraction of light enters the eye", answer: "Cornea" },
        { term: "Muscles that alter focal length of the eye lens", answer: "Ciliary muscles" },
        { term: "Ability of eye lens to adjust its focal length", answer: "Power of accommodation" },
        { term: "Medical condition where eye lens becomes milky/cloudy", answer: "Cataract" },
        { term: "Nature of image formed on human retina", answer: "Real and inverted" },
        { term: "Colour that deviates the MOST in a glass prism", answer: "Violet" },
        { term: "Scattering of light by colloidal particles", answer: "Tyndall effect" },
        { term: "Why danger signals are painted Red", answer: "Least scattered by fog or smoke" },
        { term: "Sky colour as seen by an astronaut in space", answer: "Black (no atmosphere to scatter light)" },
        { term: "Cause of rainbow formation after rain", answer: "Dispersion, refraction & internal reflection" },
        { term: "Angle between two lateral faces of a triangular prism", answer: "Angle of the prism (A)" },
        { term: "Minimum focal length / near vision lens adjustment", answer: "Ciliary muscles contract & lens thickens" },
        { term: "Defect corrected by cylindrical lens", answer: "Astigmatism" },
        { term: "Cells on retina sensitive to dim light (intensity)", answer: "Rod cells" },
        { term: "Cells on retina sensitive to bright light & colours", answer: "Cone cells" },
        { term: "Scientist who first obtained solar spectrum using prism", answer: "Sir Isaac Newton" },
        { term: "Blind spot on retina lacks", answer: "Photoreceptor (rod & cone) cells" },
        { term: "Reason planets do not twinkle like stars", answer: "Extended light sources (average out fluctuations)" },
        { term: "Fluid present between cornea and eye lens", answer: "Aqueous humour" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        // Myopia corrective lens power: far point d cm -> P = -100/d (15 items)
        const farPts = [50, 80, 100, 125, 200, 250, 400, 500, 40, 25, 20, 1000, 160, 62.5, 33.3];
        for (let i = 0; i < farPts.length && qs.length < count; i++) {
          const d = farPts[i];
          const p = Math.round((-100 / d) * 100) / 100;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_myo_${i}`,
              classLevel: 10,
              subjectId: "physics",
              lessonId: "c10_phy_2",
              lessonTitle: "The Human Eye & Colourful World",
              question: `The far point of a myopic person is ${d} cm in front of the eye. Find the power of the concave lens required to correct it:`,
              correctValue: p,
              offsets: [-p, 1, -1, 0.5],
              suffix: " D",
              allowNegative: true,
              explanation: `For myopia correction, f = −far point = −${d} cm, so P = 100 / (−${d}) = ${p} D.`,
              tag: "Eye Defect Numerical",
              seedStr: `${seedPrefix}_myo_${i}`,
            })
          );
        }
        // Hypermetropia near point N cm -> 1/f = 1/(-N) - 1/(-25) => P = (100/25) - (100/N) = 4 - 100/N (12 items)
        const nearPts = [50, 100, 40, 75, 200, 125, 62.5, 80, 250, 500, 33.3, 150];
        for (let i = 0; i < nearPts.length && qs.length < count; i++) {
          const near = nearPts[i];
          const p = Math.round((4 - 100 / near) * 100) / 100;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_hyp_${i}`,
              classLevel: 10,
              subjectId: "physics",
              lessonId: "c10_phy_2",
              lessonTitle: "The Human Eye & Colourful World",
              question: `The near point of a hypermetropic eye is ${near} cm (normal = 25 cm). What is the power of the convex lens required for reading?`,
              correctValue: p,
              offsets: [-p, 1.5, -1.0, 2.0],
              suffix: " D",
              allowNegative: true,
              explanation: `P = 100/25 − 100/${near} = 4 − ${(100 / near).toFixed(2)} = +${p} D.`,
              tag: "Eye Defect Numerical",
              seedStr: `${seedPrefix}_hyp_${i}`,
            })
          );
        }
        // Prism deviation formula D = i + e - A (15 items)
        for (let i = 0; i < 15 && qs.length < count; i++) {
          const angleI = 40 + i * 2;
          const angleE = 36 + (i % 5) * 3;
          const prismA = 60;
          const dev = angleI + angleE - prismA;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_prs_${i}`,
              classLevel: 10,
              subjectId: "physics",
              lessonId: "c10_phy_2",
              lessonTitle: "The Human Eye & Colourful World",
              question: `In a 60° glass prism, if angle of incidence is ${angleI}° and angle of emergence is ${angleE}°, calculate the angle of deviation δ:`,
              correctValue: dev,
              offsets: [10, -10, 5, -5],
              suffix: "°",
              explanation: `Using prism relation δ = i + e − A = ${angleI}° + ${angleE}° − 60° = ${dev}°.`,
              tag: "Prism Angle",
              seedStr: `${seedPrefix}_prs_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "physics",
      lessonId: "c10_phy_3",
      lessonTitle: "Electricity",
      directMcqs: [
        {
          question: "The SI unit of electric charge is:",
          answer: "Coulomb (C)",
          wrongs: ["Ampere (A)", "Volt (V)", "Ohm (Ω)"],
          explanation: "Electric charge Q is measured in Coulombs (C); 1 C ≈ 6.25 × 10¹⁸ electrons.",
        },
        {
          question: "An ammeter is always connected in an electric circuit in:",
          answer: "Series",
          wrongs: ["Parallel", "Across the battery only", "Open loop"],
          explanation: "An ammeter has very low resistance and measures current flowing through the path in series.",
        },
        {
          question: "A voltmeter is always connected across the points where potential difference is measured in:",
          answer: "Parallel",
          wrongs: ["Series", "Short circuit", "Earth wire"],
          explanation: "A voltmeter has very high resistance so negligible current passes through it in parallel.",
        },
        {
          question: "Which metal is universally used for making the filament of an incandescent electric bulb?",
          answer: "Tungsten",
          wrongs: ["Nichrome", "Copper", "Aluminium"],
          explanation: "Tungsten has a very high melting point (3380°C) and stays intact at white heat.",
        },
        {
          question: "The heating element of an electric iron or toaster is made of an alloy called:",
          answer: "Nichrome",
          wrongs: ["Tungsten", "Constant copper", "Silver"],
          explanation: "Nichrome (Ni-Cr-Mn-Fe alloy) has high resistivity and does not oxidise easily at high temperatures.",
        },
        {
          question: "1 kilowatt-hour (1 kWh), the commercial unit of electrical energy, equals:",
          answer: "3.6 × 10⁶ Joules",
          wrongs: ["3.6 × 10³ Joules", "1000 Joules", "3.6 × 10⁹ Joules"],
          explanation: "1 kWh = 1000 W × 3600 s = 3,600,000 J = 3.6 × 10⁶ J.",
        },
        {
          question: "If a wire is stretched to double its original length (keeping volume constant), its resistance becomes:",
          answer: "4 times",
          wrongs: ["2 times", "Half", "8 times"],
          explanation: "Doubling length halves cross-sectional area, so R' = ρ(2L)/(A/2) = 4R.",
        },
        {
          question: "Domestic household appliances are always connected in:",
          answer: "Parallel combination",
          wrongs: ["Series combination", "Half-series only", "Open circuit"],
          explanation: "In parallel, each appliance gets the full 220V supply and has its own independent switch.",
        },
        {
          question: "Joule's law of heating states that heat produced H in a resistor is:",
          answer: "H = I²Rt",
          wrongs: ["H = IRt", "H = VIt²", "H = I²R/t"],
          explanation: "Heat generated is proportional to square of current (I²), resistance (R), and time (t).",
        },
        {
          question: "Which material has the lowest electrical resistivity and is the best conductor?",
          answer: "Silver",
          wrongs: ["Copper", "Tungsten", "Nichrome"],
          explanation: "Silver has the lowest resistivity (1.60 × 10⁻⁸ Ω·m) among metals.",
        },
      ],
      facts: [
        { term: "SI unit of electric current", answer: "Ampere (A)" },
        { term: "SI unit of electric potential difference", answer: "Volt (V)" },
        { term: "SI unit of electrical resistance", answer: "Ohm (Ω)" },
        { term: "SI unit of electrical resistivity (ρ)", answer: "Ohm-metre (Ω·m)" },
        { term: "SI unit of electric power", answer: "Watt (W)" },
        { term: "Charge of a single electron", answer: "1.6 × 10⁻¹⁹ C" },
        { term: "Ohm's Law mathematical form", answer: "V = I × R (at constant temperature)" },
        { term: "Combined resistance in series", answer: "Rₛ = R₁ + R₂ + R₃" },
        { term: "Combined resistance in parallel", answer: "1/Rₚ = 1/R₁ + 1/R₂ + 1/R₃" },
        { term: "Electric power formulas", answer: "P = V·I = I²R = V²/R" },
        { term: "1 Horsepower (1 HP) in Watts", answer: "746 W" },
        { term: "Component used to vary current without changing voltage source", answer: "Rheostat (variable resistor)" },
        { term: "Resistance of a conductor is directly proportional to", answer: "Its length (L)" },
        { term: "Resistance of a conductor is inversely proportional to", answer: "Area of cross-section (A)" },
        { term: "Fuse wire characteristic", answer: "High resistance & low melting point (Tin-Lead alloy)" },
        { term: "Gases filled in electric bulbs to prolong filament life", answer: "Chemically inactive Nitrogen & Argon" },
        { term: "1 Volt equals", answer: "1 Joule / 1 Coulomb" },
        { term: "1 Ampere equals", answer: "1 Coulomb / 1 second" },
        { term: "Number of electrons in 1 Coulomb charge", answer: "6.25 × 10¹⁸ electrons" },
        { term: "Instrument that detects presence of tiny current", answer: "Galvanometer" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        // V = I * R numericals (15)
        for (let i = 0; i < 15 && qs.length < count; i++) {
          const current = 2 + (i % 6);
          const res = 4 + i * 2;
          const volt = current * res;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_ohm_${i}`,
              classLevel: 10,
              subjectId: "physics",
              lessonId: "c10_phy_3",
              lessonTitle: "Electricity",
              question: `A current of ${current} A flows through a resistor of ${res} Ω. Calculate the potential difference across it:`,
              correctValue: volt,
              offsets: [res, -current, 4, 8],
              suffix: " V",
              explanation: `By Ohm's law, V = I × R = ${current} × ${res} = ${volt} V.`,
              tag: "Ohm's Law Numerical",
              seedStr: `${seedPrefix}_ohm_${i}`,
            })
          );
        }
        // Series + Parallel Resistance (15)
        for (let i = 0; i < 15 && qs.length < count; i++) {
          if (i % 2 === 0) {
            const r1 = 3 + i;
            const r2 = 5 + i;
            const r3 = 4 + (i % 4);
            const rs = r1 + r2 + r3;
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_ser_${i}`,
                classLevel: 10,
                subjectId: "physics",
                lessonId: "c10_phy_3",
                lessonTitle: "Electricity",
                question: `Three resistors of ${r1} Ω, ${r2} Ω, and ${r3} Ω are connected in series. Total equivalent resistance is:`,
                correctValue: rs,
                offsets: [-2, 4, 6, -4],
                suffix: " Ω",
                explanation: `In series, Rₛ = R₁ + R₂ + R₃ = ${r1} + ${r2} + ${r3} = ${rs} Ω.`,
                tag: "Series Circuit",
                seedStr: `${seedPrefix}_ser_${i}`,
              })
            );
          } else {
            const k = 1 + Math.floor(i / 2);
            const r1 = 3 * k;
            const r2 = 6 * k;
            const rp = 2 * k;
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_par_${i}`,
                classLevel: 10,
                subjectId: "physics",
                lessonId: "c10_phy_3",
                lessonTitle: "Electricity",
                question: `Two resistors of ${r1} Ω and ${r2} Ω are connected in parallel. Find their equivalent resistance:`,
                correctValue: rp,
                offsets: [r1 + r2, k, -k, r1],
                suffix: " Ω",
                explanation: `1/Rₚ = 1/${r1} + 1/${r2} = 3/${r2} → Rₚ = ${rp} Ω.`,
                tag: "Parallel Circuit",
                seedStr: `${seedPrefix}_par_${i}`,
              })
            );
          }
        }
        // Power & Energy P = VI & H = I²Rt (15)
        for (let i = 0; i < 15 && qs.length < count; i++) {
          if (i % 2 === 0) {
            const curr = 2 + (i % 5);
            const res = 5 + i * 2;
            const time = 2 + (i % 3);
            const heat = curr * curr * res * time;
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_heat_${i}`,
                classLevel: 10,
                subjectId: "physics",
                lessonId: "c10_phy_3",
                lessonTitle: "Electricity",
                question: `If ${curr} A current flows through a ${res} Ω resistor for ${time} seconds, calculate heat produced (H = I²Rt):`,
                correctValue: heat,
                offsets: [curr * res * time, 20, -20, 40],
                suffix: " J",
                explanation: `H = I²Rt = ${curr}² × ${res} × ${time} = ${heat} Joules.`,
                tag: "Heating Effect",
                seedStr: `${seedPrefix}_heat_${i}`,
              })
            );
          } else {
            const v = 220;
            const curr = 1 + (i % 5);
            const power = v * curr;
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_pwr_${i}`,
                classLevel: 10,
                subjectId: "physics",
                lessonId: "c10_phy_3",
                lessonTitle: "Electricity",
                question: `An electric appliance connected to ${v} V draws ${curr} A current. What is its power consumption?`,
                correctValue: power,
                offsets: [110, -110, 220, -50],
                suffix: " W",
                explanation: `Power P = V × I = ${v} × ${curr} = ${power} W.`,
                tag: "Electric Power",
                seedStr: `${seedPrefix}_pwr_${i}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "physics",
      lessonId: "c10_phy_4",
      lessonTitle: "Magnetic Effects of Electric Current",
      directMcqs: [
        {
          question: "Inside a long straight current-carrying solenoid, the magnetic field is:",
          answer: "Uniform and parallel at all points",
          wrongs: ["Zero everywhere", "Decreases sharply towards centre", "Circular perpendicular to axis"],
          explanation: "Field lines inside a solenoid are parallel straight lines, indicating uniform magnetic field.",
        },
        {
          question: "The colour of insulation on the Earth wire in Indian domestic circuits is:",
          answer: "Green",
          wrongs: ["Red", "Black", "Blue"],
          explanation: "Standard coding: Live = Red (or brown), Neutral = Black (or light blue), Earth = Green.",
        },
        {
          question: "In India, the frequency of domestic Alternating Current (AC) supply is:",
          answer: "50 Hz",
          wrongs: ["60 Hz", "100 Hz", "220 Hz"],
          explanation: "AC mains in India operate at 220 V and 50 Hz (reversing direction 100 times per second).",
        },
        {
          question: "Which rule gives the direction of force experienced by a current-carrying conductor in a magnetic field?",
          answer: "Fleming's Left-Hand Rule",
          wrongs: ["Fleming's Right-Hand Rule", "Maxwell's Corkscrew Rule", "Ohm's Law"],
          explanation: "Fleming's Left-Hand Rule relates Force (Thumb), Magnetic Field (Forefinger), and Current (Middle finger).",
        },
        {
          question: "The device used for converting electrical energy into mechanical energy is:",
          answer: "Electric Motor",
          wrongs: ["Electric Generator", "Galvanometer", "Voltmeter"],
          explanation: "An electric motor converts electrical energy into rotational mechanical energy.",
        },
        {
          question: "Electromagnetic induction was discovered by:",
          answer: "Michael Faraday",
          wrongs: ["Hans Christian Oersted", "Andre Marie Ampere", "Georg Simon Ohm"],
          explanation: "Michael Faraday discovered electromagnetic induction in 1831.",
        },
        {
          question: "At the time of a short circuit, the current in the circuit:",
          answer: "Increases heavily",
          wrongs: ["Reduces to zero", "Does not change", "Varies continuously"],
          explanation: "When live and neutral wires touch directly, resistance drops nearly to zero and current surges dangerously.",
        },
        {
          question: "Which rule is used to determine the direction of induced current in a generator?",
          answer: "Fleming's Right-Hand Rule",
          wrongs: ["Fleming's Left-Hand Rule", "Right-Hand Thumb Rule", "Joule's Rule"],
          explanation: "Fleming's Right-Hand Rule gives induced current direction when a conductor moves in a magnetic field.",
        },
        {
          question: "What type of core is placed inside a solenoid to make a strong temporary electromagnet?",
          answer: "Soft iron core",
          wrongs: ["Steel bar", "Copper rod", "Wooden stick"],
          explanation: "Soft iron quickly magnetises when current flows and demagnetises when switched off.",
        },
        {
          question: "Potential difference between Live wire and Neutral wire in Indian homes is:",
          answer: "220 V",
          wrongs: ["110 V", "440 V", "50 V"],
          explanation: "Standard domestic single-phase voltage between live and neutral wires in India is 220 V.",
        },
      ],
      facts: [
        { term: "Rule for direction of magnetic field around straight current wire", answer: "Right-Hand Thumb Rule" },
        { term: "Scientist who discovered magnetic effect of electric current (1820)", answer: "Hans Christian Oersted" },
        { term: "SI unit of magnetic field strength", answer: "Tesla (T)" },
        { term: "Property of magnetic field lines at any point outside magnet", answer: "Emerge from North & merge at South pole" },
        { term: "Why two magnetic field lines never intersect", answer: "Compass cannot point in two directions at one point" },
        { term: "Device converting mechanical energy into electrical energy", answer: "Electric Generator (Dynamo)" },
        { term: "Component reversing current direction every half rotation in DC motor", answer: "Split-ring commutator" },
        { term: "Safety device protecting circuits from overloading & short circuit", answer: "Electric Fuse / MCB" },
        { term: "Advantage of AC over DC for long-distance transmission", answer: "Less energy loss & easy voltage stepping" },
        { term: "Direction of magnetic field lines inside a bar magnet", answer: "From South pole to North pole" },
        { term: "Role of Earth wire on metallic appliances", answer: "Provides low-resistance path to prevent shock" },
        { term: "Material used for permanent magnets", answer: "Alnico / Steel" },
        { term: "How many times 50 Hz AC reverses direction in 1 second", answer: "100 times" },
        { term: "Standard rating of domestic power circuit (geyser/AC)", answer: "15 A" },
        { term: "Standard rating of lighting circuit (bulbs/fans)", answer: "5 A" },
        { term: "Magnetic field at centre of circular loop is proportional to", answer: "Current (I) & number of turns (n)" },
        { term: "Shape of magnetic field lines around straight conductor", answer: "Concentric circles" },
        { term: "Device used to detect direction & presence of induced current", answer: "Galvanometer" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        // AC reversals = 2 * f * t (12)
        const freqs = [50, 60, 25, 40, 100];
        for (let i = 0; i < 12 && qs.length < count; i++) {
          const f = freqs[i % freqs.length];
          const sec = 1 + Math.floor(i / freqs.length);
          const rev = 2 * f * sec;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_ac_${i}`,
              classLevel: 10,
              subjectId: "physics",
              lessonId: "c10_phy_4",
              lessonTitle: "Magnetic Effects of Electric Current",
              question: `An Alternating Current (AC) supply has frequency ${f} Hz. How many times does it reverse its direction in ${sec} second(s)?`,
              correctValue: rev,
              offsets: [f * sec, 10, -10, 50],
              suffix: " times",
              explanation: `Each cycle reverses twice, so reversals = 2 × ${f} × ${sec} = ${rev} times.`,
              tag: "AC Frequency",
              seedStr: `${seedPrefix}_ac_${i}`,
            })
          );
        }
        // Safe fuse rating I = P / V (12)
        const wattages = [440, 660, 880, 1100, 1540, 1760, 1980, 2200, 2640, 3080, 3300, 3520];
        wattages.forEach((w, i) => {
          if (qs.length >= count) return;
          const exactI = w / 220;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_fus_${i}`,
              classLevel: 10,
              subjectId: "physics",
              lessonId: "c10_phy_4",
              lessonTitle: "Magnetic Effects of Electric Current",
              question: `An electric heater rated ${w} W works on a 220 V domestic line. How much current does it draw?`,
              correctValue: exactI,
              offsets: [1, -1, 2, 3],
              suffix: " A",
              explanation: `Current I = P / V = ${w} / 220 = ${exactI} A.`,
              tag: "Domestic Circuit",
              seedStr: `${seedPrefix}_fus_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "physics",
      lessonId: "c10_phy_5",
      lessonTitle: "Sources of Energy",
      directMcqs: [
        {
          question: "Which is the main combustible constituent of Biogas (Gobar gas)?",
          answer: "Methane (CH₄)",
          wrongs: ["Carbon dioxide", "Hydrogen sulphide", "Nitrogen"],
          explanation: "Biogas contains up to 75% Methane (CH₄) and burns cleanly without smoke.",
        },
        {
          question: "Solar cells are commonly manufactured using which semiconductor element?",
          answer: "Silicon",
          wrongs: ["Copper", "Tungsten", "Aluminium"],
          explanation: "Silicon (pure crystal silicon) is the primary material in solar photovoltaic cells, connected using silver.",
        },
        {
          question: "Which country is famously called the 'Country of Winds'?",
          answer: "Denmark",
          wrongs: ["India", "Switzerland", "Japan"],
          explanation: "Denmark generates a huge share of its electricity from wind turbines and is called the 'Country of Winds'.",
        },
        {
          question: "Which nuclear reaction is the source of tremendous energy in the Sun and stars?",
          answer: "Nuclear Fusion",
          wrongs: ["Nuclear Fission", "Chemical Combustion", "Radioactive Beta Decay"],
          explanation: "Hydrogen nuclei fuse into Helium inside the Sun's core, releasing immense energy.",
        },
        {
          question: "Minimum wind speed required for a windmill generator to produce electricity steadily is about:",
          answer: "15 km/h",
          wrongs: ["5 km/h", "50 km/h", "2 km/h"],
          explanation: "Wind speed must be higher than 15 km/h to maintain effective rotor speed.",
        },
        {
          question: "Ocean Thermal Energy Conversion (OTEC) works when the temperature difference between surface water and 2 km deep water is at least:",
          answer: "20°C (or 20 K)",
          wrongs: ["5°C", "100°C", "2°C"],
          explanation: "OTEC power plants require at least a 20°C temperature gradient to boil ammonia.",
        },
      ],
      facts: [
        { term: "Ultimate source of almost all energy on Earth", answer: "The Sun (Solar Energy)" },
        { term: "Metal used to interconnect solar cells in a solar panel", answer: "Silver" },
        { term: "Reaction used in commercial nuclear power plants", answer: "Nuclear Fission (of Uranium-235)" },
        { term: "Form of energy converted in a Hydroelectric power plant", answer: "Potential energy of stored water → Electrical energy" },
        { term: "Hot molten rock spots deep inside Earth's crust used for Geothermal energy", answer: "Hot spots" },
        { term: "Major non-renewable fossil fuels", answer: "Coal, Petroleum & Natural Gas" },
        { term: "Black-painted inner surface of a solar cooker serves to", answer: "Absorb maximum heat radiation" },
        { term: "Glass sheet cover on a solar cooker creates", answer: "Greenhouse effect (traps infrared heat)" },
        { term: "Mirror used as reflector in box/concentrator solar cookers", answer: "Plane / Concave mirror" },
        { term: "Gas causing acid rain when fossil fuels burn", answer: "Oxides of Sulphur & Nitrogen" },
        { term: "Residue left after anaerobic digestion in biogas plant is rich in", answer: "Nitrogen and Phosphorus (manure)" },
        { term: "Energy derived from periodic rise & fall of sea water due to Moon", answer: "Tidal energy" },
        { term: "Fuel with highest calorific value (~150 kJ/g)", answer: "Hydrogen" },
        { term: "Percentage of Methane in biogas", answer: "Up to 75%" },
        { term: "Clean gaseous fuel compressed for vehicles (CNG)", answer: "Compressed Natural Gas (mainly Methane)" },
        { term: "Major hazard of nuclear power generation", answer: "Storage & disposal of radioactive nuclear waste" },
        { term: "Wood burned in limited oxygen supply produces", answer: "Charcoal (higher calorific value, smokeless)" },
        { term: "Renewable energy source independent of sunlight", answer: "Geothermal & Tidal energy" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        // Solar cell array voltage/power (12)
        for (let i = 0; i < 12 && qs.length < count; i++) {
          const cells = 10 + i * 5;
          const vPerCell = 0.5;
          const totalV = cells * vPerCell;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_sol_${i}`,
              classLevel: 10,
              subjectId: "physics",
              lessonId: "c10_phy_5",
              lessonTitle: "Sources of Energy",
              question: `A typical solar cell develops 0.5 V when exposed to sunlight. What voltage is produced by ${cells} such cells connected in series?`,
              correctValue: totalV,
              offsets: [cells, -2.5, 2.5, 5],
              suffix: " V",
              explanation: `In series, voltages add up: ${cells} × 0.5 V = ${totalV} V.`,
              tag: "Solar Panel Numerical",
              seedStr: `${seedPrefix}_sol_${i}`,
            })
          );
        }
        // Calorific value heat = mass * CV (10)
        for (let i = 0; i < 10 && qs.length < count; i++) {
          const mass = 2 + i;
          const cv = 50; // LPG ~ 50-55 kJ/g -> 50 MJ/kg
          const heat = mass * cv;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_cal_${i}`,
              classLevel: 10,
              subjectId: "physics",
              lessonId: "c10_phy_5",
              lessonTitle: "Sources of Energy",
              question: `If the calorific value of LPG is 50 kJ/g, how much heat energy is produced by burning ${mass} g of LPG completely?`,
              correctValue: heat,
              offsets: [50, -50, 25, 100],
              suffix: " kJ",
              explanation: `Heat = mass × calorific value = ${mass} × 50 = ${heat} kJ.`,
              tag: "Calorific Value",
              seedStr: `${seedPrefix}_cal_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 9 PHYSICS (5 Lessons × 100 MCQs = 500)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "physics",
      lessonId: "c9_phy_1",
      lessonTitle: "Motion",
      directMcqs: [
        {
          question: "The slope of a distance–time graph represents:",
          answer: "Speed of the object",
          wrongs: ["Acceleration", "Displacement", "Force"],
          explanation: "Slope = Δdistance / Δtime = Speed.",
        },
        {
          question: "The area enclosed under a velocity–time graph represents:",
          answer: "Displacement (distance travelled)",
          wrongs: ["Acceleration", "Momentum", "Jerk"],
          explanation: "Area under v–t curve = velocity × time = displacement.",
        },
        {
          question: "If an athlete completes one full round of a circular track of radius r, her net displacement is:",
          answer: "Zero",
          wrongs: ["2πr", "πr²", "2r"],
          explanation: "Initial and final positions coincide after one complete round, so shortest displacement = 0.",
        },
        {
          question: "The SI unit of acceleration is:",
          answer: "m/s²",
          wrongs: ["m/s", "m²/s", "km/h"],
          explanation: "Acceleration is rate of change of velocity per second: (m/s)/s = m/s².",
        },
        {
          question: "Which physical quantity is measured by the odometer of an automobile?",
          answer: "Distance travelled",
          wrongs: ["Instantaneous speed", "Acceleration", "Average velocity"],
          explanation: "An odometer measures total distance covered, while a speedometer measures instantaneous speed.",
        },
        {
          question: "Uniform circular motion is always an example of:",
          answer: "Accelerated motion (direction changes continuously)",
          wrongs: ["Zero acceleration", "Constant velocity", "Retarded motion only"],
          explanation: "Though speed is constant, direction of velocity changes at every point, so it is accelerated.",
        },
      ],
      facts: [
        { term: "First equation of motion", answer: "v = u + at" },
        { term: "Second equation of motion", answer: "s = ut + ½at²" },
        { term: "Third equation of motion", answer: "v² − u² = 2as" },
        { term: "Slope of velocity–time graph", answer: "Acceleration (a)" },
        { term: "Conversion factor from km/h to m/s", answer: "Multiply by 5 / 18" },
        { term: "Vector quantity having both magnitude & direction", answer: "Velocity (and Displacement)" },
        { term: "Scalar quantity having magnitude only", answer: "Speed (and Distance)" },
        { term: "Ratio of displacement to distance for straight one-way motion", answer: "Equal to 1" },
        { term: "Negative acceleration is called", answer: "Retardation (Deceleration)" },
        { term: "Speed in a circle of radius r and time T", answer: "v = 2πr / T" },
        { term: "Velocity of a body starting from rest (u)", answer: "0 m/s" },
        { term: "Velocity of a body coming to rest (v)", answer: "0 m/s" },
        { term: "Shape of distance–time graph for uniform speed", answer: "Straight inclined line" },
        { term: "Shape of velocity–time graph for constant velocity", answer: "Line parallel to time axis" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        // km/h to m/s (15)
        for (let i = 1; i <= 15 && qs.length < count; i++) {
          const ms = i * 5;
          const kmh = ms * 3.6;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_kms_${i}`,
              classLevel: 9,
              subjectId: "physics",
              lessonId: "c9_phy_1",
              lessonTitle: "Motion",
              question: `Convert ${kmh} km/h into m/s:`,
              correctValue: ms,
              offsets: [5, -5, 10, 15],
              suffix: " m/s",
              explanation: `${kmh} × (5/18) = ${ms} m/s.`,
              tag: "Unit Conversion",
              seedStr: `${seedPrefix}_kms_${i}`,
            })
          );
        }
        // v = u + at & s = ut + 1/2 at^2 (25)
        for (let i = 0; i < 25 && qs.length < count; i++) {
          if (i % 2 === 0) {
            const u = (i % 5) * 2;
            const a = 2 + (i % 4);
            const t = 3 + (i % 5);
            const v = u + a * t;
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_eq1_${i}`,
                classLevel: 9,
                subjectId: "physics",
                lessonId: "c9_phy_1",
                lessonTitle: "Motion",
                question: `A car starts with initial velocity u = ${u} m/s and accelerates uniformly at ${a} m/s² for ${t} s. Find its final velocity:`,
                correctValue: v,
                offsets: [a, -a, 4, -4],
                suffix: " m/s",
                explanation: `v = u + at = ${u} + (${a} × ${t}) = ${v} m/s.`,
                tag: "Equation of Motion",
                seedStr: `${seedPrefix}_eq1_${i}`,
              })
            );
          } else {
            const a = 2 + (i % 4) * 2;
            const t = 2 + (i % 5);
            const s = 0.5 * a * t * t;
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_eq2_${i}`,
                classLevel: 9,
                subjectId: "physics",
                lessonId: "c9_phy_1",
                lessonTitle: "Motion",
                question: `Starting from rest, a train accelerates uniformly at ${a} m/s² for ${t} seconds. Find the distance covered:`,
                correctValue: s,
                offsets: [a * t, 10, -10, 20],
                suffix: " m",
                explanation: `s = ut + ½at² = 0 + ½ × ${a} × ${t}² = ${s} m.`,
                tag: "Distance Numerical",
                seedStr: `${seedPrefix}_eq2_${i}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "physics",
      lessonId: "c9_phy_2",
      lessonTitle: "Force & Laws of Motion",
      directMcqs: [
        {
          question: "The property of a body to resist any change in its state of rest or uniform motion is called:",
          answer: "Inertia",
          wrongs: ["Momentum", "Impulse", "Friction"],
          explanation: "Newton's First Law is also called the Law of Inertia; inertia depends directly on mass.",
        },
        {
          question: "The SI unit of Force is:",
          answer: "Newton (N)",
          wrongs: ["Joule (J)", "Pascal (Pa)", "Watt (W)"],
          explanation: "1 Newton = 1 kg·m/s².",
        },
        {
          question: "Action and reaction forces (Newton's 3rd Law) always act on:",
          answer: "Two different bodies simultaneously",
          wrongs: ["The exact same body", "Only stationary objects", "Different directions on one particle"],
          explanation: "Action and reaction are equal and opposite but never cancel each other because they act on two different bodies.",
        },
        {
          question: "Why does a cricketer pull his hands backwards while catching a fast-moving ball?",
          answer: "To increase time of impact and reduce rate of change of momentum (force)",
          wrongs: ["To increase momentum of the ball", "To decrease the mass of the ball", "To apply gravitational pull"],
          explanation: "By Newton's 2nd Law F = Δp / Δt, increasing time Δt drastically decreases the force F on the hands.",
        },
        {
          question: "Which of the following has the greatest inertia?",
          answer: "A railway train engine",
          wrongs: ["A bicycle", "A cricket ball", "A rupee coin"],
          explanation: "Inertia is directly proportional to mass; the train engine has the largest mass.",
        },
      ],
      facts: [
        { term: "Formula for Linear Momentum (p)", answer: "p = m × v" },
        { term: "SI unit of Momentum", answer: "kg·m/s" },
        { term: "Newton's Second Law of Motion formula", answer: "F = m × a" },
        { term: "Law governing rocket propulsion & gun recoil", answer: "Conservation of Momentum & Newton's 3rd Law" },
        { term: "When balanced forces act on a resting object", answer: "Object remains at rest (net force = 0)" },
        { term: "Effect of unbalanced force on a moving object", answer: "Changes speed or direction of motion" },
        { term: "Quantitative measure of inertia of a body", answer: "Its Mass (m)" },
        { term: "Tendency of passengers to fall forward when bus brakes suddenly", answer: "Inertia of motion" },
        { term: "Tendency of dust to fall out when carpet is beaten with a stick", answer: "Inertia of rest" },
        { term: "Total momentum of an isolated system before and after collision", answer: "Remains conserved (constant)" },
        { term: "Impulse equals", answer: "Force × Time = Change in momentum" },
        { term: "Force required to impart 1 m/s² acceleration to 1 kg mass", answer: "1 Newton (1 N)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        // F = ma (15)
        for (let i = 0; i < 15 && qs.length < count; i++) {
          const m = 4 + i * 2;
          const a = 2 + (i % 5);
          const f = m * a;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_fma_${i}`,
              classLevel: 9,
              subjectId: "physics",
              lessonId: "c9_phy_2",
              lessonTitle: "Force & Laws of Motion",
              question: `What net force is needed to give a mass of ${m} kg an acceleration of ${a} m/s²?`,
              correctValue: f,
              offsets: [m + a, -4, 6, 10],
              suffix: " N",
              explanation: `F = m × a = ${m} × ${a} = ${f} N.`,
              tag: "Newton 2nd Law",
              seedStr: `${seedPrefix}_fma_${i}`,
            })
          );
        }
        // Recoil velocity V = -mv/M (12)
        for (let i = 0; i < 12 && qs.length < count; i++) {
          const bulletKg = 0.02 * (1 + (i % 3));
          const vBullet = 100 * (1 + (i % 4));
          const gunKg = 2 + (i % 3);
          const recoil = Math.round(((bulletKg * vBullet) / gunKg) * 100) / 100;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_rec_${i}`,
              classLevel: 9,
              subjectId: "physics",
              lessonId: "c9_phy_2",
              lessonTitle: "Force & Laws of Motion",
              question: `A bullet of mass ${Math.round(bulletKg * 1000)} g is fired horizontally at ${vBullet} m/s from a ${gunKg} kg pistol. Find the recoil speed of the pistol:`,
              correctValue: recoil,
              offsets: [1, -0.5, 2, 0.5],
              suffix: " m/s",
              explanation: `By momentum conservation, M·V = m·v → V = (${bulletKg} × ${vBullet}) / ${gunKg} = ${recoil} m/s.`,
              tag: "Recoil Numerical",
              seedStr: `${seedPrefix}_rec_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "physics",
      lessonId: "c9_phy_3",
      lessonTitle: "Gravitation",
      directMcqs: [
        {
          question: "What is the value of Universal Gravitational Constant G?",
          answer: "6.67 × 10⁻¹¹ N·m²/kg²",
          wrongs: ["9.8 m/s²", "6.67 × 10¹¹ N·m²/kg²", "3 × 10⁸ m/s"],
          explanation: "Universal constant G = 6.67 × 10⁻¹¹ N·m²/kg² everywhere in the universe.",
        },
        {
          question: "The weight of an object on the Moon compared to its weight on Earth is:",
          answer: "1/6th of its weight on Earth",
          wrongs: ["6 times its weight on Earth", "Same as on Earth", "Zero"],
          explanation: "Moon's gravity is roughly 1/6th that of Earth, so weight Wₘ = Wₑ / 6 (while mass remains unchanged).",
        },
        {
          question: "Where is the acceleration due to gravity (g) maximum on Earth's surface?",
          answer: "At the Poles",
          wrongs: ["At the Equator", "At the centre of Earth", "At Mount Everest summit"],
          explanation: "Earth is flattened at the poles (smaller radius), so g = GM/R² is greater at the poles than at the equator.",
        },
        {
          question: "Thrust per unit surface area is called:",
          answer: "Pressure",
          wrongs: ["Buoyancy", "Momentum", "Density"],
          explanation: "Pressure = Thrust / Area, with SI unit Pascal (N/m²).",
        },
        {
          question: "An object floats in a liquid if the buoyant force is:",
          answer: "Equal to or greater than the object's weight (density ≤ liquid density)",
          wrongs: ["Zero", "Smaller than object's weight", "Equal to mass squared"],
          explanation: "According to Archimedes' Principle, if density of body ≤ density of fluid, it floats.",
        },
      ],
      facts: [
        { term: "SI unit of Pressure", answer: "Pascal (Pa = N/m²)" },
        { term: "Standard value of acceleration due to gravity (g) on Earth", answer: "9.8 m/s²" },
        { term: "Newton's Universal Law of Gravitation", answer: "F = G·M·m / d²" },
        { term: "Value of acceleration due to gravity at Earth's centre", answer: "Zero" },
        { term: "If distance between two masses is doubled, gravitational force becomes", answer: "One-fourth (1/4)" },
        { term: "Instrument used to measure purity of milk using Archimedes' Principle", answer: "Lactometer" },
        { term: "Instrument used to measure density of liquids", answer: "Hydrometer" },
        { term: "Density of pure water at 4°C", answer: "1000 kg/m³ (1 g/cm³)" },
        { term: "Relative density formula", answer: "Density of substance / Density of water" },
        { term: "Unit of Relative Density", answer: "No unit (dimensionless ratio)" },
        { term: "Upward force exerted by a fluid on an immersed object", answer: "Buoyant force (Upthrust)" },
        { term: "Quantity that remains constant everywhere (Earth, Moon, Space)", answer: "Mass (m)" },
        { term: "SI unit of Weight (W = m × g)", answer: "Newton (N)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 1; i <= 15 && qs.length < count; i++) {
          const massKg = i * 6;
          const weightMoon = Math.round(((massKg * 9.8) / 6) * 10) / 10;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_wmn_${i}`,
              classLevel: 9,
              subjectId: "physics",
              lessonId: "c9_phy_3",
              lessonTitle: "Gravitation",
              question: `An object has mass ${massKg} kg. Using g = 9.8 m/s², find its weight on the Moon (1/6th of Earth):`,
              correctValue: weightMoon,
              offsets: [massKg * 9.8, 10, -10, 20],
              suffix: " N",
              explanation: `Wₑ = ${massKg} × 9.8 = ${(massKg * 9.8).toFixed(1)} N; on Moon Wₘ = Wₑ / 6 = ${weightMoon} N.`,
              tag: "Weight on Moon",
              seedStr: `${seedPrefix}_wmn_${i}`,
            })
          );
        }
        for (let i = 1; i <= 12 && qs.length < count; i++) {
          const thrust = 100 * i;
          const area = 2 + (i % 4);
          const pa = Math.round((thrust / area) * 10) / 10;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_prs_${i}`,
              classLevel: 9,
              subjectId: "physics",
              lessonId: "c9_phy_3",
              lessonTitle: "Gravitation",
              question: `A thrust of ${thrust} N acts perpendicularly over an area of ${area} m². Calculate the pressure exerted:`,
              correctValue: pa,
              offsets: [50, -50, 100, 25],
              suffix: " Pa",
              explanation: `Pressure P = Thrust / Area = ${thrust} / ${area} = ${pa} Pa.`,
              tag: "Pressure Numerical",
              seedStr: `${seedPrefix}_prs_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "physics",
      lessonId: "c9_phy_4",
      lessonTitle: "Work & Energy",
      directMcqs: [
        {
          question: "When a force F displaces a body perpendicular (90°) to the direction of force, work done is:",
          answer: "Zero",
          wrongs: ["Maximum (F × s)", "Negative (−F × s)", "Infinity"],
          explanation: "W = F·s·cos(90°) = 0. Hence a coolie carrying a load horizontally does zero work against gravity.",
        },
        {
          question: "If the velocity of a moving car is doubled, its Kinetic Energy increases by:",
          answer: "4 times",
          wrongs: ["2 times", "8 times", "Remains same"],
          explanation: "Since KE = ½mv², doubling speed multiplies KE by 2² = 4.",
        },
        {
          question: "The SI unit of both Work and Energy is:",
          answer: "Joule (J)",
          wrongs: ["Watt (W)", "Newton (N)", "Pascal (Pa)"],
          explanation: "Work and energy share the same SI unit: Joule (1 J = 1 N·m).",
        },
        {
          question: "1 kilowatt-hour (1 kWh / 1 commercial unit of electricity) equals:",
          answer: "3.6 × 10⁶ J",
          wrongs: ["3.6 × 10³ J", "1000 J", "60,000 J"],
          explanation: "1 kWh = 1000 J/s × 3600 s = 3.6 × 10⁶ J.",
        },
      ],
      facts: [
        { term: "Formula for Kinetic Energy (KE)", answer: "½mv²" },
        { term: "Formula for Gravitational Potential Energy (PE)", answer: "m·g·h" },
        { term: "Formula for Power (rate of doing work)", answer: "P = W / t" },
        { term: "SI unit of Power", answer: "Watt (W = J/s)" },
        { term: "Law of Conservation of Energy", answer: "Energy can neither be created nor destroyed, only transformed" },
        { term: "Work done when force and displacement are in opposite directions (180°)", answer: "Negative work (−F·s)" },
        { term: "Energy transformation in a Solar Cell", answer: "Light energy → Electrical energy" },
        { term: "Energy transformation in a Loudspeaker", answer: "Electrical energy → Sound energy" },
        { term: "Energy transformation in a Microphone", answer: "Sound energy → Electrical energy" },
        { term: "Mechanical Energy equals", answer: "Kinetic Energy + Potential Energy" },
        { term: "1 Kilowatt equals", answer: "1000 Watts (1000 J/s)" },
        { term: "Total mechanical energy of a freely falling body at every point", answer: "Remains constant" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 1; i <= 15 && qs.length < count; i++) {
          const m = i * 2;
          const v = 4 + (i % 5) * 2;
          const ke = 0.5 * m * v * v;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_ke_${i}`,
              classLevel: 9,
              subjectId: "physics",
              lessonId: "c9_phy_4",
              lessonTitle: "Work & Energy",
              question: `Calculate the kinetic energy of an object of mass ${m} kg moving with a uniform velocity of ${v} m/s:`,
              correctValue: ke,
              offsets: [m * v, 20, -20, 40],
              suffix: " J",
              explanation: `KE = ½mv² = ½ × ${m} × ${v}² = ${ke} J.`,
              tag: "Kinetic Energy",
              seedStr: `${seedPrefix}_ke_${i}`,
            })
          );
        }
        for (let i = 1; i <= 15 && qs.length < count; i++) {
          const m = 5 + i;
          const h = 4 + (i % 6);
          const pe = m * 10 * h;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_pe_${i}`,
              classLevel: 9,
              subjectId: "physics",
              lessonId: "c9_phy_4",
              lessonTitle: "Work & Energy",
              question: `Find the potential energy gained by a ${m} kg mass lifted to a height of ${h} m (take g = 10 m/s²):`,
              correctValue: pe,
              offsets: [m * h, 50, -50, 100],
              suffix: " J",
              explanation: `PE = mgh = ${m} × 10 × ${h} = ${pe} J.`,
              tag: "Potential Energy",
              seedStr: `${seedPrefix}_pe_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "physics",
      lessonId: "c9_phy_5",
      lessonTitle: "Sound",
      directMcqs: [
        {
          question: "The audible frequency range of sound for human beings is:",
          answer: "20 Hz to 20,000 Hz",
          wrongs: ["0 Hz to 20 Hz", "Above 20,000 Hz", "100 Hz to 1000 Hz"],
          explanation: "Humans hear sounds from 20 Hz to 20 kHz; below 20 Hz is infrasonic and above 20 kHz is ultrasonic.",
        },
        {
          question: "Sound waves cannot travel through:",
          answer: "Vacuum",
          wrongs: ["Steel", "Water", "Air"],
          explanation: "Sound is a mechanical wave requiring a material medium; its speed is highest in solids and 0 in vacuum.",
        },
        {
          question: "Minimum distance from a reflecting wall required to hear a distinct echo at 22°C is:",
          answer: "17.2 m",
          wrongs: ["34.4 m", "5 m", "100 m"],
          explanation: "Since persistence of hearing is 0.1 s and speed is ~344 m/s, 2d = 34.4 m → d = 17.2 m.",
        },
        {
          question: "Loudness of a sound depends primarily on its:",
          answer: "Amplitude",
          wrongs: ["Frequency", "Wavelength", "Speed"],
          explanation: "Larger amplitude produces louder sound, whereas higher frequency produces higher pitch (shrillness).",
        },
      ],
      facts: [
        { term: "Pitch of sound depends on", answer: "Frequency (ν)" },
        { term: "Relation between wave speed (v), frequency (ν), and wavelength (λ)", answer: "v = ν × λ" },
        { term: "SI unit of frequency", answer: "Hertz (Hz)" },
        { term: "Full form of SONAR", answer: "Sound Navigation And Ranging" },
        { term: "Waves used by bats & dolphins to locate prey", answer: "Ultrasonic waves (> 20 kHz)" },
        { term: "Waves produced before main earthquake shock & by elephants", answer: "Infrasonic waves (< 20 Hz)" },
        { term: "Nature of sound waves in air", answer: "Longitudinal mechanical waves" },
        { term: "Repeated reflection causing persistence of sound in halls", answer: "Reverberation" },
        { term: "Unit used to express sound loudness level", answer: "Decibel (dB)" },
        { term: "Relation between Time period (T) and Frequency (ν)", answer: "ν = 1 / T" },
        { term: "Speed order of sound in states of matter", answer: "Solids > Liquids > Gases" },
        { term: "Part of human ear that amplifies vibrations", answer: "Middle ear three bones (Hammer, Anvil, Stirrup)" },
        { term: "Spiral organ in inner ear converting vibrations to electrical signals", answer: "Cochlea" },
        { term: "Medical imaging using ultrasound for internal organs", answer: "Ultrasonography" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 1; i <= 15 && qs.length < count; i++) {
          const freq = 100 * i;
          const lam = 0.2 + (i % 4) * 0.1;
          const speed = Math.round(freq * lam * 10) / 10;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_wav_${i}`,
              classLevel: 9,
              subjectId: "physics",
              lessonId: "c9_phy_5",
              lessonTitle: "Sound",
              question: `A sound wave has frequency ${freq} Hz and wavelength ${lam.toFixed(1)} m. Find its speed:`,
              correctValue: speed,
              offsets: [40, -40, 80, 20],
              suffix: " m/s",
              explanation: `Wave speed v = ν × λ = ${freq} × ${lam.toFixed(1)} = ${speed} m/s.`,
              tag: "Wave Speed",
              seedStr: `${seedPrefix}_wav_${i}`,
            })
          );
        }
        for (let i = 1; i <= 12 && qs.length < count; i++) {
          const t = i * 2;
          const depth = Math.round((1500 * t) / 2);
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_son_${i}`,
              classLevel: 9,
              subjectId: "physics",
              lessonId: "c9_phy_5",
              lessonTitle: "Sound",
              question: `A ship emits a SONAR pulse and receives the echo after ${t} s. If sound speed in seawater is 1500 m/s, find the depth of the sea:`,
              correctValue: depth,
              offsets: [1500 * t, 500, -500, 1000],
              suffix: " m",
              explanation: `Depth d = (v × t) / 2 = (1500 × ${t}) / 2 = ${depth} m.`,
              tag: "SONAR Numerical",
              seedStr: `${seedPrefix}_son_${i}`,
            })
          );
        }
        return qs;
      },
    }),
  ];

  return lessons.flat();
}

export const PHYSICS_BANK: BoardMcqQuestion[] = buildPhysicsBank();

export function getPhysicsQuestions(classLevel: BoardClassLevel, lessonId?: string): BoardMcqQuestion[] {
  return PHYSICS_BANK.filter(
    (q) => q.classLevel === classLevel && (!lessonId || q.lessonId === lessonId)
  );
}
