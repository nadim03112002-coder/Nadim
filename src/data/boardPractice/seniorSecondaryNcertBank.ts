import type { LucentNoteEntry } from "../../types";
import type { BoardEdition } from "./types";

interface CompactMcq {
  q: string;
  o: [string, string, string, string];
  a: 0 | 1 | 2 | 3;
  e: string;
  t?: string;
}

interface SeniorChapterSpec {
  ch: number;
  title: string;
  hiTitle: string;
  mcqs: CompactMcq[];
}

type SeniorSubjectKey = "Physics" | "Chemistry" | "Mathematics" | "Biology";

const CLASS_11_SYLLABUS_BANK: Record<SeniorSubjectKey, SeniorChapterSpec[]> = {
  Physics: [
    {
      ch: 1,
      title: "Physical World",
      hiTitle: "भौतिक जगत",
      mcqs: [
        { q: "Which fundamental force in nature is the weakest?", o: ["Gravitational force", "Electromagnetic force", "Strong nuclear force", "Weak nuclear force"], a: 0, e: "Gravitational force has the smallest relative strength (~10^-39 compared to strong nuclear force).", t: "Fundamental Forces" },
        { q: "Who discovered the law of universal gravitation?", o: ["Isaac Newton", "Albert Einstein", "Galileo Galilei", "Niels Bohr"], a: 0, e: "Sir Isaac Newton formulated the universal law of gravitation.", t: "Classical Physics" },
        { q: "Strong nuclear force acts between which particles?", o: ["Protons and neutrons inside nucleus", "Only electrons", "Only photons", "Planetary bodies"], a: 0, e: "Strong nuclear force binds nucleons (protons and neutrons) together in a nucleus (~10^-15 m).", t: "Fundamental Forces" },
        { q: "Which conservation law states that total energy of an isolated system remains constant?", o: ["Law of Conservation of Energy", "Boyle's Law", "Ohm's Law", "Snell's Law"], a: 0, e: "Total energy of an isolated system is conserved over time.", t: "Conservation Laws" },
      ],
    },
    {
      ch: 2,
      title: "Units and Measurements",
      hiTitle: "मात्रक और मापन",
      mcqs: [
        { q: "What is the SI unit of luminous intensity?", o: ["Candela (cd)", "Mole (mol)", "Kelvin (K)", "Ampere (A)"], a: 0, e: "Candela (cd) is one of the 7 SI base units, measuring luminous intensity.", t: "SI Base Units" },
        { q: "Dimensional formula of Force is:", o: ["[M L T^-2]", "[M L^2 T^-2]", "[M L^-1 T^-2]", "[M L T^-1]"], a: 0, e: "Force = mass × acceleration => [M][L T^-2] = [M L T^-2].", t: "Dimensional Analysis" },
        { q: "One light year is a unit of:", o: ["Distance", "Time", "Speed", "Intensity"], a: 0, e: "1 light year is the distance travelled by light in vacuum in one Julian year (~9.46 × 10^15 m).", t: "Astronomical Units" },
        { q: "How many significant figures are present in 0.002050?", o: ["4", "6", "3", "7"], a: 0, e: "Leading zeros are not significant; trailing zero after decimal is significant (2, 0, 5, 0 -> 4).", t: "Significant Figures" },
      ],
    },
    {
      ch: 3,
      title: "Motion in a Straight Line",
      hiTitle: "सरल रेखा में गति",
      mcqs: [
        { q: "The slope of a velocity–time graph gives:", o: ["Acceleration", "Displacement", "Momentum", "Work done"], a: 0, e: "Instantaneous acceleration a = dv/dt, which is the slope of the v-t graph.", t: "Kinematics Graphs" },
        { q: "Area under the velocity–time curve represents:", o: ["Displacement", "Acceleration", "Jerk", "Force"], a: 0, e: "Displacement s = ∫ v dt equals the area enclosed under the v-t graph.", t: "Kinematics Graphs" },
        { q: "A body starts from rest with uniform acceleration a. Distance travelled in time t is:", o: ["(1/2)at^2", "at", "2at^2", "a^2t"], a: 0, e: "By second equation of motion s = ut + (1/2)at^2 with u = 0.", t: "Equations of Motion" },
        { q: "If a particle completes one circular round of radius R and returns to start, its displacement is:", o: ["Zero", "2πR", "πR^2", "2R"], a: 0, e: "Initial and final positions coincide, so net displacement is zero.", t: "Distance vs Displacement" },
      ],
    },
    {
      ch: 4,
      title: "Motion in a Plane",
      hiTitle: "समतल में गति",
      mcqs: [
        { q: "At what angle of projection is horizontal range of a projectile maximum (neglecting air resistance)?", o: ["45°", "30°", "60°", "90°"], a: 0, e: "Range R = (u^2 sin 2θ)/g is maximum when sin 2θ = 1, i.e. 2θ = 90° => θ = 45°.", t: "Projectile Motion" },
        { q: "At the highest point of a projectile's trajectory, the angle between velocity and acceleration is:", o: ["90°", "0°", "45°", "180°"], a: 0, e: "At the peak, velocity is purely horizontal while g acts vertically downward (90°).", t: "Projectile Motion" },
        { q: "Centripetal acceleration for uniform circular motion of speed v and radius r is:", o: ["v^2 / r", "v / r^2", "vr", "v^2 r"], a: 0, e: "a_c = v^2 / r = ω^2 r directed toward the centre.", t: "Circular Motion" },
        { q: "If |A + B| = |A - B|, the angle between vectors A and B is:", o: ["90°", "0°", "60°", "180°"], a: 0, e: "Squaring both sides gives 4 A·B = 0 => cos θ = 0 => θ = 90°.", t: "Vector Algebra" },
      ],
    },
    {
      ch: 5,
      title: "Laws of Motion",
      hiTitle: "गति के नियम",
      mcqs: [
        { q: "Newton's first law of motion defines:", o: ["Inertia and Force qualitatively", "Impulse only", "Gravitational constant", "Torque"], a: 0, e: "The first law introduces inertia and states a net external force is needed to change state of rest/uniform motion.", t: "Newton's Laws" },
        { q: "Rocket propulsion works on the principle of conservation of:", o: ["Linear momentum", "Angular velocity", "Volume", "Charge"], a: 0, e: "Exhaust gases ejected backward impart forward momentum to the rocket (dp/dt = 0 for isolated system).", t: "Conservation of Momentum" },
        { q: "SI unit of impulse is equivalent to the unit of:", o: ["Momentum (kg·m/s)", "Energy (J)", "Power (W)", "Pressure (Pa)"], a: 0, e: "Impulse J = F·Δt = Δp, hence its SI unit is N·s = kg·m/s.", t: "Impulse" },
        { q: "Limiting friction depends on:", o: ["Nature of surfaces and normal reaction", "Area of apparent contact", "Velocity squared", "Volume of object"], a: 0, e: "f_max = μ_s N, proportional to normal reaction and coefficient of friction, independent of apparent area.", t: "Friction" },
      ],
    },
    {
      ch: 6,
      title: "Work, Energy and Power",
      hiTitle: "कार्य, ऊर्जा और शक्ति",
      mcqs: [
        { q: "Work done by a centripetal force on a body moving in a circle is always:", o: ["Zero", "Positive", "Negative", "Infinite"], a: 0, e: "Centripetal force is perpendicular to instantaneous displacement (cos 90° = 0).", t: "Work" },
        { q: "1 Kilowatt-hour (kWh) equals how many Joules?", o: ["3.6 × 10^6 J", "3.6 × 10^5 J", "1000 J", "3600 J"], a: 0, e: "1 kWh = 1000 W × 3600 s = 3.6 × 10^6 J.", t: "Power & Energy" },
        { q: "In an elastic collision, which quantities are conserved?", o: ["Both linear momentum and kinetic energy", "Only momentum", "Only kinetic energy", "Neither"], a: 0, e: "Both total momentum and total kinetic energy remain conserved in elastic collisions.", t: "Collisions" },
        { q: "Potential energy stored in a stretched spring of force constant k stretched by x is:", o: ["(1/2)kx^2", "kx", "kx^2", "2kx^2"], a: 0, e: "Elastic PE U = (1/2)kx^2.", t: "Spring Energy" },
      ],
    },
    {
      ch: 7,
      title: "System of Particles and Rotational Motion",
      hiTitle: "कणों के निकाय तथा घूर्णी गति",
      mcqs: [
        { q: "Rotational analogue of mass in linear motion is:", o: ["Moment of Inertia (I)", "Torque (τ)", "Angular velocity (ω)", "Radius of gyration"], a: 0, e: "Moment of inertia I = Σ m_i r_i^2 resists angular acceleration just as mass resists linear acceleration.", t: "Moment of Inertia" },
        { q: "Moment of inertia of a uniform solid sphere of mass M and radius R about its diameter is:", o: ["(2/5)MR^2", "(2/3)MR^2", "(1/2)MR^2", "MR^2"], a: 0, e: "For a solid sphere about any diameter, I = (2/5)MR^2.", t: "Standard Moments" },
        { q: "When no external torque acts on a rotating system, which quantity remains conserved?", o: ["Angular momentum (L)", "Linear velocity", "Angular acceleration", "Moment of inertia"], a: 0, e: "τ_ext = dL/dt = 0 => L = Iω = constant.", t: "Conservation of Angular Momentum" },
        { q: "Vector relation for torque τ is:", o: ["r × F", "F × r", "r · F", "F / r"], a: 0, e: "Torque τ = r × F = rF sinθ n̂.", t: "Torque" },
      ],
    },
    {
      ch: 8,
      title: "Gravitation",
      hiTitle: "गुरुत्वाकर्षण",
      mcqs: [
        { q: "Value of acceleration due to gravity g at the centre of the Earth is:", o: ["Zero", "9.8 m/s^2", "Infinite", "4.9 m/s^2"], a: 0, e: "At depth d, g' = g(1 - d/R); at centre d = R so g' = 0.", t: "Variation of g" },
        { q: "Escape velocity from Earth's surface is approximately:", o: ["11.2 km/s", "7.9 km/s", "9.8 km/s", "16.5 km/s"], a: 0, e: "v_e = √(2gR) ≈ 11.2 km/s for Earth.", t: "Escape Velocity" },
        { q: "Kepler's second law (law of areas) is a direct consequence of conservation of:", o: ["Angular momentum", "Linear momentum", "Kinetic energy", "Mass"], a: 0, e: "dA/dt = L / (2m) = constant because gravitational force is central (zero torque).", t: "Kepler's Laws" },
        { q: "What is the time period of a geostationary satellite?", o: ["24 hours", "12 hours", "84 minutes", "365 days"], a: 0, e: "A geostationary satellite matches Earth's rotation period of 24 hours.", t: "Satellites" },
      ],
    },
    {
      ch: 9,
      title: "Mechanical Properties of Solids",
      hiTitle: "ठोसों के यांत्रिक गुण",
      mcqs: [
        { q: "Hooke's law states that within the elastic limit:", o: ["Stress is directly proportional to Strain", "Stress is inversely proportional to Strain", "Strain is zero", "Force equals area"], a: 0, e: "Stress / Strain = Modulus of elasticity (constant within proportional limit).", t: "Hooke's Law" },
        { q: "SI unit of Young's modulus is:", o: ["N/m^2 or Pascal", "Joule", "Newton", "Dimensionless"], a: 0, e: "Since strain is dimensionless, Young's modulus Y = Stress/Strain has the same unit as stress (Pa).", t: "Elastic Moduli" },
        { q: "Which material among the following has the highest Young's modulus (greater elasticity in physics)?", o: ["Steel", "Rubber", "Copper", "Glass"], a: 0, e: "Steel requires much larger stress for a small strain, so Y_steel > Y_rubber.", t: "Elasticity" },
        { q: "Poisson's ratio (σ) is the ratio of:", o: ["Lateral strain to longitudinal strain", "Longitudinal stress to lateral strain", "Shear stress to volume strain", "Force to elongation"], a: 0, e: "σ = -(Δd/d) / (ΔL/L).", t: "Poisson's Ratio" },
      ],
    },
    {
      ch: 10,
      title: "Mechanical Properties of Fluids",
      hiTitle: "तरलों के यांत्रिक गुण",
      mcqs: [
        { q: "Hydraulic lifts and hydraulic brakes work on:", o: ["Pascal's law", "Archimedes' principle", "Boyle's law", "Stoke's law"], a: 0, e: "Pascal's law states pressure applied to an enclosed fluid is transmitted undiminished in all directions.", t: "Pascal's Law" },
        { q: "Bernoulli's equation is a statement of conservation of:", o: ["Energy for incompressible non-viscous flow", "Mass only", "Charge", "Angular velocity"], a: 0, e: "P + (1/2)ρv^2 + ρgh = constant represents energy per unit volume conservation.", t: "Bernoulli's Principle" },
        { q: "Why are raindrops spherical in shape?", o: ["Surface tension", "Viscosity", "Buoyancy", "Atmospheric pressure"], a: 0, e: "Surface tension minimizes surface area for a given volume, forming a sphere.", t: "Surface Tension" },
        { q: "SI unit of coefficient of viscosity (η) is:", o: ["Pa·s (or N·s/m^2)", "N/m", "J/s", "kg/m^3"], a: 0, e: "From F = -η A (dv/dx), SI unit of η is N·s/m^2 = Pa·s (also Poiseuille).", t: "Viscosity" },
      ],
    },
    {
      ch: 11,
      title: "Thermal Properties of Matter",
      hiTitle: "द्रव्य के तापीय गुण",
      mcqs: [
        { q: "At what temperature do Celsius and Fahrenheit scales show the exact same reading?", o: ["-40°", "0°", "32°", "-273°"], a: 0, e: "C/5 = (F-32)/9; setting C = F = x gives x = -40.", t: "Thermometry" },
        { q: "Water has maximum density at:", o: ["4°C", "0°C", "100°C", "-4°C"], a: 0, e: "Due to anomalous expansion of water, its density peaks at 4°C (1000 kg/m^3).", t: "Anomalous Expansion" },
        { q: "Which mode of heat transfer does NOT require a material medium?", o: ["Radiation", "Conduction", "Convection", "Both conduction & convection"], a: 0, e: "Thermal radiation travels as electromagnetic waves even through vacuum.", t: "Heat Transfer" },
        { q: "According to Wien's displacement law, λ_m T is:", o: ["Constant", "Proportional to T^2", "Zero", "Inversely proportional to T"], a: 0, e: "λ_m · T = b (Wien's constant ≈ 2.898 × 10^-3 m·K).", t: "Blackbody Radiation" },
      ],
    },
    {
      ch: 12,
      title: "Thermodynamics",
      hiTitle: "ऊष्मागतिकी",
      mcqs: [
        { q: "Zeroth law of thermodynamics leads to the concept of:", o: ["Temperature", "Entropy", "Internal energy", "Work"], a: 0, e: "Zeroth law defines thermal equilibrium and the temperature scale.", t: "Zeroth Law" },
        { q: "First law of thermodynamics (ΔQ = ΔU + ΔW) is a restatement of conservation of:", o: ["Energy", "Momentum", "Entropy", "Mass"], a: 0, e: "Heat supplied equals change in internal energy plus external work done.", t: "First Law" },
        { q: "In an isothermal process of an ideal gas, which quantity remains constant?", o: ["Temperature (and Internal Energy U)", "Pressure", "Volume", "Heat Q"], a: 0, e: "Isothermal means constant T; for an ideal gas U depends only on T so ΔU = 0.", t: "Thermodynamic Processes" },
        { q: "Efficiency of a Carnot engine working between sink T2 and source T1 (in Kelvin) is:", o: ["1 - T2/T1", "1 - T1/T2", "T2/T1", "T1 - T2"], a: 0, e: "η = 1 - (T_sink / T_source) = 1 - T2/T1.", t: "Carnot Engine" },
      ],
    },
    {
      ch: 13,
      title: "Kinetic Theory",
      hiTitle: "अणुगति सिद्धांत",
      mcqs: [
        { q: "Average translational kinetic energy of 1 molecule of an ideal gas at temperature T is:", o: ["(3/2) k_B T", "(1/2) R T", "(5/2) k_B T", "3 k_B T"], a: 0, e: "By equipartition of energy across 3 translational degrees of freedom, KE_avg = (3/2)k_B T.", t: "Kinetic Interpretation of Temperature" },
        { q: "For a diatomic rigid gas molecule, total degrees of freedom f at room temperature are:", o: ["5", "3", "6", "7"], a: 0, e: "3 translational + 2 rotational = 5 degrees of freedom.", t: "Degrees of Freedom" },
        { q: "Ratio of specific heats γ = C_p / C_v for a monatomic ideal gas is:", o: ["5/3 (1.67)", "7/5 (1.40)", "4/3 (1.33)", "1"], a: 0, e: "γ = 1 + 2/f; for monatomic gas f = 3 => γ = 5/3.", t: "Specific Heat Ratio" },
        { q: "Mean free path λ of gas molecules is inversely proportional to:", o: ["Number density n and d^2", "Temperature at constant P", "Volume", "Mass"], a: 0, e: "λ = 1 / (√2 π n d^2).", t: "Mean Free Path" },
      ],
    },
    {
      ch: 14,
      title: "Oscillations",
      hiTitle: "दोलन",
      mcqs: [
        { q: "Time period of a simple pendulum of length L is given by:", o: ["2π√(L/g)", "2π√(g/L)", "π√(L/g)", "2πL/g"], a: 0, e: "T = 2π√(L/g), independent of mass of the bob.", t: "Simple Pendulum" },
        { q: "In Simple Harmonic Motion (SHM), acceleration is proportional to:", o: ["Negative of displacement (-ω^2 x)", "Velocity", "Time squared", "Amplitude cubed"], a: 0, e: "a = -ω^2 x is the defining equation of SHM.", t: "SHM Kinematics" },
        { q: "Where is kinetic energy maximum during SHM?", o: ["At the mean position (x = 0)", "At extreme positions (x = ±A)", "Halfway to extreme", "Everywhere constant"], a: 0, e: "Speed is maximum at mean position x = 0, so KE = (1/2)mω^2 A^2 is maximum there.", t: "Energy in SHM" },
        { q: "What is the length of a seconds pendulum (T = 2 s) on Earth?", o: ["≈ 1 meter (0.993 m)", "2 meters", "0.5 meters", "4 meters"], a: 0, e: "2 = 2π√(L/9.8) => L = 9.8 / π^2 ≈ 0.993 m.", t: "Seconds Pendulum" },
      ],
    },
    {
      ch: 15,
      title: "Waves",
      hiTitle: "तरंगें",
      mcqs: [
        { q: "Sound waves in air are:", o: ["Longitudinal mechanical waves", "Transverse electromagnetic waves", "Transverse mechanical waves", "Matter waves"], a: 0, e: "In air (fluid), sound propagates via compressions and rarefactions (longitudinal).", t: "Wave Nature" },
        { q: "Relation between wave speed v, frequency ν and wavelength λ is:", o: ["v = νλ", "v = ν/λ", "λ = vν", "ν = vλ"], a: 0, e: "Wave speed equals frequency times wavelength: v = νλ.", t: "Wave Equation" },
        { q: "Laplace corrected Newton's formula for speed of sound in gas assuming propagation is:", o: ["Adiabatic", "Isothermal", "Isobaric", "Isochoric"], a: 0, e: "Compression/rarefaction in sound occur too fast for heat exchange, so v = √(γP/ρ).", t: "Speed of Sound" },
        { q: "Beat frequency produced by two tuning forks of frequencies n1 and n2 is:", o: ["|n1 - n2|", "n1 + n2", "(n1 + n2)/2", "n1 × n2"], a: 0, e: "Number of beats heard per second equals the difference in frequencies |n1 - n2|.", t: "Beats" },
      ],
    },
  ],
  Chemistry: [
    {
      ch: 1,
      title: "Some Basic Concepts of Chemistry",
      hiTitle: "रसायन विज्ञान की कुछ मूल अवधारणाएँ",
      mcqs: [
        { q: "Value of Avogadro's constant (N_A) is:", o: ["6.022 × 10^23 mol^-1", "6.626 × 10^-34 J·s", "1.6 × 10^-19 C", "8.314 J/mol·K"], a: 0, e: "1 mole contains 6.022 × 10^23 elementary entities.", t: "Mole Concept" },
        { q: "Which concentration term does NOT depend on temperature?", o: ["Molality (m)", "Molarity (M)", "Normality (N)", "Formality"], a: 0, e: "Molality is moles of solute per kg of solvent; mass does not change with temperature.", t: "Concentration Terms" },
        { q: "What is the empirical formula of glucose (C6H12O6)?", o: ["CH2O", "C2H4O2", "CHO", "C3H6O3"], a: 0, e: "Dividing subscripts 6:12:6 by 6 gives the simplest whole-number ratio CH2O.", t: "Empirical Formula" },
        { q: "Molar mass of CO2 is:", o: ["44 g/mol", "28 g/mol", "32 g/mol", "18 g/mol"], a: 0, e: "C (12) + 2 × O (16) = 44 g/mol.", t: "Molar Mass" },
      ],
    },
    {
      ch: 2,
      title: "Structure of Atom",
      hiTitle: "परमाणु की संरचना",
      mcqs: [
        { q: "Which quantum number determines the shape of an atomic orbital?", o: ["Azimuthal quantum number (l)", "Principal quantum number (n)", "Magnetic quantum number (m)", "Spin quantum number (s)"], a: 0, e: "l = 0 (s spherical), l = 1 (p dumbbell), l = 2 (d cloverleaf).", t: "Quantum Numbers" },
        { q: "Maximum number of electrons in a shell with principal quantum number n is:", o: ["2n^2", "n^2", "2n", "4l + 2"], a: 0, e: "A shell has n^2 orbitals and each holds 2 electrons => 2n^2.", t: "Electronic Configuration" },
        { q: "Heisenberg's Uncertainty Principle states Δx · Δp ≥ :", o: ["h / (4π)", "h / (2π)", "h", "2πh"], a: 0, e: "Position and momentum cannot both be measured simultaneously with arbitrary precision: Δx·Δp ≥ h/(4π).", t: "Uncertainty Principle" },
        { q: "In hydrogen spectrum, Lyman series lies in which region?", o: ["Ultraviolet (UV)", "Visible", "Infrared", "Microwave"], a: 0, e: "Transitions ending at n1 = 1 (Lyman) emit UV radiation; Balmer (n1=2) is visible.", t: "Atomic Spectra" },
      ],
    },
    {
      ch: 3,
      title: "Classification of Elements and Periodicity in Properties",
      hiTitle: "तत्वों का वर्गीकरण एवं गुणधर्मों में आवर्तिता",
      mcqs: [
        { q: "Modern Periodic Law states that properties of elements are periodic functions of their:", o: ["Atomic numbers", "Atomic masses", "Neutron numbers", "Densities"], a: 0, e: "Henry Moseley showed atomic number (Z) is the fundamental periodic property.", t: "Modern Periodic Table" },
        { q: "Which element has the highest electronegativity on the Pauling scale?", o: ["Fluorine (F)", "Chlorine (Cl)", "Oxygen (O)", "Nitrogen (N)"], a: 0, e: "Fluorine has the highest Pauling electronegativity (~3.98 / 4.0).", t: "Periodic Trends" },
        { q: "Which halogen has the most negative electron gain enthalpy?", o: ["Chlorine (Cl)", "Fluorine (F)", "Bromine (Br)", "Iodine (I)"], a: 0, e: "Due to small 2p size and high inter-electronic repulsion in F, Cl has a more negative electron gain enthalpy.", t: "Electron Gain Enthalpy" },
        { q: "Across a period from left to right, atomic radius generally:", o: ["Decreases", "Increases", "Remains constant", "Becomes zero"], a: 0, e: "Effective nuclear charge increases while valence shell stays the same, pulling electrons closer.", t: "Atomic Radius" },
      ],
    },
    {
      ch: 4,
      title: "Chemical Bonding and Molecular Structure",
      hiTitle: "रासायनिक आबंधन तथा आण्विक संरचना",
      mcqs: [
        { q: "What is the hybridisation and shape of CH4 (Methane)?", o: ["sp3, Tetrahedral (109.5°)", "sp2, Trigonal planar", "sp, Linear", "sp3d, Seesaw"], a: 0, e: "4 bond pairs and 0 lone pairs around C give sp3 hybridisation and tetrahedral geometry.", t: "Hybridisation & VSEPR" },
        { q: "Bond order of N2 molecule according to Molecular Orbital Theory is:", o: ["3", "2", "2.5", "1"], a: 0, e: "N2 has 10 bonding and 4 antibonding electrons: (10 - 4)/2 = 3 (triple bond).", t: "MOT" },
        { q: "Why is H2O a liquid while H2S is a gas at room temperature?", o: ["Intermolecular Hydrogen bonding in H2O", "Higher molar mass of H2O", "Ionic bonds in H2O", "Smaller dipole of H2O"], a: 0, e: "Strong H-bonding between H2O molecules raises its boiling point to 100°C.", t: "Hydrogen Bonding" },
        { q: "Which molecule has zero dipole moment despite polar bonds?", o: ["CO2 (and BF3, CCl4)", "NH3", "H2O", "NF3"], a: 0, e: "Symmetrical linear CO2 cancels its two equal and opposite C=O bond dipoles.", t: "Dipole Moment" },
      ],
    },
    {
      ch: 5,
      title: "States of Matter",
      hiTitle: "द्रव्य की अवस्थाएँ",
      mcqs: [
        { q: "Ideal gas equation is:", o: ["PV = nRT", "P/V = nRT", "PV = RT^2", "P + V = nRT"], a: 0, e: "Combining Boyle's, Charles' and Avogadro's laws gives PV = nRT.", t: "Ideal Gas Law" },
        { q: "At constant temperature, Boyle's law relates P and V as:", o: ["PV = constant", "P/V = constant", "P + V = constant", "P = V^2"], a: 0, e: "P is inversely proportional to V at constant T and n.", t: "Gas Laws" },
        { q: "Real gases approach ideal behaviour at:", o: ["High temperature and low pressure", "Low temperature and high pressure", "High pressure only", "Low temperature only"], a: 0, e: "At low P and high T, intermolecular forces and molecular volume become negligible.", t: "Real Gases" },
        { q: "In van der Waals equation (P + an^2/V^2)(V - nb) = nRT, constant 'a' measures:", o: ["Magnitude of intermolecular attractive forces", "Excluded volume of gas molecules", "Density", "Viscosity"], a: 0, e: "'a' corrects for attractive forces; 'b' corrects for finite molecular volume.", t: "Van der Waals Equation" },
      ],
    },
    {
      ch: 6,
      title: "Thermodynamics",
      hiTitle: "ऊष्मागतिकी",
      mcqs: [
        { q: "Condition for spontaneity of a process at constant T and P in terms of Gibbs free energy ΔG is:", o: ["ΔG < 0", "ΔG > 0", "ΔG = 0", "ΔH > 0 always"], a: 0, e: "ΔG = ΔH - TΔS must be negative (< 0) for a spontaneous process.", t: "Gibbs Energy" },
        { q: "Relation between ΔH and ΔU for gaseous reactions is:", o: ["ΔH = ΔU + Δn_g RT", "ΔH = ΔU - Δn_g RT", "ΔH = ΔU · RT", "ΔH = ΔU / T"], a: 0, e: "Enthalpy change ΔH = ΔU + Δ(PV) = ΔU + Δn_g RT.", t: "Enthalpy" },
        { q: "Which of the following is an intensive property?", o: ["Temperature / Density", "Volume", "Mass", "Enthalpy"], a: 0, e: "Intensive properties (T, P, density) do not depend on the amount of matter.", t: "Thermodynamic Terms" },
        { q: "According to Hess's law, total enthalpy change of a reaction:", o: ["Is independent of the path taken", "Depends on intermediate steps", "Is always positive", "Depends on catalyst"], a: 0, e: "Enthalpy H is a state function, so ΔH depends only on initial and final states.", t: "Hess's Law" },
      ],
    },
    {
      ch: 7,
      title: "Equilibrium",
      hiTitle: "साम्यावस्था",
      mcqs: [
        { q: "pH of pure neutral water at 298 K (25°C) is:", o: ["7", "0", "14", "1"], a: 0, e: "At 298 K, [H+] = 10^-7 M => pH = -log(10^-7) = 7.", t: "Ionic Equilibrium" },
        { q: "According to Bronsted–Lowry concept, an acid is a:", o: ["Proton (H+) donor", "Proton acceptor", "Electron pair donor", "OH- donor only"], a: 0, e: "Bronsted acid donates a proton H+; base accepts a proton.", t: "Acid-Base Concepts" },
        { q: "Relation between K_p and K_c is:", o: ["K_p = K_c (RT)^Δn_g", "K_c = K_p (RT)^Δn_g", "K_p = K_c + RT", "K_p = K_c / T"], a: 0, e: "K_p = K_c(RT)^Δn_g where Δn_g = gaseous moles of products - reactants.", t: "Equilibrium Constant" },
        { q: "Le Chatelier's principle predicts that increasing pressure on N2(g) + 3H2(g) ⇌ 2NH3(g) shifts equilibrium toward:", o: ["Forward direction (more NH3)", "Backward direction", "No shift", "Zero rate"], a: 0, e: "Higher pressure favours the side with fewer gaseous moles (4 moles -> 2 moles).", t: "Le Chatelier's Principle" },
      ],
    },
    {
      ch: 8,
      title: "Redox Reactions",
      hiTitle: "अपचयोपचय अभिक्रियाएँ",
      mcqs: [
        { q: "Oxidation number of Cr in K2Cr2O7 is:", o: ["+6", "+3", "+7", "+4"], a: 0, e: "2(+1) + 2x + 7(-2) = 0 => 2x = 12 => x = +6.", t: "Oxidation Number" },
        { q: "Oxidation involves:", o: ["Loss of electrons / increase in oxidation state", "Gain of electrons", "Gain of hydrogen", "Decrease in oxidation state"], a: 0, e: "OIL RIG: Oxidation Is Loss (of electrons); Reduction Is Gain.", t: "Redox Concepts" },
        { q: "Oxidation number of Mn in KMnO4 is:", o: ["+7", "+5", "+4", "+2"], a: 0, e: "+1 + x + 4(-2) = 0 => x = +7.", t: "Oxidation Number" },
        { q: "In a disproportionation reaction, the same element:", o: ["Undergoes both oxidation and reduction", "Only oxidizes", "Only reduces", "Does not change state"], a: 0, e: "Example: 2H2O2 -> 2H2O + O2 (O changes from -1 to -2 and 0).", t: "Types of Redox" },
      ],
    },
    {
      ch: 9,
      title: "Hydrogen",
      hiTitle: "हाइड्रोजन",
      mcqs: [
        { q: "Which isotope of hydrogen is radioactive?", o: ["Tritium (3H)", "Protium (1H)", "Deuterium (2H)", "All isotopes"], a: 0, e: "Tritium (1 proton, 2 neutrons) emits low-energy beta particles (half-life ~12.3 years).", t: "Isotopes of Hydrogen" },
        { q: "Heavy water (D2O) is mainly used in nuclear reactors as a:", o: ["Moderator", "Fuel", "Oxidizer", "Coolant pump"], a: 0, e: "D2O slows down fast neutrons (acts as a moderator).", t: "Heavy Water" },
        { q: "Permanent hardness of water is caused by chlorides and sulphates of:", o: ["Calcium and Magnesium", "Sodium and Potassium", "Iron only", "Copper and Zinc"], a: 0, e: "Permanent hardness is due to soluble Ca2+ and Mg2+ chlorides/sulphates.", t: "Hardness of Water" },
        { q: "What is the volume strength of '10 volume' H2O2 solution approximately?", o: ["~3% solution (1 L gives 10 L O2 at STP)", "10% solution", "30% solution", "1% solution"], a: 0, e: "10V H2O2 contains ~30.3 g/L (~3%) H2O2.", t: "Hydrogen Peroxide" },
      ],
    },
    {
      ch: 10,
      title: "The s-Block Elements",
      hiTitle: "s-ब्लॉक तत्व",
      mcqs: [
        { q: "Which alkali metal imparts a golden yellow colour to a flame?", o: ["Sodium (Na)", "Potassium (K)", "Lithium (Li)", "Caesium (Cs)"], a: 0, e: "Flame colours: Li crimson red, Na golden yellow, K lilac/violet.", t: "Alkali Metals" },
        { q: "Chemical formula of Plaster of Paris is:", o: ["CaSO4 · (1/2)H2O", "CaSO4 · 2H2O", "CaCO3", "Ca(OH)2"], a: 0, e: "Gypsum (CaSO4·2H2O) heated at 393 K gives Plaster of Paris (CaSO4·½H2O).", t: "Calcium Compounds" },
        { q: "Which alkali metal shows diagonal relationship with Magnesium (Mg)?", o: ["Lithium (Li)", "Sodium (Na)", "Potassium (K)", "Rubidium (Rb)"], a: 0, e: "Li and Mg have similar ionic radii and charge-to-radius ratios.", t: "Diagonal Relationship" },
        { q: "Solvay process is used for industrial manufacture of:", o: ["Sodium carbonate (Na2CO3)", "Sodium chloride", "Calcium oxide", "Potassium nitrate"], a: 0, e: "Solvay ammonia-soda process manufactures Na2CO3 (washing soda).", t: "Industrial Compounds" },
      ],
    },
    {
      ch: 11,
      title: "The p-Block Elements",
      hiTitle: "p-ब्लॉक तत्व",
      mcqs: [
        { q: "Why is graphite a good conductor of electricity while diamond is an insulator?", o: ["Graphite has sp2 C with delocalised π electrons", "Diamond has sp2 C", "Graphite is ionic", "Diamond has free electrons"], a: 0, e: "Each C in graphite is sp2-hybridised leaving one mobile valence electron per atom.", t: "Allotropes of Carbon" },
        { q: "What is the formula of Borax?", o: ["Na2B4O7 · 10H2O", "H3BO3", "B2H6", "Al2O3 · 2H2O"], a: 0, e: "Borax is sodium tetraborate decahydrate, Na2B4O7·10H2O.", t: "Boron Family" },
        { q: "Diborane (B2H6) contains how many 3-centre 2-electron (banana) bonds?", o: ["2", "4", "6", "1"], a: 0, e: "B2H6 has four 2c-2e terminal B–H bonds and two 3c-2e B–H–B bridge bonds.", t: "Diborane Structure" },
        { q: "Dry ice is chemically:", o: ["Solid Carbon Dioxide (CO2)", "Solid Nitrogen", "Frozen H2O2", "Calcium carbonate"], a: 0, e: "Solid CO2 sublimes directly at -78.5°C and is called dry ice.", t: "Carbon Compounds" },
      ],
    },
    {
      ch: 12,
      title: "Organic Chemistry – Some Basic Principles and Techniques",
      hiTitle: "कार्बनिक रसायन: कुछ आधारभूत सिद्धांत तथा तकनीकें",
      mcqs: [
        { q: "What is the correct stability order of carbocations?", o: ["3° > 2° > 1° > CH3+", "CH3+ > 1° > 2° > 3°", "2° > 3° > 1°", "1° > 2° > 3°"], a: 0, e: "More alkyl groups stabilize positive charge via +I effect and hyperconjugation.", t: "Reaction Intermediates" },
        { q: "IUPAC name of CH3-CO-CH3 is:", o: ["Propanone", "Propanal", "Ethanoic acid", "Butanone"], a: 0, e: "3 carbons with a ketone group at C-2 -> Propan-2-one (Propanone).", t: "IUPAC Nomenclature" },
        { q: "In Lassaigne's test, Prussian blue colour confirms the presence of:", o: ["Nitrogen", "Sulphur", "Chlorine", "Phosphorus"], a: 0, e: "Ferri-ferrocyanide complex gives a Prussian blue colour confirming N.", t: "Qualitative Analysis" },
        { q: "A nucleophile is a species that is:", o: ["Electron-rich (electron pair donor)", "Electron-deficient", "Proton donor", "Always positively charged"], a: 0, e: "Nucleophiles ('nucleus loving') donate an electron pair to an electrophile.", t: "Attacking Reagents" },
      ],
    },
    {
      ch: 13,
      title: "Hydrocarbons",
      hiTitle: "हाइड्रोकार्बन",
      mcqs: [
        { q: "General formula of alkanes is:", o: ["C_n H_(2n+2)", "C_n H_(2n)", "C_n H_(2n-2)", "C_n H_n"], a: 0, e: "Saturated open-chain hydrocarbons follow C_n H_(2n+2).", t: "Alkanes" },
        { q: "According to Markovnikov's rule, in unsymmetrical alkene addition of HX, H attaches to carbon with:", o: ["Greater number of hydrogen atoms", "Fewer hydrogen atoms", "No hydrogens", "Triple bond"], a: 0, e: "Markovnikov's rule forms the more stable carbocation intermediate.", t: "Alkenes" },
        { q: "Which condition makes a cyclic conjugated system aromatic (Huckel's Rule)?", o: ["(4n + 2) π electrons, planar & conjugated", "4n π electrons", "Only saturated rings", "Non-planar ring"], a: 0, e: "Huckel's rule requires planarity, full conjugation, and (4n+2) π electrons (e.g. benzene: 6 πe-).", t: "Aromaticity" },
        { q: "Wurtz reaction is used to prepare higher alkanes from alkyl halides using:", o: ["Sodium in dry ether", "Zinc in HCl", "KOH in ethanol", "H2 / Ni"], a: 0, e: "2R–X + 2Na -> R–R + 2NaX (in dry ether).", t: "Wurtz Reaction" },
      ],
    },
    {
      ch: 14,
      title: "Environmental Chemistry",
      hiTitle: "पर्यावरणीय रसायन",
      mcqs: [
        { q: "Which gases are primarily responsible for Acid Rain?", o: ["SO2 and NO2", "CH4 and CO2", "O2 and N2", "CFCs and Ar"], a: 0, e: "SO2 and NOx oxidize and dissolve in rain forming H2SO4 and HNO3 (pH < 5.6).", t: "Acid Rain" },
        { q: "Ozone layer depletion in the stratosphere is mainly caused by:", o: ["Chlorofluorocarbons (CFCs / Freons)", "Oxygen", "Nitrogen", "Water vapour"], a: 0, e: "UV rays release Cl• radicals from CFCs which catalytically destroy O3.", t: "Ozone Depletion" },
        { q: "Greenhouse effect is mainly caused by trapping of infrared radiation by:", o: ["CO2, CH4, N2O and water vapour", "N2 and O2", "Helium and Neon", "Hydrogen"], a: 0, e: "Greenhouse gases absorb outgoing terrestrial IR radiation and warm the atmosphere.", t: "Greenhouse Effect" },
        { q: "Excess fluoride (> 2 ppm) in drinking water causes:", o: ["Brown mottling of teeth & bone fluorosis", "Scurvy", "Anaemia", "Goitre"], a: 0, e: "High F- ions cause dental mottling and skeletal fluorosis.", t: "Water Pollution" },
      ],
    },
  ],
  Mathematics: [
    {
      ch: 1,
      title: "Sets",
      hiTitle: "समुच्चय",
      mcqs: [
        { q: "If a set A has n elements, how many subsets does A have (order of power set P(A))?", o: ["2^n", "n^2", "2n", "n!"], a: 0, e: "Every element has 2 choices (in or out), giving 2^n subsets.", t: "Subsets & Power Set" },
        { q: "If n(A) = 20, n(B) = 30 and n(A ∪ B) = 40, then n(A ∩ B) equals:", o: ["10", "20", "50", "5"], a: 0, e: "n(A ∪ B) = n(A) + n(B) - n(A ∩ B) => 40 = 20 + 30 - n(A ∩ B) => 10.", t: "Set Operations" },
        { q: "De Morgan's Law states that (A ∪ B)' equals:", o: ["A' ∩ B'", "A' ∪ B'", "A ∩ B", "A - B"], a: 0, e: "Complement of union equals intersection of complements.", t: "De Morgan's Laws" },
        { q: "A set containing no elements is called:", o: ["Empty / Null set (∅)", "Singleton set", "Universal set", "Infinite set"], a: 0, e: "Null set has cardinality 0 and is denoted by ∅ or {}.", t: "Types of Sets" },
      ],
    },
    {
      ch: 2,
      title: "Relations and Functions",
      hiTitle: "संबंध एवं फलन",
      mcqs: [
        { q: "If n(A) = 3 and n(B) = 2, total number of relations from A to B is:", o: ["64 (2^6)", "6", "8", "9"], a: 0, e: "Number of elements in A × B is 3 × 2 = 6; number of subsets = 2^6 = 64.", t: "Relations" },
        { q: "Domain of real function f(x) = √(9 - x^2) is:", o: ["[-3, 3]", "(0, 3)", "[-9, 9]", "R"], a: 0, e: "9 - x^2 ≥ 0 => x^2 ≤ 9 => -3 ≤ x ≤ 3.", t: "Domain & Range" },
        { q: "Range of the signum function f(x) = |x|/x (x ≠ 0), 0 (x = 0) is:", o: ["{-1, 0, 1}", "R", "[0, ∞)", "{0, 1}"], a: 0, e: "Signum function takes only 3 outputs: -1, 0, and 1.", t: "Standard Functions" },
        { q: "Range of greatest integer function f(x) = [x] is:", o: ["Set of all integers (Z)", "Real numbers (R)", "Natural numbers (N)", "[0, 1)"], a: 0, e: "[x] always outputs an integer.", t: "Greatest Integer Function" },
      ],
    },
    {
      ch: 3,
      title: "Trigonometric Functions",
      hiTitle: "त्रिकोणमितीय फलन",
      mcqs: [
        { q: "What is 1 radian approximately in degrees?", o: ["57° 16'", "90°", "45°", "180°"], a: 0, e: "1 rad = 180° / π ≈ 57° 16' 22''.", t: "Angle Measurement" },
        { q: "Formula for cos 2x is:", o: ["cos^2 x - sin^2 x", "2 sin x cos x", "sin^2 x - cos^2 x", "1 + sin^2 x"], a: 0, e: "cos 2x = cos^2 x - sin^2 x = 2cos^2 x - 1 = 1 - 2sin^2 x.", t: "Double Angle Identities" },
        { q: "Value of sin(π/3) + cos(π/6) is:", o: ["√3", "1", "√3 / 2", "1/2"], a: 0, e: "sin 60° = √3/2 and cos 30° = √3/2; sum = √3.", t: "Trigonometric Values" },
        { q: "Principal solution of sin x = 1/2 in [0, π] is:", o: ["π/6 and 5π/6", "π/3 only", "π/4 and 3π/4", "π/2"], a: 0, e: "sin(30°) = 1/2 and sin(150°) = 1/2.", t: "Trigonometric Equations" },
      ],
    },
    {
      ch: 4,
      title: "Principle of Mathematical Induction",
      hiTitle: "गणितीय आगमन का सिद्धांत",
      mcqs: [
        { q: "Sum of first n natural numbers 1 + 2 + ... + n equals:", o: ["n(n + 1)/2", "n^2", "n(n - 1)/2", "2n + 1"], a: 0, e: "By PMI, P(n) = n(n+1)/2 holds for all n ∈ N.", t: "Summation Identities" },
        { q: "In Mathematical Induction, after verifying P(1) is true, the inductive step assumes:", o: ["P(k) is true and proves P(k+1) is true", "P(k+1) is true and proves P(1)", "Only P(2) is true", "P(0) is false"], a: 0, e: "Base step P(1) + inductive step [P(k) => P(k+1)] proves P(n) for all n ≥ 1.", t: "Induction Steps" },
        { q: "Sum of squares of first n natural numbers Σ k^2 equals:", o: ["n(n + 1)(2n + 1)/6", "n^2(n+1)^2/4", "n(n+1)/2", "n^3/3"], a: 0, e: "1^2 + 2^2 + ... + n^2 = n(n+1)(2n+1)/6.", t: "Induction Formulae" },
        { q: "For all positive integers n, 7^n - 3^n is always divisible by:", o: ["4", "5", "6", "9"], a: 0, e: "a^n - b^n is always divisible by (a - b) = 7 - 3 = 4.", t: "Divisibility by Induction" },
      ],
    },
    {
      ch: 5,
      title: "Complex Numbers and Quadratic Equations",
      hiTitle: "सम्मिश्र संख्याएँ और द्विघात समीकरण",
      mcqs: [
        { q: "Value of i^4 + i^2 (where i = √-1) is:", o: ["0", "2", "-2", "1"], a: 0, e: "i^4 = 1 and i^2 = -1, so 1 + (-1) = 0.", t: "Powers of i" },
        { q: "Modulus of complex number z = 3 + 4i is:", o: ["5", "7", "1", "25"], a: 0, e: "|z| = √(3^2 + 4^2) = √25 = 5.", t: "Modulus & Conjugate" },
        { q: "Multiplicative inverse of z = 1 + i is:", o: ["(1 - i)/2", "1 - i", "(1 + i)/2", "-1 - i"], a: 0, e: "z^-1 = z̄ / |z|^2 = (1 - i)/2.", t: "Algebra of Complex Numbers" },
        { q: "If discriminant D = b^2 - 4ac < 0 in ax^2 + bx + c = 0 (real coefficients), roots are:", o: ["Complex conjugates", "Real and equal", "Real and distinct", "Zero"], a: 0, e: "Negative discriminant yields non-real complex conjugate pairs.", t: "Quadratic Equations" },
      ],
    },
    {
      ch: 6,
      title: "Linear Inequalities",
      hiTitle: "रैखिक असमिकाएँ",
      mcqs: [
        { q: "Multiplying both sides of an inequality by a negative number:", o: ["Reverses the inequality sign", "Keeps the sign unchanged", "Makes both sides zero", "Removes the variable"], a: 0, e: "If a < b and c < 0, then ac > bc.", t: "Rules of Inequalities" },
        { q: "Solution set of 3x - 7 > 5x - 1 for real x is:", o: ["(-∞, -3)", "(-3, ∞)", "(-∞, 3]", "[3, ∞)"], a: 0, e: "-2x > 6 => x < -3 => (-∞, -3).", t: "Solving Linear Inequalities" },
        { q: "Solution of |x| ≤ 4 is:", o: ["[-4, 4]", "(-4, 4)", "[0, 4]", "(-∞, -4] ∪ [4, ∞)"], a: 0, e: "|x| ≤ a <=> -a ≤ x ≤ a.", t: "Absolute Value Inequalities" },
        { q: "The inequality 2x + 3y ≤ 6 represents a half-plane that:", o: ["Contains the origin (0,0)", "Excludes the origin", "Is only the y-axis", "Has no solution"], a: 0, e: "Testing (0,0): 0 ≤ 6 is true, so the region includes the origin.", t: "Graphical Solution" },
      ],
    },
    {
      ch: 7,
      title: "Permutations and Combinations",
      hiTitle: "क्रमचय और संचय",
      mcqs: [
        { q: "Value of 0! (zero factorial) is:", o: ["1", "0", "Undefined", "∞"], a: 0, e: "By convention and nCr formula consistency, 0! = 1.", t: "Factorial" },
        { q: "If nC8 = nC2, find the value of n:", o: ["10", "6", "16", "4"], a: 0, e: "Since nCa = nCb => a = b or a + b = n => n = 8 + 2 = 10.", t: "Combinations" },
        { q: "How many 3-letter words (with/without meaning) can be formed from ROSE without repetition?", o: ["24", "64", "12", "6"], a: 0, e: "4P3 = 4 × 3 × 2 = 24.", t: "Permutations" },
        { q: "Number of diagonals in a polygon of n sides is:", o: ["n(n - 3)/2", "n(n - 1)/2", "nC3", "2n"], a: 0, e: "nC2 - n = n(n-1)/2 - n = n(n-3)/2.", t: "Counting Geometry" },
      ],
    },
    {
      ch: 8,
      title: "Binomial Theorem",
      hiTitle: "द्विपद प्रमेय",
      mcqs: [
        { q: "How many terms are there in the expansion of (x + y)^n (for positive integer n)?", o: ["n + 1", "n", "n - 1", "2n"], a: 0, e: "Total number of terms in (x + y)^n is n + 1.", t: "Binomial Expansion" },
        { q: "Sum of all binomial coefficients nC0 + nC1 + ... + nCn equals:", o: ["2^n", "2^(n-1)", "n^2", "n!"], a: 0, e: "Putting x = 1 in (1 + x)^n gives 2^n = Σ nCr.", t: "Binomial Coefficients" },
        { q: "Middle term in the expansion of (x + a)^10 is:", o: ["6th term (T6)", "5th term (T5)", "10th term", "11th term"], a: 0, e: "For even n = 10, there is one middle term: (n/2 + 1)th = 6th term.", t: "Middle Term" },
        { q: "General term T_(r+1) in (a + b)^n is:", o: ["nCr a^(n-r) b^r", "nCr a^r b^n", "nPr a^(n-r) b^r", "nCr a^r b^(n-r)"], a: 0, e: "T_(r+1) = nCr a^(n-r) b^r.", t: "General Term" },
      ],
    },
    {
      ch: 9,
      title: "Sequences and Series",
      hiTitle: "अनुक्रम तथा श्रेणी",
      mcqs: [
        { q: "Sum of an infinite Geometric Progression (|r| < 1) with first term a and common ratio r is:", o: ["a / (1 - r)", "a / (1 + r)", "ar / (1 - r)", "a(1 - r)"], a: 0, e: "S_∞ = a / (1 - r) for |r| < 1.", t: "Geometric Progression" },
        { q: "Arithmetic Mean (AM) and Geometric Mean (GM) of two positive numbers satisfy:", o: ["AM ≥ GM", "AM < GM", "GM > AM", "AM + GM = 0"], a: 0, e: "(a+b)/2 - √(ab) = (√a - √b)^2 / 2 ≥ 0, hence AM ≥ GM.", t: "AM-GM Inequality" },
        { q: "nth term of an AP with first term a and common difference d is:", o: ["a + (n - 1)d", "a + nd", "a r^(n-1)", "n/2(2a + nd)"], a: 0, e: "a_n = a + (n - 1)d.", t: "Arithmetic Progression" },
        { q: "If a, G, b are in GP (positive), then G equals:", o: ["√(ab)", "(a+b)/2", "2ab/(a+b)", "ab"], a: 0, e: "G/a = b/G => G^2 = ab => G = √(ab).", t: "Geometric Mean" },
      ],
    },
    {
      ch: 10,
      title: "Straight Lines",
      hiTitle: "सरल रेखाएँ",
      mcqs: [
        { q: "Slope of a line perpendicular to a line of slope m (m ≠ 0) is:", o: ["-1 / m", "m", "1 / m", "-m"], a: 0, e: "Two non-vertical lines are perpendicular iff m1 · m2 = -1.", t: "Slope of Line" },
        { q: "Perpendicular distance of origin (0,0) from the line 3x + 4y - 10 = 0 is:", o: ["2 units", "10 units", "5 units", "2.5 units"], a: 0, e: "d = |0 + 0 - 10| / √(3^2 + 4^2) = 10 / 5 = 2.", t: "Distance Formula" },
        { q: "Equation of a line with x-intercept a and y-intercept b is:", o: ["x/a + y/b = 1", "x/b + y/a = 1", "ax + by = 1", "y = ax + b"], a: 0, e: "Intercept form of a straight line is x/a + y/b = 1.", t: "Forms of Line" },
        { q: "Slope of a line parallel to the y-axis is:", o: ["Not defined (∞)", "0", "1", "-1"], a: 0, e: "Inclination θ = 90°, and tan 90° is undefined.", t: "Slope" },
      ],
    },
    {
      ch: 11,
      title: "Conic Sections",
      hiTitle: "शंकु परिच्छेद",
      mcqs: [
        { q: "Eccentricity e of a parabola is always equal to:", o: ["1", "0", "< 1", "> 1"], a: 0, e: "Parabola: e = 1; Ellipse: 0 < e < 1; Hyperbola: e > 1; Circle: e = 0.", t: "Conic Eccentricity" },
        { q: "Length of latus rectum of the parabola y^2 = 4ax is:", o: ["4a", "2a", "a", "8a"], a: 0, e: "Latus rectum chord through focus perpendicular to axis has length 4a.", t: "Parabola" },
        { q: "Centre and radius of circle (x - 2)^2 + (y + 3)^2 = 16 are:", o: ["(2, -3) and 4", "(-2, 3) and 16", "(2, 3) and 4", "(-2, -3) and 8"], a: 0, e: "Comparing with (x-h)^2 + (y-k)^2 = r^2 gives centre (2, -3) and r = 4.", t: "Circle" },
        { q: "In an ellipse x^2/a^2 + y^2/b^2 = 1 (a > b), the relation c^2 equals:", o: ["a^2 - b^2", "a^2 + b^2", "b^2 - a^2", "2ab"], a: 0, e: "Semi-focal distance c satisfies c^2 = a^2 - b^2.", t: "Ellipse" },
      ],
    },
    {
      ch: 12,
      title: "Introduction to Three Dimensional Geometry",
      hiTitle: "त्रिविमीय ज्यामिति का परिचय",
      mcqs: [
        { q: "How many octants do the three coordinate planes divide 3D space into?", o: ["8", "4", "6", "12"], a: 0, e: "Coordinate planes XY, YZ, ZX divide space into 8 octants.", t: "3D Coordinate System" },
        { q: "Distance between (0, 0, 0) and (2, 3, 6) is:", o: ["7", "11", "6", "5"], a: 0, e: "√(2^2 + 3^2 + 6^2) = √(4 + 9 + 36) = √49 = 7.", t: "3D Distance" },
        { q: "Any point on the Z-axis has coordinates of the form:", o: ["(0, 0, z)", "(x, 0, 0)", "(0, y, 0)", "(x, y, 0)"], a: 0, e: "On the Z-axis, both x and y coordinates are 0.", t: "Axes & Planes" },
        { q: "Midpoint of segment joining (1, 2, 3) and (3, 4, 5) is:", o: ["(2, 3, 4)", "(4, 6, 8)", "(1, 1, 1)", "(2, 2, 2)"], a: 0, e: "((1+3)/2, (2+4)/2, (3+5)/2) = (2, 3, 4).", t: "Section Formula" },
      ],
    },
    {
      ch: 13,
      title: "Limits and Derivatives",
      hiTitle: "सीमा और अवकलज",
      mcqs: [
        { q: "Evaluate lim (x → 0) [sin x / x] (x in radians):", o: ["1", "0", "∞", "-1"], a: 0, e: "Standard trigonometric limit: lim(x->0) sin(x)/x = 1.", t: "Standard Limits" },
        { q: "Derivative of sin x with respect to x is:", o: ["cos x", "-cos x", "sec^2 x", "-sin x"], a: 0, e: "d/dx (sin x) = cos x.", t: "Derivatives" },
        { q: "Value of lim (x → a) [(x^n - a^n) / (x - a)] is:", o: ["n a^(n-1)", "a^n", "n a^n", "(n-1)a^n"], a: 0, e: "Fundamental algebraic limit equals n a^(n-1).", t: "Algebraic Limits" },
        { q: "Derivative of e^x or a constant c respectively is:", o: ["e^x and 0", "0 and 1", "xe^(x-1) and c", "1 and 0"], a: 0, e: "d/dx(c) = 0; derivative of x^n is nx^(n-1).", t: "Basic Derivatives" },
      ],
    },
    {
      ch: 14,
      title: "Mathematical Reasoning",
      hiTitle: "गणितीय विवेचन",
      mcqs: [
        { q: "Contrapositive of the statement 'If p, then q' is:", o: ["If not q, then not p (~q → ~p)", "If q, then p", "If not p, then not q", "p and not q"], a: 0, e: "The contrapositive of p → q is ~q → ~p, which is logically equivalent to p → q.", t: "Implications" },
        { q: "Negation of the statement 'All students are present' is:", o: ["There exists at least one student who is not present", "No student is present", "All students are absent", "Some students are present"], a: 0, e: "Negation of universal quantifier 'All' is 'There exists at least one... not'.", t: "Negation & Quantifiers" },
        { q: "Compound statement 'p AND q' is true when:", o: ["Both p and q are true", "At least one is true", "Both are false", "Only p is true"], a: 0, e: "Conjunction (p ∧ q) is true iff both components are true.", t: "Connectives" },
        { q: "Converse of 'If p, then q' is:", o: ["If q, then p (q → p)", "If ~q, then ~p", "If ~p, then ~q", "p ↔ q"], a: 0, e: "Swapping hypothesis and conclusion yields the converse q → p.", t: "Converse" },
      ],
    },
    {
      ch: 15,
      title: "Statistics",
      hiTitle: "सांख्यिकी",
      mcqs: [
        { q: "Standard deviation (σ) is the positive square root of:", o: ["Variance (σ^2)", "Mean", "Median", "Mean deviation"], a: 0, e: "Standard deviation σ = √(Variance).", t: "Measures of Dispersion" },
        { q: "If every observation in a data set is increased by 5, its variance:", o: ["Remains unchanged", "Increases by 5", "Increases by 25", "Decreases by 5"], a: 0, e: "Variance is independent of change of origin (adding/subtracting a constant).", t: "Properties of Variance" },
        { q: "Coefficient of Variation (CV) is defined as:", o: ["(σ / x̄) × 100", "(x̄ / σ) × 100", "σ^2 / x̄", "Range / Mean"], a: 0, e: "CV = (Standard Deviation / Mean) × 100 measures relative variability.", t: "Coefficient of Variation" },
        { q: "Which measure of dispersion is simply (Max value - Min value)?", o: ["Range", "Variance", "Quartile deviation", "Mean deviation"], a: 0, e: "Range = L - S.", t: "Range" },
      ],
    },
    {
      ch: 16,
      title: "Probability",
      hiTitle: "प्रायिकता",
      mcqs: [
        { q: "For any two events A and B, P(A ∪ B) equals:", o: ["P(A) + P(B) - P(A ∩ B)", "P(A) + P(B)", "P(A) · P(B)", "1 - P(A)"], a: 0, e: "Addition theorem of probability: P(A ∪ B) = P(A) + P(B) - P(A ∩ B).", t: "Addition Theorem" },
        { q: "If A and B are mutually exclusive events, then P(A ∩ B) equals:", o: ["0", "1", "P(A)·P(B)", "0.5"], a: 0, e: "Mutually exclusive events cannot occur together: A ∩ B = ∅ => P(A ∩ B) = 0.", t: "Mutually Exclusive Events" },
        { q: "A fair die is thrown once. Probability of getting a prime number (2, 3, 5) is:", o: ["1/2", "1/3", "2/3", "1/6"], a: 0, e: "3 prime outcomes out of 6 => 3/6 = 1/2.", t: "Sample Space" },
        { q: "If P(E) = 0.37, then P(not E) is:", o: ["0.63", "0.37", "0.73", "1.37"], a: 0, e: "P(E') = 1 - P(E) = 1 - 0.37 = 0.63.", t: "Complementary Events" },
      ],
    },
  ],
  Biology: [
    { ch: 1, title: "The Living World", hiTitle: "जीव जगत", mcqs: [
      { q: "Who proposed the system of binomial nomenclature?", o: ["Carolus Linnaeus", "R.H. Whittaker", "Ernst Mayr", "Charles Darwin"], a: 0, e: "Linnaeus introduced two-part scientific naming (Genus + species).", t: "Taxonomy" },
      { q: "Which is the lowest and basic unit of biological classification?", o: ["Species", "Genus", "Family", "Kingdom"], a: 0, e: "Species is the lowest taxon with highest shared characteristics.", t: "Taxonomic Hierarchy" },
      { q: "Correct sequence of taxonomic categories from highest to lowest is:", o: ["Kingdom → Phylum → Class → Order → Family → Genus → Species", "Kingdom → Class → Order → Phylum → Genus → Species", "Phylum → Kingdom → Order → Family → Species", "Genus → Family → Order → Class"], a: 0, e: "KPCOFGS is the standard descending taxonomic hierarchy.", t: "Taxonomic Hierarchy" },
      { q: "ICBN stands for:", o: ["International Code for Botanical Nomenclature", "Indian Council of Bio-Nutrition", "International Committee of Biological Names", "Indian Code of Botany"], a: 0, e: "ICBN governs naming rules for plants.", t: "Nomenclature" },
    ]},
    { ch: 2, title: "Biological Classification", hiTitle: "जीव जगत का वर्गीकरण", mcqs: [
      { q: "Five-kingdom classification (Monera, Protista, Fungi, Plantae, Animalia) was proposed by:", o: ["R.H. Whittaker (1969)", "Carolus Linnaeus", "Aristotle", "Carl Woese"], a: 0, e: "Whittaker classified organisms into 5 kingdoms based on cell structure, body organisation and nutrition.", t: "Five Kingdoms" },
      { q: "All single-celled eukaryotes are placed under which kingdom?", o: ["Protista", "Monera", "Fungi", "Plantae"], a: 0, e: "Kingdom Protista includes unicellular eukaryotes (Amoeba, Euglena, Diatoms).", t: "Protista" },
      { q: "Cell wall of Fungi is mainly composed of:", o: ["Chitin and polysaccharides", "Cellulose only", "Peptidoglycan", "Silica"], a: 0, e: "Fungal cell walls contain chitin, whereas bacterial cell walls have peptidoglycan.", t: "Fungi" },
      { q: "Mycorrhiza is a symbiotic association between:", o: ["Fungi and roots of higher plants", "Algae and fungi", "Bacteria and viruses", "Mosses and rocks"], a: 0, e: "Fungi help absorb phosphorus/water and plants supply sugars.", t: "Symbiosis" },
    ]},
    { ch: 3, title: "Plant Kingdom", hiTitle: "वनस्पति जगत", mcqs: [
      { q: "Which plant group is known as 'Amphibians of the plant kingdom'?", o: ["Bryophytes", "Pteridophytes", "Gymnosperms", "Angiosperms"], a: 0, e: "Bryophytes live on soil/land but require water for sexual reproduction.", t: "Bryophytes" },
      { q: "Agar, used to grow microbes and in ice-creams, is obtained from:", o: ["Gelidium and Gracilaria (Red algae)", "Chlorella (Green algae)", "Laminaria", "Sphagnum"], a: 0, e: "Red algae Gelidium and Gracilaria yield commercial agar.", t: "Algae" },
      { q: "First terrestrial plants to possess vascular tissues (xylem & phloem) are:", o: ["Pteridophytes", "Bryophytes", "Thallophytes", "Fungi"], a: 0, e: "Pteridophytes (ferns) are the earliest vascular land plants.", t: "Pteridophytes" },
      { q: "Double fertilisation is a unique characteristic feature of:", o: ["Angiosperms", "Gymnosperms", "Bryophytes", "Pteridophytes"], a: 0, e: "Syngamy + triple fusion forming diploid zygote and triploid endosperm occurs only in Angiosperms.", t: "Angiosperms" },
    ]},
    { ch: 4, title: "Animal Kingdom", hiTitle: "प्राणि जगत", mcqs: [
      { q: "Water canal system (ostia → spongocoel → osculum) is characteristic of phylum:", o: ["Porifera (Sponges)", "Cnidaria", "Annelida", "Mollusca"], a: 0, e: "Poriferans possess a water transport/canal system lined by choanocytes.", t: "Porifera" },
      { q: "Which is the largest phylum of Animalia, featuring jointed appendages?", o: ["Arthropoda", "Mollusca", "Chordata", "Annelida"], a: 0, e: "Over two-thirds of all named species are Arthropods (insects, crabs, spiders).", t: "Arthropoda" },
      { q: "Malpighian tubules in insects perform:", o: ["Excretion", "Respiration", "Circulation", "Digestion"], a: 0, e: "Malpighian tubules remove nitrogenous wastes in arthropods.", t: "Excretion in Invertebrates" },
      { q: "Water vascular system (tube feet) is found in:", o: ["Echinodermata", "Porifera", "Platyhelminthes", "Mammalia"], a: 0, e: "Starfish and echinoderms use a water vascular system for locomotion and feeding.", t: "Echinodermata" },
    ]},
    { ch: 5, title: "Morphology of Flowering Plants", hiTitle: "पुष्पी पादपों की आकारिकी", mcqs: [
      { q: "Pneumatophores (respiratory roots) are found in plants growing in swampy areas like:", o: ["Rhizophora (Mangroves)", "Banyan", "Carrot", "Maize"], a: 0, e: "Pneumatophores grow vertically upwards to obtain oxygen for respiration.", t: "Root Modifications" },
      { q: "Arrangement of veins and veinlets in the lamina of a leaf is termed:", o: ["Venation", "Phyllotaxy", "Aestivation", "Placentation"], a: 0, e: "Reticulate venation is typical of dicots; parallel venation of monocots.", t: "Leaf" },
      { q: "Arrangement of ovules within the ovary is called:", o: ["Placentation", "Aestivation", "Phyllotaxy", "Inflorescence"], a: 0, e: "Marginal, axile, parietal, free central and basal are types of placentation.", t: "Flower" },
      { q: "In epigynous flowers (e.g. guava, cucumber), the ovary is:", o: ["Inferior", "Superior", "Half-inferior", "Absent"], a: 0, e: "Thalamus encloses the ovary completely; floral parts arise above it.", t: "Floral Symmetry & Ovary" },
    ]},
    { ch: 6, title: "Anatomy of Flowering Plants", hiTitle: "पुष्पी पादपों का शारीर", mcqs: [
      { q: "Water-conducting elements of xylem in angiosperms are:", o: ["Tracheids and Vessels", "Sieve tubes", "Companion cells", "Collenchyma"], a: 0, e: "Tracheids and vessels transport water and minerals from roots to leaves.", t: "Complex Tissues" },
      { q: "In monocot stem, vascular bundles are:", o: ["Conjoint, collateral and closed (no cambium)", "Open with cambium", "Radial", "Arranged in a single ring only"], a: 0, e: "Monocot stems lack cambium (closed) and hence show no secondary growth.", t: "Stems" },
      { q: "Casparian strips made of waxy suberin are found in which layer of roots?", o: ["Endodermis", "Epidermis", "Pericycle", "Pith"], a: 0, e: "Endodermal cells possess suberin Casparian strips regulating radial water entry.", t: "Root Anatomy" },
      { q: "Bulliform cells found in grass leaves help in:", o: ["Rolling/uncurling leaves to minimize water loss", "Photosynthesis only", "Pollination", "Root hair formation"], a: 0, e: "Flaccid bulliform cells curl leaves inward during water stress.", t: "Leaf Anatomy" },
    ]},
    { ch: 7, title: "Structural Organisation in Animals", hiTitle: "प्राणियों में संरचनात्मक संगठन", mcqs: [
      { q: "Which muscle tissue is involuntary and shows intercalated discs?", o: ["Cardiac muscle", "Skeletal muscle", "Smooth muscle", "Areolar tissue"], a: 0, e: "Cardiac muscles in the heart are involuntary, branched and joined by intercalated discs.", t: "Animal Tissues" },
      { q: "Tendons connect:", o: ["Skeletal muscle to bone", "Bone to bone", "Cartilage to skin", "Neuron to muscle"], a: 0, e: "Tendons join muscle to bone; ligaments join bone to bone.", t: "Connective Tissue" },
      { q: "Which blood cells are responsible for oxygen transport via haemoglobin?", o: ["Erythrocytes (RBCs)", "Leukocytes (WBCs)", "Platelets", "Adipocytes"], a: 0, e: "RBCs contain haemoglobin to transport O2.", t: "Fluid Connective Tissue" },
      { q: "In frogs, cutaneous respiration takes place through:", o: ["Moist skin (especially during hibernation/water)", "Lungs only", "Gills", "Buccal cavity only"], a: 0, e: "Frogs respire through moist skin in water and during hibernation/aestivation.", t: "Frog Anatomy" },
    ]},
    { ch: 8, title: "Cell: The Unit of Life", hiTitle: "कोशिका: जीवन की इकाई", mcqs: [
      { q: "Fluid mosaic model of plasma membrane was proposed by:", o: ["Singer and Nicolson (1972)", "Robert Hooke", "Schwann and Schleiden", "Camillo Golgi"], a: 0, e: "Describes quasi-fluid lipid bilayer enabling lateral protein movement.", t: "Plasma Membrane" },
      { q: "Type of ribosomes present in eukaryotic cytoplasm (and prokaryotes respectively) are:", o: ["80S (eukaryotes) and 70S (prokaryotes)", "70S and 80S", "50S and 30S", "90S and 60S"], a: 0, e: "Eukaryotic cytoplasmic ribosomes are 80S; prokaryotic & organellar are 70S.", t: "Ribosomes" },
      { q: "Which organelle is called the 'suicidal bag' of the cell?", o: ["Lysosome", "Golgi apparatus", "Peroxisome", "Centrosome"], a: 0, e: "Lysosomes contain hydrolytic enzymes capable of digesting cellular macromolecules.", t: "Endomembrane System" },
      { q: "Which two cell organelles possess their own circular DNA and 70S ribosomes?", o: ["Mitochondria and Chloroplasts", "Golgi and ER", "Lysosome and Vacuole", "Nucleolus and Ribosome"], a: 0, e: "Mitochondria and plastids are semi-autonomous organelles with own DNA.", t: "Semi-autonomous Organelles" },
    ]},
    { ch: 9, title: "Biomolecules", hiTitle: "जैव अणु", mcqs: [
      { q: "Most abundant protein in the entire biosphere is:", o: ["RuBisCO", "Collagen", "Haemoglobin", "Insulin"], a: 0, e: "RuBisCO is most abundant in the biosphere; Collagen is most abundant in animals.", t: "Proteins" },
      { q: "Adjacent amino acids in a polypeptide chain are linked by:", o: ["Peptide bond (-CO-NH-)", "Glycosidic bond", "Phosphodiester bond", "Ionic bond"], a: 0, e: "Dehydration between -COOH and -NH2 forms a peptide bond.", t: "Chemical Bonds" },
      { q: "Competitive enzyme inhibitor resembles:", o: ["The substrate in molecular structure", "The product only", "Inorganic salt", "Co-enzyme ATP"], a: 0, e: "It competes with substrate for the enzyme's active site (e.g. malonate for succinate dehydrogenase).", t: "Enzymes" },
      { q: "DNA nucleotides are joined together along a strand by:", o: ["3'–5' phosphodiester bonds", "Peptide bonds", "Disulphide bridges", "Hydrogen bonds"], a: 0, e: "Phosphodiester bonds form the sugar-phosphate backbone.", t: "Nucleic Acids" },
    ]},
    { ch: 10, title: "Cell Cycle and Cell Division", hiTitle: "कोशिका चक्र और कोशिका विभाजन", mcqs: [
      { q: "DNA replication takes place during which phase of interphase?", o: ["S phase (Synthesis phase)", "G1 phase", "G2 phase", "M phase"], a: 0, e: "During S phase, DNA content doubles from 2C to 4C while chromosome number stays 2n.", t: "Interphase" },
      { q: "Crossing over (recombination) occurs during which stage of Meiosis I?", o: ["Pachytene of Prophase I", "Leptotene", "Zygotene", "Metaphase II"], a: 0, e: "Recombinase-mediated crossing over between non-sister chromatids occurs in Pachytene.", t: "Meiosis I" },
      { q: "At which stage of mitosis are chromosomes best studied for morphology, aligning at equator?", o: ["Metaphase", "Prophase", "Anaphase", "Telophase"], a: 0, e: "Chromosomes are maximally condensed and aligned on the metaphase plate.", t: "Mitosis" },
      { q: "Splitting of centromere and separation of sister chromatids occur in:", o: ["Anaphase (and Anaphase II)", "Anaphase I", "Metaphase", "Prophase"], a: 0, e: "Centromeres divide in mitotic Anaphase and meiotic Anaphase II.", t: "Cell Division" },
    ]},
    { ch: 11, title: "Transport in Plants", hiTitle: "पौधों में परिवहन", mcqs: [
      { q: "Water potential (Ψ_w) of pure water at standard temperature and atmospheric pressure is:", o: ["Zero (0)", "Positive", "-10 bar", "-100 Pa"], a: 0, e: "Pure water has the maximum water potential, taken as zero.", t: "Water Potential" },
      { q: "Loss of liquid water droplets from leaf margins through hydathodes is called:", o: ["Guttation", "Transpiration", "Imbibition", "Plasmolysis"], a: 0, e: "Guttation occurs at night/early morning due to positive root pressure.", t: "Guttation" },
      { q: "According to Munch's pressure flow hypothesis, translocation in phloem is:", o: ["Bidirectional (source to sink)", "Unidirectional upward only", "Passive in dead xylem", "Driven by root hairs alone"], a: 0, e: "Sugars move from source to sink along turgor pressure gradients (bidirectional seasonally).", t: "Phloem Transport" },
      { q: "Opening and closing of stomata is controlled by changes in turgidity of:", o: ["Guard cells", "Subsidiary cells", "Lenticels", "Xylem vessels"], a: 0, e: "K+ influx increases turgor in guard cells, opening the stomatal pore.", t: "Transpiration" },
    ]},
    { ch: 12, title: "Mineral Nutrition", hiTitle: "खनिज पोषण", mcqs: [
      { q: "Technique of growing plants in a defined nutrient solution without soil is:", o: ["Hydroponics", "Aeroponics only", "Vernalisation", "Tissue culture"], a: 0, e: "Julius von Sachs demonstrated hydroponics for identifying essential mineral elements.", t: "Hydroponics" },
      { q: "Central metal atom present in the ring of Chlorophyll molecule is:", o: ["Magnesium (Mg)", "Iron (Fe)", "Copper (Cu)", "Zinc (Zn)"], a: 0, e: "Chlorophyll has a porphyrin ring with Mg2+ at its centre.", t: "Macronutrients" },
      { q: "Enzyme responsible for biological nitrogen fixation in Rhizobium root nodules is:", o: ["Nitrogenase (protected by leghaemoglobin)", "RuBisCO", "Amylase", "Catalase"], a: 0, e: "Nitrogenase converts N2 to NH3; leghaemoglobin acts as an oxygen scavenger.", t: "Nitrogen Fixation" },
      { q: "Which bacteria oxidize ammonia to nitrite and nitrite to nitrate (nitrification)?", o: ["Nitrosomonas and Nitrobacter", "Rhizobium and Azotobacter", "Pseudomonas", "Clostridium"], a: 0, e: "Nitrosomonas: NH3 -> NO2-; Nitrobacter: NO2- -> NO3-.", t: "Nitrogen Cycle" },
    ]},
    { ch: 13, title: "Photosynthesis in Higher Plants", hiTitle: "उच्च पादपों में प्रकाश संश्लेषण", mcqs: [
      { q: "Light reaction of photosynthesis takes place in:", o: ["Grana / Thylakoid membranes of chloroplast", "Stroma", "Mitochondrial matrix", "Cytoplasm"], a: 0, e: "Light reaction (ATP & NADPH synthesis + O2 evolution) occurs in thylakoids; Calvin cycle in stroma.", t: "Site of Photosynthesis" },
      { q: "First stable product of C3 cycle (Calvin cycle) and C4 cycle respectively are:", o: ["3-PGA (3C) and OAA (4C)", "OAA and RuBP", "Glucose and Sucrose", "Pyruvate and Citrate"], a: 0, e: "Calvin cycle forms 3-phosphoglyceric acid; Hatch–Slack C4 pathway forms oxaloacetic acid.", t: "C3 & C4 Pathways" },
      { q: "Kranz anatomy in leaves is a special adaptation of:", o: ["C4 plants (e.g. Maize, Sugarcane)", "C3 plants", "Hydrophytes", "Bryophytes"], a: 0, e: "Wreath-like bundle sheath cells around vascular bundles minimize photorespiration.", t: "C4 Plants" },
      { q: "Oxygen evolved during photosynthesis comes from:", o: ["Photolysis of Water (H2O)", "Carbon dioxide (CO2)", "Chlorophyll", "Glucose"], a: 0, e: "Van Niel proved O2 comes from splitting of H2O, not CO2.", t: "Photolysis" },
    ]},
    { ch: 14, title: "Respiration in Plants", hiTitle: "पादप में श्वसन", mcqs: [
      { q: "Glycolysis (EMP pathway) takes place in the:", o: ["Cytoplasm", "Mitochondrial matrix", "Inner mitochondrial membrane", "Chloroplast"], a: 0, e: "Glycolysis converts 1 glucose to 2 pyruvates in cytoplasm of all living cells.", t: "Glycolysis" },
      { q: "Krebs cycle (Citric Acid cycle) occurs inside:", o: ["Mitochondrial matrix", "Cytoplasm", "Nucleus", "Golgi body"], a: 0, e: "Pyruvate oxidation and Krebs cycle enzymes reside in the mitochondrial matrix.", t: "Krebs Cycle" },
      { q: "Final electron acceptor at the end of mitochondrial Electron Transport System (ETS) is:", o: ["Molecular Oxygen (O2)", "NAD+", "FAD", "Cytochrome c"], a: 0, e: "O2 accepts electrons and protons to form metabolic water.", t: "ETS" },
      { q: "Respiratory Quotient (RQ) for carbohydrates is:", o: ["1.0", "0.7", "0.9", "Zero"], a: 0, e: "RQ = CO2 evolved / O2 consumed = 6/6 = 1 for glucose.", t: "Respiratory Quotient" },
    ]},
    { ch: 15, title: "Plant Growth and Development", hiTitle: "पादप वृद्धि एवं परिवर्धन", mcqs: [
      { q: "Which plant hormone is gaseous and promotes fruit ripening?", o: ["Ethylene", "Auxin", "Gibberellin", "Cytokinin"], a: 0, e: "Ethylene (C2H4) hastens ripening of fruits and abscission.", t: "Plant Growth Regulators" },
      { q: "Hormone known as 'stress hormone' that induces stomatal closure during drought is:", o: ["Abscisic acid (ABA)", "Auxin (IAA)", "Gibberellic acid", "Kinetin"], a: 0, e: "ABA increases plant tolerance to stresses and promotes seed dormancy.", t: "ABA" },
      { q: "Which PGR promotes cell division (cytokinesis) and delays leaf senescence?", o: ["Cytokinin", "Ethylene", "ABA", "Coumarin"], a: 0, e: "Cytokinins promote cell division and counter apical dominance.", t: "Cytokinins" },
      { q: "Promotion of flowering in plants by exposure to low temperature is termed:", o: ["Vernalisation", "Photoperiodism", "Bolting", "Parthenocarpy"], a: 0, e: "Vernalisation uses cold treatment to induce early flowering in winter crops.", t: "Vernalisation" },
    ]},
    { ch: 16, title: "Digestion and Absorption", hiTitle: "पाचन एवं अवशोषण", mcqs: [
      { q: "Bile juice produced by the liver helps in digestion primarily by:", o: ["Emulsification of fats and activating lipases", "Digesting starch", "Hydrolysing proteins directly", "Secreting HCl"], a: 0, e: "Bile contains no digestive enzymes; bile salts emulsify large fat droplets.", t: "Digestive Glands" },
      { q: "Salivary amylase (ptyalin) initiates digestion of starch in the mouth at pH:", o: ["6.8 (converting ~30% starch to maltose)", "1.8", "8.5", "3.0"], a: 0, e: "Salivary amylase acts optimally at pH ~6.8.", t: "Oral Digestion" },
      { q: "Parietal (oxyntic) cells of gastric glands secrete:", o: ["HCl and Castle's Intrinsic Factor", "Pepsinogen", "Mucus", "Trypsin"], a: 0, e: "Intrinsic factor is essential for Vitamin B12 absorption in ileum.", t: "Gastric Juice" },
      { q: "Normal dental formula of an adult human is:", o: ["2123 / 2123 (32 teeth)", "2102 / 2102", "2122 / 2122", "3142 / 3143"], a: 0, e: "2 incisors, 1 canine, 2 premolars, 3 molars per quadrant = 32 teeth.", t: "Dentition" },
    ]},
    { ch: 17, title: "Breathing and Exchange of Gases", hiTitle: "श्वसन और गैसों का विनिमय", mcqs: [
      { q: "How is majority (~70%) of CO2 transported in human blood?", o: ["As bicarbonate ions (HCO3-)", "Dissolved in plasma", "As carbaminohaemoglobin", "Bound to platelets"], a: 0, e: "~70% as HCO3-, ~20–25% as carbaminohaemoglobin, ~7% dissolved in plasma.", t: "Gas Transport" },
      { q: "Volume of air inspired or expired during a normal breath (Tidal Volume) in humans is:", o: ["~500 mL", "1100 mL", "2500 mL", "4500 mL"], a: 0, e: "Tidal Volume (TV) ≈ 500 mL (~6000–8000 mL/min).", t: "Respiratory Volumes" },
      { q: "Shape of the Oxygen–Haemoglobin dissociation curve is:", o: ["Sigmoid (S-shaped)", "Linear", "Hyperbolic", "Parabolic"], a: 0, e: "Cooperative binding of O2 to the 4 haem groups yields a sigmoid curve.", t: "O2 Dissociation Curve" },
      { q: "Respiratory rhythm centre in humans is located in:", o: ["Medulla oblongata", "Cerebellum", "Hypothalamus", "Spinal cord"], a: 0, e: "Medulla houses the primary respiratory rhythm centre; pons has pneumotaxic centre.", t: "Regulation of Respiration" },
    ]},
    { ch: 18, title: "Body Fluids and Circulation", hiTitle: "शरीर द्रव तथा परिसंचरण", mcqs: [
      { q: "Which structure is called the natural pacemaker of the human heart?", o: ["Sinoatrial Node (SA Node)", "Atrioventricular Node (AV Node)", "Bundle of His", "Purkinje fibres"], a: 0, e: "SA node in upper right atrium initiates rhythmic action potentials (70–75/min).", t: "Cardiac Conduction" },
      { q: "In an ECG, the QRS complex represents:", o: ["Depolarisation of ventricles", "Depolarisation of atria", "Repolarisation of ventricles", "Atrial relaxation"], a: 0, e: "P wave = atrial depolarisation; QRS = ventricular depolarisation; T = ventricular repolarisation.", t: "ECG" },
      { q: "Which blood group is the universal donor and universal recipient respectively (ABO)?", o: ["O (donor) and AB (recipient)", "AB and O", "A and B", "B and O"], a: 0, e: "Group O RBCs lack A/B antigens; AB plasma lacks anti-A/anti-B antibodies.", t: "Blood Groups" },
      { q: "Normal cardiac output in a healthy human (stroke volume 70 mL × 72 beats/min) is:", o: ["~5 Litres/minute (5040 mL)", "1 Litre/min", "10 Litres/min", "2.5 Litres/min"], a: 0, e: "Cardiac output = Stroke volume × Heart rate ≈ 5000 mL/min.", t: "Cardiac Cycle" },
    ]},
    { ch: 19, title: "Excretory Products and their Elimination", hiTitle: "उत्सर्जी उत्पाद एवं उनका निष्कासन", mcqs: [
      { q: "Functional unit of the mammalian kidney is:", o: ["Nephron", "Neuron", "Alveolus", "Sarcomere"], a: 0, e: "Each human kidney contains about 1 million nephrons.", t: "Nephron" },
      { q: "Counter-current mechanism in Loop of Henle and vasa recta helps to:", o: ["Concentrate urine", "Filter blood proteins", "Secrete glucose", "Increase pH only"], a: 0, e: "Maintains high medullary osmolarity (up to 1200 mOsmol/L) to concentrate urine.", t: "Urine Concentration" },
      { q: "Hormone ADH (Vasopressin) promotes:", o: ["Reabsorption of water from DCT and collecting duct", "Excretion of glucose", "Breakdown of urea", "RBC destruction"], a: 0, e: "Deficiency of ADH leads to Diabetes Insipidus (excess dilute urine).", t: "Kidney Regulation" },
      { q: "Main nitrogenous waste excreted by bony fishes, mammals and birds respectively:", o: ["Ammonia, Urea, Uric acid", "Urea, Ammonia, Uric acid", "Uric acid, Urea, Ammonia", "Urea, Uric acid, Ammonia"], a: 0, e: "Ammonotelic (aquatic/bony fish), Ureotelic (mammals), Uricotelic (birds/reptiles).", t: "Nitrogenous Wastes" },
    ]},
    { ch: 20, title: "Locomotion and Movement", hiTitle: "गमन एवं संचलन", mcqs: [
      { q: "Functional unit of contraction in a myofibril (between two Z-lines) is:", o: ["Sarcomere", "Fascicle", "Sarcolemma", "Myoglobin"], a: 0, e: "During contraction, Z-lines are pulled closer and I-band shortens while A-band stays constant.", t: "Muscle Contraction" },
      { q: "Which ion is released from sarcoplasmic reticulum to trigger muscle contraction?", o: ["Calcium ions (Ca2+)", "Sodium ions", "Chloride ions", "Iron ions"], a: 0, e: "Ca2+ binds to troponin-C, exposing myosin-binding sites on actin.", t: "Sliding Filament Theory" },
      { q: "Total number of bones in an adult human skeleton is:", o: ["206", "208", "300", "180"], a: 0, e: "80 axial bones + 126 appendicular bones = 206 bones.", t: "Skeletal System" },
      { q: "Ball and socket synovial joint is found at:", o: ["Shoulder (humerus–pectoral girdle) and Hip", "Knee only", "Skull sutures", "Between atlas and axis"], a: 0, e: "Allows multi-axial free rotation.", t: "Joints" },
    ]},
    { ch: 21, title: "Neural Control and Coordination", hiTitle: "तंत्रिकीय नियंत्रण एवं समन्वय", mcqs: [
      { q: "Myelin sheath around axons in the Peripheral Nervous System is formed by:", o: ["Schwann cells", "Astrocytes", "Microglia", "Nissl's granules"], a: 0, e: "Gaps between adjacent myelin sheaths are called Nodes of Ranvier.", t: "Neuron Structure" },
      { q: "During resting potential across an axonal membrane, the inside is negatively charged due to:", o: ["Na+/K+ pump (3 Na+ out, 2 K+ in) and negative proteins", "Free Ca2+ influx", "Equal Cl- inside", "Myelin breakdown"], a: 0, e: "Axoplasm is rich in K+ and negatively charged proteins (~ -70 mV).", t: "Nerve Impulse" },
      { q: "Part of brain controlling body temperature, hunger and thirst is:", o: ["Hypothalamus", "Cerebellum", "Medulla", "Corpus callosum"], a: 0, e: "Hypothalamus contains thermoregulatory, hunger and satiety centres.", t: "Human Brain" },
      { q: "Organ of Corti, responsible for hearing, is located inside:", o: ["Cochlea of internal ear", "Semicircular canals", "Tympanic membrane", "Eustachian tube"], a: 0, e: "Hair cells on the basilar membrane of Organ of Corti transduce sound vibrations.", t: "Sensory Organs" },
    ]},
    { ch: 22, title: "Chemical Coordination and Integration", hiTitle: "रासायनिक समन्वय तथा एकीकरण", mcqs: [
      { q: "Which hormone lowers blood glucose levels by promoting cellular glucose uptake & glycogenesis?", o: ["Insulin (β-cells of Islets of Langerhans)", "Glucagon (α-cells)", "Adrenaline", "Cortisol"], a: 0, e: "Insulin is hypoglycaemic; Glucagon is hyperglycaemic.", t: "Endocrine Pancreas" },
      { q: "Iodine is essential for synthesis of which hormone?", o: ["Thyroxine (T4 / T3) from thyroid gland", "Parathormone", "Melatonin", "Oxytocin"], a: 0, e: "Iodine deficiency causes enlargement of thyroid gland (simple goitre).", t: "Thyroid Gland" },
      { q: "Which hormones are called 'emergency hormones' (fight or flight)?", o: ["Adrenaline and Noradrenaline (Adrenal medulla)", "Insulin and Glucagon", "Thyroxine", "Prolactin"], a: 0, e: "Catecholamines increase alertness, heart rate and respiratory rate in stress.", t: "Adrenal Gland" },
      { q: "Oxytocin and Vasopressin (ADH) are synthesized in hypothalamus and released by:", o: ["Posterior pituitary (Neurohypophysis)", "Anterior pituitary", "Pineal gland", "Thymus"], a: 0, e: "Neurohypophysis stores and releases hypothalamic hormones oxytocin and ADH.", t: "Pituitary Gland" },
    ]},
  ],
};

