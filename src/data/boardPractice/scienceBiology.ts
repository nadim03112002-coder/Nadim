import { compileLesson100Mcqs, makeNumericMcq } from "./generators";
import type { BoardClassLevel, BoardMcqQuestion } from "./types";

function buildBiologyBank(): BoardMcqQuestion[] {
  const lessons = [
    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 10 BIOLOGY (5 Lessons × 100 MCQs = 500)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "biology",
      lessonId: "c10_bio_1",
      lessonTitle: "Life Processes",
      directMcqs: [
        {
          question: "The breakdown of pyruvate to give carbon dioxide, water and energy takes place in:",
          answer: "Mitochondria",
          wrongs: ["Cytoplasm", "Chloroplast", "Nucleus"],
          explanation: "Aerobic breakdown of pyruvate into CO₂, H₂O, and 38 ATP takes place inside mitochondria.",
        },
        {
          question: "Xylem in plants is responsible primarily for transport of:",
          answer: "Water and dissolved minerals",
          wrongs: ["Prepared food (sucrose)", "Amino acids only", "Oxygen gas"],
          explanation: "Xylem transports water & minerals upward from roots, whereas phloem translocates food.",
        },
        {
          question: "The kidneys in human beings are part of the system for:",
          answer: "Excretion",
          wrongs: ["Nutrition", "Respiration", "Transportation"],
          explanation: "Nephrons inside kidneys filter urea and nitrogenous wastes from blood.",
        },
        {
          question: "Which enzyme in human saliva breaks down starch into simple sugar (maltose)?",
          answer: "Salivary Amylase (Ptyalin)",
          wrongs: ["Pepsin", "Trypsin", "Lipase"],
          explanation: "Salivary amylase begins carbohydrate digestion right inside the buccal cavity.",
        },
        {
          question: "Accumulation of which acid in muscle cells during sudden vigorous running causes cramps?",
          answer: "Lactic acid",
          wrongs: ["Ethanol", "Hydrochloric acid", "Acetic acid"],
          explanation: "Lack of oxygen shifts muscle pyruvate to lactic acid (3-carbon molecule).",
        },
        {
          question: "Normal blood pressure (Systolic / Diastolic) of a healthy resting human adult is:",
          answer: "120 / 80 mm Hg",
          wrongs: ["80 / 120 mm Hg", "140 / 90 mm Hg", "100 / 60 mm Hg"],
          explanation: "Measured by sphygmomanometer: 120 mm Hg systolic and 80 mm Hg diastolic.",
        },
      ],
      facts: [
        { term: "Structural and functional filtration unit of human kidney", answer: "Nephron" },
        { term: "Pores on leaf surface regulating gas exchange & transpiration", answer: "Stomata (guarded by guard cells)" },
        { term: "Mode of nutrition in Amoeba", answer: "Holozoic nutrition (using pseudopodia)" },
        { term: "Organ secreting Bile juice that emulsifies fats", answer: "Liver (stored in Gall Bladder)" },
        { term: "Digestive enzyme active in acidic stomach medium", answer: "Pepsin (digests proteins)" },
        { term: "Site of complete digestion of carbohydrates, proteins & fats", answer: "Small Intestine" },
        { term: "Finger-like projections increasing absorption in small intestine", answer: "Villi" },
        { term: "Respiratory pigment carrying oxygen in human blood", answer: "Haemoglobin (in RBCs)" },
        { term: "Instrument used to measure blood pressure", answer: "Sphygmomanometer" },
        { term: "Blood component responsible for clotting at wounds", answer: "Platelets" },
        { term: "Number of chambers in human heart", answer: "4 (Two atria & two ventricles)" },
        { term: "Vessels carrying oxygenated blood from lungs to heart", answer: "Pulmonary veins" },
        { term: "By-product released during photosynthesis from splitting of water", answer: "Oxygen (O₂)" },
        { term: "Mineral essential inside Chlorophyll molecule", answer: "Magnesium (Mg)" },
        { term: "Energy currency of all living cells", answer: "ATP (Adenosine Triphosphate)" },
        { term: "Translocation of food in plants takes place through", answer: "Phloem (sieve tubes)" },
        { term: "Rings of cartilage in throat prevent", answer: "Collapse of air passage (trachea)" },
        { term: "Fermentation in yeast converts pyruvate into", answer: "Ethanol + CO₂ + Energy" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        const bioNums: [string, number, string][] = [
          ["How many chambers are present in a human (mammalian) heart?", 4, "2 atria + 2 ventricles = 4 chambers."],
          ["How many chambers are present in the heart of fishes?", 2, "Fishes have 2-chambered hearts (single circulation)."],
          ["How many chambers are present in amphibian & most reptile hearts?", 3, "Amphibians & most reptiles have 3-chambered hearts."],
          ["How many ATP molecules are released during complete aerobic respiration of 1 glucose molecule?", 38, "Aerobic respiration yields ~38 ATP vs only 2 ATP in anaerobic."],
          ["How many ATP molecules are produced in anaerobic respiration of 1 glucose molecule?", 2, "Anaerobic fermentation produces only 2 ATP."],
          ["Number of carbon atoms in one Glucose molecule:", 6, "Glucose C₆H₁₂O₆ has 6 carbon atoms."],
          ["Number of carbon atoms in one Pyruvate molecule:", 3, "Glycolysis splits 6-C glucose into two 3-C pyruvate molecules."],
          ["Normal resting heartbeat rate per minute of a healthy human adult:", 72, "Average normal heart rate is 72 beats/min."],
          ["Approximate normal systolic blood pressure in mm Hg:", 120, "Normal BP is 120/80 mm Hg."],
          ["Approximate normal diastolic blood pressure in mm Hg:", 80, "Normal BP is 120/80 mm Hg."],
        ];
        bioNums.forEach(([q, val, exp], i) => {
          if (qs.length >= count) return;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_bnum_${i}`,
              classLevel: 10,
              subjectId: "biology",
              lessonId: "c10_bio_1",
              lessonTitle: "Life Processes",
              question: q,
              correctValue: val,
              offsets: [2, -1, 4, 10],
              explanation: exp,
              tag: "Biology Facts",
              seedStr: `${seedPrefix}_bnum_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "biology",
      lessonId: "c10_bio_2",
      lessonTitle: "Control & Coordination",
      directMcqs: [
        {
          question: "The microscopic gap between two adjacent neurons is called:",
          answer: "Synapse",
          wrongs: ["Dendrite", "Axon", "Nephron"],
          explanation: "Electrical impulses convert to neurotransmitters to cross the synaptic cleft.",
        },
        {
          question: "Which part of the brain maintains body posture and balance?",
          answer: "Cerebellum",
          wrongs: ["Cerebrum", "Medulla", "Hypothalamus"],
          explanation: "Cerebellum (hindbrain) coordinates precision of voluntary actions and posture.",
        },
        {
          question: "Which hormone regulates blood sugar level by converting excess glucose to glycogen?",
          answer: "Insulin (secreted by Pancreas)",
          wrongs: ["Thyroxine", "Adrenaline", "Testosterone"],
          explanation: "Insufficient insulin secretion leads to diabetes.",
        },
        {
          question: "Which plant hormone promotes cell division rapidly in fruits and seeds?",
          answer: "Cytokinin",
          wrongs: ["Abscisic acid", "Auxin", "Gibberellin"],
          explanation: "Cytokinin stimulates cell division, while Abscisic acid inhibits growth (wilting).",
        },
      ],
      facts: [
        { term: "Structural & functional unit of nervous system", answer: "Neuron (nerve cell)" },
        { term: "Main thinking & memory centre of human brain", answer: "Cerebrum (Forebrain)" },
        { term: "Part of hindbrain controlling blood pressure, salivation & vomiting", answer: "Medulla oblongata" },
        { term: "Site controlling sudden involuntary Reflex Actions", answer: "Spinal cord" },
        { term: "Plant hormone causing bending of shoot towards light (phototropism)", answer: "Auxin" },
        { term: "Plant hormone responsible for wilting of leaves (growth inhibitor)", answer: "Abscisic acid (ABA)" },
        { term: "Plant hormone helping stem elongation", answer: "Gibberellin" },
        { term: "Gaseous plant hormone responsible for fruit ripening", answer: "Ethylene" },
        { term: "Emergency 'fight or flight' hormone secreted during fear/stress", answer: "Adrenaline (Adrenal gland)" },
        { term: "Element needed by Thyroid gland to synthesize Thyroxine", answer: "Iodine (deficiency causes Goitre)" },
        { term: "Gland known as Master Endocrine Gland controlling growth hormone", answer: "Pituitary gland" },
        { term: "Directional growth of pollen tube towards ovule", answer: "Chemotropism" },
        { term: "Receptors in tongue detecting taste", answer: "Gustatory receptors" },
        { term: "Receptors in nose detecting smell", answer: "Olfactory receptors" },
        { term: "Growth-independent touch folding of Touch-Me-Not (Mimosa) leaves", answer: "Nastic (Thigmonastic) movement" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "biology",
      lessonId: "c10_bio_3",
      lessonTitle: "How Do Organisms Reproduce?",
      directMcqs: [
        {
          question: "Asexual reproduction takes place through budding in:",
          answer: "Yeast and Hydra",
          wrongs: ["Amoeba", "Plasmodium", "Leishmania"],
          explanation: "Both unicellular Yeast and multicellular Hydra reproduce by budding.",
        },
        {
          question: "The anther contains:",
          answer: "Pollen grains",
          wrongs: ["Sepals", "Ovules", "Carpels"],
          explanation: "Stamen consists of filament and anther, which produces male gametophyte pollen grains.",
        },
        {
          question: "Where does fertilisation of egg and sperm normally occur in human females?",
          answer: "Oviduct (Fallopian tube)",
          wrongs: ["Uterus", "Ovary", "Vagina"],
          explanation: "Fertilisation occurs in the fallopian tube, and the zygote implants in the uterus.",
        },
        {
          question: "Which parasite causes Kala-azar by binary fission in a specific plane?",
          answer: "Leishmania",
          wrongs: ["Plasmodium", "Amoeba", "Spirogyra"],
          explanation: "Leishmania has a whip-like flagellum and divides longitudinally.",
        },
      ],
      facts: [
        { term: "Malaria parasite reproducing by Multiple Fission", answer: "Plasmodium" },
        { term: "Organism showing Regeneration from cut body fragments", answer: "Planaria" },
        { term: "Alga reproducing asexually by Fragmentation", answer: "Spirogyra" },
        { term: "Bread mould reproducing by Spore Formation inside sporangia", answer: "Rhizopus" },
        { term: "Plant reproducing vegetatively through leaf margin buds", answer: "Bryophyllum" },
        { term: "Transfer of pollen grains from anther to stigma", answer: "Pollination" },
        { term: "Part of flower that develops into Fruit after fertilisation", answer: "Ovary" },
        { term: "Part of flower that develops into Seed after fertilisation", answer: "Ovule" },
        { term: "Disc-like tissue nourishing embryo inside mother's womb", answer: "Placenta" },
        { term: "Primary male sex hormone secreted by Testes", answer: "Testosterone" },
        { term: "Primary female sex hormones secreted by Ovaries", answer: "Oestrogen & Progesterone" },
        { term: "Intra-uterine contraceptive device placed inside uterus", answer: "Copper-T (IUCD)" },
        { term: "Surgical block of vas deferens in males", answer: "Vasectomy" },
        { term: "Surgical block of fallopian tubes in females", answer: "Tubectomy" },
        { term: "Full form of DNA", answer: "Deoxyribonucleic Acid" },
        { term: "Viral STD transmitted by HIV", answer: "AIDS (Acquired Immuno Deficiency Syndrome)" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "biology",
      lessonId: "c10_bio_4",
      lessonTitle: "Heredity & Evolution",
      directMcqs: [
        {
          question: "A Mendelian experiment crossed tall pea plants bearing violet flowers with short pea plants bearing white flowers. All progeny bore violet flowers, but almost half were short. Genetic makeup of tall parent was:",
          answer: "TtWW",
          wrongs: ["TTWW", "TTww", "TtWw"],
          explanation: "All violet means WW; half short means heterozygous tall Tt -> TtWW.",
        },
        {
          question: "Who is called the 'Father of Genetics'?",
          answer: "Gregor Johann Mendel",
          wrongs: ["Charles Darwin", "Jean-Baptiste Lamarck", "J.B.S. Haldane"],
          explanation: "Mendel formulated laws of inheritance from Pisum sativum (garden pea) experiments.",
        },
        {
          question: "The phenotypic ratio obtained in F₂ generation of a Mendelian Monohybrid cross is:",
          answer: "3 : 1",
          wrongs: ["1 : 2 : 1", "9 : 3 : 3 : 1", "1 : 1"],
          explanation: "3 Tall : 1 Dwarf phenotype ratio; genotypic ratio is 1 : 2 : 1.",
        },
      ],
      facts: [
        { term: "Scientific name of Garden Pea studied by Mendel", answer: "Pisum sativum" },
        { term: "Sex chromosomes present in human males", answer: "XY (determines sex of child)" },
        { term: "Sex chromosomes present in human females", answer: "XX" },
        { term: "Total chromosomes present in a normal human somatic cell", answer: "46 (23 pairs)" },
        { term: "Number of chromosomes in human sperm or ovum (gamete)", answer: "23 (haploid)" },
        { term: "F₂ phenotypic ratio of Dihybrid cross", answer: "9 : 3 : 3 : 1" },
        { term: "Organs with same basic structure/origin but different functions", answer: "Homologous organs (e.g., forelimb of human & wing of bird)" },
        { term: "Organs with different origin but similar function", answer: "Analogous organs (e.g., wing of bird & wing of insect)" },
        { term: "Author of 'The Origin of Species' (Natural Selection)", answer: "Charles Darwin" },
        { term: "Remains or impressions of ancient organisms preserved in rocks", answer: "Fossils" },
        { term: "Functional unit of heredity located on chromosomes", answer: "Gene" },
        { term: "Vegetable evolution example via artificial selection from wild cabbage", answer: "Cabbage, Broccoli, Cauliflower, Kale, Kohlrabi" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "biology",
      lessonId: "c10_bio_5",
      lessonTitle: "Our Environment & Management",
      directMcqs: [
        {
          question: "Which group of materials is completely biodegradable?",
          answer: "Fruit peels, wood, paper, and cotton cloth",
          wrongs: ["Plastic bottles, DDT, glass", "Nylon, PVC pipes, Bakelite", "Aluminium foil & polythene"],
          explanation: "Natural organic wastes are broken down by bacterial and fungal decomposers.",
        },
        {
          question: "Which chemical group is primarily responsible for Ozone layer depletion?",
          answer: "Chlorofluorocarbons (CFCs)",
          wrongs: ["Methane", "Oxygen", "Hydrogen sulphide"],
          explanation: "CFCs from old refrigerants/aerosols release chlorine radicals that destroy stratospheric O₃.",
        },
        {
          question: "According to Lindeman's 10% Law, if plants capture 10,000 J of energy, how much passes to primary consumers (herbivores)?",
          answer: "1,000 J",
          wrongs: ["10,000 J", "100 J", "9,000 J"],
          explanation: "Only about 10% of available energy transfers from one trophic level to the next.",
        },
      ],
      facts: [
        { term: "Green plants capturing solar energy belong to", answer: "First trophic level (Producers)" },
        { term: "Direction of energy flow in any ecosystem food chain", answer: "Unidirectional (Sun → Producers → Consumers)" },
        { term: "Gradual rise in toxin concentration (like DDT) up a food chain", answer: "Biological magnification" },
        { term: "Harmful solar radiation absorbed by Ozone (O₃) shield", answer: "Ultraviolet (UV) radiation" },
        { term: "1987 international treaty freezing CFC production", answer: "Montreal Protocol" },
        { term: "Bacteria and fungi breaking down dead remains", answer: "Decomposers" },
        { term: "Chipko Andolan (Hug the Trees movement) started in", answer: "Reni village, Garhwal (1970s)" },
        { term: "Amrita Devi Bishnoi sacrificed her life protecting", answer: "Khejri trees in Rajasthan" },
        { term: "Traditional water harvesting structures in Rajasthan", answer: "Khadins, Tanks & Nadis" },
        { term: "Bacteria whose presence in river water indicates faecal contamination", answer: "Coliform bacteria" },
        { term: "5 R's of environmental conservation", answer: "Refuse, Reduce, Reuse, Repurpose, Recycle" },
        { term: "Average fraction of solar energy absorbed by green leaves", answer: "About 1%" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 1; i <= 15 && qs.length < count; i++) {
          const t1 = i * 1000;
          const t3 = t1 / 100; // T1 -> T2 (10%) -> T3 (1%)
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_ten_${i}`,
              classLevel: 10,
              subjectId: "biology",
              lessonId: "c10_bio_5",
              lessonTitle: "Our Environment & Management",
              question: `In a food chain (Grass → Deer → Lion), if Grass holds ${t1} J of energy, how much energy reaches the Lion (3rd trophic level) by 10% Law?`,
              correctValue: t3,
              offsets: [t1 / 10, 50, -5, 100],
              suffix: " J",
              explanation: `Deer gets 10% (${t1 / 10} J), and Lion gets 10% of Deer = ${t3} J.`,
              tag: "10% Energy Law",
              seedStr: `${seedPrefix}_ten_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 9 BIOLOGY (4 Lessons × 100 MCQs = 400)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "biology",
      lessonId: "c9_bio_1",
      lessonTitle: "Fundamental Unit of Life: Cell",
      directMcqs: [
        {
          question: "Which cell organelle is known as the 'Powerhouse of the Cell'?",
          answer: "Mitochondria",
          wrongs: ["Ribosome", "Lysosome", "Golgi apparatus"],
          explanation: "Mitochondria generate ATP molecules required for all cellular activities.",
        },
        {
          question: "Which organelle is called the 'Suicide Bag of the Cell'?",
          answer: "Lysosome",
          wrongs: ["Vacuole", "Plastid", "Centriole"],
          explanation: "Lysosomes contain powerful digestive enzymes that digest damaged/worn-out cells.",
        },
        {
          question: "Plant cell walls are composed predominantly of:",
          answer: "Cellulose",
          wrongs: ["Chitin", "Peptidoglycan", "Glycogen"],
          explanation: "Cellulose provides structural strength and rigidity to plant cells.",
        },
      ],
      facts: [
        { term: "Scientist who discovered dead cork cells & coined 'Cell' (1665)", answer: "Robert Hooke" },
        { term: "Scientist who first observed living pond-water cells (1674)", answer: "Anton van Leeuwenhoek" },
        { term: "Scientist who discovered Cell Nucleus (1831)", answer: "Robert Brown" },
        { term: "Authors of the Cell Theory", answer: "Schleiden and Schwann (expanded by Virchow)" },
        { term: "Organelle responsible for protein synthesis", answer: "Ribosomes" },
        { term: "Organelle found ONLY in plant cells containing chlorophyll", answer: "Chloroplast (Plastids)" },
        { term: "Fluid inside cell enclosed by plasma membrane", answer: "Cytoplasm" },
        { term: "Cell division producing 2 identical diploid daughter cells for growth", answer: "Mitosis" },
        { term: "Cell division producing 4 haploid gametes with half chromosomes", answer: "Meiosis" },
        { term: "Organelles possessing their own circular DNA and ribosomes", answer: "Mitochondria & Plastids" },
        { term: "Movement of water molecules across semipermeable membrane", answer: "Osmosis" },
        { term: "Result when animal cell is kept in hypotonic solution", answer: "Swells up and may burst" },
        { term: "Organism lacking a true nuclear membrane (prokaryote)", answer: "Bacteria & Blue-green algae" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "biology",
      lessonId: "c9_bio_2",
      lessonTitle: "Tissues",
      directMcqs: [
        {
          question: "Which plant tissue helps increase the length of stems and roots from their tips?",
          answer: "Apical Meristem",
          wrongs: ["Lateral Meristem", "Sclerenchyma", "Collenchyma"],
          explanation: "Apical meristem sits at growing tips; lateral meristem (cambium) increases girth.",
        },
        {
          question: "The husk of a coconut is made up of which dead mechanical tissue?",
          answer: "Sclerenchyma",
          wrongs: ["Parenchyma", "Aerenchyma", "Phloem"],
          explanation: "Sclerenchyma cells have thick lignified walls giving hardness and stiffness.",
        },
        {
          question: "Which connective tissue joins a bone to another bone?",
          answer: "Ligament",
          wrongs: ["Tendon", "Cartilage", "Areolar tissue"],
          explanation: "Ligament joins bone to bone (elastic), while Tendon joins muscle to bone.",
        },
      ],
      facts: [
        { term: "Tissue connecting muscle to bone", answer: "Tendon" },
        { term: "Fluid connective tissue circulating nutrients & oxygen", answer: "Blood" },
        { term: "Plant tissue providing flexibility to stems without breaking", answer: "Collenchyma" },
        { term: "Buoyancy tissue with large air cavities in aquatic plants", answer: "Aerenchyma" },
        { term: "Living tissue storing food & performing photosynthesis (Chlorenchyma)", answer: "Parenchyma" },
        { term: "Meristem located at base of leaves or internodes (grasses)", answer: "Intercalary meristem" },
        { term: "Involuntary unbranched muscles working tirelessly in heart", answer: "Cardiac muscles" },
        { term: "Fat-storing connective tissue beneath the skin", answer: "Adipose tissue" },
        { term: "Flexible tissue smoothing bone surfaces at nose tip & outer ear", answer: "Cartilage" },
        { term: "Protective chemical waterproofing bark cork cells", answer: "Suberin" },
        { term: "Only dead element in Phloem tissue", answer: "Phloem fibres" },
        { term: "Only living element in Xylem tissue", answer: "Xylem parenchyma" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "biology",
      lessonId: "c9_bio_3",
      lessonTitle: "Diversity in Living Organisms & Health",
      directMcqs: [
        {
          question: "Who proposed the Five-Kingdom classification (Monera, Protista, Fungi, Plantae, Animalia)?",
          answer: "Robert Whittaker (1969)",
          wrongs: ["Carl Linnaeus", "Charles Darwin", "Gregor Mendel"],
          explanation: "Whittaker grouped organisms by cell structure, body organisation, and mode of nutrition.",
        },
        {
          question: "Which plants are called the 'Amphibians of the Plant Kingdom'?",
          answer: "Bryophytes (Mosses & Liverworts)",
          wrongs: ["Thallophytes", "Gymnosperms", "Pteridophytes"],
          explanation: "Bryophytes grow on land but require water for fertilisation.",
        },
        {
          question: "Malaria is transmitted by the female:",
          answer: "Anopheles mosquito",
          wrongs: ["Aedes mosquito", "Culex mosquito", "Housefly"],
          explanation: "Female Anopheles transmits Plasmodium (malaria); Aedes transmits Dengue.",
        },
      ],
      facts: [
        { term: "Father of Binomial Nomenclature (Genus + species)", answer: "Carolus Linnaeus" },
        { term: "Kingdom of unicellular prokaryotes like bacteria", answer: "Monera" },
        { term: "Kingdom of saprophytic organisms with chitin cell wall", answer: "Fungi" },
        { term: "Symbiotic association of algae and fungi", answer: "Lichens" },
        { term: "Plants bearing naked seeds (like Pinus & Cycas)", answer: "Gymnosperms" },
        { term: "Largest phylum of Animal Kingdom (jointed legs, insects)", answer: "Arthropoda" },
        { term: "Spiny-skinned marine animals (starfish, sea urchin)", answer: "Echinodermata" },
        { term: "Antibiotic Penicillin works by", answer: "Blocking bacterial cell-wall synthesis" },
        { term: "Vector spreading Dengue fever", answer: "Aedes mosquito" },
        { term: "Disease eradicated globally via vaccination", answer: "Smallpox" },
        { term: "Causative agent of Tuberculosis (TB)", answer: "Bacterium (Mycobacterium tuberculosis)" },
        { term: "Heart-chambered warm-blooded egg-laying vertebrates", answer: "Aves (Birds)" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "biology",
      lessonId: "c9_bio_4",
      lessonTitle: "Natural Resources & Food Improvement",
      directMcqs: [
        {
          question: "The Green Revolution in India dramatically boosted production of:",
          answer: "Food grains (Wheat & Rice)",
          wrongs: ["Milk", "Fish", "Edible oils"],
          explanation: "Green Revolution = grains, White Revolution = milk, Blue Revolution = fish.",
        },
        {
          question: "Nitrogen-fixing bacteria found in root nodules of leguminous plants (pea/soybean) is:",
          answer: "Rhizobium",
          wrongs: ["Lactobacillus", "E. coli", "Streptococcus"],
          explanation: "Rhizobium converts atmospheric N₂ into soluble nitrates for plants.",
        },
        {
          question: "Which crops are sown in the rainy Kharif season (June to October)?",
          answer: "Paddy (Rice), Maize, Soyabean & Cotton",
          wrongs: ["Wheat, Gram & Mustard", "Peas & Barley", "Linseed & Oats"],
          explanation: "Kharif = Monsoon (June–Oct); Rabi = Winter (Nov–April, e.g., Wheat, Gram, Mustard).",
        },
      ],
      facts: [
        { term: "Italian honeybee variety widely reared for high honey yield", answer: "Apis mellifera" },
        { term: "Culturing aquatic fish, prawns, and oysters for food", answer: "Aquaculture / Pisciculture" },
        { term: "Growing two or more crops in a definite row pattern on same field", answer: "Inter-cropping" },
        { term: "Growing different crops in pre-planned succession on same land", answer: "Crop rotation" },
        { term: "Three main macronutrients supplied by chemical NPK fertilisers", answer: "Nitrogen, Phosphorus, Potassium" },
        { term: "Organic manure prepared using earthworms", answer: "Vermicompost" },
        { term: "Major gas causing Greenhouse Effect & Global Warming", answer: "Carbon dioxide (CO₂)" },
        { term: "Percentage of Nitrogen gas in Earth's atmosphere", answer: "78%" },
        { term: "Percentage of Oxygen gas in Earth's atmosphere", answer: "21%" },
        { term: "Practice of rearing cattle for milk and farm labour", answer: "Animal husbandry" },
        { term: "Process of conversion of nitrates back into atmospheric nitrogen", answer: "Denitrification" },
        { term: "White Revolution in India is associated with", answer: "Milk production (Operation Flood)" },
      ],
    }),
  ];

  return lessons.flat();
}

export const BIOLOGY_BANK: BoardMcqQuestion[] = buildBiologyBank();

export function getBiologyQuestions(classLevel: BoardClassLevel, lessonId?: string): BoardMcqQuestion[] {
  return BIOLOGY_BANK.filter(
    (q) => q.classLevel === classLevel && (!lessonId || q.lessonId === lessonId)
  );
}
