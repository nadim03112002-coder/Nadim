import { compileLesson100Mcqs, makeNumericMcq } from "./generators";
import type { BoardClassLevel, BoardMcqQuestion } from "./types";

function buildChemistryBank(): BoardMcqQuestion[] {
  const lessons = [
    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 10 CHEMISTRY (5 Lessons × 100 MCQs = 500)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "chemistry",
      lessonId: "c10_che_1",
      lessonTitle: "Chemical Reactions & Equations",
      directMcqs: [
        {
          question: "In the reaction CuO + H₂ → Cu + H₂O, which substance is reduced?",
          answer: "CuO (Copper oxide)",
          wrongs: ["H₂ (Hydrogen)", "H₂O (Water)", "None"],
          explanation: "CuO loses oxygen to form Cu, so CuO is reduced while H₂ is oxidised.",
        },
        {
          question: "Why is magnesium ribbon rubbed with sandpaper before burning in air?",
          answer: "To remove the protective layer of magnesium oxide",
          wrongs: ["To make it cooler", "To increase its mass", "To mix carbon into it"],
          explanation: "Magnesium reacts slowly with air to form MgO coating; rubbing cleans the bare metal.",
        },
        {
          question: "Which gas is flushed inside packets of chips to prevent rancidity?",
          answer: "Nitrogen (N₂)",
          wrongs: ["Oxygen (O₂)", "Hydrogen (H₂)", "Chlorine (Cl₂)"],
          explanation: "Nitrogen is an inert antioxidant gas that prevents oxidation of fats and oils.",
        },
        {
          question: "Reaction of quicklime (CaO) with water to form slaked lime Ca(OH)₂ is an example of:",
          answer: "Exothermic Combination reaction",
          wrongs: ["Endothermic Decomposition", "Double Displacement", "Photochemical reduction"],
          explanation: "CaO + H₂O → Ca(OH)₂ + Heat combines two reactants and releases heat.",
        },
        {
          question: "Black-and-white photography uses the photolytic decomposition of:",
          answer: "Silver Bromide (AgBr) & Silver Chloride (AgCl)",
          wrongs: ["Calcium Carbonate", "Ferrous Sulphate", "Sodium Chloride"],
          explanation: "2AgBr —(sunlight)→ 2Ag + Br₂ turns grey silver in sunlight.",
        },
        {
          question: "Formula of rust formed on iron surfaces in moist air is:",
          answer: "Fe₂O₃·xH₂O (hydrated iron(III) oxide)",
          wrongs: ["FeSO₄", "FeO", "Fe₃C"],
          explanation: "Iron undergoes slow oxidation in moisture to reddish-brown hydrated ferric oxide.",
        },
      ],
      facts: [
        { term: "Chemical formula of Marble / Chalk / Limestone", answer: "CaCO₃ (Calcium carbonate)" },
        { term: "Chemical formula of Quicklime", answer: "CaO (Calcium oxide)" },
        { term: "Chemical formula of Slaked lime", answer: "Ca(OH)₂ (Calcium hydroxide)" },
        { term: "Law satisfied when balancing a chemical equation", answer: "Law of Conservation of Mass" },
        { term: "Color of precipitate formed by Pb(NO₃)₂ + KI", answer: "Yellow precipitate of Lead Iodide (PbI₂)" },
        { term: "Color of Barium Sulphate precipitate in Na₂SO₄ + BaCl₂", answer: "White precipitate (BaSO₄)" },
        { term: "Gas turning lime water milky", answer: "Carbon dioxide (CO₂)" },
        { term: "Brown fumes evolved on heating Lead Nitrate Pb(NO₃)₂", answer: "Nitrogen dioxide (NO₂)" },
        { term: "Color change when Iron nail is dipped in Copper Sulphate", answer: "Blue solution fades to pale Green (FeSO₄)" },
        { term: "Color of copper coating when copper corrodes in moist CO₂", answer: "Green (basic copper carbonate)" },
        { term: "Color of silver coating on tarnishing with H₂S in air", answer: "Black (Silver sulphide Ag₂S)" },
        { term: "Type of reaction during cellular respiration", answer: "Exothermic oxidation" },
        { term: "Gas ratio H₂ : O₂ collected in electrolysis of water", answer: "2 : 1 by volume" },
        { term: "Simultaneous oxidation and reduction in a reaction", answer: "Redox reaction" },
        { term: "Reaction releasing heat energy", answer: "Exothermic reaction" },
        { term: "Reaction absorbing heat/light/electrical energy", answer: "Endothermic reaction" },
        { term: "Color of Ferrous Sulphate crystals (FeSO₄·7H₂O)", answer: "Pale Green" },
        { term: "Smell emitted on heating ferrous sulphate crystals", answer: "Burning sulphur smell (SO₂ & SO₃)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        // Balanced equation stoichiometric coefficients (15)
        const eqChecks: [string, number, string][] = [
          ["In balanced: a Fe + b H₂O → Fe₃O₄ + c H₂, find value of coefficient b (H₂O):", 4, "3Fe + 4H₂O → Fe₃O₄ + 4H₂."],
          ["In balanced: a H₂ + O₂ → b H₂O, find total sum (a + b):", 4, "2H₂ + O₂ → 2H₂O, so a=2, b=2 -> sum=4."],
          ["In balanced: N₂ + a H₂ → b NH₃, find coefficient a (H₂):", 3, "N₂ + 3H₂ → 2NH₃."],
          ["In balanced: a KClO₃ → b KCl + c O₂, find O₂ coefficient c:", 3, "2KClO₃ → 2KCl + 3O₂."],
          ["In balanced: a Al + b HCl → 2 AlCl₃ + 3 H₂, find HCl coefficient b:", 6, "2Al + 6HCl → 2AlCl₃ + 3H₂."],
          ["In balanced: CH₄ + a O₂ → CO₂ + b H₂O, find sum (a + b):", 4, "CH₄ + 2O₂ → CO₂ + 2H₂O, so 2 + 2 = 4."],
          ["In balanced: a Pb(NO₃)₂ → 2 PbO + b NO₂ + O₂, find NO₂ coefficient b:", 4, "2Pb(NO₃)₂ → 2PbO + 4NO₂ + O₂."],
          ["In balanced: 2 FeSO₄ → Fe₂O₃ + SO₂ + SO₃, total gas molecules produced per 2 FeSO₄:", 2, "1 SO₂ + 1 SO₃ = 2 gas molecules."],
          ["In balanced: MnO₂ + a HCl → MnCl₂ + 2 H₂O + Cl₂, find HCl coefficient a:", 4, "MnO₂ + 4HCl → MnCl₂ + 2H₂O + Cl₂."],
          ["In balanced: a Na + 2 H₂O → b NaOH + H₂, find Na coefficient a:", 2, "2Na + 2H₂O → 2NaOH + H₂."],
          ["In balanced: C₃H₈ + a O₂ → 3 CO₂ + 4 H₂O, find O₂ coefficient a:", 5, "C₃H₈ + 5O₂ → 3CO₂ + 4H₂O."],
          ["In balanced: 2 Cu + O₂ → a CuO, find CuO coefficient a:", 2, "2Cu + O₂ → 2CuO."],
        ];
        eqChecks.forEach(([prompt, val, exp], i) => {
          if (qs.length >= count) return;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_bal_${i}`,
              classLevel: 10,
              subjectId: "chemistry",
              lessonId: "c10_che_1",
              lessonTitle: "Chemical Reactions & Equations",
              question: prompt,
              correctValue: val,
              offsets: [1, -1, 2, 3],
              explanation: exp,
              tag: "Balancing Equations",
              seedStr: `${seedPrefix}_bal_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "chemistry",
      lessonId: "c10_che_2",
      lessonTitle: "Acids, Bases & Salts",
      directMcqs: [
        {
          question: "Which acid is present in ant stings and nettle leaf stings?",
          answer: "Methanoic acid (Formic acid)",
          wrongs: ["Citric acid", "Acetic acid", "Oxalic acid"],
          explanation: "Methanoic acid (HCOOH) causes burning pain; baking soda neutralises it.",
        },
        {
          question: "What is the chemical formula of Plaster of Paris (POP)?",
          answer: "CaSO₄·½H₂O",
          wrongs: ["CaSO₄·2H₂O", "Na₂CO₃·10H₂O", "CuSO₄·5H₂O"],
          explanation: "Calcium sulphate hemihydrate (CaSO₄·½H₂O) is obtained by heating gypsum at 373 K.",
        },
        {
          question: "Tooth enamel (hardest substance in our body) starts decaying when mouth pH falls below:",
          answer: "5.5",
          wrongs: ["7.0", "8.4", "2.0"],
          explanation: "Calcium hydroxyapatite corrodes when bacteria lower mouth pH below 5.5.",
        },
        {
          question: "Which indicator turns pink in basic (alkaline) solutions and stays colourless in acids?",
          answer: "Phenolphthalein",
          wrongs: ["Methyl orange", "Red litmus", "Turmeric"],
          explanation: "Phenolphthalein is colourless in acidic/neutral media and pink in basic media.",
        },
        {
          question: "Chemical formula of Bleaching Powder is:",
          answer: "CaOCl₂ (Calcium oxychloride)",
          wrongs: ["CaCl₂", "NaOCl", "NaHCO₃"],
          explanation: "Formed by passing Cl₂ gas over dry slaked lime: Ca(OH)₂ + Cl₂ → CaOCl₂ + H₂O.",
        },
      ],
      facts: [
        { term: "pH of pure neutral water at 25°C", answer: "7" },
        { term: "pH range of human blood and body fluids", answer: "7.0 to 7.8" },
        { term: "pH below which rain is termed Acid Rain", answer: "5.6" },
        { term: "Acid naturally found in Tomato", answer: "Oxalic acid" },
        { term: "Acid naturally found in Tamarind", answer: "Tartaric acid" },
        { term: "Acid naturally found in Vinegar", answer: "Acetic acid (Ethanoic acid)" },
        { term: "Acid naturally found in Curd (Sour milk)", answer: "Lactic acid" },
        { term: "Acid naturally found in Lemon and Orange", answer: "Citric acid" },
        { term: "Chemical name & formula of Baking Soda", answer: "Sodium hydrogencarbonate (NaHCO₃)" },
        { term: "Chemical formula of Washing Soda", answer: "Na₂CO₃·10H₂O" },
        { term: "Chemical formula of Gypsum", answer: "CaSO₄·2H₂O" },
        { term: "Mild base used as antacid in Milk of Magnesia", answer: "Magnesium hydroxide Mg(OH)₂" },
        { term: "Water-soluble bases are called", answer: "Alkalis" },
        { term: "Gas evolved when acid reacts with active metal (like Zn)", answer: "Hydrogen gas (burns with pop sound)" },
        { term: "Chlor-alkali process electrolysis products of Brine", answer: "NaOH, Cl₂ (at anode) & H₂ (at cathode)" },
        { term: "Natural indicator extracted from lichen", answer: "Litmus (purple neutral dye)" },
        { term: "Color of Turmeric stain when washed with soap (base)", answer: "Reddish-brown" },
        { term: "Ions responsible for acidic nature in aqueous solution", answer: "Hydronium ions (H₃O⁺ / H⁺)" },
        { term: "Reaction between an acid and a base forming salt & water", answer: "Neutralisation reaction" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        const phItems: [string, number, string][] = [
          ["Concentrated Gastric HCl juice inside stomach (~1.2 pH)", 1.2, "Strong gastric acid has pH around 1.2."],
          ["Pure lemon juice pH is approximately:", 2.2, "Lemon juice is acidic with pH ~2.2."],
          ["Pure distilled water has pH:", 7, "Pure neutral water has pH = 7."],
          ["Milk of Magnesia (antacid) has pH around:", 10, "Milk of magnesia is mild base with pH ~10."],
          ["1M Sodium Hydroxide (NaOH) solution has pH:", 14, "Strong 1M NaOH sits at the alkaline top pH 14."],
          ["If [H⁺] = 10⁻³ mol/L, what is the pH of the solution?", 3, "pH = −log₁₀(10⁻³) = 3."],
          ["If [H⁺] = 10⁻⁵ mol/L, what is the pH of the solution?", 5, "pH = −log₁₀(10⁻⁵) = 5."],
          ["If [H⁺] = 10⁻⁹ mol/L, what is the pH of the solution?", 9, "pH = −log₁₀(10⁻⁹) = 9 (Basic)."],
          ["If [H⁺] = 10⁻² mol/L, what is the pH of the solution?", 2, "pH = −log₁₀(10⁻²) = 2."],
          ["Number of water molecules of crystallisation in Washing Soda (Na₂CO₃·xH₂O):", 10, "Washing soda is Na₂CO₃·10H₂O."],
          ["Number of water molecules of crystallisation in Blue Copper Sulphate (CuSO₄·xH₂O):", 5, "Blue vitriol is CuSO₄·5H₂O."],
          ["Number of water molecules of crystallisation in Gypsum (CaSO₄·xH₂O):", 2, "Gypsum is CaSO₄·2H₂O."],
        ];
        phItems.forEach(([q, val, exp], i) => {
          if (qs.length >= count) return;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_ph_${i}`,
              classLevel: 10,
              subjectId: "chemistry",
              lessonId: "c10_che_2",
              lessonTitle: "Acids, Bases & Salts",
              question: q,
              correctValue: val,
              offsets: [2, -1, 4, 6],
              explanation: exp,
              tag: "pH & Crystal Water",
              seedStr: `${seedPrefix}_ph_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "chemistry",
      lessonId: "c10_che_3",
      lessonTitle: "Metals & Non-metals",
      directMcqs: [
        {
          question: "Which metal is liquid at room temperature?",
          answer: "Mercury (Hg)",
          wrongs: ["Gallium", "Sodium", "Lead"],
          explanation: "Mercury is the only metal liquid at 25°C; Bromine is the only non-metal liquid at room temp.",
        },
        {
          question: "Which non-metal is lustrous (shiny) like a metal?",
          answer: "Iodine",
          wrongs: ["Sulphur", "Phosphorus", "Carbon coal"],
          explanation: "Iodine crystals possess metallic lustre despite being a non-metal.",
        },
        {
          question: "Which non-metal conducts electricity freely?",
          answer: "Graphite (allotrope of carbon)",
          wrongs: ["Diamond", "Sulphur", "Nitrogen"],
          explanation: "Graphite has free delocalised electrons between hexagonal layers, conducting electricity well.",
        },
        {
          question: "Sodium and Potassium are stored immersed in kerosene oil because:",
          answer: "They react vigorously with air and moisture catching fire",
          wrongs: ["They dissolve in water slowly", "They melt at 10°C", "They sublime in sunlight"],
          explanation: "Highly reactive alkali metals ignite spontaneously in oxygen/water.",
        },
        {
          question: "Aqua Regia (royal water capable of dissolving Gold & Platinum) is a freshly prepared 3:1 mixture of:",
          answer: "Concentrated HCl and Concentrated HNO₃",
          wrongs: ["Concentrated H₂SO₄ and HCl", "Concentrated HNO₃ and H₂SO₄", "Acetic acid and HCl"],
          explanation: "3 parts Conc. HCl + 1 part Conc. HNO₃ forms Aqua Regia.",
        },
        {
          question: "Zinc is coated over iron objects to prevent rusting in a process called:",
          answer: "Galvanisation",
          wrongs: ["Anodising", "Roasting", "Calcination"],
          explanation: "Galvanisation protects steel/iron even if the zinc coat scratches because zinc is more reactive.",
        },
      ],
      facts: [
        { term: "Only liquid non-metal at room temperature", answer: "Bromine (Br₂)" },
        { term: "Most malleable and ductile metal", answer: "Gold (Au)" },
        { term: "Metal with highest electrical & thermal conductivity", answer: "Silver (Ag)" },
        { term: "Alloy of Mercury with any other metal", answer: "Amalgam" },
        { term: "Chief ore of Aluminium", answer: "Bauxite (Al₂O₃·2H₂O)" },
        { term: "Ore of Mercury (Cinnabar)", answer: "HgS (Mercuric sulphide)" },
        { term: "Heating sulphide ore strongly in excess air", answer: "Roasting" },
        { term: "Heating carbonate ore strongly in limited air", answer: "Calcination" },
        { term: "Amphoteric oxides reacting with both acids and bases", answer: "Al₂O₃ & ZnO" },
        { term: "Constituents of Brass alloy", answer: "Copper (Cu) and Zinc (Zn)" },
        { term: "Constituents of Bronze alloy", answer: "Copper (Cu) and Tin (Sn)" },
        { term: "Constituents of Solder alloy (low melting point)", answer: "Lead (Pb) and Tin (Sn)" },
        { term: "Purity of pure gold in carats", answer: "24 Carat" },
        { term: "Reaction used to join railway tracks (Fe₂O₃ + Al)", answer: "Thermit reaction" },
        { term: "Electrolytic refining places impure metal as", answer: "Anode" },
        { term: "Hardest naturally occurring substance (carbon allotrope)", answer: "Diamond" },
        { term: "Metals stored in kerosene & cut easily with a knife", answer: "Sodium (Na) & Potassium (K)" },
        { term: "Non-metal that catches fire in air and is stored under water", answer: "White Phosphorus" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "chemistry",
      lessonId: "c10_che_4",
      lessonTitle: "Carbon & Its Compounds",
      directMcqs: [
        {
          question: "The general formula of Alkane homologous series is:",
          answer: "CₙH₂ₙ₊₂",
          wrongs: ["CₙH₂ₙ", "CₙH₂ₙ₋₂", "CₙH₂ₙ₊₁OH"],
          explanation: "Saturated hydrocarbons (alkanes) follow CₙH₂ₙ₊₂; alkenes follow CₙH₂ₙ; alkynes follow CₙH₂ₙ₋₂.",
        },
        {
          question: "The functional group present in Ethanol (C₂H₅OH) is:",
          answer: "Alcohol (–OH)",
          wrongs: ["Aldehyde (–CHO)", "Carboxylic acid (–COOH)", "Ketone (>C=O)"],
          explanation: "Alcohols end with –ol and contain the hydroxyl (–OH) group.",
        },
        {
          question: "Number of covalent bonds present in an Ethane molecule (C₂H₆) is:",
          answer: "7 covalent bonds",
          wrongs: ["6 covalent bonds", "8 covalent bonds", "4 covalent bonds"],
          explanation: "Ethane has one C–C bond and six C–H bonds, making 7 single covalent bonds.",
        },
        {
          question: "Which catalyst converts unsaturated vegetable oils into saturated vanaspati ghee using hydrogen?",
          answer: "Nickel (Ni) or Palladium (Pd)",
          wrongs: ["Iron (Fe)", "Copper (Cu)", "Zinc (Zn)"],
          explanation: "Hydrogenation of unsaturated fats takes place in presence of Ni/Pd catalyst.",
        },
        {
          question: "The reaction of an alcohol with a carboxylic acid in presence of conc. H₂SO₄ produces a sweet-smelling:",
          answer: "Ester (Esterification)",
          wrongs: ["Soap", "Aldehyde", "Alkene"],
          explanation: "CH₃COOH + C₂H₅OH → CH₃COOC₂H₅ (ethyl ethanoate ester) + H₂O.",
        },
      ],
      facts: [
        { term: "Self-linking ability of carbon to form long chains/rings", answer: "Catenation" },
        { term: "Valency (combining capacity) of carbon", answer: "4 (Tetravalency)" },
        { term: "General formula of Alkenes (double bond)", answer: "CₙH₂ₙ" },
        { term: "General formula of Alkynes (triple bond)", answer: "CₙH₂ₙ₋₂" },
        { term: "First member of Alkyne series (C₂H₂)", answer: "Ethyne (Acetylene)" },
        { term: "First member of Alkene series (C₂H₄)", answer: "Ethene" },
        { term: "Difference in molecular mass between consecutive homologous members", answer: "–CH₂– unit (14 u)" },
        { term: "Functional group of Carboxylic Acids", answer: "–COOH (–oic acid)" },
        { term: "Functional group of Aldehydes", answer: "–CHO (–al)" },
        { term: "Functional group of Ketones", answer: ">C=O (–one)" },
        { term: "5–8% solution of acetic acid in water", answer: "Vinegar" },
        { term: "Pure ethanoic acid freezing at 290 K in winter", answer: "Glacial acetic acid" },
        { term: "Soccer-ball shaped 60-carbon allotrope", answer: "Buckminsterfullerene (C₆₀)" },
        { term: "Alkaline hydrolysis of esters producing soap & glycerol", answer: "Saponification" },
        { term: "Cluster formed by soap molecules trapping oily dirt", answer: "Micelle" },
        { term: "Compound formula of Benzene", answer: "C₆H₆ (aromatic ring)" },
        { term: "Dehydrating agent turning ethanol to ethene at 443 K", answer: "Hot concentrated H₂SO₄" },
        { term: "Oxidising agent converting ethanol directly to ethanoic acid", answer: "Alkaline KMnO₄ or acidified K₂Cr₂O₇" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let n = 1; n <= 12 && qs.length < count; n++) {
          const hCount = 2 * n + 2;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_alk_${n}`,
              classLevel: 10,
              subjectId: "chemistry",
              lessonId: "c10_che_4",
              lessonTitle: "Carbon & Its Compounds",
              question: `How many Hydrogen (H) atoms are present in an alkane molecule containing ${n} Carbon atom(s)?`,
              correctValue: hCount,
              offsets: [2 * n, 2 * n - 2, -2, 4],
              explanation: `Using Alkane formula CₙH₂ₙ₊₂ for n = ${n}: H = 2(${n}) + 2 = ${hCount}.`,
              tag: "Hydrocarbon Formula",
              seedStr: `${seedPrefix}_alk_${n}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "chemistry",
      lessonId: "c10_che_5",
      lessonTitle: "Periodic Classification of Elements",
      directMcqs: [
        {
          question: "Modern Periodic Law states that properties of elements are a periodic function of their:",
          answer: "Atomic Number (Z)",
          wrongs: ["Atomic Mass", "Neutron Number", "Density"],
          explanation: "Henry Moseley established in 1913 that atomic number (protons) is the fundamental property.",
        },
        {
          question: "How many groups (vertical columns) and periods (horizontal rows) are in the Modern Periodic Table?",
          answer: "18 Groups and 7 Periods",
          wrongs: ["7 Groups and 18 Periods", "8 Groups and 7 Periods", "16 Groups and 8 Periods"],
          explanation: "The modern long-form table contains 18 vertical groups and 7 horizontal periods.",
        },
        {
          question: "Group 18 elements (Helium, Neon, Argon...) are known as:",
          answer: "Noble Gases (Inert gases)",
          wrongs: ["Halogens", "Alkali Metals", "Metalloids"],
          explanation: "Group 18 elements have completely filled valence shells (valency = 0).",
        },
        {
          question: "On moving from left to right across a period, atomic radius:",
          answer: "Decreases",
          wrongs: ["Increases", "Remains constant", "Doubles"],
          explanation: "Increased nuclear charge pulls the same valence shell closer to the nucleus.",
        },
      ],
      facts: [
        { term: "Law of Triads (three elements with middle ≈ average mass)", answer: "Dobereiner" },
        { term: "Law of Octaves (every 8th element similar properties)", answer: "Newlands (valid up to Calcium)" },
        { term: "Father of Periodic Table based on atomic mass", answer: "Dmitri Mendeleev" },
        { term: "Mendeleev's Eka-aluminium was later discovered as", answer: "Gallium" },
        { term: "Mendeleev's Eka-silicon was later discovered as", answer: "Germanium" },
        { term: "Mendeleev's Eka-boron was later discovered as", answer: "Scandium" },
        { term: "Group 17 elements (F, Cl, Br, I) are called", answer: "Halogens (salt formers)" },
        { term: "Group 1 elements (Li, Na, K...) are called", answer: "Alkali metals" },
        { term: "Group 2 elements (Be, Mg, Ca...) are called", answer: "Alkaline earth metals" },
        { term: "Trend of metallic character down a group", answer: "Increases" },
        { term: "Trend of non-metallic character left to right across a period", answer: "Increases" },
        { term: "Most electronegative element in periodic table", answer: "Fluorine (F)" },
        { term: "Common metalloids separating metals and non-metals", answer: "Boron, Silicon, Germanium, Arsenic" },
        { term: "Maximum electrons that M-shell (n = 3) can accommodate (2n²)", answer: "18 electrons" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let n = 1; n <= 5 && qs.length < count; n++) {
          const cap = 2 * n * n;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_shl_${n}`,
              classLevel: 10,
              subjectId: "chemistry",
              lessonId: "c10_che_5",
              lessonTitle: "Periodic Classification of Elements",
              question: `Using Bohr's 2n² rule, what is the maximum number of electrons shell number n = ${n} can hold?`,
              correctValue: cap,
              offsets: [n * n, 4, -2, 8],
              suffix: " electrons",
              explanation: `Max capacity = 2n² = 2 × ${n}² = ${cap} electrons.`,
              tag: "Shell Capacity",
              seedStr: `${seedPrefix}_shl_${n}`,
            })
          );
        }
        // Group & Valency from Atomic Number Z = 1..18 (15)
        const elems: [string, number, number, string][] = [
          ["Sodium (Na, Z=11)", 1, 1, "2, 8, 1 -> 1 valence electron"],
          ["Magnesium (Mg, Z=12)", 2, 2, "2, 8, 2 -> 2 valence electrons"],
          ["Aluminium (Al, Z=13)", 3, 13, "2, 8, 3 -> 3 valence electrons"],
          ["Carbon (C, Z=6)", 4, 14, "2, 4 -> 4 valence electrons"],
          ["Nitrogen (N, Z=7)", 3, 15, "2, 5 -> valency 8−5 = 3"],
          ["Oxygen (O, Z=8)", 2, 16, "2, 6 -> valency 8−6 = 2"],
          ["Chlorine (Cl, Z=17)", 1, 17, "2, 8, 7 -> valency 8−7 = 1"],
          ["Argon (Ar, Z=18)", 0, 18, "2, 8, 8 -> octet complete, valency = 0"],
          ["Neon (Ne, Z=10)", 0, 18, "2, 8 -> octet complete, valency = 0"],
          ["Fluorine (F, Z=9)", 1, 17, "2, 7 -> valency 8−7 = 1"],
        ];
        elems.forEach(([el, val, grp, exp], i) => {
          if (qs.length >= count) return;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_val_${i}`,
              classLevel: 10,
              subjectId: "chemistry",
              lessonId: "c10_che_5",
              lessonTitle: "Periodic Classification of Elements",
              question: `What is the valency of ${el} in Group ${grp}?`,
              correctValue: val,
              offsets: [1, 2, 3, -1],
              explanation: exp,
              tag: "Valency Calculation",
              seedStr: `${seedPrefix}_val_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 9 CHEMISTRY (4 Lessons × 100 MCQs = 400)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "chemistry",
      lessonId: "c9_che_1",
      lessonTitle: "Matter in Our Surroundings",
      directMcqs: [
        {
          question: "Direct conversion of a solid into gas without passing through the liquid state is called:",
          answer: "Sublimation",
          wrongs: ["Evaporation", "Condensation", "Fusion"],
          explanation: "Camphor, Naphthalene, Ammonium chloride, and Dry Ice undergo sublimation.",
        },
        {
          question: "Dry Ice is the solid form of:",
          answer: "Carbon dioxide (CO₂) under high pressure",
          wrongs: ["Pure frozen water", "Liquid nitrogen", "Ammonia"],
          explanation: "Solid CO₂ sublimes directly into gas at 1 atm without turning liquid.",
        },
        {
          question: "Why does an earthen pot (matka) keep water cool in summer?",
          answer: "Evaporation through tiny pores absorbs latent heat from water",
          wrongs: ["Clay conducts cold from air", "Water condenses outside", "Sublimation of mud"],
          explanation: "Evaporation always causes cooling by drawing latent heat of vaporisation.",
        },
      ],
      facts: [
        { term: "Boiling point of pure water in Kelvin", answer: "373 K (100°C)" },
        { term: "Melting point of pure ice in Kelvin", answer: "273 K (0°C)" },
        { term: "SI unit of temperature", answer: "Kelvin (K)" },
        { term: "SI unit of pressure", answer: "Pascal (Pa)" },
        { term: "State of matter with maximum compressibility", answer: "Gas" },
        { term: "Fourth state of matter made of super-energetic ionised particles", answer: "Plasma" },
        { term: "Fifth state of matter cooled to near absolute zero", answer: "Bose-Einstein Condensate (BEC)" },
        { term: "Heat absorbed during change of state without temperature rise", answer: "Latent heat" },
        { term: "Effect of increase in humidity on evaporation rate", answer: "Rate of evaporation decreases" },
        { term: "Effect of increase in surface area on evaporation rate", answer: "Rate of evaporation increases" },
        { term: "Intermixing of particles of two different types of matter on their own", answer: "Diffusion" },
        { term: "Why steam causes more severe burns than boiling water at 100°C", answer: "Extra latent heat of vaporisation (22.6 × 10⁵ J/kg)" },
        { term: "Amount of water vapour present in air", answer: "Humidity" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        const tempsC = [-10, 0, 15, 25, 37, 50, 78, 100, 127, 200, 227, 300];
        tempsC.forEach((c, i) => {
          if (qs.length >= count) return;
          const k = c + 273;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_kel_${i}`,
              classLevel: 9,
              subjectId: "chemistry",
              lessonId: "c9_che_1",
              lessonTitle: "Matter in Our Surroundings",
              question: `Convert ${c}°C onto the Kelvin scale (use T(K) = T(°C) + 273):`,
              correctValue: k,
              offsets: [273, -273, 10, -10],
              suffix: " K",
              allowNegative: false,
              explanation: `T(K) = ${c} + 273 = ${k} K.`,
              tag: "Temperature Conversion",
              seedStr: `${seedPrefix}_kel_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "chemistry",
      lessonId: "c9_che_2",
      lessonTitle: "Is Matter Around Us Pure?",
      directMcqs: [
        {
          question: "Which technique is used to separate butter from cream or blood components in pathology labs?",
          answer: "Centrifugation",
          wrongs: ["Sublimation", "Distillation", "Chromatography"],
          explanation: "Centrifugation spins denser particles outwards to the bottom rapidly.",
        },
        {
          question: "Scattering of a beam of light by colloidal particles making its path visible is called:",
          answer: "Tyndall Effect",
          wrongs: ["Brownian Motion", "Osmosis", "Dialysis"],
          explanation: "Colloids like milk, fog, and smoke scatter light beams (Tyndall effect), while true solutions do not.",
        },
        {
          question: "Which separation method separates different coloured dyes present in black ink?",
          answer: "Chromatography",
          wrongs: ["Magnetic separation", "Sublimation", "Separating funnel"],
          explanation: "Chromatography separates solutes that dissolve in the same solvent at different rates.",
        },
      ],
      facts: [
        { term: "Mixture having uniform composition throughout", answer: "Homogeneous mixture (e.g., salt in water)" },
        { term: "Mixture having physically distinct parts & non-uniform composition", answer: "Heterogeneous mixture (e.g., sand in water)" },
        { term: "Method to separate two immiscible liquids (oil & water)", answer: "Separating funnel" },
        { term: "Method to separate miscible liquids with close boiling points (< 25 K diff)", answer: "Fractional distillation" },
        { term: "Method to obtain pure copper sulphate crystals from impure solution", answer: "Crystallisation" },
        { term: "Colloid example where liquid droplets disperse in gas (fog/clouds)", answer: "Aerosol" },
        { term: "Colloid example where liquid droplets disperse in liquid (milk/face cream)", answer: "Emulsion" },
        { term: "Pure substance made of only one kind of atoms", answer: "Element" },
        { term: "Pure substance formed by chemical combination in fixed mass ratio", answer: "Compound" },
        { term: "Solid-in-solid homogeneous mixture of metals", answer: "Alloy (e.g., Brass)" },
        { term: "Solution that cannot dissolve any more solute at a given temperature", answer: "Saturated solution" },
        { term: "Tincture of iodine consists of iodine dissolved in", answer: "Alcohol" },
        { term: "Diameter range of particles in a true solution", answer: "Less than 1 nm (10⁻⁹ m)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 1; i <= 15 && qs.length < count; i++) {
          const solute = 10 * i;
          const solvent = 100 * (1 + (i % 3)) - solute;
          const total = solute + solvent;
          const pct = Math.round((solute / total) * 1000) / 10;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_conc_${i}`,
              classLevel: 9,
              subjectId: "chemistry",
              lessonId: "c9_che_2",
              lessonTitle: "Is Matter Around Us Pure?",
              question: `A solution contains ${solute} g of common salt dissolved in ${solvent} g of water. Calculate its mass-by-mass percentage concentration:`,
              correctValue: pct,
              offsets: [5, -5, 10, 2],
              suffix: "%",
              explanation: `Total mass = ${solute} + ${solvent} = ${total} g; % = (${solute}/${total}) × 100 = ${pct}%.`,
              tag: "Concentration Numerical",
              seedStr: `${seedPrefix}_conc_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "chemistry",
      lessonId: "c9_che_3",
      lessonTitle: "Atoms & Molecules",
      directMcqs: [
        {
          question: "Avogadro's constant (number of particles in 1 mole) is:",
          answer: "6.022 × 10²³",
          wrongs: ["6.022 × 10²²", "6.022 × 10⁻¹⁹", "1.66 × 10⁻²⁴"],
          explanation: "1 mole of any substance always contains 6.022 × 10²³ entities.",
        },
        {
          question: "Law of Conservation of Mass was established by:",
          answer: "Antoine Lavoisier",
          wrongs: ["John Dalton", "Joseph Proust", "Neils Bohr"],
          explanation: "Lavoisier showed mass is neither created nor destroyed in a chemical reaction.",
        },
        {
          question: "Atomicity of Ozone (O₃) and Phosphorus (P₄) molecules respectively is:",
          answer: "3 and 4",
          wrongs: ["2 and 2", "1 and 4", "3 and 8"],
          explanation: "Ozone has 3 oxygen atoms (triatomic); Phosphorus P₄ is tetra-atomic.",
        },
      ],
      facts: [
        { term: "Reference isotope for 1 atomic mass unit (1 u)", answer: "1/12th mass of one Carbon-12 atom" },
        { term: "Ratio by mass of Hydrogen to Oxygen in pure water (H₂O)", answer: "1 : 8" },
        { term: "Ratio by mass of Nitrogen to Hydrogen in Ammonia (NH₃)", answer: "14 : 3" },
        { term: "Ratio by mass of Carbon to Oxygen in CO₂", answer: "3 : 8" },
        { term: "Latin name giving Symbol 'Na' to Sodium", answer: "Natrium" },
        { term: "Latin name giving Symbol 'K' to Potassium", answer: "Kalium" },
        { term: "Latin name giving Symbol 'Fe' to Iron", answer: "Ferrum" },
        { term: "Latin name giving Symbol 'Au' to Gold", answer: "Aurum" },
        { term: "Chemical formula of Aluminium Oxide", answer: "Al₂O₃" },
        { term: "Chemical formula of Ammonium Sulphate", answer: "(NH₄)₂SO₄" },
        { term: "Positively charged ion", answer: "Cation" },
        { term: "Negatively charged ion", answer: "Anion" },
        { term: "Atomicity of Sulphur (S₈)", answer: "8 (Poly-atomic)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        const molWeights: [string, number][] = [
          ["H₂O (Water)", 18],
          ["CO₂ (Carbon dioxide)", 44],
          ["NH₃ (Ammonia)", 17],
          ["CH₄ (Methane)", 16],
          ["NaCl (Sodium chloride)", 58.5],
          ["CaCO₃ (Calcium carbonate)", 100],
          ["H₂SO₄ (Sulphuric acid)", 98],
          ["HNO₃ (Nitric acid)", 63],
          ["NaOH (Sodium hydroxide)", 40],
          ["C₆H₁₂O₆ (Glucose)", 180],
          ["O₂ (Oxygen gas)", 32],
          ["N₂ (Nitrogen gas)", 28],
        ];
        molWeights.forEach(([comp, mw], i) => {
          if (qs.length >= count) return;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_mw_${i}`,
              classLevel: 9,
              subjectId: "chemistry",
              lessonId: "c9_che_3",
              lessonTitle: "Atoms & Molecules",
              question: `Calculate the molecular / formula unit mass of ${comp} (in u):`,
              correctValue: mw,
              offsets: [2, -2, 10, -10],
              suffix: " u",
              explanation: `Summing standard atomic masses gives ${mw} u.`,
              tag: "Molecular Mass",
              seedStr: `${seedPrefix}_mw_${i}`,
            })
          );
        });
        for (let i = 1; i <= 10 && qs.length < count; i++) {
          const massG = 18 * i;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_mol_${i}`,
              classLevel: 9,
              subjectId: "chemistry",
              lessonId: "c9_che_3",
              lessonTitle: "Atoms & Molecules",
              question: `How many moles are present in ${massG} g of Water (H₂O, molar mass = 18 g/mol)?`,
              correctValue: i,
              offsets: [1, 2, -1, 4],
              suffix: " moles",
              explanation: `Moles n = given mass / molar mass = ${massG} / 18 = ${i} moles.`,
              tag: "Mole Concept",
              seedStr: `${seedPrefix}_mol_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "chemistry",
      lessonId: "c9_che_4",
      lessonTitle: "Structure of the Atom",
      directMcqs: [
        {
          question: "Rutherford's alpha-particle scattering experiment led to the discovery of the:",
          answer: "Atomic Nucleus",
          wrongs: ["Electron", "Neutron", "Valence Shell"],
          explanation: "Small deflection/rebound of α-particles proved mass & positive charge reside in a tiny central nucleus.",
        },
        {
          question: "Who discovered Neutrons inside the atomic nucleus (1932)?",
          answer: "James Chadwick",
          wrongs: ["J.J. Thomson", "E. Goldstein", "Ernest Rutherford"],
          explanation: "Chadwick discovered neutral neutrons having mass nearly equal to protons.",
        },
        {
          question: "Atoms of the same element having the same atomic number (Z) but different mass numbers (A) are:",
          answer: "Isotopes",
          wrongs: ["Isobars", "Isotones", "Isomers"],
          explanation: "Example: ¹²C and ¹⁴C, or ³⁵Cl and ³⁷Cl.",
        },
      ],
      facts: [
        { term: "Discoverer of the Electron (1897)", answer: "J.J. Thomson" },
        { term: "Discoverer of Canal Rays / Proton (positive rays)", answer: "E. Goldstein" },
        { term: "Foil used in Rutherford's scattering experiment", answer: "Thin Gold foil (1000 atoms thick)" },
        { term: "Subatomic particle with zero electric charge", answer: "Neutron (n)" },
        { term: "Atomic Number (Z) equals number of", answer: "Protons in nucleus" },
        { term: "Mass Number (A) equals", answer: "Sum of Protons + Neutrons (Nucleons)" },
        { term: "Atoms of different elements with same Mass Number (e.g. ⁴⁰Ar & ⁴⁰Ca)", answer: "Isobars" },
        { term: "Isotope used in treatment of Cancer", answer: "Cobalt-60" },
        { term: "Isotope used in treatment of Goitre", answer: "Iodine-131" },
        { term: "Isotope used as fuel in Nuclear Reactors", answer: "Uranium-235" },
        { term: "Isotope used for carbon dating of ancient fossils", answer: "Carbon-14" },
        { term: "Maximum electrons allowed in outermost shell (Octet rule)", answer: "8 electrons" },
        { term: "Average atomic mass of natural Chlorine", answer: "35.5 u" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 1; i <= 15 && qs.length < count; i++) {
          const p = 6 + i;
          const n = p + (i % 4);
          const massNo = p + n;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_nuc_${i}`,
              classLevel: 9,
              subjectId: "chemistry",
              lessonId: "c9_che_4",
              lessonTitle: "Structure of the Atom",
              question: `An atom contains ${p} protons and ${n} neutrons in its nucleus. What is its Mass Number (A)?`,
              correctValue: massNo,
              offsets: [n - p, 2, -2, 4],
              explanation: `Mass Number A = Protons + Neutrons = ${p} + ${n} = ${massNo}.`,
              tag: "Atomic Nucleus",
              seedStr: `${seedPrefix}_nuc_${i}`,
            })
          );
        }
        return qs;
      },
    }),
  ];

  return lessons.flat();
}

export const CHEMISTRY_BANK: BoardMcqQuestion[] = buildChemistryBank();

export function getChemistryQuestions(classLevel: BoardClassLevel, lessonId?: string): BoardMcqQuestion[] {
  return CHEMISTRY_BANK.filter(
    (q) => q.classLevel === classLevel && (!lessonId || q.lessonId === lessonId)
  );
}
