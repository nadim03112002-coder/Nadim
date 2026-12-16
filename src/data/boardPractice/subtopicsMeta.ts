export interface LessonSubtopicMeta {
  subtopics: string[];
  hindiSubtopics: string[];
  notes: string[];
  hindiNotes: string[];
}

/**
 * Curated Class 6-10 subtopic maps & crisp notebook study summaries per chapter.
 * Covers CBSE NCERT chapters and resolves `bseb_` mirrors automatically with BSEB-specific overrides.
 */
const SECONDARY_SUBTOPICS: Record<string, LessonSubtopicMeta> = {
  // ── CLASS 10 PHYSICS ──
  c10_phy_1: {
    subtopics: ["Laws of Reflection & Spherical Mirrors", "Mirror Formula & Magnification", "Refraction, Snell's Law & Refractive Index", "Spherical Lenses & Power of Lens"],
    hindiSubtopics: ["परावर्तन के नियम व गोलीय दर्पण", "दर्पण सूत्र एवं आवर्धन", "अपवर्तन, स्नेल नियम व अपवर्तनांक", "गोलीय लेंस एवं लेंस की क्षमता"],
    notes: [
      "Reflection: Angle i = Angle r; incident ray, reflected ray & normal lie in the same plane. Concave mirror forms real/inverted images (except between P & F). Convex mirror always gives virtual, erect, diminished image (rear-view mirror).",
      "Mirror formula: 1/f = 1/v + 1/u and f = R/2 (New Cartesian sign convention: u is always negative). Magnification m = hᵢ/hₒ = −v/u.",
      "Refraction: Snell's law sin i / sin r = constant (n₂₁). Refractive index n = c/v (diamond ~2.42, water ~1.33, crown glass ~1.52).",
      "Lens formula: 1/f = 1/v − 1/u, magnification m = v/u. Optical Power P = 1/f(in m), SI unit Dioptre (D). Convex lens has +P; concave lens has −P."
    ],
    hindiNotes: [
      "परावर्तन: आपतन कोण (i) = परावर्तन कोण (r)। अवतल दर्पण वास्तविक तथा आभासी दोनों प्रतिबिंब बनाता है (हेडलाइट, टॉर्च, दाँत डॉक्टर); उत्तल दर्पण सदैव आभासी, सीधा व छोटा प्रतिबिंब बनाता है (वाहन पश्च-दृश्य दर्पण)।",
      "दर्पण सूत्र: 1/f = 1/v + 1/u तथा फोकस दूरी f = R/2। आवर्धन m = h'/h = −v/u (वास्तविक प्रतिबिंब के लिए m ऋणात्मक, आभासी के लिए धनात्मक)।",
      "अपवर्तन व स्नेल का नियम: sin i / sin r = n₂₁। निरपेक्ष अपवर्तनांक n = c/v (हीरा 2.42 सर्वाधिक, जल 1.33, काँच 1.50)।",
      "लेंस सूत्र: 1/f = 1/v − 1/u, आवर्धन m = v/u। लेंस की क्षमता P = 1/f (मीटर में), SI मात्रक डायोप्टर (D)। उत्तल लेंस की क्षमता (+), अवतल की (−) होती है।"
    ],
  },
  c10_phy_2: {
    subtopics: ["Structure of Human Eye & Accommodation", "Defects of Vision (Myopia, Hypermetropia, Presbyopia)", "Prism Dispersion & Rainbow Formation", "Atmospheric Refraction & Scattering (Tyndall Effect)"],
    hindiSubtopics: ["मानव नेत्र की संरचना व समंजन क्षमता", "दृष्टि दोष एवं निवारण", "प्रिज्म से वर्ण विक्षेपण व इंद्रधनुष", "वायुमंडलीय अपवर्तन एवं प्रकाश का प्रकीर्णन"],
    notes: [
      "Cornea does most refraction; Iris controls pupil size; Retina acts as light-sensitive screen (rods/cones). Near point = 25 cm, Far point = ∞.",
      "Myopia (short-sightedness): image forms before retina → corrected by Concave lens. Hypermetropia (long-sightedness): image behind retina → Convex lens. Presbyopia → Bifocal lens.",
      "White light splits into VIBGYOR through glass prism; Red deviates least (longest λ), Violet deviates most (shortest λ). Rainbow forms by refraction, dispersion & total internal reflection.",
      "Twinkling of stars & early sunrise (2 min) come from atmospheric refraction. Blue sky & reddish sunset happen due to Rayleigh scattering (∝ 1/λ⁴)."
    ],
    hindiNotes: [
      "कॉर्निया से अधिकांश अपवर्तन होता है; परितारिका (Iris) पुतली के आकार को नियंत्रित करती है; रेटिना पर वास्तविक व उल्टा प्रतिबिंब बनता है। स्पष्ट दर्शन की न्यूनतम दूरी 25 cm व दूर बिंदु अनंत है।",
      "निकट दृष्टि दोष (Myopia): दूर की वस्तु धुँधली, प्रतिबिंब रेटिना से पहले → अवतल लेंस। दूर दृष्टि दोष (Hypermetropia): पास की वस्तु धुँधली → उत्तल लेंस। जरा-दूरदृष्टिता → द्विफोकसी (Bifocal) लेंस।",
      "प्रिज्म से श्वेत प्रकाश 7 रंगों (बैजानीहपीनाला / VIBGYOR) में बंटता है: लाल का विचलन सबसे कम, बैंगनी का सबसे अधिक। इंद्रधनुष अपवर्तन, विक्षेपण व आंतरिक परावर्तन से बनता है।",
      "तारों का टिमटिमाना व सूर्योदय 2 मिनट पहले दिखना वायुमंडलीय अपवर्तन है। आकाश का नीला रंग व सूर्योदय/सूर्यास्त पर लालिमा प्रकाश के प्रकीर्णन (टिंडल प्रभाव) के कारण होता है।"
    ],
  },
  c10_phy_3: {
    subtopics: ["Electric Charge, Current & Potential Difference", "Ohm's Law & Factors of Resistance (Resistivity)", "Series & Parallel Combination of Resistors", "Joule's Heating Effect & Electric Power"],
    hindiSubtopics: ["विद्युत आवेश, धारा एवं विभवांतर", "ओम का नियम व प्रतिरोध/प्रतिरोधकता", "श्रेणीक्रम एवं पार्श्वक्रम संयोजन", "जूल का तापन नियम एवं विद्युत शक्ति"],
    notes: [
      "Charge Q = ne (1 electron = 1.6×10⁻¹⁹ C, 1 C ≈ 6.25×10¹⁸ electrons). Current I = Q/t (Ampere, measured by Ammeter in series). Potential V = W/Q (Volt, Voltmeter in parallel).",
      "Ohm's law: V = I·R (V ∝ I at constant T). Resistance R = ρ(L/A), SI unit Ohm (Ω); Resistivity ρ (Ω·m) depends only on material & temperature.",
      "Series: Rₛ = R₁ + R₂ + R₃ (same I, V divides). Parallel: 1/Rₚ = 1/R₁ + 1/R₂ + 1/R₃ (same V, I divides; used in household wiring).",
      "Heating: H = I²Rt = VIt. Electric Power P = VI = I²R = V²/R (Watt). Commercial energy 1 kWh = 3.6×10⁶ J."
    ],
    hindiNotes: [
      "आवेश Q = ne (1 C में 6.25×10¹⁸ इलेक्ट्रॉन)। धारा I = Q/t (मात्रक ऐम्पियर, आमीटर श्रेणीक्रम में)। विभवांतर V = W/Q (मात्रक वोल्ट, वोल्टमीटर समानांतर में)।",
      "ओम का नियम: नियत ताप पर V ∝ I अर्थात् V = IR। प्रतिरोध R = ρ(L/A), मात्रक ओम (Ω)। प्रतिरोधकता ρ केवल पदार्थ की प्रकृति व ताप पर निर्भर करती है।",
      "श्रेणीक्रम: Rₛ = R₁ + R₂ + R₃ (समान धारा)। समानांतर क्रम: 1/Rₚ = 1/R₁ + 1/R₂ (समान वोल्टेज — घरेलू वायरिंग में उपयोग)।",
      "जूल तापन: H = I²Rt (हीटर/फ्यूज/टंगस्टन बल्ब)। विद्युत शक्ति P = VI = I²R (वाट)। व्यापारिक मात्रक 1 kWh (1 यूनिट) = 3.6×10⁶ जूल।"
    ],
  },
  c10_phy_4: {
    subtopics: ["Magnetic Field Lines & Right-Hand Thumb Rule", "Solenoid & Electromagnet", "Fleming's Left-Hand Rule & Electric Motor", "Domestic Circuits, Earthing & Fuse"],
    hindiSubtopics: ["चुंबकीय क्षेत्र रेखाएँ व दक्षिण-हस्त अंगुष्ठ नियम", "परिनालिका एवं विद्युत चुंबक", "फ्लेमिंग का वामहस्त नियम व मोटर", "घरेलू विद्युत परिपथ, भूसंपर्कण व फ्यूज"],
    notes: [
      "Magnetic field lines run North→South outside magnet & South→North inside; they form closed loops & never intersect.",
      "Maxwell Right-Hand Thumb Rule gives field direction around straight conductor. Solenoid field inside is uniform & parallel; soft iron core creates strong electromagnet.",
      "Force F = BIl sinθ; Fleming's Left-Hand Rule (Thumb=Force, Forefinger=Field, Middle=Current). AC in India = 50 Hz (direction reverses 100 times/sec).",
      "Domestic wiring has Live (red/brown, 220V), Neutral (black/blue, 0V), Earth (green, prevents shock). Fuse (low melting alloy Sn-Pb) protects against overloading & short-circuit."
    ],
    hindiNotes: [
      "चुंबकीय क्षेत्र रेखाएँ चुंबक के बाहर उत्तर से दक्षिण तथा अंदर दक्षिण से उत्तर जाती हैं; ये बंद वक्र होती हैं और कभी एक-दूसरे को नहीं काटतीं।",
      "दक्षिण-हस्त अंगुष्ठ नियम सीधे धारावाही चालक के चारों ओर चुंबकीय क्षेत्र की दिशा बताता है। परिनालिका के अंदर एकसमान चुंबकीय क्षेत्र होता है; नर्म लोहा रखकर विद्युत चुंबक बनता है।",
      "फ्लेमिंग का वामहस्त नियम चालक पर लगने वाले बल की दिशा बताता है। भारत में घरेलू प्रत्यावर्ती धारा (AC) 220 V तथा 50 Hz आवृत्ति पर होती है।",
      "घरेलू परिपथ: विद्युन्मय तार (लाल), उदासीन तार (काला), भूसंपर्क तार (हरा)। फ्यूज (टिन+सीसा) कम गलनांक का होता है जो अतिभारण व लघुपथन से बचाता है।"
    ],
  },
  c10_phy_5: {
    subtopics: ["Conventional Fuels & Thermal/Hydro Power", "Biomass, Biogas & Wind Energy", "Solar Energy & Solar Cells", "Geothermal, Tidal & Nuclear Energy"],
    hindiSubtopics: ["पारंपरिक ईंधन, ताप व जल विद्युत", "बायोगैस एवं पवन ऊर्जा", "सौर ऊर्जा एवं सौर सेल", "भूतापीय, ज्वारीय एवं नाभिकीय ऊर्जा"],
    notes: [
      "Good fuel has high calorific value, moderate ignition temp & low smoke. Fossil fuels (coal, petroleum, gas) are non-renewable & cause acid rain.",
      "Biogas (Gobar gas) contains ~75% Methane (CH₄) via anaerobic digestion, leaving NPK-rich slurry. Wind farms need wind speed >15 km/h.",
      "Solar cells use Silicon to convert sunlight into electricity (~0.5–1 V each); Silver joins cells in solar panels. Solar cookers use black surface & concave mirror.",
      "Nuclear fission (U-235) splits heavy nuclei in reactors; Nuclear fusion joins light Hydrogen nuclei in the Sun & stars."
    ],
    hindiNotes: [
      "उत्तम ईंधन का कैलोरी मान उच्च व धुआँ कम होता है। जीवाश्म ईंधन (कोयला, पेट्रोलियम) अनवीकरणीय हैं और अम्लीय वर्षा के कारण हैं।",
      "बायोगैस (गोबर गैस) में लगभग 75% मेथेन (CH₄) होती है; शेष घोल उत्तम खाद है। पवन चक्की हेतु हवा की गति >15 km/h आवश्यक है।",
      "सौर सेल में सिलिकॉन (Si) का उपयोग होता है; चाँदी से सेलों को जोड़ा जाता है। सोलर कुकर में अवतल दर्पण व काली सतह होती है।",
      "नाभिकीय विखंडन (U-235) से परमाणु संयंत्र बिजली बनाते हैं, जबकि सूर्य में नाभिकीय संलयन (हाइड्रोजन से हीलियम) द्वारा ऊर्जा बनती है।"
    ],
  },
  // ── CLASS 10 CHEMISTRY ──
  c10_che_1: {
    subtopics: ["Balancing Chemical Equations", "Combination & Decomposition Reactions", "Displacement & Double Displacement", "Redox, Corrosion & Rancidity"],
    hindiSubtopics: ["रासायनिक समीकरण संतुलित करना", "संयोजन एवं वियोजन अभिक्रियाएँ", "विस्थापन एवं द्विविस्थापन अभिक्रिया", "उपचयन-अपचयन (रेडॉक्स), संक्षारण व विकृतगंधिता"],
    notes: [
      "Law of conservation of mass requires equal atoms on LHS and RHS. Quick lime CaO + H₂O → Ca(OH)₂ (Slaked lime, exothermic).",
      "Decomposition needs heat (thermal: CaCO₃ → CaO + CO₂), electricity (2H₂O → 2H₂ + O₂), or sunlight (2AgCl → 2Ag + Cl₂, black-and-white photography).",
      "In displacement, more reactive metal displaces less reactive metal (Fe + CuSO₄ → FeSO₄ + Cu). Double displacement forms precipitate (BaSO₄ white ppt).",
      "Oxidation = gain of O / loss of H; Reduction = gain of H / loss of O. Rancidity of chips is prevented by flushing bags with Nitrogen (N₂) gas."
    ],
    hindiNotes: [
      "द्रव्यमान संरक्षण नियम के अनुसार समीकरण संतुलित किया जाता है। बिना बुझा चूना CaO + H₂O → Ca(OH)₂ (बुझा चूना) एक ऊष्माक्षेपी संयोजन अभिक्रिया है।",
      "वियोजन अभिक्रिया: ऊष्मीय (CaCO₃ → CaO + CO₂), वैद्युत (जल अपघटन में कैथोड पर H₂ व एनोड पर O₂ 2:1 में), प्रकाशीय (AgCl/AgBr श्याम-श्वेत फोटोग्राफी)।",
      "विस्थापन में अधिक क्रियाशील धातु कम क्रियाशील को हटाती है (Fe + CuSO₄ → FeSO₄ + Cu)। द्विविस्थापन में अवक्षेप (जैसे सफेद BaSO₄) बनता है।",
      "ऑक्सीजन का जुड़ना उपचयन व हटना अपचयन है। चिप्स की थैली में विकृतगंधिता रोकने हेतु नाइट्रोजन (N₂) गैस भरी जाती है।"
    ],
  },
  c10_che_2: {
    subtopics: ["Indicators & Reactions of Acids/Bases", "pH Scale & Importance in Everyday Life", "Chlor-Alkali Process & Bleaching Powder", "Baking Soda, Washing Soda & Plaster of Paris"],
    hindiSubtopics: ["सूचक तथा अम्ल-क्षार की अभिक्रियाएँ", "pH स्केल व दैनिक जीवन में महत्व", "क्लोर-क्षार प्रक्रिया एवं विरंजक चूर्ण", "बेकिंग सोडा, धोने का सोडा व प्लास्टर ऑफ पेरिस"],
    notes: [
      "Acids turn blue litmus red (give H⁺/H₃O⁺ in water); Bases turn red litmus blue (give OH⁻). Phenolphthalein is pink in base, colourless in acid.",
      "pH < 7 acidic, pH = 7 neutral, pH > 7 basic. Tooth decay starts below pH 5.5; Acid rain has pH < 5.6; Antacids like Mg(OH)₂ cure acidity.",
      "Brine electrolysis gives NaOH + Cl₂ + H₂. Bleaching powder: Ca(OH)₂ + Cl₂ → CaOCl₂ + H₂O.",
      "Baking soda: NaHCO₃; Washing soda: Na₂CO₃·10H₂O; Gypsum: CaSO₄·2H₂O heated at 373K gives Plaster of Paris: CaSO₄·½H₂O."
    ],
    hindiNotes: [
      "अम्ल नीले लिटमस को लाल करते हैं (H⁺ आयन); क्षारक लाल लिटमस को नीला करते हैं (OH⁻ आयन)। फेनॉल्फ्थेलिन क्षार में गुलाबी रंग देता है।",
      "pH < 7 अम्लीय, 7 उदासीन, > 7 क्षारीय। मुँह का pH < 5.5 होने पर दंत क्षय होता है; अम्ल वर्षा pH < 5.6। मिल्क ऑफ मैग्नीशिया Mg(OH)₂ प्रमुख ऐन्टैसिड है।",
      "क्लोर-क्षार प्रक्रिया (NaCl जलीय) से NaOH, Cl₂ व H₂ मिलते हैं। विरंजक चूर्ण CaOCl₂ कीटाणुनाशक व विरंजन में काम आता है।",
      "बेकिंग सोडा (NaHCO₃), धोवन सोडा (Na₂CO₃·10H₂O), जिप्सम (CaSO₄·2H₂O) को 373K पर गर्म करने से प्लास्टर ऑफ पेरिस (CaSO₄·½H₂O) बनता है।"
    ],
  },
  c10_che_3: {
    subtopics: ["Physical & Chemical Properties of Metals/Non-metals", "Reactivity Series & Ionic Bonding", "Extraction of Metals (Roasting, Calcination, Thermite)", "Corrosion, Galvanisation & Alloys"],
    hindiSubtopics: ["धातु व अधातु के भौतिक-रासायनिक गुण", "सक्रियता श्रेणी एवं आयनिक बंधन", "धातु निष्कर्षण (भर्जन, निस्तापन, थर्मिट)", "संक्षारण, यशदलेपन एवं मिश्रधातु"],
    notes: [
      "Mercury is liquid metal; Bromine is liquid non-metal; Gallium/Caesium melt on palm; Iodine is lustrous non-metal; Graphite conducts electricity.",
      "Amphoteric oxides (Al₂O₃, ZnO) react with both acids & bases. Aqua regia = 3 HCl : 1 HNO₃ dissolves Gold & Platinum.",
      "Reactivity: K > Na > Ca > Mg > Al > Zn > Fe > Pb > H > Cu > Hg > Ag > Au. Sulphide ores undergo Roasting (O₂); Carbonate ores undergo Calcination (limited air).",
      "Galvanisation coats Zinc on iron. Brass (Cu+Zn), Bronze (Cu+Sn), Solder (Pb+Sn), Stainless steel (Fe+Ni+Cr+C)."
    ],
    hindiNotes: [
      "पारा (Hg) द्रव धातु है व ब्रोमीन (Br) द्रव अधातु। आयोडीन चमकीला अधातु है व ग्रेफाइट विद्युत का सुचालक है। सोडियम/पोटैशियम को केरोसिन में रखते हैं।",
      "उभयधर्मी ऑक्साइड (Al₂O₃, ZnO) अम्ल व क्षार दोनों से क्रिया करते हैं। ऐक्वा रेजिया (3 HCl : 1 HNO₃) सोना व प्लैटिनम को गला देता है।",
      "सल्फाइड अयस्क का भर्जन (O₂ की उपस्थिति) और कार्बोनेट अयस्क का निस्तापन (वायु की अनुपस्थिति) किया जाता है। थर्मिट अभिक्रिया (Fe₂O₃+Al) रेल पटरी जोड़ने में प्रयुक्त होती है।",
      "जस्ते की परत चढ़ाना यशदलेपन (Galvanisation) है। पीतल (Cu+Zn), काँसा (Cu+Sn), सोल्डर (Pb+Sn) मुख्य मिश्रधातु हैं।"
    ],
  },
  c10_che_4: {
    subtopics: ["Covalent Bonding & Allotropes of Carbon", "Hydrocarbons (Alkanes, Alkenes, Alkynes) & IUPAC", "Functional Groups & Chemical Reactions", "Ethanol, Ethanoic Acid, Soaps & Detergents"],
    hindiSubtopics: ["सहसंयोजी आबंध एवं कार्बन के अपररूप", "हाइड्रोकार्बन (ऐल्केन, ऐल्कीन, ऐल्काइन) व IUPAC", "प्रकार्यात्मक समूह एवं रासायनिक अभिक्रियाएँ", "एथेनॉल, एथेनॉइक अम्ल, साबुन एवं अपमार्जक"],
    notes: [
      "Carbon is tetravalent & shows catenation. Allotropes: Diamond (hardest 3D), Graphite (layered conductor), Fullerene (C₆₀).",
      "Homologous series differs by −CH₂− (14 u). Alkanes CₙH₂ₙ₊₂ (single), Alkenes CₙH₂ₙ (double), Alkynes CₙH₂ₙ₋₂ (triple).",
      "Combustion gives CO₂ + H₂O; Addition (H₂ + Ni catalyst) turns unsaturated vegetable oil into saturated fat; Substitution happens with Cl₂ in sunlight.",
      "Vinegar is 5–8% Acetic acid (CH₃COOH). Esterification gives sweet-smelling ester. Soaps form scum in hard water; Detergents work in both hard & soft water."
    ],
    hindiNotes: [
      "कार्बन की संयोजकता 4 तथा इसमें श्रृंखलन (Catenation) गुण होता है। हीरा कठोरतम कुचालक, ग्रेफाइट सुचालक व फुलरीन (C₆₀) अपररूप हैं।",
      "सजातीय श्रेणी में −CH₂− (14 u) का अंतर होता है। ऐल्केन (CₙH₂ₙ₊₂), ऐल्कीन (CₙH₂ₙ), ऐल्काइन (CₙH₂ₙ₋₂) के सामान्य सूत्र हैं।",
      "संकलन अभिक्रिया (Ni उत्प्रेरक + H₂) द्वारा वनस्पति तेल से वनस्पति घी बनता है। एस्टरीकरण में अम्ल + एल्कोहल से सुगंधित एस्टर बनता है।",
      "सिरका 5–8% एसीटिक अम्ल (CH₃COOH) है। साबुन कठोर जल (Ca²⁺/Mg²⁺) में झाग नहीं देते, जबकि अपमार्जक (Detergent) कठोर जल में भी काम करते हैं।"
    ],
  },
  c10_che_5: {
    subtopics: ["Dobereiner's Triads & Newlands' Octaves", "Mendeleev's Periodic Table & Limitations", "Modern Periodic Law & Groups/Periods", "Periodic Trends (Atomic Size, Valency, Metallic Character)"],
    hindiSubtopics: ["डॉबेराइनर त्रिक एवं न्यूलैंड्स अष्टक सिद्धांत", "मेंडेलीफ की आवर्त सारणी एवं सीमाएँ", "आधुनिक आवर्त नियम (मोजले)", "आवर्ती प्रवृत्तियाँ (परमाणु आकार, संयोजकता, धात्विक गुण)"],
    notes: [
      "Dobereiner grouped 3 similar elements (Li, Na, K) where middle atomic mass ≈ average of other two. Newlands' Octaves held only up to Calcium (Ca).",
      "Mendeleev based on atomic mass, left gaps for Eka-Boron (Sc), Eka-Aluminium (Ga), Eka-Silicon (Ge).",
      "Henry Moseley (1913): Properties are periodic function of Atomic Number (Z). Modern table has 18 Groups (vertical) & 7 Periods (horizontal).",
      "Left→Right in a period: Atomic radius decreases, metallic character decreases, non-metallic character increases. Top→Bottom in a group: Atomic size & metallic character increase."
    ],
    hindiNotes: [
      "डॉबेराइनर ने 3 तत्वों के त्रिक बनाए। न्यूलैंड्स का अष्टक नियम केवल कैल्सियम (Ca) तक लागू हुआ।",
      "मेंडेलीफ की सारणी परमाणु द्रव्यमान पर आधारित थी; उन्होंने एका-बोरॉन (Sc), एका-ऐलुमिनियम (Ga) व एका-सिलिकॉन (Ge) हेतु स्थान छोड़े थे।",
      "आधुनिक आवर्त नियम (हेनरी मोजले): तत्वों के गुण परमाणु संख्या (Z) के आवर्त फलन होते हैं। इसमें 18 वर्ग (समूह) एवं 7 आवर्त हैं।",
      "आवर्त में बाएँ→दाएँ जाने पर परमाणु त्रिज्या व धात्विक गुण घटते हैं। समूह में ऊपर→नीचे जाने पर परमाणु आकार व धात्विक गुण बढ़ते हैं।"
    ],
  },
  // ── CLASS 10 BIOLOGY ──
  c10_bio_1: {
    subtopics: ["Autotrophic & Heterotrophic Nutrition (Photosynthesis)", "Human Digestive System", "Respiration (Aerobic vs Anaerobic)", "Transportation (Heart, Blood, Xylem) & Excretion (Nephron)"],
    hindiSubtopics: ["स्वपोषी व विषमपोषी पोषण (प्रकाश संश्लेषण)", "मानव पाचन तंत्र", "श्वसन (वायवीय व अवायवीय)", "परिवहन (हृदय, जाइलम-फ्लोएम) एवं उत्सर्जन (नेफ्रॉन)"],
    notes: [
      "Photosynthesis in chloroplasts: 6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O. Stomata regulate gas exchange & transpiration via guard cells.",
      "Digestion: Salivary amylase breaks starch→maltose; Stomach HCl activates Pepsin (protein); Liver Bile emulsifies fat; Small intestine Villi absorb nutrients.",
      "Aerobic respiration (Mitochondria) yields 38 ATP; Yeast anaerobic gives Ethanol + CO₂ (2 ATP); Muscle cramps come from Lactic acid.",
      "Human 4-chamber heart shows double circulation; Normal BP = 120/80 mmHg. Xylem carries water (unidirectional); Phloem translocates food. Nephron filters blood."
    ],
    hindiNotes: [
      "प्रकाश संश्लेषण हरितलवक (Chloroplast) में होता है: 6CO₂ + 12H₂O → ग्लूकोज + 6O₂ + 6H₂O। रंध्रों का खुलना-बंद होना द्वार-कोशिकाओं द्वारा होता है।",
      "लार एमाइलेज स्टार्च को पचाता है; आमाशय में HCl व पेप्सिन प्रोटीन पचाते हैं; यकृत का पित्त रस वसा का इमल्सीकरण करता है; क्षुद्रांत्र के दीर्घरोम अवशोषण करते हैं।",
      "वायवीय श्वसन (माइटोकॉन्ड्रिया) से ~38 ATP व अवायवीय (यीस्ट) से इथेनॉल + CO₂ (2 ATP) बनता है। पेशियों में लैक्टिक अम्ल से क्रैंप आता है।",
      "मानव हृदय 4 कोष्ठीय है (दोहरा परिसंचरण), सामान्य BP = 120/80 mmHg। जाइलम जल व फ्लोएम भोजन ले जाता है। वृक्क की इकाई नेफ्रॉन (वृक्काणु) है।"
    ],
  },
  c10_bio_2: {
    subtopics: ["Neuron Structure & Reflex Arc", "Human Brain (Forebrain, Midbrain, Hindbrain)", "Plant Movements & Phytohormones", "Endocrine Glands & Animal Hormones"],
    hindiSubtopics: ["न्यूरॉन संरचना एवं प्रतिवर्ती चाप", "मानव मस्तिष्क (अग्र, मध्य, पश्च मस्तिष्क)", "पादप गतियाँ एवं पादप हार्मोन", "अंतःस्रावी ग्रंथियाँ एवं जंतु हार्मोन"],
    notes: [
      "Neuron parts: Dendrite → Cell body → Axon → Synapse (neurotransmitter gap). Reflex action is controlled rapidly by Spinal Cord.",
      "Forebrain (Cerebrum): thinking, memory, sight/smell; Hindbrain: Cerebellum (balance/posture), Medulla (involuntary BP, vomiting, breathing).",
      "Plant Hormones: Auxin (cell elongation/phototropism), Gibberellin (stem growth), Cytokinin (cell division), Abscisic Acid (growth inhibitor/wilting).",
      "Pituitary (Master gland, Growth hormone), Thyroid (Thyroxine needs Iodine → goitre), Pancreas (Insulin lowers blood sugar), Adrenal (Adrenaline fight-or-flight)."
    ],
    hindiNotes: [
      "तंत्रिका कोशिका (न्यूरॉन) शरीर की सबसे लंबी कोशिका है; दो न्यूरॉन का संधि स्थल सिनैप्स कहलाता है। प्रतिवर्ती क्रिया मेरुरज्जु (Spinal cord) द्वारा नियंत्रित होती है।",
      "प्रमस्तिष्क (अग्र मस्तिष्क) सोचने-समझने का केंद्र है; अनुमस्तिष्क (Cerebellum) शरीर का संतुलन बनाता है; मेडुला अनैच्छिक क्रियाएँ (हृदय धड़कन, रक्तचाप) नियंत्रित करता है।",
      "पादप हार्मोन: ऑक्सिन (शीर्ष वृद्धि), जिबरेलिन (तना वृद्धि), साइटोकाइनिन (कोशिका विभाजन), एब्सिसिक अम्ल (वृद्धि रोधक/पत्ती झड़ना)।",
      "पीयूष (मास्टर ग्रंथि), थायरॉइड (थायरॉक्सिन — आयोडीन कमी से घेंघा), अग्नाशय (इंसुलिन — कमी से मधुमेह), एड्रिनल (आपातकालीन हार्मोन)।"
    ],
  },
  c10_bio_3: {
    subtopics: ["Asexual Reproduction (Fission, Budding, Vegetative)", "Sexual Reproduction in Flowering Plants", "Human Male & Female Reproductive Systems", "Contraception & Reproductive Health"],
    hindiSubtopics: ["अलैंगिक जनन (विखंडन, मुकुलन, कायिक प्रवर्धन)", "पुष्पी पादपों में लैंगिक जनन", "मानव नर एवं मादा जनन तंत्र", "गर्भनिरोध एवं जनन स्वास्थ्य"],
    notes: [
      "Amoeba: binary fission; Plasmodium: multiple fission; Hydra & Yeast: budding; Planaria: regeneration; Bryophyllum: leaf-bud vegetative propagation.",
      "Flower whorls: Sepals, Petals, Stamen (anther+filament = male), Pistil/Carpel (stigma+style+ovary = female). Ovary → Fruit, Ovule → Seed.",
      "Sperms form in Testes (testosterone); Eggs form in Ovary (oestrogen). Fertilisation happens in Fallopian tube (Oviduct); Embryo implants in Uterus via Placenta.",
      "Contraception: Barrier (Condoms), Chemical (Oral pills), IUCD (Copper-T), Surgical (Vasectomy/Tubectomy)."
    ],
    hindiNotes: [
      "अमीबा में द्विखंडन, प्लैज्मोडियम में बहुखंडन, हाइड्रा व यीस्ट में मुकुलन, प्लेनेरिया में पुनरुद्भवन तथा ब्रायोफिलम में पत्ती से कायिक प्रवर्धन होता है।",
      "पुष्प में पुंकेसर (नर) व स्त्रीकेसर (मादा) जनन अंग हैं। निषेचन के बाद अंडाशय फल में व बीजांड बीज में बदलता है।",
      "मानव में निषेचन अंडवाहिनी (फैलोपियन ट्यूब) में होता है व भ्रूण को पोषण प्लेसेंटा (अपरा) से मिलता है। वृषण से टेस्टोस्टेरॉन व अंडाशय से एस्ट्रोजन स्रावित होता है।",
      "गर्भनिरोधक उपाय: रोधक (कंडोम), रासायनिक (गोलियाँ), IUCD (कॉपर-T) व शल्य क्रिया (नसबंदी)।"
    ],
  },
  c10_bio_4: {
    subtopics: ["Accumulation of Variations & Mendel's Laws", "Monohybrid & Dihybrid Cross Ratios", "Sex Determination in Humans", "Evolution, Speciation & Homologous/Analogous Organs"],
    hindiSubtopics: ["विभिन्नताओं का संचयन व मेंडल के नियम", "एकसंकर व द्विसंकर क्रॉस अनुपात", "मानव में लिंग निर्धारण", "जैव विकास एवं समजात-समरूप अंग"],
    notes: [
      "Gregor Mendel used Pea plants (Pisum sativum, 7 contrasting pairs). Genotype (genetic makeup), Phenotype (observable trait).",
      "Monohybrid F₂ Phenotypic ratio = 3:1 (Genotypic 1:2:1). Dihybrid F₂ ratio = 9:3:3:1 (Law of Independent Assortment).",
      "Humans have 23 pairs (46 chromosomes): 22 autosomes + 1 sex pair (XX female, XY male). Father's chromosome decides sex of child.",
      "Homologous organs: same basic structure, different functions (human hand, bat wing → divergent evolution). Analogous organs: different origin, same function (insect wing, bird wing)."
    ],
    hindiNotes: [
      "ग्रेगर जॉन मेंडल (आनुवंशिकी के जनक) ने मटर के पौधे (7 जोड़ी लक्षण) पर प्रयोग किए।",
      "एकसंकर क्रॉस में F₂ लक्षणप्ररूप अनुपात 3:1 (जीनप्ररूप 1:2:1) तथा द्विसंकर क्रॉस में 9:3:3:1 होता है।",
      "मनुष्य में 23 जोड़े (46) गुणसूत्र होते हैं। स्त्रियों में XX तथा पुरुषों में XY लिंग गुणसूत्र होते हैं; संतान का लिंग निर्धारण पिता के गुणसूत्र से होता है।",
      "समजात अंग (संरचना समान, कार्य भिन्न — मनुष्य का हाथ व पक्षी के पंख) तथा समरूप अंग (संरचना भिन्न, कार्य समान — कीट व पक्षी के पंख)।"
    ],
  },
  c10_bio_5: {
    subtopics: ["Ecosystem Components & Food Chains", "10% Energy Law & Biological Magnification", "Ozone Layer Depletion & Garbage Management", "Sustainable Management of Forests & Water"],
    hindiSubtopics: ["पारितंत्र के घटक एवं आहार श्रृंखला", "10% ऊर्जा नियम एवं जैव आवर्धन", "ओजोन परत क्षरण एवं कचरा प्रबंधन", "वन एवं जल संसाधनों का संपोषित प्रबंधन"],
    notes: [
      "Ecosystem = Biotic (producers, consumers, decomposers) + Abiotic factors. Crop field/Aquarium are artificial ecosystems.",
      "Lindeman's 10% Law: only 10% energy moves to next trophic level (unidirectional flow). Biological magnification concentrates DDT/toxins highest in top carnivores.",
      "Ozone (O₃) in stratosphere blocks harmful UV rays; CFCs (refrigerants) deplete ozone (Montreal Protocol 1987). Segregate Biodegradable vs Non-biodegradable waste.",
      "5 R's: Refuse, Reduce, Reuse, Repurpose, Recycle. Chipko Movement (1970s Reni/Garhwal, Sunderlal Bahuguna); Amrita Devi Bishnoi protected Khejri trees."
    ],
    hindiNotes: [
      "पारितंत्र में जैविक (उत्पादक, उपभोक्ता, अपघटक) व अजैविक घटक होते हैं। अपघटक (जीवाणु, कवक) 'प्रकृति के सफाईकर्मी' हैं।",
      "लिंडेमान का 10% नियम: प्रत्येक पोषी स्तर पर केवल 10% ऊर्जा आगे जाती है। जैव आवर्धन से DDT जैसे रसायन शीर्ष उपभोक्ता में सर्वाधिक जमा होते हैं।",
      "ओजोन परत (O₃) पराबैंगनी (UV) किरणों से रक्षा करती है, जिसे CFC गैसें नष्ट करती हैं। मॉन्ट्रियल प्रोटोकॉल (1987) इसे बचाने हेतु हुआ।",
      "5R सिद्धांत व वन संरक्षण: चिपको आंदोलन (सुंदरलाल बहुगुणा) व खेजड़ी वृक्ष रक्षा (अमृता देवी बिश्नोई) प्रमुख हैं।"
    ],
  },
  // ── CLASS 10 HISTORY ──
  c10_his_1: {
    subtopics: ["French Revolution & Idea of Nation", "Napoleonic Code & Congress of Vienna (1815)", "Age of Revolutions (1830–1848) & Romanticism", "Unification of Germany & Italy"],
    hindiSubtopics: ["फ्रांसीसी क्रांति एवं राष्ट्र का विचार", "नेपोलियन संहिता व वियना सम्मेलन (1815)", "क्रांतियों का युग (1830–1848) व रूमानीवाद", "जर्मनी एवं इटली का एकीकरण"],
    notes: [
      "1789 French Revolution gave ideas of La Patrie & Le Citoyen. Napoleonic Civil Code (1804) abolished feudal privileges & established equality before law.",
      "1815 Treaty of Vienna (Duke Metternich) restored conservative monarchies. Giuseppe Mazzini founded Young Italy & Young Europe.",
      "Greek War of Independence ended with Treaty of Constantinople (1832). Zollverein (1834) was a German customs union.",
      "German unification led by Otto von Bismarck ('Blood & Iron', 1871 Kaiser William I). Italian unification led by Cavour, Garibaldi & Victor Emmanuel II (1861)."
    ],
    hindiNotes: [
      "1789 की फ्रांसीसी क्रांति ने राष्ट्रवाद की नींव रखी। नेपोलियन संहिता (1804) ने जन्म आधारित विशेषाधिकार समाप्त कर समान कानून लागू किया।",
      "1815 की वियना कांग्रेस की मेजबानी ऑस्ट्रिया के चांसलर मेटरनिख ने की। मेजिनी ने यंग इटली व यंग यूरोप की स्थापना की।",
      "कॉन्स्टेंटिनोपल की संधि (1832) से यूनान स्वतंत्र राष्ट्र बना। जलवेराइन (1834) जर्मनी का एक शुल्क संघ था।",
      "जर्मनी का एकीकरण (1871) बिस्मार्क की 'रक्त और लौह' नीति से तथा इटली का एकीकरण (1861) कावूर, गैरीबाल्डी व मेजिनी के प्रयासों से हुआ।"
    ],
  },
  c10_his_2: {
    subtopics: ["First World War, Khilafat & Rowlatt Satyagraha", "Champaran, Kheda & Non-Cooperation Movement (1920–22)", "Salt March & Civil Disobedience Movement (1930)", "Quit India Movement & Cultural Sense of Collective Belonging"],
    hindiSubtopics: ["प्रथम विश्व युद्ध, खिलाफत व रौलेट सत्याग्रह", "चंपारण, खेड़ा व असहयोग आंदोलन (1920–22)", "नमक सत्याग्रह व सविनय अवज्ञा आंदोलन (1930)", "भारत छोड़ो आंदोलन व सामूहिक अपनेपन का भाव"],
    notes: [
      "Gandhi returned Jan 1915; led Champaran (1917 Indigo), Kheda (1917), Ahmedabad (1918). Rowlatt Act (1919) & Jallianwala Bagh massacre (13 April 1919).",
      "Non-Cooperation started Jan 1921 (Nagpur Session 1920); withdrawn Feb 1922 after Chauri Chaura. Swaraj Party formed 1923 (C.R. Das, Motilal Nehru).",
      "Lahore Congress (Dec 1929, Nehru) declared Purna Swaraj (26 Jan 1930). Dandi Salt March (12 Mar – 6 Apr 1930, 78 volunteers, 240 miles); Gandhi-Irwin Pact 1931; Poona Pact 1932.",
      "Bankim Chandra Chattopadhyay wrote Vande Mataram (Anandamath); Abanindranath Tagore painted Bharat Mata."
    ],
    hindiNotes: [
      "गांधीजी 1915 में भारत लौटे; चंपारण सत्याग्रह (1917, नील किसान), खेड़ा (1917), अहमदाबाद मिल (1918)। रौलेट एक्ट (1919) व जलियाँवाला बाग हत्याकांड (13 अप्रैल 1919)।",
      "असहयोग आंदोलन (1920–22) चौरी-चौरा कांड के बाद वापस लिया गया। सी.आर. दास व मोतीलाल नेहरू ने 1923 में स्वराज पार्टी बनाई।",
      "लाहौर अधिवेशन (1929) में पूर्ण स्वराज की माँग। दांडी यात्रा (12 मार्च–6 अप्रैल 1930) से सविनय अवज्ञा शुरू। गांधी-इर्विन समझौता (1931) व पूना पैक्ट (1932)।",
      "बंकिमचंद्र चटर्जी ने वंदे मातरम् व अवनींद्रनाथ टैगोर ने भारत माता का प्रसिद्ध चित्र बनाया।"
    ],
  },
  c10_his_3: {
    subtopics: ["Silk Routes, Food Travels & Conquest", "19th Century Global Economy & Indentured Labour", "Inter-War Economy & The Great Depression (1929)", "Bretton Woods Institutions & Post-War World"],
    hindiSubtopics: ["रेशम मार्ग (Silk Route) व खाद्य प्रसार", "19वीं सदी की अर्थव्यवस्था व गिरमिटिया मजदूर", "महामंदी (1929) एवं अंतर-युद्ध अर्थव्यवस्था", "ब्रेटन वुड्स संस्थान (IMF/विश्व बैंक) व वैश्वीकरण"],
    notes: [
      "Silk Routes linked Asia, Europe & North Africa before 15th century. Potatoes, maize & chillies came from Americas.",
      "Rinderpest (cattle plague, 1890s) devastated African livelihoods. Indian indentured labourers (Girmitya) migrated from UP & Bihar to Caribbean, Fiji & Mauritius.",
      "The Great Depression (1929) crashed agricultural prices (Indian wheat prices fell 50%, yet British kept taxes unchanged).",
      "Bretton Woods Conference (1944, USA) set up IMF & World Bank ('Bretton Woods Twins'); G-77 demanded New International Economic Order (NIEO)."
    ],
    hindiNotes: [
      "रेशम मार्ग (Silk Route) एशिया को यूरोप व उत्तरी अफ्रीका से जोड़ता था। आलू, मक्का व टमाटर अमेरिका से शेष विश्व में आए।",
      "रिंडरपेस्ट (मवेशी प्लेग, 1890 के दशक) ने अफ्रीका की आजीविका तबाह की। बिहार-यूपी से गिरमिटिया (अनुबंधित) मजदूर फिजी, मॉरीशस व कैरेबियन गए।",
      "1929 की विश्व आर्थिक महामंदी से कृषि उत्पादों की कीमतें 50% तक गिरीं।",
      "1944 के ब्रेटन वुड्स सम्मेलन से IMF और विश्व बैंक (जुड़वाँ संतानें) की स्थापना हुई।"
    ],
  },
  c10_his_4: {
    subtopics: ["Proto-Industrialisation & Early Factories", "Spinning Jenny & Steam Engine", "Hand Labour vs Machine Age in India", "Manchester Goods, Swadeshi & Ads"],
    hindiSubtopics: ["आदि-औद्योगीकरण एवं प्रारंभिक कारखाने", "स्पिनिंग जेनी एवं भाप का इंजन", "भारत में हाथ का श्रम व बुनकर संकट", "मैनचेस्टर कपड़ा, स्वदेशी व विज्ञापन"],
    notes: [
      "Proto-industrialisation produced goods in countryside before factories. James Hargreaves invented Spinning Jenny (1764); James Watt improved Steam Engine.",
      "East India Company appointed Gomasthas to supervise weavers & eliminate local brokers.",
      "First cotton mill in Bombay (1854, Cowasjee Nanabhoy); first jute mill in Bengal (1855, Rishra); Jamsetji Tata founded TISCO (1907, Jamshedpur).",
      "Indian textile mills expanded during WWI; 'Made in Manchester' labels & images of Indian gods/goddesses boosted sales."
    ],
    hindiNotes: [
      "कारखानों से पहले के उत्पादन को आदि-औद्योगीकरण कहा गया। जेम्स हरग्रीव्स ने स्पिनिंग जेनी (1764) व जेम्स वाट ने भाप इंजन का सुधार किया।",
      "ईस्ट इंडिया कंपनी ने भारतीय बुनकरों पर निगरानी हेतु 'गुमाश्ता' नियुक्त किए।",
      "भारत में पहली सूती मिल बंबई (1854) व पहली जूट मिल रिशरा, बंगाल (1855) में लगी। 1907 में जमशेदजी टाटा ने TISCO स्थापित की।",
      "प्रथम विश्व युद्ध के दौरान भारतीय कारखानों का उत्पादन तेजी से बढ़ा।"
    ],
  },
  c10_his_5: {
    subtopics: ["Early Print in China & Japan (Woodblock)", "Gutenberg Printing Press & Protestant Reformation", "Print Enters India & Vernacular Press", "Women, Reformers & Print Culture"],
    hindiSubtopics: ["चीन-जापान में प्रारंभिक मुद्रण (वुडब्लॉक)", "गुटेनबर्ग प्रिंटिंग प्रेस एवं धर्मसुधार", "भारत में मुद्रण का आगमन व वर्नाक्यूलर प्रेस", "महिलाएँ, समाज सुधार व मुद्रण संस्कृति"],
    notes: [
      "Hand-printing started in China (AD 594); oldest Japanese Buddhist book Diamond Sutra (AD 868). Marco Polo brought woodblock print to Italy (1295).",
      "Johann Gutenberg invented movable-type printing press (1448, Germany; first book Bible). Martin Luther's 95 Theses sparked Protestant Reformation.",
      "Portuguese brought first press to Goa (mid-16th century); James Augustus Hickey started Bengal Gazette (1780). Vernacular Press Act (1878, Lord Lytton) censored Indian papers.",
      "Raja Rammohan Roy published Sambad Kaumudi; Rashsundari Debi wrote Amar Jiban (1876); Jyotiba Phule wrote Gulamgiri (1871)."
    ],
    hindiNotes: [
      "मुद्रण की शुरुआत चीन (594 ई.) में हुई; जापान की सबसे पुरानी छपी पुस्तक 'डायमंड सूत्र' (868 ई.) है। मार्को पोलो वुडब्लॉक तकनीक इटली लाया।",
      "जोहान गुटेनबर्ग (जर्मनी) ने आधुनिक प्रिंटिंग प्रेस का आविष्कार किया व पहली पुस्तक बाइबिल छापी। मार्टिन लूथर की 95 स्थापनाओं से धर्मसुधार आंदोलन हुआ।",
      "भारत में पहला प्रिंटिंग प्रेस पुर्तगालियों द्वारा गोवा में आया। जेम्स ऑगस्टस हिक्की ने 'बंगाल गजट' (1780) निकाला। 1878 में वर्नाक्यूलर प्रेस एक्ट लागू हुआ।",
      "राजा राममोहन राय ने 'संवाद कौमुदी', ज्योतिबा फुले ने 'गुलामगिरी' (1871) व राससुंदरी देवी ने 'आमार जीबन' (1876) लिखी।"
    ],
  },
  // ── CLASS 10 GEOGRAPHY ──
  c10_geo_1: {
    subtopics: ["Classification of Resources & Sustainable Development", "Rio Summit 1992 & Agenda 21", "Land Use Pattern & Degradation", "Soil Types of India (Alluvial, Black, Red, Laterite)"],
    hindiSubtopics: ["संसाधनों का वर्गीकरण एवं सतत पोषणीय विकास", "रियो सम्मेलन (1992) व एजेंडा 21", "भू-उपयोग प्रारूप व भूमि निम्नीकरण", "भारत की मृदा के प्रकार (जलोढ़, काली, लाल, लैटेराइट)"],
    notes: [
      "Resources can be biotic/abiotic, renewable/non-renewable. Sustainable development meets present needs without harming future generations.",
      "First Earth Summit (Rio de Janeiro, 1992) adopted Agenda 21. Resource planning in India matches inventory, structure & national goals.",
      "Net Sown Area is high in Punjab/Haryana (~80%), low in Arunachal/Mizoram. Overgrazing causes degradation in Gujarat/Rajasthan; over-irrigation in Punjab/Haryana.",
      "Alluvial soil (Khadar new, Bangar old) covers Indo-Gangetic plains; Black (Regur) cotton soil holds moisture; Laterite forms by intense leaching (tea/coffee/cashew)."
    ],
    hindiNotes: [
      "संसाधन जैव-अजैव व नवीकरणीय-अनवीकरणीय होते हैं। सतत पोषणीय विकास पर्यावरण को क्षति पहुँचाए बिना विकास करना है।",
      "प्रथम पृथ्वी सम्मेलन 1992 में रियो डि जेनेरियो (ब्राजील) में हुआ जहाँ 'एजेंडा 21' स्वीकृत हुआ।",
      "पंजाब-हरियाणा में अधिक सिंचाई से लवणीयता व गुजरात-राजस्थान में अतिचारण से भूमि निम्नीकरण होता है।",
      "जलोढ़ मिट्टी (खादर नई व बांगर पुरानी) सर्वाधिक उपजाऊ है; काली (रेगुर) मिट्टी कपास हेतु श्रेष्ठ; लैटेराइट मिट्टी में काजू व चाय उगती है।"
    ],
  },
  c10_geo_2: {
    subtopics: ["Biodiversity, IUCN Species & Conservation", "Project Tiger, National Parks & Community Forests", "Water Scarcity & Multi-Purpose River Projects", "Rainwater Harvesting (Rooftop, Khadins, Tankas)"],
    hindiSubtopics: ["जैव विविधता, IUCN श्रेणियाँ व संरक्षण", "प्रोजेक्ट टाइगर, राष्ट्रीय उद्यान व सामुदायिक वन", "जल दुर्लभता व बहुउद्देशीय नदी परियोजनाएँ", "वर्षा जल संग्रहण (टांका, खादीन, बांस ड्रिप)"],
    notes: [
      "Indian Wildlife Protection Act (1972); Project Tiger launched 1973 (Corbett, Sundarbans, Sariska, Bandhavgarh, Manas). Reserved & Protected forests make >75% of forest cover.",
      "Sacred groves (Devrai), Chipko & Beej Bachao Andolan highlight community conservation. Joint Forest Management (JFM) started 1988 in Odisha.",
      "Bhakra Nangal (Sutlej), Hirakud (Mahanadi), Sardar Sarovar (Narmada), Tehri (Bhagirathi) are major multi-purpose dams.",
      "Rajasthan uses Tankas & Khadins; Himalayas use Guls/Kuls; Meghalaya uses Bamboo Drip Irrigation; Tamil Nadu made rooftop rainwater harvesting compulsory."
    ],
    hindiNotes: [
      "भारतीय वन्यजीव सुरक्षा अधिनियम 1972 में बना; प्रोजेक्ट टाइगर 1973 में शुरू हुआ। संयुक्त वन प्रबंधन (JFM) की शुरुआत 1988 में ओडिशा से हुई।",
      "आरक्षित व रक्षित वन स्थायी वन क्षेत्र के अंतर्गत आते हैं; पवित्र उपवन व चिपको आंदोलन सामुदायिक संरक्षण के उदाहरण हैं।",
      "प्रमुख बहुउद्देशीय परियोजनाएँ: भाखड़ा नांगल (सतलुज), हीराकुंड (महानदी — सबसे लंबा), सरदार सरोवर (नर्मदा), टिहरी (भागीरथी)।",
      "राजस्थान में टांका-खादीन, हिमाचल में कुल/गुल, मेघालय में बांस ड्रिप सिंचाई व तमिलनाडु में छत वर्षा जल संग्रहण अनिवार्य है।"
    ],
  },
  c10_geo_3: {
    subtopics: ["Types of Farming (Primitive, Intensive, Commercial)", "Cropping Seasons (Kharif, Rabi, Zaid)", "Major Food & Cash Crops (Rice, Wheat, Cotton, Tea)", "Technological Reforms & Bhoodan Movement"],
    hindiSubtopics: ["कृषि के प्रकार (झूम, गहन व वाणिज्यिक)", "शस्य ऋतुएँ (खरीफ, रबी व जायद)", "प्रमुख फसलें (चावल, गेहूँ, कपास, चाय, कॉफी)", "संस्थागत सुधार व भूदान आंदोलन"],
    notes: [
      "Primitive subsistence (Jhumming in NE India, Milpa in Mexico); Commercial farming uses HYV seeds & fertilisers; Plantation (Tea, Coffee, Banana).",
      "Rabi (Oct–Apr): Wheat, Barley, Mustard, Gram; Kharif (Jun–Oct): Paddy/Rice, Maize, Jowar, Cotton, Jute; Zaid (Mar–Jun): Watermelon, Cucumber.",
      "India ranks 2nd in Rice & Sugarcane. Golden fibre = Jute (WB, Bihar); Arabica Coffee grown in Nilgiris (Karnataka); Rubber in Kerala.",
      "Green Revolution & White Revolution boosted farm output; Vinoba Bhave launched Bhoodan-Gramdan ('Bloodless Revolution')."
    ],
    hindiNotes: [
      "कर्तन-दहन कृषि को पूर्वोत्तर भारत में 'झूम' कहते हैं। रोपण कृषि में चाय, कॉफी, रबड़ व केला आते हैं।",
      "रबी फसल (अक्टूबर–अप्रैल): गेहूँ, जौ, चना, सरसों। खरीफ (जून–अक्टूबर): धान, मक्का, कपास, जूट। जायद (गर्मी): तरबूज, खीरा।",
      "जूट (पटसन) को 'सुनहरा रेशा' कहते हैं। कपास हेतु काली मिट्टी, चाय हेतु ढलान व रबड़ हेतु केरल प्रसिद्ध है।",
      "हरित क्रांति (अनाज), श्वेत क्रांति (दूध) व आचार्य विनोबा भावे का 'भूदान-ग्रामदान आंदोलन' (रक्तहीन क्रांति) प्रमुख सुधार हैं।"
    ],
  },
  c10_geo_4: {
    subtopics: ["Mode of Occurrence of Minerals", "Ferrous & Non-Ferrous Minerals (Iron, Manganese, Copper, Bauxite)", "Coal, Petroleum & Natural Gas Reserves", "Non-Conventional Energy (Nuclear, Solar, Wind, Tidal)"],
    hindiSubtopics: ["खनिजों की उपलब्धता के रूप", "लौह व अलौह खनिज (लोहा, मैंगनीज, ताँबा, बॉक्साइट)", "परंपरागत ऊर्जा (कोयला, पेट्रोलियम, प्राकृतिक गैस)", "गैर-परंपरागत ऊर्जा (सौर, पवन, भूतापीय, परमाणु)"],
    notes: [
      "Minerals occur in igneous/metamorphic veins & lodes, sedimentary beds, alluvial placer deposits (Gold/Tin), and weathered residue (Bauxite).",
      "Magnetite (70% iron) is finest iron ore; Kudremukh, Bailadila, Mayurbhanj are iron belts. Odisha leads Bauxite (Al ore). Balaghat & Khetri produce Copper; Koderma (Jharkhand) leads Mica.",
      "Coal stages: Peat < Lignite (Neyveli) < Bituminous < Anthracite (best). Major petroleum: Mumbai High, Digboi (oldest), Ankleshwar.",
      "Nuclear power plants: Tarapur (MH), Kalpakkam (TN), Kakrapar (GJ), Narora (UP), Kaiga (KA). Monazite sand of Kerala holds Thorium."
    ],
    hindiNotes: [
      "खनिज आग्नेय/कायांतरित शिराओं, अवसादी परतों व जलोढ़ निक्षेपों में मिलते हैं। बॉक्साइट एल्युमिनियम का मुख्य अयस्क है।",
      "मैग्नेटाइट (70% लोहा) सर्वोत्तम लौह अयस्क है; कुद्रेमुख व बैलाडिला प्रमुख खदानें हैं। खेतड़ी ताँबा व कोडरमा अभ्रक (Mica) हेतु प्रसिद्ध हैं।",
      "कोयले की सर्वोत्तम किस्म ऐंथ्रासाइट है; भारत में सर्वाधिक बिटुमिनस कोयला मिलता है। डिगबोई (असम) सबसे पुराना तेल क्षेत्र व मुंबई हाई सबसे बड़ा है।",
      "परमाणु केंद्र: तारापुर, कलपक्कम, काकरापारा, नरौरा व कैगा। केरल की मोनाजाइट रेत में थोरियम प्रचुर मात्रा में मिलता है।"
    ],
  },
  c10_geo_5: {
    subtopics: ["Importance & Classification of Industries", "Agro-Based Industries (Cotton, Jute, Sugar)", "Mineral-Based Industries (Iron & Steel, Aluminium, IT)", "Industrial Pollution & NTPC Environmental Measures"],
    hindiSubtopics: ["उद्योगों का महत्व एवं वर्गीकरण", "कृषि आधारित उद्योग (सूती वस्त्र, जूट, चीनी)", "खनिज आधारित उद्योग (लोहा-इस्पात, एल्युमिनियम, IT)", "औद्योगिक प्रदूषण एवं नियंत्रण"],
    notes: [
      "Manufacturing adds value & drives GDP. Industries classified by raw material (agro/mineral), ownership (public/private/joint/coop), and capital.",
      "Cotton mills concentrated in Maharashtra/Gujarat; Jute along Hugli river (WB); Sugar mills shifting south/west (higher sucrose content & longer crushing).",
      "Iron & Steel is basic/heavy industry (Chotanagpur plateau leads: Jamshedpur, Bhilai, Bokaro, Rourkela, Durgapur). Bengaluru is 'Electronic Capital of India'.",
      "Industrial water, air, thermal & noise pollution mitigated via Effluent Treatment Plants (ETP), electrostatic precipitators & NTPC ash utilisation."
    ],
    hindiNotes: [
      "विनिर्माण उद्योग देश के आर्थिक विकास की रीढ़ है। कच्चे माल, स्वामित्व व आकार के आधार पर उद्योगों का वर्गीकरण होता है।",
      "सूती वस्त्र उद्योग महाराष्ट्र-गुजरात में, जूट उद्योग हुगली नदी किनारे (प. बंगाल) तथा चीनी मिलें अब दक्षिण-पश्चिम भारत में बढ़ रही हैं।",
      "लोहा-इस्पात आधारभूत उद्योग है (छोटानागपुर पठार में केंद्रित)। बेंगलुरु को 'भारत की इलेक्ट्रॉनिक राजधानी' कहते हैं।",
      "औद्योगिक प्रदूषण रोकने हेतु जल पुनर्चक्रण, चिमनियों में फिल्टर तथा ध्वनि अवशोषक उपकरण लगाए जाते हैं।"
    ],
  },
  c10_geo_6: {
    subtopics: ["Roadways & Golden Quadrilateral", "Indian Railways & Pipelines", "Waterways (National Waterways) & Major Seaports", "Airways, Communication & International Trade"],
    hindiSubtopics: ["सड़क परिवहन एवं स्वर्णिम चतुर्भुज", "भारतीय रेल एवं पाइपलाइन परिवहन", "जलमार्ग (राष्ट्रीय जलमार्ग) व प्रमुख बंदरगाह", "वायु परिवहन, संचार एवं अंतर्राष्ट्रीय व्यापार"],
    notes: [
      "Golden Quadrilateral (NHAI) links Delhi-Kolkata-Chennai-Mumbai (6-lane). Border Roads Organisation (BRO, 1960) builds high-altitude roads.",
      "First train ran 1853 Mumbai–Thane (34 km). Pipelines (HVJ Gas pipeline) carry crude, gas & slurry.",
      "NW-1: Ganga (Prayagraj–Haldia); NW-2: Brahmaputra (Sadiya–Dhubri); NW-3: Kerala West Coast Canal. Major ports: Kandla (tidal), Mumbai (largest), Vishakhapatnam (deepest landlocked), Chennai.",
      "Balance of trade = Exports − Imports. Tourism contributes foreign exchange & heritage preservation."
    ],
    hindiNotes: [
      "स्वर्णिम चतुर्भुज महामार्ग दिल्ली-कोलकाता-चेन्नई-मुंबई को जोड़ता है। सीमा सड़क संगठन (BRO, 1960) सीमावर्ती सड़कें बनाता है।",
      "भारत में पहली रेल 1853 में मुंबई से ठाणे (34 km) चली। HVJ (हजीरा-विजयपुर-जगदीशपुर) प्रमुख गैस पाइपलाइन है।",
      "राष्ट्रीय जलमार्ग-1 गंगा नदी (प्रयागराज से हल्दिया) तथा NW-2 ब्रह्मपुत्र नदी पर है। कांडला ज्वारीय बंदरगाह व मुंबई सबसे बड़ा प्राकृतिक पत्तन है।",
      "निर्यात व आयात के अंतर को व्यापार संतुलन कहते हैं; पर्यटन भी विदेशी मुद्रा का बड़ा स्रोत है।"
    ],
  },
  // ── CLASS 10 POLITY ──
  c10_pol_1: {
    subtopics: ["Belgium vs Sri Lanka Case Studies", "Why Power Sharing Is Desirable (Prudential & Moral)", "Forms of Power Sharing (Horizontal & Vertical)", "Coalition & Pressure Group Sharing"],
    hindiSubtopics: ["बेल्जियम व श्रीलंका का तुलनात्मक अध्ययन", "सत्ता की साझेदारी क्यों आवश्यक है", "सत्ता की साझेदारी के रूप (क्षैतिज व ऊर्ध्वाधर)", "गठबंधन सरकार एवं दबाव समूह"],
    notes: [
      "Belgium accommodated Dutch (59%) & French (40%) via equal ministers & Brussels separate government + Community Government. Sri Lanka's 1956 Majoritarianism (Sinhala only) triggered civil war.",
      "Prudential reason: reduces conflict & ensures political stability. Moral reason: power sharing is the very spirit of democracy.",
      "Horizontal division: Legislature, Executive & Judiciary (checks and balances). Vertical division: Union → State → Local Governments (Federalism).",
      "Social groups (reservation/community govt) & coalition governments / interest groups also share political power."
    ],
    hindiNotes: [
      "बेल्जियम ने डच व फ्रेंच भाषी समुदायों के बीच सत्ता का समझौता (सामुदायिक सरकार सहित) किया, जबकि श्रीलंका में बहुसंख्यकवाद (1956 सिंहली कानून) से गृहयुद्ध हुआ।",
      "युक्तिपरक तर्क: सामाजिक टकराव कम होता है। नैतिक तर्क: सत्ता की साझेदारी ही लोकतंत्र की आत्मा है।",
      "क्षैतिज वितरण: विधायिका, कार्यपालिका और न्यायपालिका (नियंत्रण एवं संतुलन)। ऊर्ध्वाधर वितरण: केंद्र → राज्य → स्थानीय सरकार।",
      "विभिन्न सामाजिक वर्गों (आरक्षण) व गठबंधन सरकारों/दबाव समूहों के बीच भी सत्ता की साझेदारी होती है।"
    ],
  },
  c10_pol_2: {
    subtopics: ["Key Features of Federalism (Coming vs Holding Together)", "Three Legislative Lists (Union, State, Concurrent)", "Linguistic States & Language Policy", "Decentralisation & 73rd/74th Amendments (1992)"],
    hindiSubtopics: ["संघवाद की प्रमुख विशेषताएँ", "तीन सूचियाँ (संघ, राज्य एवं समवर्ती सूची)", "भाषाई राज्य एवं भाषा नीति", "विकेंद्रीकरण एवं 73वाँ/74वाँ संविधान संशोधन (1992)"],
    notes: [
      "Coming Together (USA, Switzerland, Australia); Holding Together (India, Spain, Belgium — Centre stronger).",
      "Union List (Defence, Banking, Foreign Affairs, Railways), State List (Police, Agriculture, Trade), Concurrent List (Education, Forests, Marriage); Residuary subjects go to Centre.",
      "India has no national language; Hindi & English are official languages alongside 22 Scheduled Languages (8th Schedule).",
      "1992 Constitutional Amendments strengthened Panchayati Raj & Municipalities: regular elections, State Election Commission, 1/3rd seats reserved for women."
    ],
    hindiNotes: [
      "संघीय व्यवस्था के दो रूप: 'साथ आकर संघ बनाना' (USA) तथा 'साथ लेकर संघ बनाना' (भारत)।",
      "संघ सूची (रक्षा, बैंकिंग, रेल — केंद्र), राज्य सूची (पुलिस, कृषि — राज्य), समवर्ती सूची (शिक्षा, वन — दोनों; विवाद में केंद्र मान्य); अवशिष्ट विषय केंद्र के पास।",
      "भारत की कोई राष्ट्रभाषा नहीं है; संविधान की 8वीं अनुसूची में 22 भाषाओं को मान्यता है।",
      "1992 के 73वें व 74वें संशोधन से पंचायती राज व नगर निकायों को संवैधानिक दर्जा व महिलाओं को कम से कम एक-तिहाई (1/3) आरक्षण मिला।"
    ],
  },
  c10_pol_3: {
    subtopics: ["Gender Division & Women's Political Representation", "Religion, Communalism & Secular State", "Caste Inequalities & Caste in Politics", "Constitutional Safeguards against Discrimination"],
    hindiSubtopics: ["लैंगिक विभाजन एवं महिला प्रतिनिधित्व", "धर्म, सांप्रदायिकता एवं धर्मनिरपेक्ष राज्य", "जातिगत असमानता एवं राजनीति में जाति", "भेदभाव के विरुद्ध संवैधानिक प्रावधान"],
    notes: [
      "Sexual division of labour undervalues unpaid housework; Equal Remuneration Act (1976) mandates equal wages; Nari Shakti Vandan Adhiniyam guarantees 33% reservation.",
      "India is a secular state: no official religion, freedom to profess/practice/propagate any religion (Articles 25–28).",
      "Caste hierarchy weakens through urbanisation, education & constitutional ban on untouchability (Article 17).",
      "Politics also influences castes via coalition-building, caste associations & representation."
    ],
    hindiNotes: [
      "श्रम के लैंगिक विभाजन में महिलाओं के घरेलू कार्य को महत्व नहीं मिलता। समान पारिश्रमिक अधिनियम (1976) समान वेतन का प्रावधान करता है।",
      "भारत एक धर्मनिरपेक्ष राज्य है — देश का कोई राजकीय धर्म नहीं है व सभी नागरिकों को धार्मिक स्वतंत्रता (अनुच्छेद 25–28) प्राप्त है।",
      "शहरीकरण, शिक्षा व अनुच्छेद 17 (अस्पृश्यता निषेध) से जातिगत भेदभाव कम हुआ है।",
      "राजनीति में जाति के साथ-साथ जाति का भी राजनीतिकरण (गठबंधन व भागीदारी) होता है।"
    ],
  },
  c10_pol_4: {
    subtopics: ["Functions & Necessity of Political Parties", "Party Systems (One-Party, Two-Party, Multi-Party)", "National vs State Parties (ECI Criteria)", "Challenges to Parties & Electoral Reforms"],
    hindiSubtopics: ["राजनीतिक दलों के कार्य एवं आवश्यकता", "दलीय प्रणालियाँ (एकदलीय, द्विदलीय, बहुदलीय)", "राष्ट्रीय व क्षेत्रीय दल (चुनाव आयोग मानदंड)", "राजनीतिक दलों की चुनौतियाँ व सुधार"],
    notes: [
      "3 components: Leaders, Active members, Followers. Parties contest elections, frame policies/laws, form government or act as opposition.",
      "India uses a Multi-Party System matching its vast social diversity (often forming NDA / INDIA style alliances).",
      "National Party criteria (ECI): ≥6% votes in 4+ states in Lok Sabha/Assembly polls AND ≥4 LS seats (or 2% LS seats across 3+ states).",
      "Challenges: Lack of internal democracy, dynastic succession, money-muscle power, lack of meaningful choice. Reforms: Anti-Defection Law, Mandatory Affidavit, IT returns."
    ],
    hindiNotes: [
      "राजनीतिक दल के 3 हिस्से: नेता, सक्रिय सदस्य व समर्थक। दल चुनाव लड़ते हैं, नीतियाँ बनाते हैं, सरकार या विपक्ष की भूमिका निभाते हैं।",
      "भारत में बहुदलीय प्रणाली एवं गठबंधन राजनीति (NDA / गठबंधन) अपनाई गई है।",
      "राष्ट्रीय दल मान्यता (ECI): लोकसभा/विधानसभा में 4 राज्यों में ≥6% मत व लोकसभा की कम से कम 4 सीटें जीतना।",
      "चुनौतियाँ: आंतरिक लोकतंत्र की कमी, वंशवाद, धन-बल। सुधार: दल-बदल विरोधी कानून (10वीं अनुसूची) व उम्मीदवारों का अनिवार्य शपथ-पत्र।"
    ],
  },
  c10_pol_5: {
    subtopics: ["Accountable, Responsive & Legitimate Government", "Economic Growth, Inequality & Poverty", "Accommodation of Social Diversity", "Dignity & Freedom of Citizens"],
    hindiSubtopics: ["उत्तरदायी, जिम्मेदार एवं वैध शासन", "आर्थिक संवृद्धि, असमानता एवं गरीबी", "सामाजिक विविधता में सामंजस्य", "नागरिकों की गरिमा एवं स्वतंत्रता"],
    notes: [
      "Democracy ensures transparency (Right to Information / RTI 2005), regular free elections & rule of law—making it legitimate 'people's own government'.",
      "While dictatorships sometimes show slightly higher short-term growth, democracies avoid extreme famines & deliver steady stability.",
      "Majority rule in democracy must never mean majority-community rule; minority voices must be respected.",
      "Democracy excels at enhancing individual dignity (women & disadvantaged castes fighting legally for equality)."
    ],
    hindiNotes: [
      "लोकतंत्र में पारदर्शिता (सूचना का अधिकार / RTI 2005), निष्पक्ष चुनाव व कानून का शासन होता है, जिससे यह एक वैध शासन बनता है।",
      "तानाशाही की तुलना में लोकतंत्र आर्थिक असमानता कम करने व अकाल जैसी स्थितियों से बचाने में बेहतर है।",
      "लोकतंत्र में बहुमत के शासन का अर्थ बहुसंख्यक समुदाय का शासन नहीं, बल्कि सभी वर्गों का प्रतिनिधित्व है।",
      "नागरिकों की गरिमा और समान अधिकार (महिला व वंचित वर्ग) सुरक्षित रखने में लोकतंत्र सर्वश्रेष्ठ है।"
    ],
  },
  // ── CLASS 10 ECONOMICS ──
  c10_eco_1: {
    subtopics: ["Different People, Different Goals & Income", "Comparing Countries (Per Capita Income, World Bank)", "HDI Indicators (IMR, Literacy, Net Attendance, BMI)", "Sustainability of Development"],
    hindiSubtopics: ["विभिन्न लोगों के विभिन्न लक्ष्य व आय", "देशों की तुलना (प्रति व्यक्ति आय, विश्व बैंक)", "मानव विकास सूचकांक (साक्षरता, शिशु मृत्यु दर, BMI)", "विकास की धारणीयता (सतत विकास)"],
    notes: [
      "Development includes income plus non-material goals (equality, freedom, security, clean air). World Bank classifies countries using Per Capita Income = National Income / Total Population.",
      "UNDP Human Development Report compares Health (Life Expectancy), Education (Literacy/Mean Years), and Per Capita Income (HDI).",
      "Public facilities (schools, PDS ration, hospitals) matter more than individual money for collective well-being (e.g., Kerala has low IMR due to strong health/education).",
      "Sustainability warns against exhausting groundwater & crude oil; 'We have not inherited the world from our forefathers—we borrowed it from our children.'"
    ],
    hindiNotes: [
      "विकास केवल आय तक सीमित नहीं, बल्कि समानता, स्वतंत्रता व सुरक्षा भी आवश्यक है। विश्व बैंक 'प्रति व्यक्ति आय' (कुल आय / कुल जनसंख्या) से तुलना करता है।",
      "UNDP की मानव विकास रिपोर्ट (HDI) स्वास्थ्य (जीवन प्रत्याशा), शिक्षा (साक्षरता) व प्रति व्यक्ति आय देखती है।",
      "सार्वजनिक सुविधाएँ (अस्पताल, स्कूल, PDS) जीवन स्तर सुधारती हैं; केरल में इन्हीं के कारण शिशु मृत्यु दर सबसे कम है।",
      "भूजल व जीवाश्म ईंधन का अंधाधुंध दोहन रोकना 'विकास की धारणीयता' कहलाता है।"
    ],
  },
  c10_eco_2: {
    subtopics: ["Primary, Secondary & Tertiary Sectors", "GDP Calculation & Intermediate vs Final Goods", "Historical Shift & Rising Tertiary Sector", "Organised vs Unorganised Sector & MGNREGA (2005)"],
    hindiSubtopics: ["प्राथमिक, द्वितीयक एवं तृतीयक क्षेत्रक", "GDP गणना व अंतिम बनाम मध्यवर्ती वस्तुएँ", "सेवा क्षेत्रक का बढ़ता महत्व व प्रच्छन्न बेरोजगारी", "संगठित-असंगठित क्षेत्रक एवं मनरेगा (2005)"],
    notes: [
      "Primary (Agriculture, Mining, Fishing), Secondary (Manufacturing, Construction), Tertiary/Service (Banking, Transport, IT, Teaching).",
      "GDP = Sum of value of all FINAL goods & services produced within a country in a year (excludes intermediate goods to avoid double counting).",
      "Agriculture still employs largest workforce with disguised unemployment (underemployment), while Tertiary Sector produces largest share of GDP.",
      "Organised sector offers job security & PF; Unorganised lacks benefits. MGNREGA (2005) guarantees 100 days of rural wage employment."
    ],
    hindiNotes: [
      "प्राथमिक (कृषि, मत्स्य, खनन), द्वितीयक (विनिर्माण/उद्योग), तृतीयक (सेवा — बैंकिंग, परिवहन, शिक्षा, IT)।",
      "GDP: एक वर्ष में देश के भीतर उत्पादित सभी 'अंतिम' वस्तुओं व सेवाओं का कुल मौद्रिक मूल्य (दोहरी गणना से बचने हेतु मध्यवर्ती वस्तुएँ नहीं जोड़ते)।",
      "भारत में कृषि में सर्वाधिक रोजगार (प्रच्छन्न बेरोजगारी सहित) है, जबकि GDP में सर्वाधिक योगदान तृतीयक (सेवा) क्षेत्र का है।",
      "मनरेगा (MGNREGA 2005) ग्रामीण परिवारों को वर्ष में 100 दिन के रोजगार की गारंटी देता है।"
    ],
  },
  c10_eco_3: {
    subtopics: ["Barter System, Double Coincidence & Modern Money", "Deposits, Demand Drafts/Cheques & RBI Role", "Formal vs Informal Credit (Terms & Collateral)", "Self-Help Groups (SHGs) & Grameen Bank"],
    hindiSubtopics: ["वस्तु-विनिमय प्रणाली व आधुनिक मुद्रा", "बैंक जमा, चेक एवं भारतीय रिजर्व बैंक (RBI)", "औपचारिक बनाम अनौपचारिक साख व ऋणधार", "स्वयं सहायता समूह (SHG) व ग्रामीण बैंक"],
    notes: [
      "Money eliminates 'double coincidence of wants'. Modern currency (notes/coins) has no intrinsic value but is authorised by Govt/RBI.",
      "RBI issues currency notes (except ₹1 note & coins issued by Finance Ministry), supervises banks, sets CRR (~15% liquid cash) & ensures loans go to farmers/small industries.",
      "Formal credit (Banks, Cooperatives: low interest, RBI regulated) vs Informal (Moneylenders, Landlords: high interest, debt-trap risk). Collateral = asset pledged as security.",
      "SHGs (15–20 women pooling small savings) provide collateral-free loans & empower rural women."
    ],
    hindiNotes: [
      "मुद्रा आवश्यकताओं के दोहरे संयोग की समस्या दूर करती है। ₹1 का नोट व सिक्के भारत सरकार का वित्त मंत्रालय, जबकि अन्य सभी नोट RBI जारी करता है।",
      "बैंक कुल जमा का ~15% नकद रखकर शेष धन ऋण पर देते हैं और ब्याज के अंतर से आय कमाते हैं।",
      "औपचारिक ऋण (बैंक, सहकारी समिति — कम ब्याज व सुरक्षित) बनाम अनौपचारिक ऋण (साहूकार — ऊँचा ब्याज व ऋण-जाल)। ऋणधार (Collateral) जमानत के रूप में रखी संपत्ति है।",
      "स्वयं सहायता समूह (SHG) 15–20 ग्रामीण महिलाओं का समूह है जो बिना ऋणधार के सस्ता ऋण दिलाता है।"
    ],
  },
  c10_eco_4: {
    subtopics: ["MNCs & Interlinking Production Across Countries", "Foreign Trade, Liberalisation (1991) & Trade Barriers", "World Trade Organisation (WTO)", "Impact of Globalisation & SEZs in India"],
    hindiSubtopics: ["बहुराष्ट्रीय कंपनियाँ (MNC) एवं अंतर-संयोजन", "विदेशी व्यापार, उदारीकरण (1991) व व्यापार अवरोधक", "विश्व व्यापार संगठन (WTO)", "वैश्वीकरण का प्रभाव एवं विशेष आर्थिक क्षेत्र (SEZ)"],
    notes: [
      "MNCs spread production where labour/resources are cheap (China manufacturing, India IT & engineering, Mexico/E. Europe markets).",
      "Foreign Trade integrates markets & equalises prices. Liberalisation (1991 New Economic Policy) removed unnecessary import taxes & quotas.",
      "WTO (established 1995, ~164+ members) aims to liberalise international trade rules (often criticised for favouring developed nations).",
      "SEZs offer world-class power/water & 5-year tax holidays to attract FDI. Fair globalisation protects small producers & workers."
    ],
    hindiNotes: [
      "बहुराष्ट्रीय कंपनियाँ (MNC) सस्ते श्रम व संसाधनों के कारण कई देशों में उत्पादन करती हैं (निवेश = विदेशी निवेश)।",
      "आयात कर व्यापार अवरोधक है। 1991 के आर्थिक सुधारों (उदारीकरण) में भारत ने व्यापार अवरोधक हटाए।",
      "विश्व व्यापार संगठन (WTO, 1995) अंतर्राष्ट्रीय व्यापार को उदार बनाने हेतु नियम बनाता है।",
      "विदेशी निवेश आकर्षित करने हेतु विशेष आर्थिक क्षेत्र (SEZ) बनाए गए हैं। न्यायसंगत वैश्वीकरण से छोटे उत्पादकों को भी लाभ मिलता है।"
    ],
  },
  c10_eco_5: {
    subtopics: ["Consumer Exploitation & Consumer Movement", "Consumer Rights (Safety, Informed, Choose, Redressal)", "COPRA 1986 & Consumer Courts (3-Tier)", "Quality Marks (ISI, Agmark, Hallmark)"],
    hindiSubtopics: ["उपभोक्ता शोषण एवं उपभोक्ता आंदोलन", "उपभोक्ता अधिकार (सुरक्षा, सूचना, चयन, निवारण)", "कोपरा (COPRA 1986) एवं त्रि-स्तरीय उपभोक्ता अदालत", "मानक चिह्न (ISI, एगमार्क, हॉलमार्क)"],
    notes: [
      "Exploitation occurs via adulteration, hoarding, under-weighing & misleading ads. National Consumer Day in India = 24 December (COPRA enacted 1986).",
      "6 Rights: Right to Safety, Right to be Informed (MRP, expiry date), Right to Choose, Right to Seek Redressal, Right to Represent, Right to Consumer Education.",
      "3-Tier Quasi-Judicial Courts: District Commission (≤ ₹1 Cr updated / historical ₹20L), State Commission, National Commission (Delhi).",
      "Quality Certifications: ISI (industrial/electrical), Agmark (agricultural food), Hallmark (gold jewellery)."
    ],
    hindiNotes: [
      "मिलावट, कम तौल व भ्रामक विज्ञापन उपभोक्ता शोषण हैं। भारत में 24 दिसंबर को 'राष्ट्रीय उपभोक्ता दिवस' (COPRA 1986 लागू) मनाया जाता है।",
      "प्रमुख अधिकार: सुरक्षा, सूचना (MRP/अंतिम तिथि), चयन, सुनवाई, क्षतिपूर्ति निवारण व उपभोक्ता शिक्षा।",
      "उपभोक्ता विवाद निवारण हेतु त्रि-स्तरीय अदालतें (जिला, राज्य एवं राष्ट्रीय आयोग) कार्य करती हैं।",
      "गुणवत्ता चिह्न: ISI (औद्योगिक व विद्युत वस्तु), एगमार्क (कृषि/खाद्य उत्पाद), हॉलमार्क (सोने के आभूषण)।"
    ],
  },
};