const CLASS_12_SYLLABUS_BANK: Record<SeniorSubjectKey, SeniorChapterSpec[]> = {
  Physics: [
    { ch: 1, title: "Electric Charges and Fields", hiTitle: "वैद्युत आवेश तथा क्षेत्र", mcqs: [
      { q: "SI unit of electric flux Φ_E is:", o: ["N·m^2 / C (or V·m)", "N / C", "C / m^2", "J / C"], a: 0, e: "Φ_E = E · A => (N/C) · m^2 = N·m^2/C.", t: "Gauss's Law" },
      { q: "Electric field intensity inside a charged spherical conducting shell is:", o: ["Zero", "kQ / r^2", "kQ / R", "Infinite"], a: 0, e: "By Gauss's law, enclosed charge q_in = 0 inside the hollow conductor, so E = 0.", t: "Gauss's Law Applications" },
      { q: "Electric field on the axial line vs equatorial line of a short electric dipole at distance r have ratio:", o: ["2 : 1", "1 : 2", "4 : 1", "1 : 1"], a: 0, e: "E_axial = 2kp/r^3 and E_equatorial = kp/r^3.", t: "Electric Dipole" },
      { q: "SI unit of electric permittivity of free space ε_0 is:", o: ["C^2 N^-1 m^-2", "N m^2 C^-2", "N / C", "Volt / m"], a: 0, e: "From F = q1 q2 / (4πε_0 r^2), ε_0 has unit C^2 N^-1 m^-2.", t: "Coulomb's Law" },
    ]},
    { ch: 2, title: "Electrostatic Potential and Capacitance", hiTitle: "स्थिरवैद्युत विभव तथा धारिता", mcqs: [
        { q: "Work done in moving a charge q along an equipotential surface is:", o: ["Zero", "qV", "qE", "Infinite"], a: 0, e: "Potential difference ΔV = 0 between any two points on an equipotential surface, so W = qΔV = 0.", t: "Equipotential Surface" },
        { q: "Equivalent capacitance when two capacitors C1 and C2 are connected in parallel is:", o: ["C1 + C2", "C1C2 / (C1 + C2)", "1/C1 + 1/C2", "√(C1 C2)"], a: 0, e: "In parallel, charges add up while V is same: C_eq = C1 + C2.", t: "Capacitor Combinations" },
        { q: "Inserting a dielectric slab of constant K between plates of an isolated charged capacitor changes capacitance C to:", o: ["K · C (increases K times)", "C / K", "Unchanged", "Zero"], a: 0, e: "C' = K ε_0 A / d = K C.", t: "Dielectrics" },
        { q: "Energy stored in a capacitor of capacitance C charged to potential V is:", o: ["(1/2)CV^2", "CV^2", "CV", "(1/2)C^2 V"], a: 0, e: "U = (1/2)CV^2 = Q^2 / (2C) = (1/2)QV.", t: "Energy in Capacitor" },
    ]},
    { ch: 3, title: "Current Electricity", hiTitle: "विद्युत धारा", mcqs: [
      { q: "Kirchhoff's Junction Rule (First Law) and Loop Rule (Second Law) represent conservation of:", o: ["Charge and Energy respectively", "Energy and Charge", "Momentum and Mass", "Mass and Voltage"], a: 0, e: "ΣI = 0 follows charge conservation; ΣΔV = 0 follows energy conservation.", t: "Kirchhoff's Laws" },
      { q: "With increase in temperature, electrical resistivity of a metallic conductor vs semiconductor:", o: ["Increases for metals, decreases for semiconductors", "Decreases for both", "Increases for both", "Unchanged"], a: 0, e: "Metals suffer more collisions (α > 0); semiconductors generate more charge carriers (α < 0).", t: "Resistivity & Temperature" },
      { q: "Wheatstone bridge is balanced (zero galvanometer current) when:", o: ["R1 / R2 = R3 / R4", "R1 + R2 = R3 + R4", "R1·R2 = R3·R4", "R1 = R2 = 0"], a: 0, e: "Balance condition P/Q = R/S gives zero potential difference across galvanometer.", t: "Wheatstone Bridge" },
      { q: "Why is a potentiometer preferred over a voltmeter for measuring EMF of a cell?", o: ["It draws no current at null point", "It draws large current", "It is cheaper", "It has zero resistance"], a: 0, e: "At null balance, potentiometer measures true open-circuit EMF without current drop.", t: "Potentiometer" },
    ]},
    { ch: 4, title: "Moving Charges and Magnetism", hiTitle: "गतिमान आवेश और चुंबकत्व", mcqs: [
      { q: "SI unit of magnetic field B is:", o: ["Tesla (Wb/m^2)", "Weber", "Henry", "Gauss only"], a: 0, e: "1 Tesla = 1 N/(A·m) = 1 Wb/m^2 = 10^4 Gauss.", t: "Magnetic Force" },
      { q: "A charged particle enters perpendicular to a uniform magnetic field B. Its path is:", o: ["Circular (radius r = mv/qB)", "Parabolic", "Straight line", "Elliptical"], a: 0, e: "Magnetic force q(v × B) is always perpendicular to v, providing centripetal force.", t: "Motion in Magnetic Field" },
      { q: "To convert a galvanometer into an ammeter, we connect:", o: ["A low resistance (shunt) in parallel", "A high resistance in series", "A capacitor in parallel", "A coil in series"], a: 0, e: "Low shunt in parallel bypasses bulk current; high series resistor makes a voltmeter.", t: "Galvanometer Conversion" },
      { q: "Two parallel wires carrying current in the same direction:", o: ["Attract each other", "Repel each other", "Exert no force", "Rotate"], a: 0, e: "Same-direction parallel currents attract; opposite currents repel.", t: "Force Between Currents" },
    ]},
    { ch: 5, title: "Magnetism and Matter", hiTitle: "चुंबकत्व एवं द्रव्य", mcqs: [
      { q: "Which magnetic material is weakly repelled by a magnet (negative susceptibility χ)?", o: ["Diamagnetic (e.g. Bismuth, Copper, Water)", "Paramagnetic", "Ferromagnetic", "Ferrite"], a: 0, e: "Diamagnets have small negative χ; paramagnets have small positive χ; ferromagnets have very large positive χ.", t: "Magnetic Materials" },
      { q: "Curie temperature is the temperature above which a ferromagnetic substance becomes:", o: ["Paramagnetic", "Diamagnetic", "Superconducting", "Non-conductive"], a: 0, e: "Thermal agitation destroys domain alignment above T_c, making it paramagnetic.", t: "Curie Law" },
      { q: "Angle of dip (inclination) at Earth's magnetic poles and magnetic equator respectively are:", o: ["90° and 0°", "0° and 90°", "45° and 45°", "180° and 0°"], a: 0, e: "Field lines are vertical at poles (δ = 90°) and horizontal at equator (δ = 0°).", t: "Earth's Magnetism" },
      { q: "SI unit of magnetic dipole moment is:", o: ["A·m^2 (or J/T)", "Tesla", "Weber/m", "A/m"], a: 0, e: "M = I · A => Ampere × m^2.", t: "Magnetic Dipole" },
    ]},
    { ch: 6, title: "Electromagnetic Induction", hiTitle: "वैद्युतचुंबकीय प्रेरण", mcqs: [
      { q: "Lenz's law gives the direction of induced EMF and is a consequence of conservation of:", o: ["Energy", "Charge", "Angular momentum", "Mass"], a: 0, e: "Induced current opposes the change in magnetic flux producing it, preserving energy.", t: "Lenz's Law" },
      { q: "SI unit of self-inductance (L) and mutual inductance (M) is:", o: ["Henry (H)", "Weber (Wb)", "Tesla (T)", "Farad (F)"], a: 0, e: "1 Henry = 1 Wb/A = 1 V·s/A.", t: "Inductance" },
      { q: "Faraday's law states induced EMF e equals:", o: ["-dΦ_B / dt", "Φ_B · t", "B · I", "dI / dt only"], a: 0, e: "Induced EMF equals negative time rate of change of magnetic flux.", t: "Faraday's Law" },
      { q: "Magnetic energy stored in an inductor of inductance L carrying current I is:", o: ["(1/2)L I^2", "L I", "(1/2)L^2 I", "L I^2"], a: 0, e: "U_B = (1/2)L I^2.", t: "Energy in Inductor" },
    ]},
    { ch: 7, title: "Alternating Current", hiTitle: "प्रत्यावर्ती धारा", mcqs: [
      { q: "Relation between peak voltage V_0 and RMS voltage V_rms for sinusoidal AC is:", o: ["V_rms = V_0 / √2 (≈ 0.707 V_0)", "V_rms = √2 V_0", "V_rms = V_0 / 2", "V_rms = 2V_0 / π"], a: 0, e: "Root-mean-square value of sin ωt over a cycle is 1/√2.", t: "RMS & Peak Values" },
      { q: "In a series LCR circuit at resonance, impedance Z is minimum and equals:", o: ["R (purely resistive, X_L = X_C)", "X_L + X_C", "Zero", "√(R^2 + X_L^2)"], a: 0, e: "At resonance ω_0 = 1/√(LC), X_L = X_C so Z = R and power factor cos φ = 1.", t: "LCR Resonance" },
      { q: "A transformer works on the principle of mutual induction and operates ONLY on:", o: ["Alternating Current (AC)", "Direct Current (DC)", "Static charge", "Both steady DC & AC"], a: 0, e: "Changing magnetic flux requires alternating current.", t: "Transformer" },
      { q: "Average power consumed in a purely inductive or purely capacitive AC circuit is:", o: ["Zero (wattless current)", "V_rms I_rms", "I_rms^2 X_L", "Infinite"], a: 0, e: "Phase difference φ = 90°, so P = V_rms I_rms cos 90° = 0.", t: "Power in AC" },
    ]},
    { ch: 8, title: "Electromagnetic Waves", hiTitle: "वैद्युतचुंबकीय तरंगें", mcqs: [
      { q: "Speed of electromagnetic waves in vacuum c equals:", o: ["1 / √(μ_0 ε_0) (≈ 3 × 10^8 m/s)", "√(μ_0 ε_0)", "μ_0 / ε_0", "ε_0 / μ_0"], a: 0, e: "Maxwell derived c = 1/√(μ_0 ε_0) = 3 × 10^8 m/s.", t: "Maxwell's Equations" },
      { q: "Which EM waves have the shortest wavelength and highest frequency?", o: ["Gamma rays", "X-rays", "Microwaves", "Radio waves"], a: 0, e: "Order of decreasing λ: Radio > Micro > IR > Visible > UV > X-rays > Gamma rays.", t: "EM Spectrum" },
      { q: "Maxwell introduced displacement current I_d equal to:", o: ["ε_0 (dΦ_E / dt)", "μ_0 (dΦ_B / dt)", "dQ/dt", "I · R"], a: 0, e: "Changing electric flux generates displacement current I_d = ε_0 dΦ_E/dt.", t: "Displacement Current" },
      { q: "Which EM radiation is used in remote controls and night-vision cameras?", o: ["Infrared rays", "Gamma rays", "X-rays", "Radio waves"], a: 0, e: "IR waves are used in TV remotes, thermal imaging and green houses.", t: "Uses of EM Waves" },
    ]},
    { ch: 9, title: "Ray Optics and Optical Instruments", hiTitle: "किरण प्रकाशिकी एवं प्रकाशिक यंत्र", mcqs: [
      { q: "Optical fibres work on the phenomenon of:", o: ["Total Internal Reflection (TIR)", "Diffraction", "Polarisation", "Scattering"], a: 0, e: "Light entering core (higher n) reflects totally at core-cladding boundary (i > i_c).", t: "Total Internal Reflection" },
      { q: "SI unit of Power of a lens (P = 1/f in metres) is:", o: ["Dioptre (D)", "Watt", "Candela", "Lumen"], a: 0, e: "Convex lens has positive power (+D); concave lens has negative power (-D).", t: "Power of Lens" },
      { q: "Blue colour of the clear sky is primarily due to:", o: ["Rayleigh scattering of light (I ∝ 1/λ^4)", "Refraction", "Total internal reflection", "Interference"], a: 0, e: "Shorter blue wavelength scatters much more strongly than longer red wavelength.", t: "Scattering" },
      { q: "Mirror formula relating object distance u, image distance v and focal length f is:", o: ["1/v + 1/u = 1/f", "1/v - 1/u = 1/f", "v + u = f", "uv = f^2"], a: 0, e: "Mirror equation: 1/v + 1/u = 1/f; Lens equation: 1/v - 1/u = 1/f.", t: "Mirrors & Lenses" },
    ]},
    { ch: 10, title: "Wave Optics", hiTitle: "तरंग प्रकाशिकी", mcqs: [
      { q: "In Young's double-slit experiment, fringe width β is given by:", o: ["λD / d", "λd / D", "Dd / λ", "λ / (Dd)"], a: 0, e: "β = λD/d; using blue light instead of red decreases β.", t: "Interference" },
      { q: "Which phenomenon proves that light waves are transverse in nature?", o: ["Polarisation", "Interference", "Diffraction", "Refraction"], a: 0, e: "Longitudinal waves cannot be polarised; only transverse waves undergo polarisation.", t: "Polarisation" },
      { q: "According to Brewster's law, when reflected and refracted rays are perpendicular, tan i_p equals:", o: ["Refractive index μ", "1 / μ", "sin μ", "μ^2"], a: 0, e: "At polarising angle i_p, μ = tan i_p and reflected light is completely plane-polarised.", t: "Brewster's Law" },
      { q: "Two coherent light sources must always have:", o: ["Same frequency and zero/constant phase difference", "Different frequencies", "High intensity only", "Unrelated phases"], a: 0, e: "Coherence requires constant phase relationship and identical frequency.", t: "Coherent Sources" },
    ]},
    { ch: 11, title: "Dual Nature of Radiation and Matter", hiTitle: "विकिरण तथा द्रव्य की द्वैत प्रकृति", mcqs: [
      { q: "In photoelectric effect, maximum kinetic energy of emitted photoelectrons depends linearly on:", o: ["Frequency of incident light (above threshold ν_0)", "Intensity of light", "Exposure time", "Area of plate"], a: 0, e: "Einstein's equation: K_max = hν - φ_0; intensity controls photocurrent, not K_max.", t: "Photoelectric Effect" },
      { q: "de Broglie wavelength λ of a particle of momentum p is:", o: ["h / p", "h · p", "p / h", "h / p^2"], a: 0, e: "λ = h / mv = h / √(2m q V).", t: "de Broglie Matter Waves" },
      { q: "Value of work function φ_0 is measured commonly in:", o: ["Electron-volt (eV)", "Volt", "Ampere", "Coulomb"], a: 0, e: "1 eV = 1.6 × 10^-19 J.", t: "Work Function" },
      { q: "Photoelectric effect demonstrates the:", o: ["Particle (photon) nature of light", "Wave nature only", "Polarisation", "Interference"], a: 0, e: "Instantaneous emission and frequency threshold confirm light travels in energy quanta hν.", t: "Photon Theory" },
    ]},
    { ch: 12, title: "Atoms", hiTitle: "परमाणु", mcqs: [
      { q: "Energy of electron in the nth Bohr orbit of hydrogen atom is:", o: ["-13.6 / n^2 eV", "-13.6 n^2 eV", "+13.6 / n eV", "-3.4 n eV"], a: 0, e: "Ground state (n=1): -13.6 eV; first excited state (n=2): -3.4 eV.", t: "Bohr's Atomic Model" },
      { q: "Bohr's quantisation condition states angular momentum L equals:", o: ["n h / (2π)", "n^2 h", "h / λ", "2π n h"], a: 0, e: "mvr = n h/(2π) for stationary orbits.", t: "Bohr Postulates" },
      { q: "Rutherford's alpha-particle scattering experiment led to the discovery of:", o: ["Atomic nucleus", "Neutron", "Electron", "Positron"], a: 0, e: "Large-angle deflection of a few α-particles proved positive charge is concentrated in a tiny nucleus.", t: "Rutherford Model" },
      { q: "Radius of the first Bohr orbit (Bohr radius a_0) of hydrogen is:", o: ["0.529 Å (0.0529 nm)", "1.5 Å", "5.29 Å", "0.1 Å"], a: 0, e: "r_n = 0.529 × n^2 Å.", t: "Bohr Radius" },
    ]},
    { ch: 13, title: "Nuclei", hiTitle: "नाभिक", mcqs: [
      { q: "Isotones are nuclei having the same:", o: ["Number of neutrons (N = A - Z)", "Number of protons (Z)", "Mass number (A)", "Charge density"], a: 0, e: "Isotopes = same Z; Isobars = same A; Isotones = same N.", t: "Nuclear Classification" },
      { q: "Mass defect Δm converts into nuclear binding energy according to Einstein's relation:", o: ["ΔE = Δm · c^2", "ΔE = Δm / c^2", "ΔE = (1/2)Δm c", "ΔE = Δm · g"], a: 0, e: "1 u (atomic mass unit) corresponds to ~931.5 MeV of energy.", t: "Mass-Energy & Binding Energy" },
      { q: "Energy released in the Sun and stars is produced by:", o: ["Nuclear fusion of hydrogen into helium", "Nuclear fission of uranium", "Chemical combustion", "Beta decay alone"], a: 0, e: "Thermonuclear proton–proton fusion powers the Sun.", t: "Fusion vs Fission" },
      { q: "Nuclear density is approximately:", o: ["Independent of mass number A (~2.3 × 10^17 kg/m^3)", "Proportional to A", "Inversely proportional to A", "Equal to water density"], a: 0, e: "Since R = R_0 A^(1/3), nuclear volume V ∝ A, making density ρ = M/V constant for all nuclei.", t: "Nuclear Size & Density" },
    ]},
    { ch: 14, title: "Semiconductor Electronics", hiTitle: "अर्धचालक इलेक्ट्रॉनिकी", mcqs: [
      { q: "In a p-type semiconductor (doped with trivalent impurity like Boron/Indium), majority carriers are:", o: ["Holes", "Electrons", "Neutrons", "Positrons"], a: 0, e: "Pentavalent dopants (P, As) yield n-type (electrons); trivalent dopants yield p-type (holes).", t: "Extrinsic Semiconductors" },
      { q: "A p–n junction diode acts as a rectifier because it conducts well only in:", o: ["Forward bias", "Reverse bias", "Breakdown only", "Zero bias"], a: 0, e: "In forward bias depletion barrier decreases allowing current; reverse bias blocks current.", t: "p-n Junction Rectifier" },
      { q: "Which special diode is always operated in reverse breakdown region as a voltage regulator?", o: ["Zener diode", "LED", "Photodiode", "Varactor"], a: 0, e: "Zener diode maintains a steady breakdown voltage V_Z across load.", t: "Zener Diode" },
      { q: "Output of a NAND gate is 0 (LOW) ONLY when:", o: ["All inputs are 1 (HIGH)", "All inputs are 0", "At least one input is 0", "Inputs are unequal"], a: 0, e: "Y = (A · B)' = 0 only when A = 1 and B = 1.", t: "Logic Gates" },
    ]},
    { ch: 15, title: "Communication Systems", hiTitle: "संचार व्यवस्था", mcqs: [
      { q: "Three basic elements of any communication system are:", o: ["Transmitter, Channel (Medium), Receiver", "Antenna, Battery, Fuse", "Modulator, Resistor, Diode", "CPU, RAM, Monitor"], a: 0, e: "Information travels from Transmitter through Channel to Receiver.", t: "Communication Elements" },
      { q: "Sky wave propagation via reflection from the ionosphere is used for frequencies:", o: ["3 MHz to 30 MHz (Shortwave)", "Above 100 GHz", "Below 10 Hz", "Visible light"], a: 0, e: "Frequencies > 30–40 MHz penetrate the ionosphere; 3–30 MHz reflect back.", t: "Wave Propagation" },
      { q: "Process of superimposing a low-frequency message signal onto a high-frequency carrier wave is:", o: ["Modulation", "Demodulation", "Amplification", "Attenuation"], a: 0, e: "Modulation (AM, FM, PM) makes practical antenna sizes possible and prevents signal mixing.", t: "Modulation" },
      { q: "Line-of-sight distance d_M between transmitting antenna (h_T) and receiving antenna (h_R) is:", o: ["√(2R h_T) + √(2R h_R)", "R (h_T + h_R)", "2πR", "h_T / h_R"], a: 0, e: "Radio horizon adds horizons of both antennas.", t: "Space Wave Range" },
    ]},
  ],
  Chemistry: [
    { ch: 1, title: "The Solid State", hiTitle: "ठोस अवस्था", mcqs: [
      { q: "Number of atoms per unit cell in Simple Cubic (SC), BCC and FCC lattices respectively are:", o: ["1, 2, 4", "1, 4, 2", "2, 4, 6", "1, 3, 6"], a: 0, e: "Z = 1 (SC), 2 (BCC), 4 (FCC).", t: "Unit Cells" },
      { q: "Which crystal defect decreases the density of the solid?", o: ["Schottky defect", "Frenkel defect", "Interstitial defect", "F-centre"], a: 0, e: "Equal number of cations and anions leave the lattice in Schottky defect, lowering density.", t: "Point Defects" },
      { q: "Packing efficiency of FCC / CCP crystal lattice is:", o: ["74%", "68%", "52.4%", "82%"], a: 0, e: "FCC = 74%, BCC = 68%, Simple Cubic = 52.4%.", t: "Packing Efficiency" },
      { q: "Which crystal shows BOTH Schottky and Frenkel defects?", o: ["AgBr", "NaCl", "ZnS", "KCl"], a: 0, e: "Silver bromide (AgBr) exhibits both Schottky and Frenkel defects.", t: "Ionic Solids" },
    ]},
    { ch: 2, title: "Solutions", hiTitle: "विलयन", mcqs: [
      { q: "Which of the following is NOT a colligative property?", o: ["Optical rotation / Refractive index", "Relative lowering of vapour pressure", "Elevation in boiling point", "Osmotic pressure"], a: 0, e: "Colligative properties depend solely on the number of solute particles, not their nature.", t: "Colligative Properties" },
      { q: "Henry's law (p = K_H x) relates solubility of a gas in liquid to:", o: ["Partial pressure of the gas above the liquid", "Viscosity of solvent", "Molar mass of vessel", "Surface area"], a: 0, e: "Higher partial pressure increases gas solubility; higher K_H means lower solubility.", t: "Henry's Law" },
      { q: "Ideal solutions obey Raoult's law over the entire range of concentration and have:", o: ["ΔH_mix = 0 and ΔV_mix = 0", "ΔH_mix > 0", "ΔV_mix < 0", "Azeotrope formation"], a: 0, e: "Ideal solutions show zero enthalpy and zero volume change on mixing.", t: "Raoult's Law" },
      { q: "Van't Hoff factor (i) for complete dissociation of K4[Fe(CN)6] in water is:", o: ["5", "4", "2", "6"], a: 0, e: "4 K+ ions + 1 [Fe(CN)6]^4- complex ion = 5 ions.", t: "Van't Hoff Factor" },
    ]},
    { ch: 3, title: "Electrochemistry", hiTitle: "वैद्युतरसायन", mcqs: [
      { q: "In a Galvanic (Voltaic) cell, oxidation always occurs at:", o: ["Anode (negative electrode)", "Cathode", "Salt bridge", "External wire"], a: 0, e: "LOAN: Left, Oxidation, Anode, Negative (in galvanic cells).", t: "Galvanic Cells" },
      { q: "SI unit of molar conductivity (Λ_m) is:", o: ["S·m^2 mol^-1", "S·m^-1", "Ohm·m", "Coulomb/mol"], a: 0, e: "Λ_m = κ / c => S·m^2 mol^-1.", t: "Conductance" },
      { q: "How many Faradays of electricity are required to reduce 1 mole of Al3+ to Al?", o: ["3 F", "1 F", "2 F", "6 F"], a: 0, e: "Al3+ + 3e- -> Al requires 3 moles of electrons = 3 Faradays.", t: "Faraday's Laws" },
      { q: "Kohlrausch's law of independent migration of ions calculates:", o: ["Limiting molar conductivity Λ°_m of weak electrolytes", "Electrode density", "Standard entropy", "Vapour pressure"], a: 0, e: "Λ°_m = ν_+ λ°_+ + ν_- λ°_-.", t: "Kohlrausch's Law" },
    ]},
    { ch: 4, title: "Chemical Kinetics", hiTitle: "रासायनिक बलगतिकी", mcqs: [
      { q: "Unit of rate constant k for a first-order reaction is:", o: ["s^-1 (time^-1)", "mol L^-1 s^-1", "L mol^-1 s^-1", "L^2 mol^-2 s^-1"], a: 0, e: "For nth order, unit of k is (mol L^-1)^(1-n) s^-1; for n = 1, k has unit s^-1.", t: "Order & Rate Constant" },
      { q: "Half-life t_(1/2) of a first-order reaction is:", o: ["0.693 / k (independent of initial concentration)", "[R]_0 / 2k", "1 / (k[R]_0)", "0.693 × k"], a: 0, e: "First-order t_(1/2) = ln(2)/k ≈ 0.693/k does not depend on [R]_0.", t: "First Order Kinetics" },
      { q: "Arrhenius equation relating rate constant k and temperature T is:", o: ["k = A e^(-E_a / RT)", "k = A e^(+E_a / RT)", "k = A RT / E_a", "k = E_a / T"], a: 0, e: "Higher temperature or lower activation energy E_a increases rate constant k.", t: "Arrhenius Equation" },
      { q: "A catalyst increases the rate of a reaction by:", o: ["Lowering the activation energy barrier", "Increasing ΔH", "Shifting equilibrium constant K", "Raising temperature"], a: 0, e: "Catalyst provides an alternate pathway with lower E_a without altering ΔG or K.", t: "Catalysis" },
    ]},
    { ch: 5, title: "Surface Chemistry", hiTitle: "पृष्ठ रसायन", mcqs: [
      { q: "In Physisorption vs Chemisorption, which statement is true?", o: ["Physisorption involves weak van der Waals forces and is reversible", "Chemisorption has low ΔH", "Physisorption forms unimolecular layer only", "Chemisorption is non-specific"], a: 0, e: "Physisorption is non-specific, reversible, multilayer; chemisorption forms chemical bonds (monolayer).", t: "Adsorption" },
      { q: "Zig-zag random motion of colloidal particles observed under ultramicroscope is:", o: ["Brownian movement", "Tyndall effect", "Electrophoresis", "Dialysis"], a: 0, e: "Unbalanced bombardment by dispersion medium molecules causes Brownian motion, stabilizing sols.", t: "Colloids" },
      { q: "According to Hardy–Schulze rule, coagulation power increases with:", o: ["Higher valency of the active flocculating ion", "Lower valency", "Larger container", "Zero charge"], a: 0, e: "For negative As2S3 sol, flocculating power follows Al3+ > Ba2+ > Na+.", t: "Coagulation" },
      { q: "Milk is an example of which colloidal system (emulsion)?", o: ["Liquid dispersed in Liquid (Oil-in-Water)", "Solid in Liquid", "Gas in Liquid", "Liquid in Gas"], a: 0, e: "Liquid fat globules dispersed in aqueous phase.", t: "Emulsions" },
    ]},
    { ch: 6, title: "General Principles and Processes of Isolation of Elements", hiTitle: "तत्वों के निष्कर्षण के सिद्धांत एवं प्रक्रम", mcqs: [
      { q: "Froth floatation method is commonly used for concentrating:", o: ["Sulphide ores (e.g. ZnS, PbS, CuFeS2)", "Oxide ores", "Carbonate ores", "Halide ores"], a: 0, e: "Sulphide ore particles are preferentially wetted by pine oil and float with froth.", t: "Ore Concentration" },
      { q: "Difference between Calcination and Roasting is:", o: ["Calcination heats in absence/limited air; Roasting heats in excess air", "Both use vacuum", "Roasting is for carbonates only", "Calcination is for sulphides only"], a: 0, e: "Carbonates are calcined; sulphides are roasted to oxides.", t: "Metallurgy" },
      { q: "Chief ore of Aluminium purified by Bayer's process and reduced by Hall–Heroult process is:", o: ["Bauxite (Al2O3·xH2O)", "Haematite", "Calamine", "Galena"], a: 0, e: "Cryolite (Na3AlF6) is added in Hall–Heroult electrolysis to lower melting point and increase conductivity.", t: "Extraction of Al" },
      { q: "Mond process is used for refining which metal?", o: ["Nickel (via Ni(CO)4)", "Zirconium", "Copper", "Zinc"], a: 0, e: "Mond uses volatile Ni(CO)4; Van Arkel refines Zr/Ti as iodides.", t: "Refining" },
    ]},
    { ch: 7, title: "The p-Block Elements", hiTitle: "p-ब्लॉक के तत्व", mcqs: [
      { q: "Shape of XeF4 molecule according to VSEPR theory is:", o: ["Square planar (sp3d2 with 2 lone pairs)", "Tetrahedral", "Octahedral", "Linear"], a: 0, e: "6 electron pairs (4 bond pairs + 2 axial lone pairs) give square planar geometry.", t: "Noble Gases" },
      { q: "In Haber's process for NH3 manufacture, the catalyst and promoter commonly used are:", o: ["Finely divided Iron with Mo/Al2O3 promoter", "V2O5", "Platinum gauze", "Nickel"], a: 0, e: "V2O5 is used in Contact process (H2SO4); Pt gauze in Ostwald process (HNO3).", t: "Nitrogen & Ammonia" },
      { q: "Why is NH3 basic while BiH3 is scarcely basic, and boiling point of NH3 > PH3?", o: ["Intermolecular H-bonding in NH3 raises its boiling point", "PH3 has H-bonding", "NH3 has larger mass", "PH3 is ionic"], a: 0, e: "High electronegativity of N causes H-bonding among NH3 molecules.", t: "Group 15 Hydrides" },
      { q: "Which noble gas is used in modern deep-sea diving cylinders mixed with O2 (prevents bends)?", o: ["Helium (He)", "Neon (Ne)", "Argon (Ar)", "Radon (Rn)"], a: 0, e: "Helium has very low solubility in blood under high pressure.", t: "Noble Gas Applications" },
    ]},
    { ch: 8, title: "The d- and f- Block Elements", hiTitle: "d एवं f ब्लॉक के तत्व", mcqs: [
      { q: "Transition elements exhibit variable oxidation states, coloured ions and catalytic activity due to:", o: ["Partially filled d-orbitals and comparable (n-1)d and ns energies", "Completely filled f-shells", "Low melting points", "Lack of valence electrons"], a: 0, e: "d–d transitions give colour; incomplete d-orbitals form intermediates and multiple oxidation states.", t: "Transition Metals" },
      { q: "Magnetic moment μ (spin-only formula) for n unpaired electrons is:", o: ["√(n(n + 2)) BM", "n(n+1) BM", "2n BM", "√n BM"], a: 0, e: "μ = √(n(n+2)) Bohr Magnetons (e.g. Fe2+ has n=4 => √24 ≈ 4.90 BM).", t: "Magnetic Properties" },
      { q: "Steady decrease in atomic and ionic radii from La to Lu is called:", o: ["Lanthanoid contraction", "Actinoid expansion", "Inert pair effect", "Shielding boost"], a: 0, e: "Poor shielding by 4f electrons causes gradual size contraction across lanthanoids.", t: "Lanthanoid Contraction" },
      { q: "Zn, Cd and Hg are NOT regarded as true transition metals because:", o: ["They have completely filled d^10 configuration in ground & common oxidation states", "They are non-metals", "They are gases", "They are f-block"], a: 0, e: "True d-block transition metals have incompletely filled d-orbitals.", t: "Group 12 Elements" },
    ]},
    { ch: 9, title: "Coordination Compounds", hiTitle: "उपसहसंयोजन यौगिक", mcqs: [
      { q: "Coordination number and oxidation state of Fe in K4[Fe(CN)6] respectively are:", o: ["6 and +2", "4 and +3", "6 and +3", "4 and +2"], a: 0, e: "6 CN- ligands => CN = 6; 4(+1) + x + 6(-1) = 0 => Fe is +2.", t: "Werner's Theory" },
      { q: "Which ligand is hexadentate and forms stable chelate rings?", o: ["EDTA^4-", "en (ethylenediamine)", "NH3", "Oxalate (C2O4^2-)"], a: 0, e: "EDTA^4- binds through 2 N and 4 O donor atoms (hexadentate).", t: "Ligands" },
      { q: "Which ligand produces the strongest crystal field splitting (Δ_o) in the spectrochemical series?", o: ["CO / CN-", "I-", "Br-", "H2O"], a: 0, e: "CO and CN- are strong-field ligands causing pairing of electrons.", t: "Crystal Field Theory" },
      { q: "[Co(NH3)5SO4]Br and [Co(NH3)5Br]SO4 exhibit which type of structural isomerism?", o: ["Ionisation isomerism", "Linkage isomerism", "Optical isomerism", "Hydrate isomerism"], a: 0, e: "They give different ions (Br- vs SO4^2-) in aqueous solution.", t: "Isomerism" },
    ]},
    { ch: 10, title: "Haloalkanes and Haloarenes", hiTitle: "हैलोऐल्केन तथा हैलोऐरीन", mcqs: [
      { q: "SN1 reaction proceeds via carbocation intermediate with:", o: ["Racemisation & reactivity order 3° > 2° > 1°", "Inversion of configuration & 1° > 2° > 3°", "One-step concerted mechanism", "No intermediate"], a: 0, e: "SN1 is two-step via planar carbocation; SN2 is concerted 1-step with inversion (Walden inversion).", t: "Nucleophilic Substitution" },
      { q: "Why are aryl halides (e.g. chlorobenzene) much less reactive than alkyl halides toward nucleophilic substitution?", o: ["Resonance C–Cl partial double bond character & sp2 C", "Higher molar mass", "Weak C–Cl bond", "Aryl carbocation is very stable"], a: 0, e: "Partial double bond character makes C–X bond stronger and harder to cleave.", t: "Haloarenes" },
      { q: "Reagent used in Finkelstein reaction (R–X → R–I) is:", o: ["NaI in dry acetone", "AgF (Swarts)", "SOCl2", "Mg in dry ether"], a: 0, e: "Finkelstein exchanges Br/Cl with I using NaI/acetone; Swarts prepares alkyl fluorides.", t: "Name Reactions" },
      { q: "Heating chloroform (CHCl3) with primary amine and alcoholic KOH gives foul-smelling isocyanide in:", o: ["Carbylamine reaction", "Wurtz–Fittig reaction", "Sandmeyer reaction", "Reimer–Tiemann reaction"], a: 0, e: "Carbylamine test detects primary aliphatic or aromatic amines.", t: "Tests & Reactions" },
    ]},
    { ch: 11, title: "Alcohols, Phenols and Ethers", hiTitle: "ऐल्कोहॉल, फीनॉल एवं ईथर", mcqs: [
      { q: "Lucas reagent (conc. HCl + anhydrous ZnCl2) distinguishes 1°, 2°, 3° alcohols based on turbidity time. Which reacts immediately?", o: ["Tertiary (3°) alcohol", "Secondary (2°) alcohol (5 min)", "Primary (1°) alcohol", "Methanol"], a: 0, e: "3° carbocation forms instantaneously giving immediate cloudiness.", t: "Distinction Tests" },
      { q: "Why is phenol more acidic than ethanol?", o: ["Phenoxide ion is resonance-stabilized", "Ethoxide ion is resonance-stabilized", "Phenol has sp3 C–OH", "Ethanol is aromatic"], a: 0, e: "Negative charge on oxygen delocalizes over the benzene ring in phenoxide.", t: "Acidity of Phenols" },
      { q: "Reimer–Tiemann reaction converts phenol into:", o: ["Salicylaldehyde (using CHCl3 + NaOH)", "Salicylic acid (Kolbe)", "Picric acid", "Benzoic acid"], a: 0, e: "CHCl3 + aq. NaOH introduces -CHO ortho to -OH.", t: "Name Reactions" },
      { q: "Williamson ether synthesis involves reaction of:", o: ["Sodium alkoxide (R–ONa) with primary alkyl halide (R'–X)", "Two carboxylic acids", "Phenol with H2", "Ketone with NaBH4"], a: 0, e: "R–O^- + R'–X -> R–O–R' + X^- via SN2 mechanism.", t: "Ethers" },
    ]},
    { ch: 12, title: "Aldehydes, Ketones and Carboxylic Acids", hiTitle: "ऐल्डिहाइड, कीटोन एवं कार्बोक्सिलिक अम्ल", mcqs: [
      { q: "Which test distinguishes aldehydes from ketones by forming a silver mirror?", o: ["Tollens' test (ammoniacal AgNO3)", "Iodoform test only", "Litmus test", "Ferric chloride test"], a: 0, e: "Aldehydes reduce Tollens' reagent [Ag(NH3)2]+ to metallic silver mirror; ketones do not.", t: "Tollens' & Fehling's Test" },
      { q: "Aldehydes lacking α-hydrogen (e.g. HCHO, C6H5CHO) undergo disproportionation with conc. NaOH in:", o: ["Cannizzaro reaction", "Aldol condensation", "Clemmensen reduction", "Hell–Volhard–Zelinsky reaction"], a: 0, e: "Self-oxidation and reduction yields an alcohol + carboxylate salt.", t: "Cannizzaro vs Aldol" },
      { q: "Rosenmund reduction converts acyl chloride (RCOCl) to aldehyde (RCHO) using:", o: ["H2 over Pd-BaSO4", "Zn-Hg / conc. HCl", "LiAlH4", "KMnO4"], a: 0, e: "BaSO4 poisons Pd catalyst to stop reduction at the aldehyde stage.", t: "Preparation of Aldehydes" },
      { q: "Why are carboxylic acids stronger acids than phenols?", o: ["Carboxylate ion has two equivalent resonating structures with negative charge on O", "Phenoxide has two equivalent structures", "Carboxylic acids are insoluble", "No H-bonding"], a: 0, e: "Equivalent resonance in RCOO^- stabilizes it far more effectively than phenoxide.", t: "Carboxylic Acids" },
    ]},
    { ch: 13, title: "Amines", hiTitle: "ऐमीन", mcqs: [
      { q: "Hinsberg's reagent used to distinguish 1°, 2° and 3° amines is:", o: ["Benzenesulphonyl chloride (C6H5SO2Cl)", "Anhydrous AlCl3", "CHCl3 + KOH", "Br2 water"], a: 0, e: "1° amine forms alkali-soluble sulphonamide; 2° insoluble; 3° does not react.", t: "Distinction of Amines" },
      { q: "Hoffmann bromamide degradation reaction converts an amide (RCONH2) into:", o: ["Primary amine (RNH2) with one fewer carbon", "Carboxylic acid", "Secondary amine", "Cyanide"], a: 0, e: "RCONH2 + Br2 + 4NaOH -> RNH2 + Na2CO3 + 2NaBr + 2H2O.", t: "Hoffmann Degradation" },
      { q: "Basicity order of methyl-substituted amines in aqueous solution is:", o: ["(CH3)2NH > CH3NH2 > (CH3)3N > NH3", "3° > 2° > 1°", "NH3 > 1° > 2° > 3°", "1° > 3° > 2°"], a: 0, e: "Combined +I, solvation hydration and steric hindrance make 2° most basic in water.", t: "Basic Strength" },
      { q: "Reaction of aniline with NaNO2 + HCl at 273–278 K produces:", o: ["Benzenediazonium chloride (Diazotisation)", "Nitrobenzene", "Phenol directly", "Benzamide"], a: 0, e: "Cold nitrous acid converts primary aromatic amines to stable diazonium salts.", t: "Diazonium Salts" },
    ]},
    { ch: 14, title: "Biomolecules", hiTitle: "जैव-अणु", mcqs: [
      { q: "Glucose and Fructose are classified as:", o: ["Monosaccharides (aldohexose and ketohexose respectively)", "Disaccharides", "Polysaccharides", "Polypeptides"], a: 0, e: "Both have formula C6H12O6; glucose has -CHO, fructose has >C=O.", t: "Carbohydrates" },
      { q: "Which vitamin is water-soluble and its deficiency causes Scurvy?", o: ["Vitamin C (Ascorbic acid)", "Vitamin A", "Vitamin D", "Vitamin K"], a: 0, e: "Water-soluble vitamins are B-complex and C; fat-soluble are A, D, E, K.", t: "Vitamins" },
      { q: "In DNA, Adenine pairs with Thymine and Guanine pairs with Cytosine via:", o: ["2 H-bonds (A=T) and 3 H-bonds (G≡C)", "3 and 2 H-bonds", "Peptide bonds", "Covalent ester bonds"], a: 0, e: "Chargaff's base-pairing specificity stabilizes the DNA double helix.", t: "Nucleic Acids" },
      { q: "Denaturation of protein destroys:", o: ["Secondary and tertiary structures (primary remains intact)", "Primary amino acid sequence", "Peptide bonds", "All covalent bonds"], a: 0, e: "Coagulation of egg white on boiling is an example of protein denaturation.", t: "Proteins" },
    ]},
    { ch: 15, title: "Polymers", hiTitle: "बहुलक", mcqs: [
      { q: "Monomers of Nylon-6,6 are:", o: ["Hexamethylenediamine and Adipic acid", "Caprolactam", "Ethylene glycol and Terephthalic acid", "Tetrafluoroethene"], a: 0, e: "Condensation of 6-carbon diamine and 6-carbon diacid forms Nylon-6,6.", t: "Polyamides" },
      { q: "Natural rubber is a linear polymer of:", o: ["cis-1,4-Polyisoprene", "Neoprene (chloroprene)", "Styrene-butadiene", "Vinyl chloride"], a: 0, e: "Vulcanisation heats natural rubber with sulphur (3–5%) to create cross-links.", t: "Elastomers" },
      { q: "Which polymer is a biodegradable aliphatic polyester?", o: ["PHBV (Poly-β-hydroxybutyrate-co-β-hydroxyvalerate)", "PVC", "Bakelite", "Teflon"], a: 0, e: "PHBV and Nylon-2-nylon-6 undergo microbial degradation.", t: "Biodegradable Polymers" },
      { q: "Teflon (PTFE), used for non-stick cookware, is polymerized from:", o: ["Tetrafluoroethene (CF2=CF2)", "Ethene", "Acrylonitrile", "Phenol + Formaldehyde"], a: 0, e: "Addition polymerisation of CF2=CF2 yields inert Teflon.", t: "Addition Polymers" },
    ]},
    { ch: 16, title: "Chemistry in Everyday Life", hiTitle: "दैनिक जीवन में रसायन", mcqs: [
      { q: "Drugs that relieve pain without causing loss of consciousness (e.g. Aspirin, Paracetamol) are:", o: ["Non-narcotic Analgesics", "Tranquilizers", "Antacids", "Antiseptics"], a: 0, e: "Aspirin is both analgesic and antipyretic (reduces fever) and prevents blood clotting.", t: "Analgesics" },
      { q: "Difference between Antiseptics and Disinfectants is:", o: ["Antiseptics are applied to living tissues; Disinfectants to non-living surfaces", "Disinfectants are edible", "Antiseptics are stronger acids", "No difference"], a: 0, e: "0.2% phenol is antiseptic while 1% phenol acts as a disinfectant.", t: "Antimicrobials" },
      { q: "Which artificial sweetener is ~550 times sweeter than cane sugar and stable at cooking temperatures?", o: ["Sucralose / Saccharin (550x)", "Aspartame (100x, unstable on heating)", "Glucose", "Lactose"], a: 0, e: "Aspartame decomposes on heating; Saccharin is ~550x and Sucralose ~600x sweeter.", t: "Food Additives" },
      { q: "Synthetic detergents work effectively even in hard water because:", o: ["Their Ca2+ and Mg2+ salts are soluble in water", "They precipitate CaCO3", "They contain NaOH only", "They react with oil to form scum"], a: 0, e: "Unlike soaps, sulphonate/sulphate detergents do not form insoluble scum in hard water.", t: "Cleansing Agents" },
    ]},
  ],
  Mathematics: [
    { ch: 1, title: "Relations and Functions", hiTitle: "संबंध एवं फलन", mcqs: [
      { q: "A relation R on set A is an equivalence relation if it is:", o: ["Reflexive, Symmetric and Transitive", "Only Reflexive and Symmetric", "One-one and Onto", "Only Transitive"], a: 0, e: "Equivalence requires all three properties: reflexive, symmetric, transitive.", t: "Equivalence Relations" },
      { q: "A function f: A → B is invertible (bijective) if and only if it is:", o: ["Both One-One (Injective) and Onto (Surjective)", "Only One-One", "Only Onto", "Constant"], a: 0, e: "Bijection guarantees every element of B has a unique pre-image in A.", t: "Bijective Functions" },
      { q: "If set A has 3 elements and set B has 3 elements, total number of bijections from A to B is:", o: ["6 (3!)", "9", "27", "3"], a: 0, e: "n! = 3! = 6 bijections.", t: "Counting Functions" },
      { q: "If f(x) = 3x - 2, then f^-1(x) is:", o: ["(x + 2) / 3", "(x - 2) / 3", "3x + 2", "1 / (3x - 2)"], a: 0, e: "Setting y = 3x - 2 gives x = (y + 2)/3.", t: "Inverse Function" },
    ]},
    { ch: 2, title: "Inverse Trigonometric Functions", hiTitle: "प्रतिलोम त्रिकोणमितीय फलन", mcqs: [
      { q: "Principal value branch of sin^-1(x) is:", o: ["[-π/2, π/2]", "[0, π]", "(-π/2, π/2)", "[0, 2π]"], a: 0, e: "sin^-1: [-1, 1] → [-π/2, π/2]; cos^-1: [-1, 1] → [0, π].", t: "Principal Value Branch" },
      { q: "Principal value of cos^-1(-1/2) is:", o: ["2π / 3", "-π / 3", "π / 3", "5π / 6"], a: 0, e: "cos^-1(-x) = π - cos^-1(x) = π - π/3 = 2π/3.", t: "Principal Values" },
      { q: "For x ∈ [-1, 1], value of sin^-1(x) + cos^-1(x) is:", o: ["π / 2", "π", "0", "π / 4"], a: 0, e: "Standard complementary identity: sin^-1 x + cos^-1 x = π/2.", t: "Inverse Identities" },
      { q: "Value of tan^-1(1) + tan^-1(2) + tan^-1(3) is:", o: ["π", "π / 2", "0", "3π / 4"], a: 0, e: "π/4 + (π + tan^-1(-1)) = π (since xy = 6 > 1).", t: "Addition Formulae" },
    ]},
    { ch: 3, title: "Matrices", hiTitle: "आव्यूह", mcqs: [
      { q: "If matrix A is of order m × n and B is of order n × p, order of AB is:", o: ["m × p", "n × n", "p × m", "m × n"], a: 0, e: "Inner dimensions n must match; product takes outer dimensions m × p.", t: "Matrix Multiplication" },
      { q: "A square matrix A is skew-symmetric if:", o: ["A' = -A (diagonal elements are all 0)", "A' = A", "A^2 = I", "det(A) = 1"], a: 0, e: "For skew-symmetric matrix a_ji = -a_ij, forcing a_ii = 0.", t: "Symmetric & Skew-Symmetric" },
      { q: "For any two square matrices A and B of same order, (AB)' equals:", o: ["B' A'", "A' B'", "A + B", "-A' B'"], a: 0, e: "Reversal law for transpose: (AB)^T = B^T A^T.", t: "Transpose Properties" },
      { q: "Total number of possible matrices of order 2 × 2 with each entry 0 or 1 is:", o: ["16", "4", "8", "32"], a: 0, e: "4 entries, each having 2 choices => 2^4 = 16.", t: "Matrix Counting" },
    ]},
    { ch: 4, title: "Determinants", hiTitle: "सारणिक", mcqs: [
      { q: "If A is a square matrix of order n = 3 and |A| = 4, then |2A| equals:", o: ["32 (2^3 × 4)", "8", "16", "12"], a: 0, e: "|kA| = k^n |A| = 2^3 × 4 = 32.", t: "Properties of Determinants" },
      { q: "A square matrix A is invertible (non-singular) iff:", o: ["|A| ≠ 0", "|A| = 0", "A = A'", "Trace(A) = 0"], a: 0, e: "A^-1 = adj(A) / |A|, which exists iff |A| ≠ 0.", t: "Inverse of Matrix" },
      { q: "If A is a 3 × 3 matrix with |A| = 5, then |adj(A)| equals:", o: ["25 (5^(3-1))", "5", "125", "15"], a: 0, e: "|adj(A)| = |A|^(n-1) = 5^2 = 25.", t: "Adjoint Properties" },
      { q: "Area of triangle with vertices (x1, y1), (x2, y2), (x3, y3) is zero when:", o: ["The three points are collinear", "Triangle is equilateral", "Triangle is right-angled", "Slope is 1"], a: 0, e: "Collinear points enclose zero area.", t: "Area by Determinant" },
    ]},
    { ch: 5, title: "Continuity and Differentiability", hiTitle: "सांतत्य तथा अवकलनीयता", mcqs: [
      { q: "Derivative of log_e(x) with respect to x (x > 0) is:", o: ["1 / x", "e^x", "x log x", "-1 / x^2"], a: 0, e: "d/dx (ln x) = 1/x.", t: "Logarithmic Differentiation" },
      { q: "Function f(x) = |x| at x = 0 is:", o: ["Continuous but NOT differentiable", "Both continuous and differentiable", "Discontinuous", "Undefined"], a: 0, e: "|x| has a sharp corner at x = 0 (LHD = -1 ≠ RHD = +1).", t: "Differentiability" },
      { q: "Derivative of tan^-1(x) with respect to x is:", o: ["1 / (1 + x^2)", "1 / √(1 - x^2)", "-1 / (1 + x^2)", "sec^2 x"], a: 0, e: "d/dx (tan^-1 x) = 1/(1 + x^2).", t: "Inverse Trig Derivatives" },
      { q: "If y = e^(sin x), then dy/dx is:", o: ["e^(sin x) · cos x", "e^(cos x)", "sin x · e^(sin x)", "cos x"], a: 0, e: "By chain rule: e^(sin x) · d/dx(sin x) = e^(sin x) cos x.", t: "Chain Rule" },
    ]},
    { ch: 6, title: "Application of Derivatives", hiTitle: "अवकलज के अनुप्रयोग", mcqs: [
      { q: "A differentiable function f(x) is strictly increasing on (a, b) if:", o: ["f'(x) > 0 for all x ∈ (a, b)", "f'(x) < 0", "f''(x) = 0", "f(x) = 0"], a: 0, e: "Positive first derivative indicates positive slope (increasing function).", t: "Increasing/Decreasing" },
      { q: "Second derivative test for local minimum at critical point c (f'(c) = 0) requires:", o: ["f''(c) > 0", "f''(c) < 0", "f''(c) = 0", "f(c) = 0"], a: 0, e: "Concave upward (f''(c) > 0) yields a local minimum; f''(c) < 0 gives local maximum.", t: "Maxima & Minima" },
      { q: "Slope of the normal to curve y = f(x) at x = x_0 (f'(x_0) ≠ 0) is:", o: ["-1 / f'(x_0)", "f'(x_0)", "1 / f'(x_0)", "-f'(x_0)"], a: 0, e: "Normal is perpendicular to tangent, so m_normal = -1 / m_tangent.", t: "Tangents & Normals" },
      { q: "Rate of change of area A of a circle with respect to radius r at r = 5 cm is:", o: ["10π cm^2/cm", "25π", "5π", "2π"], a: 0, e: "dA/dr = 2πr = 2π(5) = 10π.", t: "Rate of Change" },
    ]},
    { ch: 7, title: "Integrals", hiTitle: "समाकलन", mcqs: [
      { q: "Evaluate ∫ [e^x (f(x) + f'(x))] dx:", o: ["e^x f(x) + C", "e^x f'(x) + C", "f(x) + C", "e^x / f(x) + C"], a: 0, e: "Standard integration-by-parts identity: ∫ e^x[f(x)+f'(x)]dx = e^x f(x) + C.", t: "Integration by Parts" },
      { q: "Value of definite integral ∫_(-a)^a f(x) dx when f(x) is an ODD function (f(-x) = -f(x)) is:", o: ["0", "2 ∫_0^a f(x) dx", "2a", "f(a)"], a: 0, e: "Symmetric negative and positive areas cancel for odd functions.", t: "Definite Integral Properties" },
      { q: "∫ [1 / (1 + x^2)] dx equals:", o: ["tan^-1(x) + C", "sin^-1(x) + C", "ln(1 + x^2) + C", "sec^2 x + C"], a: 0, e: "Antiderivative of 1/(1 + x^2) is tan^-1(x) + C.", t: "Standard Integrals" },
      { q: "∫ sec x tan x dx equals:", o: ["sec x + C", "tan x + C", "ln|sec x| + C", "-cosec x + C"], a: 0, e: "Since d/dx(sec x) = sec x tan x.", t: "Trigonometric Integrals" },
    ]},
    { ch: 8, title: "Application of Integrals", hiTitle: "समाकलनों के अनुप्रयोग", mcqs: [
      { q: "Total area enclosed by the circle x^2 + y^2 = a^2 using integration is:", o: ["π a^2", "2π a^2", "π a^2 / 4", "4 a^2"], a: 0, e: "4 ∫_0^a √(a^2 - x^2) dx = 4 × (π a^2 / 4) = π a^2.", t: "Area Under Curve" },
      { q: "Area bounded by curve y = sin x, x-axis from x = 0 to x = π is:", o: ["2 sq. units", "0", "1", "π"], a: 0, e: "∫_0^π sin x dx = [-cos x]_0^π = -(-1 - 1) = 2.", t: "Area Under Trigonometric Curve" },
      { q: "Area of the region bounded by parabola y^2 = 4ax and its latus rectum x = a is:", o: ["(8/3) a^2", "(4/3) a^2", "4a^2", "(2/3)a^2"], a: 0, e: "2 ∫_0^a 2√(ax) dx = (8/3) a^2.", t: "Area of Parabola" },
      { q: "Area enclosed by ellipse x^2/a^2 + y^2/b^2 = 1 is:", o: ["πab", "2πab", "π(a+b)", "ab"], a: 0, e: "4 (b/a) ∫_0^a √(a^2 - x^2) dx = πab.", t: "Area of Ellipse" },
    ]},
    { ch: 9, title: "Differential Equations", hiTitle: "अवकल समीकरण", mcqs: [
      { q: "Order and degree of differential equation (d^2y/dx^2)^3 + (dy/dx)^4 + y = 0 are:", o: ["Order 2, Degree 3", "Order 3, Degree 2", "Order 2, Degree 4", "Order 1, Degree 4"], a: 0, e: "Highest derivative is d^2y/dx^2 (order 2) and its power is 3 (degree 3).", t: "Order & Degree" },
      { q: "Integrating Factor (IF) for linear DE dy/dx + P(x)y = Q(x) is:", o: ["e^(∫ P dx)", "e^(∫ Q dx)", "∫ P dx", "P(x)/Q(x)"], a: 0, e: "Multiplying by IF = e^(∫ P dx) makes LHS exact d/dx(y · IF).", t: "Linear Differential Equations" },
      { q: "Number of arbitrary constants in the general solution of a 3rd-order differential equation is:", o: ["3", "0", "1", "2"], a: 0, e: "General solution has as many independent arbitrary constants as the order (3).", t: "General vs Particular Solution" },
      { q: "Solution of dy/dx = y/x (x, y > 0) represents:", o: ["y = Cx (family of straight lines through origin)", "Circles", "Parabolas", "Hyperbolas"], a: 0, e: "∫ dy/y = ∫ dx/x => ln y = ln x + ln C => y = Cx.", t: "Variable Separable" },
    ]},
    { ch: 10, title: "Vector Algebra", hiTitle: "सदिश बीजगणित", mcqs: [
      { q: "If vectors a and b are perpendicular (orthogonal), then:", o: ["a · b = 0", "a × b = 0", "a + b = 0", "|a| = |b|"], a: 0, e: "a · b = |a||b| cos 90° = 0.", t: "Dot Product" },
      { q: "Value of î · ĵ + ĵ · k̂ + k̂ · î is:", o: ["0", "3", "1", "-1"], a: 0, e: "Mutual unit vectors are orthogonal, so each dot product is 0.", t: "Unit Vectors" },
      { q: "Area of a parallelogram whose adjacent sides are vectors a and b is:", o: ["|a × b|", "(1/2)|a × b|", "a · b", "|a + b|"], a: 0, e: "Parallelogram area = |a × b|; triangle area = (1/2)|a × b|.", t: "Cross Product" },
      { q: "Sum of squares of direction cosines (l^2 + m^2 + n^2) of any vector is:", o: ["1", "0", "3", "√3"], a: 0, e: "cos^2 α + cos^2 β + cos^2 γ = 1.", t: "Direction Cosines" },
    ]},
    { ch: 11, title: "Three Dimensional Geometry", hiTitle: "त्रि-विमीय ज्यामिति", mcqs: [
      { q: "Angle θ between two lines with direction ratios (a1, b1, c1) and (a2, b2, c2) is zero (perpendicular) when:", o: ["a1a2 + b1b2 + c1c2 = 0", "a1/a2 = b1/b2 = c1/c2", "a1 + b1 + c1 = 0", "a1a2 = 1"], a: 0, e: "Dot product of direction vectors is zero for perpendicularity.", t: "Angles Between Lines" },
      { q: "Cartesian equation of a line passing through (1, 2, 3) parallel to vector 2î + 3ĵ + 4k̂ is:", o: ["(x-1)/2 = (y-2)/3 = (z-3)/4", "x/2 = y/3 = z/4", "(x+1)/2 = (y+2)/3 = (z+3)/4", "2x + 3y + 4z = 1"], a: 0, e: "(x - x1)/a = (y - y1)/b = (z - z1)/c.", t: "Equation of Line in 3D" },
      { q: "Direction cosines of the Z-axis are:", o: ["(0, 0, 1)", "(1, 0, 0)", "(0, 1, 0)", "(1, 1, 1)"], a: 0, e: "Z-axis makes 90°, 90°, 0° with X, Y, Z axes.", t: "Direction Cosines" },
      { q: "Equation of the XY-plane in 3D space is:", o: ["z = 0", "x = 0", "y = 0", "x + y = 0"], a: 0, e: "Every point in the XY-plane has z = 0.", t: "Planes in 3D" },
    ]},
    { ch: 12, title: "Linear Programming", hiTitle: "रैखिक प्रोग्रामन", mcqs: [
      { q: "In an LPP, the optimal (maximum or minimum) value of the objective function Z = ax + by occurs at:", o: ["Corner points (vertices) of the feasible region", "Only the origin", "Outside feasible region", "Midpoints of axes"], a: 0, e: "Fundamental Theorem of LPP states optimum is attained at a corner point of bounded feasible region.", t: "Corner Point Method" },
      { q: "Common region determined by all constraints including x ≥ 0, y ≥ 0 is called:", o: ["Feasible region", "Unbounded region only", "Infeasible set", "Objective function"], a: 0, e: "Points in feasible region satisfy all problem constraints.", t: "LPP Terminology" },
      { q: "In an LPP, x ≥ 0 and y ≥ 0 are called:", o: ["Non-negative constraints", "Objective terms", "Slack variables", "Optimal solutions"], a: 0, e: "Real-world quantities cannot be negative.", t: "Constraints" },
      { q: "Which corner point of feasible triangle with vertices (0,0), (4,0), (0,3) maximizes Z = 3x + 5y?", o: ["(0, 3) giving Z = 15", "(4, 0) giving Z = 12", "(0, 0) giving Z = 0", "(4, 3)"], a: 0, e: "Z(0,0)=0, Z(4,0)=12, Z(0,3)=15 -> max at (0,3).", t: "Optimization" },
    ]},
    { ch: 13, title: "Probability", hiTitle: "प्रायिकता", mcqs: [
      { q: "Conditional probability P(A | B) (for P(B) > 0) is defined as:", o: ["P(A ∩ B) / P(B)", "P(A ∩ B) / P(A)", "P(A) · P(B)", "P(A) + P(B)"], a: 0, e: "P(A|B) = P(A ∩ B) / P(B).", t: "Conditional Probability" },
      { q: "Two events A and B are independent if and only if:", o: ["P(A ∩ B) = P(A) · P(B)", "P(A ∩ B) = 0", "P(A) + P(B) = 1", "P(A|B) = 0"], a: 0, e: "Occurrence of one does not alter probability of the other: P(A|B) = P(A).", t: "Independent Events" },
      { q: "Bayes' theorem is primarily used to find:", o: ["Posterior probabilities of causes given an observed event", "Mean of a sample", "Variance", "Median"], a: 0, e: "Bayes' formula reverses conditional probability: P(E_i|A) = P(E_i)P(A|E_i) / Σ P(E_j)P(A|E_j).", t: "Bayes' Theorem" },
      { q: "Sum of probabilities Σ P(X = x_i) of all values in a discrete probability distribution is:", o: ["1", "0", "n", "1/2"], a: 0, e: "Total probability across all possible outcomes of a random variable equals 1.", t: "Random Variables" },
    ]},
  ],
  Biology: [
    { ch: 1, title: "Reproduction in Organisms", hiTitle: "जीवों में जनन", mcqs: [
      { q: "Offspring formed by asexual reproduction are genetically identical and called:", o: ["Clones", "Gametes", "Zygotes", "Hybrids"], a: 0, e: "Morphologically and genetically identical individuals are termed clones.", t: "Asexual Reproduction" },
      { q: "'Terror of Bengal' (Water hyacinth, Eichhornia) reproduces vegetatively via:", o: ["Offsets", "Rhizomes", "Bulbs", "Tubers"], a: 0, e: "Rapid vegetative propagation via offsets drains oxygen from standing waters.", t: "Vegetative Propagation" },
      { q: "Event of formation of male and female gametes is called:", o: ["Gametogenesis", "Syngamy", "Embryogenesis", "Parthenogenesis"], a: 0, e: "Gametogenesis forms haploid gametes; syngamy fuses them into a diploid zygote.", t: "Sexual Reproduction" },
      { q: "Development of a female gamete directly into a new organism without fertilisation (e.g. honeybee drones) is:", o: ["Parthenogenesis", "Apomixis", "Polyembryony", "Budding"], a: 0, e: "Rotifers, honeybees, some lizards and turkey show parthenogenesis.", t: "Parthenogenesis" },
    ]},
    { ch: 2, title: "Sexual Reproduction in Flowering Plants", hiTitle: "पुष्पी पादपों में लैंगिक जनन", mcqs: [
      { q: "Innermost nourishing layer of anther wall around microsporangium is:", o: ["Tapetum", "Endothecium", "Epidermis", "Exine"], a: 0, e: "Tapetum cells are multinucleate and nourish developing pollen grains.", t: "Anther & Pollen" },
      { q: "In angiosperms, typical embryo sac at maturity is:", o: ["7-celled, 8-nucleate", "8-celled, 7-nucleate", "4-celled, 4-nucleate", "1-celled, 2-nucleate"], a: 0, e: "3 antipodals + 2 synergids + 1 egg + 1 large central cell with 2 polar nuclei.", t: "Embryo Sac" },
      { q: "Ploidy of Primary Endosperm Nucleus (PEN) in a typical angiosperm is:", o: ["Triploid (3n)", "Diploid (2n)", "Haploid (n)", "Tetraploid (4n)"], a: 0, e: "One haploid male gamete fuses with two haploid polar nuclei (triple fusion -> 3n).", t: "Double Fertilisation" },
      { q: "Exine of pollen grain is resistant to acids/alkalis due to:", o: ["Sporopollenin", "Cellulose", "Pectin", "Chitin"], a: 0, e: "Sporopollenin is one of the most resistant organic biopolymers known.", t: "Pollen Wall" },
    ]},
    { ch: 3, title: "Human Reproduction", hiTitle: "मानव जनन", mcqs: [
      { q: "Hormone surge responsible for ovulation around day 14 of the menstrual cycle is:", o: ["LH surge (Luteinising Hormone)", "Progesterone drop", "Oxytocin", "Prolactin"], a: 0, e: "Rapid LH secretion ruptures Graafian follicle releasing the secondary oocyte.", t: "Menstrual Cycle" },
      { q: "Where does normal fertilisation occur in the human female reproductive tract?", o: ["Ampullary region of Fallopian tube (oviduct)", "Uterus", "Vagina", "Ovary"], a: 0, e: "Sperm and ovum fuse in the ampullary region of the oviduct.", t: "Fertilisation" },
      { q: "Leydig (interstitial) cells in testes secrete:", o: ["Androgens (Testosterone)", "Estrogen", "FSH", "Progesterone"], a: 0, e: "Leydig cells secrete testosterone; Sertoli cells nourish developing spermatozoa.", t: "Male Reproductive System" },
      { q: "Part of sperm containing hydrolytic enzymes (hyaluronidase) to penetrate ovum is:", o: ["Acrosome", "Mitochondrial spiral (middle piece)", "Tail", "Centriole"], a: 0, e: "Acrosome is a cap-like modified Golgi structure at the anterior tip of sperm head.", t: "Spermatogenesis" },
    ]},
    { ch: 4, title: "Reproductive Health", hiTitle: "जनन स्वास्थ्य", mcqs: [
      { q: "Copper-releasing IUDs (CuT, Cu7, Multiload 375) prevent pregnancy primarily by:", o: ["Suppressing sperm motility and fertilising capacity", "Blocking oviduct permanently", "Inhibiting FSH from brain", "Killing zygote in vagina"], a: 0, e: "Cu2+ ions reduce sperm motility and viability.", t: "Contraception" },
      { q: "Transfer of an ovum collected from a donor into the fallopian tube of another female is:", o: ["GIFT (Gamete Intra Fallopian Transfer)", "ZIFT", "IUT", "ICSI"], a: 0, e: "GIFT transfers gametes; ZIFT transfers zygote/early embryo (up to 8 blastomeres) into fallopian tube.", t: "Assisted Reproductive Technologies" },
      { q: "Surgical sterilisation procedures in males and females respectively are:", o: ["Vasectomy and Tubectomy", "Tubectomy and Vasectomy", "Amniocentesis and MTP", "IUD and Implants"], a: 0, e: "Vas deferens is cut/tied in vasectomy; fallopian tubes in tubectomy.", t: "Surgical Methods" },
      { q: "Amniocentesis was legally banned for sex determination because:", o: ["It led to misuse for female foeticide", "It measures maternal blood sugar", "It cures viral infections", "It replaces vaccination"], a: 0, e: "Amniocentesis is meant only to detect chromosomal genetic disorders.", t: "Reproductive Health" },
    ]},
    { ch: 5, title: "Principles of Inheritance and Variation", hiTitle: "वंशागति तथा विविधता के सिद्धांत", mcqs: [
      { q: "Phenotypic ratio in F2 generation of a Mendelian dihybrid cross is:", o: ["9 : 3 : 3 : 1", "3 : 1", "1 : 2 : 1", "1 : 1 : 1 : 1"], a: 0, e: "Monohybrid F2 is 3:1; Dihybrid F2 is 9:3:3:1.", t: "Mendel's Laws" },
      { q: "Down's syndrome is caused by:", o: ["Trisomy of chromosome 21 (47 chromosomes)", "XO (45 chromosomes)", "XXY (47 chromosomes)", "Monosomy 18"], a: 0, e: "Turner's = 45 (XO); Klinefelter's = 47 (XXY); Down's = Trisomy 21.", t: "Chromosomal Disorders" },
      { q: "Human ABO blood grouping is a classic example of:", o: ["Multiple alleles and Co-dominance (I^A and I^B)", "Incomplete dominance", "Polygenic inheritance only", "Sex-linked inheritance"], a: 0, e: "I^A, I^B, i are 3 alleles; I^A and I^B express equally together in AB.", t: "ABO Inheritance" },
      { q: "Haemophilia and Red-Green Colour Blindness are:", o: ["X-linked recessive genetic disorders", "Autosomal dominant", "Y-linked", "Bacterial infections"], a: 0, e: "Criss-cross X-linked recessive inheritance affects males more frequently.", t: "Mendelian Disorders" },
    ]},
    { ch: 6, title: "Molecular Basis of Inheritance", hiTitle: "वंशागति के आणविक आधार", mcqs: [
      { q: "In Hershey and Chase experiment proving DNA is genetic material, DNA and protein were labelled with:", o: ["32P (DNA) and 35S (Protein coat)", "35S (DNA) and 32P (Protein)", "14C and 15N", "3H and 18O"], a: 0, e: "DNA contains phosphorus (32P); viral protein coat contains sulphur (35S).", t: "Genetic Material" },
      { q: "Start codon on mRNA coding for Methionine in eukaryotes is:", o: ["AUG", "UAA", "UAG", "UGA"], a: 0, e: "AUG is initiation codon; UAA, UAG, UGA are stop (nonsense) codons.", t: "Genetic Code" },
      { q: "In Lac Operon, what acts as the inducer binding to the repressor protein?", o: ["Allolactose (Lactose)", "Glucose", "Galactose", "Tryptophan"], a: 0, e: "Lactose/allolactose inactivates the lac repressor, turning transcription ON.", t: "Gene Regulation" },
      { q: "Okazaki fragments are formed during DNA replication on the:", o: ["Lagging strand (3' → 5' template)", "Leading strand", "RNA primer", "Ribosome"], a: 0, e: "DNA polymerase synthesizes only in 5' → 3' direction, making lagging strand discontinuous.", t: "DNA Replication" },
    ]},
    { ch: 7, title: "Evolution", hiTitle: "विकास", mcqs: [
      { q: "Thorn of Bougainvillea and tendril of Cucurbita are examples of:", o: ["Homologous organs (divergent evolution)", "Analogous organs (convergent evolution)", "Vestigial organs", "Atavism"], a: 0, e: "Same fundamental origin (axillary bud) modified for different functions = homology.", t: "Evidence for Evolution" },
      { q: "Stanley Miller's spark-discharge experiment (1953) synthesized amino acids using:", o: ["CH4, NH3, H2 and H2O vapour at 800°C", "O2, CO2 and N2", "Only glucose", "Chlorine gas"], a: 0, e: "Simulated reducing primitive Earth atmosphere producing simple amino acids.", t: "Origin of Life" },
      { q: "Hardy–Weinberg equilibrium equation is:", o: ["p^2 + 2pq + q^2 = 1", "p + q = 2", "p^2 - q^2 = 1", "pqr = 1"], a: 0, e: "Allele frequencies remain constant across generations absent mutation, migration, selection, drift.", t: "Hardy-Weinberg Principle" },
      { q: "Darwin's finches in Galapagos Islands illustrate:", o: ["Adaptive radiation", "Industrial melanism", "Genetic drift only", "Saltation"], a: 0, e: "Single ancestral seed-eating finch radiated into diverse beak forms.", t: "Adaptive Radiation" },
    ]},
    { ch: 8, title: "Human Health and Disease", hiTitle: "मानव स्वास्थ्य तथा रोग", mcqs: [
      { q: "Diagnostic test commonly used to confirm Typhoid fever (caused by Salmonella typhi) is:", o: ["Widal test", "ELISA", "Mantoux test", "Schick test"], a: 0, e: "Widal test detects typhoid agglutinins; ELISA screens for HIV/AIDS.", t: "Bacterial Diseases" },
      { q: "Infectious stage of Plasmodium (malarial parasite) injected by female Anopheles mosquito is:", o: ["Sporozoite", "Merozoite", "Gametocyte", "Trophozoite"], a: 0, e: "Sporozoites reach the liver first and then rupture RBCs releasing haemozoin.", t: "Malaria" },
      { q: "HIV retrovirus selectively infects and destroys:", o: ["Helper T-lymphocytes (CD4+ cells)", "Platelets", "RBCs", "Neurons only"], a: 0, e: "Progressive loss of Helper T-cells causes severe immunodeficiency (AIDS).", t: "AIDS" },
      { q: "Antibody abundant in colostrum (mother's first milk) conferring passive immunity is:", o: ["IgA", "IgE", "IgM", "IgG"], a: 0, e: "IgA protects mucosal surfaces and infants; IgE mediates allergy; IgG crosses placenta.", t: "Immunity" },
    ]},
    { ch: 9, title: "Strategies for Enhancement in Food Production", hiTitle: "खाद्य उत्पादन में वृद्धि की कार्यनीति", mcqs: [
      { q: "Inbreeding depression caused by continuous close inbreeding can be overcome by:", o: ["Outcrossing with an unrelated animal of same breed", "Self-pollination", "Cloning", "Antibiotics"], a: 0, e: "A single outcross restores fertility and productivity.", t: "Animal Breeding" },
      { q: "Capacity of a single plant cell/explant to regenerate into a whole new plant is:", o: ["Totipotency", "Micropropagation", "Biofortification", "Somaclonal shift"], a: 0, e: "Cellular totipotency forms the basis of plant tissue culture.", t: "Tissue Culture" },
      { q: "Breeding crops with higher levels of vitamins, minerals and healthier fats is called:", o: ["Biofortification", "Biomagnification", "Hydroponics", "Eutrophication"], a: 0, e: "Example: Golden Rice (Vitamin A), Atlas 66 wheat (high protein).", t: "Biofortification" },
      { q: "Sonalika and Kalyan Sona are high-yielding semi-dwarf varieties of:", o: ["Wheat", "Rice (Jaya, Ratna)", "Sugarcane", "Mustard"], a: 0, e: "Green Revolution varieties of wheat in India were Sonalika and Kalyan Sona.", t: "Plant Breeding" },
    ]},
    { ch: 10, title: "Microbes in Human Welfare", hiTitle: "मानव कल्याण में सूक्ष्मजीव", mcqs: [
      { q: "Immuno-suppressive agent Cyclosporin A used in organ transplants is obtained from fungus:", o: ["Trichoderma polysporum", "Penicillium notatum", "Monascus purpureus", "Aspergillus niger"], a: 0, e: "Monascus purpureus yields blood-cholesterol lowering Statins.", t: "Bioactive Molecules" },
      { q: "'Clot buster' Streptokinase for myocardial infarction patients is produced by:", o: ["Streptococcus", "Lactobacillus", "Acetobacter", "Saccharomyces"], a: 0, e: "Genetically modified Streptococcus yields Streptokinase.", t: "Enzymes from Microbes" },
      { q: "Primary gas produced in biogas plants by methanogenic bacteria (Methanobacterium) is:", o: ["Methane (CH4)", "Nitrogen", "Oxygen", "Chlorine"], a: 0, e: "Biogas contains ~50–70% CH4 along with CO2 and H2.", t: "Biogas" },
      { q: "BOD (Biochemical Oxygen Demand) of wastewater is a measure of:", o: ["Organic matter present in the water", "Dissolved salts", "Heavy metals", "Temperature"], a: 0, e: "Higher BOD indicates greater polluting organic waste potential.", t: "Sewage Treatment" },
    ]},
    { ch: 11, title: "Biotechnology: Principles and Processes", hiTitle: "जैव प्रौद्योगिकी: सिद्धांत व प्रक्रम", mcqs: [
      { q: "Restriction endonucleases ('molecular scissors') cut DNA at specific:", o: ["Palindromic nucleotide recognition sequences", "Random sugar molecules", "Telomere tips only", "Ribose rings"], a: 0, e: "Example: EcoRI recognizes 5'-GAATTC-3'.", t: "Restriction Enzymes" },
      { q: "Steps in PCR (Polymerase Chain Reaction) in correct order are:", o: ["Denaturation → Annealing → Extension", "Extension → Annealing → Denaturation", "Annealing → Denaturation → Ligation", "Ligation → Extension → Cutting"], a: 0, e: "PCR uses thermostable Taq polymerase (from Thermus aquaticus) to amplify DNA.", t: "PCR" },
      { q: "DNA fragments are separated according to size by agarose gel electrophoresis and move toward:", o: ["Anode (+ve electrode), with smaller fragments moving faster", "Cathode (-ve)", "Stay at centre", "Evaporate"], a: 0, e: "DNA is negatively charged due to phosphate groups, so it migrates toward anode.", t: "Gel Electrophoresis" },
      { q: "Enzyme used to join two DNA fragments (sticky ends) covalently is:", o: ["DNA Ligase", "Polymerase", "Helicase", "Lysozyme"], a: 0, e: "DNA ligase seals nicks by forming phosphodiester bonds.", t: "rDNA Tools" },
    ]},
    { ch: 12, title: "Biotechnology and its Applications", hiTitle: "जैव प्रौद्योगिकी एवं उसके उपयोग", mcqs: [
      { q: "Bt toxin crystals produced by Bacillus thuringiensis become active inside insect gut due to:", o: ["Alkaline pH of the insect midgut", "Acidic pH of stomach", "High temperature", "Low oxygen"], a: 0, e: "Alkaline midgut pH solubilizes crystal protoxin into active pore-forming toxin.", t: "Bt Crops" },
      { q: "First clinical gene therapy (1990) was given to a 4-year-old girl suffering from:", o: ["ADA (Adenosine Deaminase) deficiency", "Diabetes", "Sickle cell anaemia", "Hemophilia"], a: 0, e: "Functional ADA cDNA was introduced into patient's lymphocytes.", t: "Gene Therapy" },
      { q: "Human insulin (Humulin) engineered by Eli Lilly had which peptide chain absent in mature insulin?", o: ["C-peptide (only A & B chains joined by disulphide bonds)", "A-chain", "B-chain", "D-chain"], a: 0, e: "C-peptide is removed during maturation of pro-insulin into active insulin.", t: "Genetically Engineered Insulin" },
      { q: "RNA interference (RNAi) protects tobacco plants against nematode Meloidegyne incognita by:", o: ["Silencing specific parasite mRNA via dsRNA", "Mutating soil minerals", "Producing latex", "Blocking photosynthesis"], a: 0, e: "Complementary dsRNA triggers degradation of target mRNA.", t: "RNA Interference" },
    ]},
    { ch: 13, title: "Organisms and Populations", hiTitle: "जीव और समष्टियाँ", mcqs: [
      { q: "Population growth equation for Logistic (Verhulst–Pearl) growth with carrying capacity K is:", o: ["dN/dt = rN [(K - N) / K]", "dN/dt = rN", "dN/dt = K / N", "N_t = N_0 e^(rt)"], a: 0, e: "Limited resources produce an S-shaped sigmoid growth curve plateauing at K.", t: "Population Growth Models" },
      { q: "Relationship where one species benefits (+), and the other is neither harmed nor benefited (0) is:", o: ["Commensalism (e.g. orchid on mango branch)", "Mutualism (+,+)", "Parasitism (+,-)", "Amensalism (-,0)"], a: 0, e: "Cattle egret and grazing cattle / clownfish and sea anemone show commensalism.", t: "Population Interactions" },
      { q: "Allen's Rule states that mammals from colder climates generally have:", o: ["Shorter ears and limbs to minimize heat loss", "Longer ears", "No hair", "Darker wings"], a: 0, e: "Reduced surface-area-to-volume ratio conserves body heat.", t: "Adaptations" },
      { q: "Age pyramid with a very broad base (pre-reproductive >> reproductive) indicates a population that is:", o: ["Expanding (rapidly growing)", "Stable", "Declining", "Extinct"], a: 0, e: "Broad base shows high birth rate and growing future cohort.", t: "Age Pyramids" },
    ]},
    { ch: 14, title: "Ecosystem", hiTitle: "पारितंत्र", mcqs: [
      { q: "According to Lindeman's 10% law, how much energy transfers to the next trophic level?", o: ["About 10%", "90%", "50%", "100%"], a: 0, e: "About 90% is lost as heat/respiration; only ~10% passes upward.", t: "Energy Flow" },
      { q: "Which ecological pyramid is ALWAYS upright in all natural ecosystems?", o: ["Pyramid of Energy", "Pyramid of Biomass", "Pyramid of Number", "All three"], a: 0, e: "Energy always decreases from lower to higher trophic levels due to thermodynamics.", t: "Ecological Pyramids" },
      { q: "In an aquatic (sea) ecosystem, the pyramid of biomass is often:", o: ["Inverted (phytoplankton biomass < zooplankton/fish)", "Always upright", "Spindle-shaped only", "Flat"], a: 0, e: "Phytoplankton reproduce rapidly despite small standing crop biomass.", t: "Pyramid of Biomass" },
      { q: "Sequence of primary ecological succession on bare rock (xerarch) starts with:", o: ["Pioneer species like Lichens → Mosses → Herbs → Shrubs → Forest", "Trees first", "Shrubs → Lichens", "Fishes"], a: 0, e: "Lichens secrete acids weathering rock into soil.", t: "Ecological Succession" },
    ]},
    { ch: 15, title: "Biodiversity and Conservation", hiTitle: "जैव विविधता एवं संरक्षण", mcqs: [
      { q: "Species–area relationship (log S = log C + Z log A) was formulated by:", o: ["Alexander von Humboldt", "Edward Wilson", "David Tilman", "Paul Ehrlich"], a: 0, e: "Humboldt observed species richness increases with explored area up to a limit.", t: "Biodiversity Patterns" },
      { q: "Examples of Ex-situ (off-site) conservation include:", o: ["Zoological parks, Botanical gardens & Cryopreservation", "National parks", "Biosphere reserves", "Sacred groves"], a: 0, e: "National parks, sanctuaries and sacred groves are In-situ; zoos & seed banks are Ex-situ.", t: "Conservation Strategies" },
      { q: "The 'Evil Quartet' of biodiversity loss includes Habitat loss, Over-exploitation, Alien species invasion and:", o: ["Co-extinctions", "Photosynthesis", "Pollination", "Succession"], a: 0, e: "4 major causes driving species extinctions globally.", t: "Causes of Biodiversity Loss" },
      { q: "Which Indian hotspots are recognized among global biodiversity hotspots?", o: ["Western Ghats–Sri Lanka, Indo-Burma and Himalaya", "Thar Desert", "Gangetic Plains", "Deccan Plateau alone"], a: 0, e: "India encompasses parts of 4 biodiversity hotspots (including Sundaland/Nicobar).", t: "Hotspots" },
    ]},
    { ch: 16, title: "Environmental Issues", hiTitle: "पर्यावरण के मुद्दे", mcqs: [
      { q: "Electrostatic precipitator in thermal power plants removes over 99% of:", o: ["Particulate matter from exhaust", "Carbon dioxide", "Noise", "Water hardness"], a: 0, e: "Negatively charged dust particles are collected on grounded plates.", t: "Air Pollution Control" },
      { q: "Increase in concentration of a non-biodegradable toxicant (like DDT) at successive trophic levels is:", o: ["Biomagnification", "Eutrophication", "Algal bloom", "Decomposition"], a: 0, e: "DDT increases from 0.003 ppb in water up to 25 ppm in fish-eating birds.", t: "Biomagnification" },
      { q: "Natural aging of a lake by nutrient enrichment (nitrates & phosphates) is called:", o: ["Eutrophication", "Biomagnification", "Greenhouse effect", "Incineration"], a: 0, e: "Excess nutrients spur algal blooms that deplete dissolved oxygen.", t: "Water Pollution" },
      { q: "Thickness of atmospheric ozone column is measured in:", o: ["Dobson Units (DU)", "Decibels (dB)", "Becquerel", "ppm"], a: 0, e: "1 DU ≈ 0.01 mm thick layer of pure ozone at STP; normal ozone ~300 DU.", t: "Ozone Layer" },
    ]},
  ],
};

function escapePlainToHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br/>");
}

function buildSeniorEntriesForClass(
  cls: 11 | 12,
  board: BoardEdition
): LucentNoteEntry[] {
  const bank = cls === 11 ? CLASS_11_SYLLABUS_BANK : CLASS_12_SYLLABUS_BANK;
  const isBseb = board === "bseb";
  const subjects: SeniorSubjectKey[] = ["Mathematics", "Physics", "Chemistry", "Biology"];
  const entries: LucentNoteEntry[] = [];

  for (const subj of subjects) {
    const chapters = bank[subj] || [];
    for (const ch of chapters) {
      const lessonId = `c${cls}_${subj.slice(0, 3).toLowerCase()}_${ch.ch}`;
      const displayTitle = isBseb ? ch.hiTitle : ch.title;
      const pages = ch.mcqs.map((m, idx) => {
        const subtopicLabel = m.t || displayTitle;
        const noteText = `${ch.title} (${ch.hiTitle}) — ${subtopicLabel}: ${m.e}`;
        return {
          id: `def_pg_${lessonId}_${idx + 1}`,
          pageNo: idx + 1,
          subtopic: subtopicLabel,
          subtopicEn: subtopicLabel,
          subtopicHi: subtopicLabel,
          topicName: subtopicLabel,
          title: subtopicLabel,
          chunkNotes: noteText,
          htmlNotes: `<div class="space-y-2"><p class="font-bold">${escapePlainToHtml(subtopicLabel)}</p><p>${escapePlainToHtml(noteText)}</p></div>`,
          mcqs: [
            {
              id: `${board}_${lessonId}_q${idx + 1}`,
              question: m.q,
              options: [...m.o],
              correctAnswer: m.a,
              explanation: m.e,
              topic: subtopicLabel,
              subtopic: subtopicLabel,
              topicTitle: displayTitle,
              chapterTitle: `Ch ${ch.ch} · ${displayTitle}`,
              subject: subj,
              questionType: "DIRECT_MCQ" as const,
            },
          ],
          videos: [],
          audioUrl: "",
          pdfUrl: "",
        };
      });

      entries.push({
        id: `default_${board}_${lessonId}`,
        defaultLessonId: lessonId,
        subject: subj,
        subjectId: subj.toLowerCase(),
        bookName: isBseb ? "NCERT / Bihar Board Class 11-12" : "NCERT CBSE (Class 11–12)",
        lessonTitle: displayTitle,
        lessonTitleEn: ch.title,
        lessonTitleHi: ch.hiTitle,
        chapterNo: ch.ch,
        classLevel: String(cls),
        board: isBseb ? "BSEB" : "CBSE",
        boardEdition: board,
        chapterId: lessonId,
        subtopics: Array.from(new Set(ch.mcqs.map((m) => m.t || displayTitle))),
        pages,
        mcqOnly: false,
        isDefaultCurriculum: true,
        createdAt: "2026-01-01T00:00:00.000Z",
      });
    }
  }

  return entries;
}

export function getSeniorSecondaryDefaultNotesForClass(
  cls: 11 | 12,
  board: BoardEdition = "cbse"
): LucentNoteEntry[] {
  return buildSeniorEntriesForClass(cls, board);
}