function buildFallbackMeta(
  subjectId: string,
  title: string,
  hindiTitle: string
): LessonSubtopicMeta {
  const cleanTitle = title.replace(/\s*\(BSEB.*?\)/gi, "").trim();
  const cleanHi = hindiTitle.trim();
  const subjMap: Record<string, [string[], string[]]> = {
    physics: [
      [`Core Concepts & Definitions: ${cleanTitle}`, "Laws, Formulas & Units", "Numerical Applications & Daily Life"],
      [`मूल अवधारणाएँ व परिभाषाएँ: ${cleanHi}`, "प्रमुख नियम, सूत्र व मात्रक", "आंकिक प्रश्न एवं दैनिक अनुप्रयोग"],
    ],
    chemistry: [
      [`Fundamentals & Properties: ${cleanTitle}`, "Reactions, Equations & Compounds", "Laboratory & Daily-Life Uses"],
      [`मौलिक सिद्धांत व गुणधर्म: ${cleanHi}`, "रासायनिक अभिक्रियाएँ व समीकरण", "प्रयोगशाला व दैनिक जीवन में उपयोग"],
    ],
    biology: [
      [`Structure & Function: ${cleanTitle}`, "Biological Processes & Classification", "Health, Diagrams & Environment"],
      [`संरचना एवं कार्यप्रणाली: ${cleanHi}`, "जैव प्रक्रियाएँ एवं वर्गीकरण", "स्वास्थ्य, चित्र व पर्यावरण संबंध"],
    ],
    history: [
      [`Background & Key Causes: ${cleanTitle}`, "Major Events, Leaders & Timeline", "Outcomes, Impact & Heritage"],
      [`पृष्ठभूमि एवं प्रमुख कारण: ${cleanHi}`, "प्रमुख घटनाएँ, नायक व कालक्रम", "परिणाम, प्रभाव व ऐतिहासिक विरासत"],
    ],
    geography: [
      [`Distribution & Features: ${cleanTitle}`, "Factors, Climate & Map Work", "Conservation & India/Bihar Context"],
      [`वितरण एवं मुख्य विशेषताएँ: ${cleanHi}`, "प्रभावित करने वाले कारक व मानचित्र", "संरक्षण एवं भारत/बिहार संदर्भ"],
    ],
    polity: [
      [`Constitutional Framework: ${cleanTitle}`, "Rights, Duties & Institutions", "Democratic Practice & Reforms"],
      [`संवैधानिक ढाँचा: ${cleanHi}`, "अधिकार, कर्तव्य एवं संस्थाएँ", "लोकतांत्रिक कार्यप्रणाली व सुधार"],
    ],
    economics: [
      [`Basic Concepts: ${cleanTitle}`, "Policies, Data & Institutions", "Practical Impact on Citizens"],
      [`मूल आर्थिक अवधारणाएँ: ${cleanHi}`, "नीतियाँ, आँकड़े एवं संस्थाएँ", "आम जीवन पर व्यावहारिक प्रभाव"],
    ],
    mathematics: [
      [`Core Rules & Theorems: ${cleanTitle}`, "Standard Formulas & Identities", "Word Problems & Exam Applications"],
      [`मौलिक नियम एवं प्रमेय: ${cleanHi}`, "प्रमुख सूत्र एवं सर्वसमिकाएँ", "इबारती सवाल एवं परीक्षा अभ्यास"],
    ],
  };

  const [subs, hiSubs] = subjMap[subjectId] || [
    [`Key Concepts: ${cleanTitle}`, "Examples & Practice", "Revision Summary"],
    [`मुख्य अवधारणाएँ: ${cleanHi}`, "उदाहरण एवं अभ्यास", "त्वरित पुनरावृत्ति सारांश"],
  ];

  return {
    subtopics: subs,
    hindiSubtopics: hiSubs,
    notes: subs.map(
      (s, i) =>
        `NCERT/SCERT ${cleanTitle} — Section ${i + 1} (${s}): Master key definitions, core principles, standard examples, and high-yield exam facts for "${cleanTitle}".`
    ),
    hindiNotes: hiSubs.map(
      (s, i) =>
        `NCERT/SCERT ${cleanHi} — उप-विषय ${i + 1} (${s}): इस अध्याय की प्रमुख परिभाषाएँ, महत्वपूर्ण नियम, उदाहरण और बोर्ड परीक्षा हेतु उपयोगी तथ्य यहाँ संकलित हैं।`
    ),
  };
}

export function getSubtopicMetaForLesson(
  lessonId: string,
  subjectId: string,
  title: string,
  hindiTitle: string
): LessonSubtopicMeta {
  if (SECONDARY_SUBTOPICS[lessonId]) return SECONDARY_SUBTOPICS[lessonId];
  const normalizedId = lessonId.replace(/^bseb_/, "");
  if (SECONDARY_SUBTOPICS[normalizedId]) return SECONDARY_SUBTOPICS[normalizedId];
  return buildFallbackMeta(subjectId, title, hindiTitle);
}
