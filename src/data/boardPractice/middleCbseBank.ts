import {
  compileLesson100Mcqs,
  makeNumericMcq,
  type LessonBlueprint,
} from "./generators";
import type { BoardClassLevel, BoardMcqQuestion, BoardSubjectId } from "./types";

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

const CBSE_MIDDLE_BLUEPRINTS: LessonBlueprint[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 8 PHYSICS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 8,
    subjectId: "physics",
    lessonId: "c8_phy_1",
    lessonTitle: "Force, Pressure & Friction",
    directMcqs: [
      {
        question: "The SI unit of pressure is:",
        answer: "Pascal (N/m²)",
        wrongs: ["Newton", "Joule", "Watt"],
        explanation: "Pressure = Force / Area, so its SI unit is N/m² which is called Pascal (Pa).",
      },
      {
        question: "Which type of friction has the smallest magnitude for the same surfaces?",
        answer: "Rolling friction",
        wrongs: ["Static friction", "Sliding friction", "Limiting friction"],
        explanation: "Rolling friction is smaller than sliding friction, which is smaller than static friction.",
      },
      {
        question: "Atmospheric pressure at sea level is measured using a:",
        answer: "Barometer",
        wrongs: ["Thermometer", "Hydrometer", "Anemometer"],
        explanation: "A barometer measures atmospheric pressure; Torricelli invented the mercury barometer.",
      },
      {
        question: "Why do school bags have wide straps instead of thin strings?",
        answer: "Wide straps increase contact area and reduce pressure on shoulders",
        wrongs: ["Wide straps reduce mass of the bag", "Wide straps increase gravitational force", "Thin strings decrease mass"],
        explanation: "Since Pressure = Force / Area, increasing area decreases pressure for the same weight.",
      },
      {
        question: "Substances applied between moving machine parts to reduce friction are called:",
        answer: "Lubricants",
        wrongs: ["Catalysts", "Insulators", "Electrolytes"],
        explanation: "Oil, grease, and graphite act as lubricants by forming a thin layer between surfaces.",
      },
      {
        question: "The frictional force exerted by fluids (liquids and gases) is called:",
        answer: "Drag",
        wrongs: ["Thrust", "Upthrust", "Tension"],
        explanation: "Fluid friction is called drag; streamlined shapes reduce drag.",
      },
    ],
    facts: [
      { term: "Formula for Pressure", answer: "Force / Area perpendicular to surface" },
      { term: "SI unit of Force", answer: "Newton (N)" },
      { term: "Electrostatic force is an example of", answer: "Non-contact force" },
      { term: "Muscular force is an example of", answer: "Contact force" },
      { term: "Shape given to aeroplanes and fish to reduce fluid friction", answer: "Streamlined shape" },
      { term: "Liquid pressure with depth", answer: "Increases as depth increases" },
      { term: "Pressure exerted by liquid on the walls of a container", answer: "Equal at the same depth in all directions" },
      { term: "Force that keeps a stationary object from starting to slide", answer: "Static friction" },
      { term: "Grooves on vehicle tyres", answer: "Increase friction for better road grip" },
      { term: "Device used to measure small forces in lab", answer: "Spring balance" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 16 && qs.length < count; i++) {
        const area = 2 + (i % 5);
        const pressure = 15 + i * 5;
        const force = area * pressure;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 8,
            subjectId: "physics",
            lessonId: "c8_phy_1",
            lessonTitle: "Force, Pressure & Friction",
            question: `A force of ${force} N acts uniformly on an area of ${area} m². Calculate the pressure exerted:`,
            correctValue: pressure,
            offsets: [5, -5, 10],
            suffix: " Pa",
            explanation: `Pressure = Force / Area = ${force} / ${area} = ${pressure} Pa.`,
            tag: "Pressure Numerical",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
  {
    classLevel: 8,
    subjectId: "physics",
    lessonId: "c8_phy_2",
    lessonTitle: "Sound",
    directMcqs: [
      {
        question: "Sound CANNOT travel through which of the following?",
        answer: "Vacuum",
        wrongs: ["Air", "Water", "Steel"],
        explanation: "Sound is a mechanical wave requiring a material medium; it cannot travel in vacuum.",
      },
      {
        question: "The audible range of frequency for human ears is:",
        answer: "20 Hz to 20,000 Hz",
        wrongs: ["0 Hz to 20 Hz", "20,000 Hz to 50,000 Hz", "2 Hz to 200 Hz"],
        explanation: "Humans hear sounds from 20 Hz to 20 kHz; below 20 Hz is infrasonic and above 20 kHz is ultrasonic.",
      },
      {
        question: "The pitch (shrillness) of a sound depends directly on its:",
        answer: "Frequency",
        wrongs: ["Amplitude", "Speed", "Medium density"],
        explanation: "Higher frequency gives a higher pitch (shrill voice); higher amplitude gives greater loudness.",
      },
      {
        question: "The loudness of sound is proportional to the square of the:",
        answer: "Amplitude of vibration",
        wrongs: ["Time period", "Wavelength", "Frequency"],
        explanation: "Loudness ∝ (Amplitude)² and is measured in decibels (dB).",
      },
      {
        question: "In humans, sound is produced by the vibration of vocal cords located in the:",
        answer: "Larynx (voice box)",
        wrongs: ["Pharynx", "Trachea", "Oesophagus"],
        explanation: "The larynx at the upper end of the windpipe contains two vocal cords.",
      },
    ],
    facts: [
      { term: "SI unit of frequency", answer: "Hertz (Hz)" },
      { term: "Unit used to express loudness of sound", answer: "Decibel (dB)" },
      { term: "Relationship between frequency f and time period T", answer: "f = 1 / T" },
      { term: "Sounds with frequency above 20,000 Hz", answer: "Ultrasonic sounds" },
      { term: "Sounds with frequency below 20 Hz", answer: "Infrasonic sounds" },
      { term: "Thin stretched membrane inside the ear that vibrates", answer: "Eardrum (tympanic membrane)" },
      { term: "Speed of sound is fastest in", answer: "Solids (like steel)" },
      { term: "Unpleasant loud sound above 80 dB causes", answer: "Noise pollution" },
      { term: "Maximum displacement of a vibrating body from mean position", answer: "Amplitude" },
      { term: "Time taken to complete one oscillation", answer: "Time period" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 16 && qs.length < count; i++) {
        const secs = 2 + (i % 4);
        const freq = 10 + i * 5;
        const oscillations = freq * secs;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 8,
            subjectId: "physics",
            lessonId: "c8_phy_2",
            lessonTitle: "Sound",
            question: `A pendulum makes ${oscillations} oscillations in ${secs} seconds. What is its frequency?`,
            correctValue: freq,
            offsets: [5, -5, 10],
            suffix: " Hz",
            explanation: `Frequency = Oscillations / Time = ${oscillations} / ${secs} = ${freq} Hz.`,
            tag: "Frequency Numerical",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
  {
    classLevel: 8,
    subjectId: "physics",
    lessonId: "c8_phy_3",
    lessonTitle: "Chemical Effects of Current & Natural Phenomena",
    directMcqs: [
      {
        question: "The process of depositing a layer of any desired metal on another material by electricity is:",
        answer: "Electroplating",
        wrongs: ["Galvanisation", "Sublimation", "Distillation"],
        explanation: "Electroplating uses chemical effects of electric current, e.g., chromium plating on taps.",
      },
      {
        question: "Which liquid is a poor conductor of electricity?",
        answer: "Distilled water",
        wrongs: ["Lemon juice", "Salt water", "Vinegar"],
        explanation: "Distilled water has no dissolved salts/ions, so it does not conduct electricity well.",
      },
      {
        question: "Like charges always ____ each other, while unlike charges ____ each other.",
        answer: "repel, attract",
        wrongs: ["attract, repel", "repel, neutralise only", "do not affect, attract"],
        explanation: "Fundamental law of electrostatics: like charges repel and unlike charges attract.",
      },
      {
        question: "Which instrument is used to detect whether an object is carrying an electric charge?",
        answer: "Electroscope",
        wrongs: ["Seismograph", "Barometer", "Galvanometer"],
        explanation: "A gold-leaf electroscope detects electric charge by divergence of its metal strips.",
      },
      {
        question: "The magnitude (destructive energy) of an earthquake is expressed on the:",
        answer: "Richter scale",
        wrongs: ["Decibel scale", "Kelvin scale", "Mohs scale"],
        explanation: "Richter scale measures earthquake magnitude; earthquakes > 7.0 are highly destructive.",
      },
    ],
    facts: [
      { term: "Charge acquired by a glass rod rubbed with silk", answer: "Positive charge" },
      { term: "Charge acquired by an ebonite/plastic rod rubbed with wool", answer: "Negative charge" },
      { term: "Process of transferring charge from a charged body to Earth", answer: "Earthing" },
      { term: "Metal rod installed on tall buildings to protect from lightning", answer: "Lightning conductor" },
      { term: "Instrument that records seismic waves of an earthquake", answer: "Seismograph" },
      { term: "Two leads of an LED: longer lead connects to", answer: "Positive terminal of battery" },
      { term: "Weak electric current tester more sensitive than a bulb", answer: "LED (Light Emitting Diode) or magnetic compass" },
      { term: "Metal coated on iron cans to prevent food reaction", answer: "Tin (electroplated on iron)" },
      { term: "Metal coated on iron bridges to prevent rusting", answer: "Zinc" },
      { term: "Weak zones along Earth's plate boundaries prone to earthquakes", answer: "Seismic or fault zones" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "physics",
    lessonId: "c8_phy_4",
    lessonTitle: "Light, Stars & The Solar System",
    directMcqs: [
      {
        question: "According to the laws of reflection, if the angle of incidence is 38°, the angle of reflection is:",
        answer: "38°",
        wrongs: ["52°", "76°", "90°"],
        explanation: "First law of reflection: Angle of incidence (∠i) is always equal to angle of reflection (∠r).",
      },
      {
        question: "How many images are formed when two plane mirrors are placed at 90° to each other?",
        answer: "3",
        wrongs: ["2", "4", "Infinite"],
        explanation: "Number of images = (360° / θ) - 1 = (360 / 90) - 1 = 3.",
      },
      {
        question: "Which part of the human eye controls the size of the pupil and gives the eye its colour?",
        answer: "Iris",
        wrongs: ["Retina", "Cornea", "Optic nerve"],
        explanation: "The iris regulates the amount of light entering the eye by adjusting pupil size.",
      },
      {
        question: "Which planet is the brightest object in the night sky after the Moon and is called Morning/Evening Star?",
        answer: "Venus",
        wrongs: ["Mars", "Mercury", "Jupiter"],
        explanation: "Venus reflects a large fraction of sunlight due to thick clouds and shines brightly.",
      },
      {
        question: "Which planet has the highest number of natural moons and prominent icy rings?",
        answer: "Saturn",
        wrongs: ["Mercury", "Venus", "Mars"],
        explanation: "Saturn is famous for its wide system of bright rings and numerous moons.",
      },
    ],
    facts: [
      { term: "Spot on the retina where no sensory cells exist (no vision)", answer: "Blind spot" },
      { term: "Retinal cells sensitive to bright light and colours", answer: "Cones" },
      { term: "Retinal cells sensitive to dim light", answer: "Rods" },
      { term: "Tactile reading system for visually impaired persons", answer: "Braille system (63 dot patterns)" },
      { term: "Nearest star to Earth after the Sun", answer: "Proxima Centauri (≈ 4.3 light years)" },
      { term: "Distance travelled by light in one year", answer: "1 Light year" },
      { term: "Star that appears stationary in the northern sky", answer: "Pole Star (Dhruv Tara)" },
      { term: "Belt of small rocky bodies orbiting between Mars and Jupiter", answer: "Asteroid belt" },
      { term: "Bright streaks of light when space rocks burn in Earth's atmosphere", answer: "Meteors (shooting stars)" },
      { term: "First artificial satellite launched by India in 1975", answer: "Aryabhata" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const angles = [30, 45, 60, 72, 90, 120, 180];
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < angles.length && qs.length < count; i++) {
        const theta = angles[i];
        const imgs = 360 / theta - 1;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 8,
            subjectId: "physics",
            lessonId: "c8_phy_4",
            lessonTitle: "Light, Stars & The Solar System",
            question: `Two plane mirrors are kept inclined at an angle of ${theta}°. How many images of an object placed between them are formed?`,
            correctValue: imgs,
            offsets: [1, -1, 2],
            suffix: " images",
            explanation: `Number of images = (360° / ${theta}°) - 1 = ${imgs}.`,
            tag: "Multiple Reflection",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 7 PHYSICS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 7,
    subjectId: "physics",
    lessonId: "c7_phy_1",
    lessonTitle: "Heat & Temperature",
    directMcqs: [
      {
        question: "What is the normal temperature of a healthy human body?",
        answer: "37°C (98.6°F)",
        wrongs: ["35°C", "40°C", "42°C"],
        explanation: "Normal human body temperature is 37°C or 98.6°F.",
      },
      {
        question: "What is the temperature range marked on a standard clinical thermometer?",
        answer: "35°C to 42°C",
        wrongs: ["-10°C to 110°C", "0°C to 100°C", "20°C to 50°C"],
        explanation: "Human body temperature does not normally drop below 35°C or rise above 42°C.",
      },
      {
        question: "Heat from the Sun reaches Earth through which mode of transfer?",
        answer: "Radiation",
        wrongs: ["Conduction", "Convection", "Evaporation"],
        explanation: "Radiation does not require any medium and can travel through the vacuum of space.",
      },
      {
        question: "During daytime in coastal areas, cool air blows from sea towards land. This is called:",
        answer: "Sea breeze",
        wrongs: ["Land breeze", "Trade wind", "Cyclone"],
        explanation: "Land heats faster than water during the day, so warm air rises over land and cool sea air moves in.",
      },
      {
        question: "Which metal is used inside common clinical thermometers because it expands uniformly and doesn't stick to glass?",
        answer: "Mercury",
        wrongs: ["Sodium", "Iron", "Aluminium"],
        explanation: "Mercury is a liquid metal with uniform thermal expansion and bright silvery visibility.",
      },
    ],
    facts: [
      { term: "Range of a standard laboratory thermometer", answer: "-10°C to 110°C" },
      { term: "Preventive bend in clinical thermometer that stops mercury from falling", answer: "Kink (constriction)" },
      { term: "Mode of heat transfer in solids", answer: "Conduction" },
      { term: "Mode of heat transfer in liquids and gases", answer: "Convection" },
      { term: "Substances that do not allow heat to pass easily (e.g., wood, plastic)", answer: "Insulators (poor conductors)" },
      { term: "Best colours for summer clothes", answer: "Light / white colours (reflect heat)" },
      { term: "Best colours for winter clothes", answer: "Dark colours (absorb more heat)" },
      { term: "Cool air blowing from land towards sea at night", answer: "Land breeze" },
      { term: "Reason woollen clothes keep us warm", answer: "Air trapped in wool fibres acts as an insulator" },
      { term: "SI unit of temperature", answer: "Kelvin (K)" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "physics",
    lessonId: "c7_phy_2",
    lessonTitle: "Motion & Time",
    directMcqs: [
      {
        question: "The basic (SI) unit of speed is:",
        answer: "m/s (metre per second)",
        wrongs: ["km/h", "m/min", "km/s"],
        explanation: "Since SI unit of distance is metre (m) and time is second (s), SI unit of speed is m/s.",
      },
      {
        question: "Which instrument in a vehicle measures the distance travelled by it?",
        answer: "Odometer",
        wrongs: ["Speedometer", "Barometer", "Anemometer"],
        explanation: "Odometer records distance (in km), whereas speedometer displays instantaneous speed (km/h).",
      },
      {
        question: "A distance-time graph that is a straight line inclined to the time axis represents:",
        answer: "Uniform (constant) speed",
        wrongs: ["Object at rest", "Non-uniform motion", "Zero velocity"],
        explanation: "Equal distances in equal intervals give a straight slanted distance-time line.",
      },
      {
        question: "What does a horizontal straight line parallel to the time axis on a distance-time graph indicate?",
        answer: "The object is at rest (stationary)",
        wrongs: ["Uniform acceleration", "High speed", "Decreasing speed"],
        explanation: "Distance does not change as time passes, meaning speed is zero.",
      },
    ],
    facts: [
      { term: "Formula relating Distance, Speed and Time", answer: "Speed = Distance / Time" },
      { term: "Instrument that shows instantaneous speed of a vehicle", answer: "Speedometer" },
      { term: "Scientist who discovered that time period of a pendulum is constant for a given length", answer: "Galileo Galilei" },
      { term: "One complete to-and-fro motion of a simple pendulum", answer: "One oscillation" },
      { term: "Motion of a simple pendulum is an example of", answer: "Periodic (oscillatory) motion" },
      { term: "Factor on which time period of a simple pendulum depends", answer: "Length of the pendulum" },
      { term: "Modern watches keep accurate time using oscillations of", answer: "Quartz crystals" },
      { term: "Conversion factor from km/h to m/s", answer: "Multiply by 5/18" },
      { term: "Ancient Indian sun-shadow timekeeping monument in Delhi/Jaipur", answer: "Jantar Mantar (Sundial)" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 16 && qs.length < count; i++) {
        const speed = 15 + i * 5;
        const hrs = 2 + (i % 4);
        const dist = speed * hrs;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 7,
            subjectId: "physics",
            lessonId: "c7_phy_2",
            lessonTitle: "Motion & Time",
            question: `A car covers a distance of ${dist} km in ${hrs} hours with uniform speed. Find its speed:`,
            correctValue: speed,
            offsets: [5, -5, 10],
            suffix: " km/h",
            explanation: `Speed = Distance / Time = ${dist} / ${hrs} = ${speed} km/h.`,
            tag: "Speed Numerical",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
  {
    classLevel: 7,
    subjectId: "physics",
    lessonId: "c7_phy_3",
    lessonTitle: "Electric Current, Effects & Light",
    directMcqs: [
      {
        question: "The safety device based on the heating effect of electric current is:",
        answer: "Electric fuse",
        wrongs: ["Electromagnet", "Voltmeter", "Dry cell"],
        explanation: "A fuse wire has a low melting point and melts to break the circuit during excess current.",
      },
      {
        question: "A coil of insulated wire wound around a soft iron core carrying current behaves as:",
        answer: "An electromagnet",
        wrongs: ["A permanent magnet", "An electric fuse", "A solar cell"],
        explanation: "Magnetic effect of electric current turns the soft iron core into a temporary electromagnet.",
      },
      {
        question: "Which mirror is used by dentists to see an enlarged image of teeth?",
        answer: "Concave mirror",
        wrongs: ["Convex mirror", "Plane mirror", "Cylindrical mirror"],
        explanation: "A concave mirror forms a virtual, erect, and magnified image when the object is very close.",
      },
      {
        question: "Which mirror is used as a rear-view mirror in vehicles to cover a wider field of view?",
        answer: "Convex mirror",
        wrongs: ["Concave mirror", "Plane mirror", "Parabolic mirror"],
        explanation: "Convex mirrors always produce erect, diminished images over a wide field of view.",
      },
      {
        question: "Which lens always forms a virtual, erect, and diminished image?",
        answer: "Concave lens (diverging lens)",
        wrongs: ["Convex lens", "Bifocal lens", "Cylindrical lens"],
        explanation: "Concave lenses diverge light rays and always form upright, smaller virtual images.",
      },
    ],
    facts: [
      { term: "Modern automatic safety switch that replaces fuse wires", answer: "MCB (Miniature Circuit Breaker)" },
      { term: "Scientist who discovered magnetic effect of electric current (1820)", answer: "Hans Christian Oersted" },
      { term: "High-resistance alloy used in electric heater coils", answer: "Nichrome" },
      { term: "Standard mark ensuring safety of electrical appliances in India", answer: "ISI mark" },
      { term: "Image that can be obtained on a screen", answer: "Real image" },
      { term: "Image formed by a plane mirror", answer: "Virtual, erect, same size and laterally inverted" },
      { term: "Lens thicker in the middle and thinner at the edges (magnifying glass)", answer: "Convex lens (converging)" },
      { term: "Splitting of white sunlight into 7 colours by a glass prism", answer: "Dispersion of light" },
      { term: "Disc painted with 7 rainbow colours that looks white when spun fast", answer: "Newton's colour disc" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 6 PHYSICS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 6,
    subjectId: "physics",
    lessonId: "c6_phy_1",
    lessonTitle: "Motion & Measurement of Distances",
    directMcqs: [
      {
        question: "The SI unit of length is:",
        answer: "Metre (m)",
        wrongs: ["Centimetre", "Kilometre", "Foot"],
        explanation: "The International System of Units (SI) defines the metre (m) as the standard unit of length.",
      },
      {
        question: "How many millimetres make 1 metre?",
        answer: "1000 mm",
        wrongs: ["10 mm", "100 mm", "10,000 mm"],
        explanation: "1 m = 100 cm and 1 cm = 10 mm, so 1 m = 100 × 10 = 1000 mm.",
      },
      {
        question: "The motion of the blades of an electric fan is an example of:",
        answer: "Circular motion",
        wrongs: ["Rectilinear motion", "Random motion", "Linear motion"],
        explanation: "Each point on the fan blade moves along a circular path at a fixed distance from the centre.",
      },
      {
        question: "March-past of soldiers on a straight road is an example of:",
        answer: "Rectilinear motion",
        wrongs: ["Circular motion", "Oscillatory motion", "Rotational motion"],
        explanation: "Motion along a straight line is called rectilinear motion.",
      },
    ],
    facts: [
      { term: "1 kilometre equals", answer: "1000 metres" },
      { term: "1 centimetre equals", answer: "10 millimetres" },
      { term: "Motion that repeats itself after fixed intervals of time", answer: "Periodic motion" },
      { term: "Two simultaneous motions shown by a rolling ball", answer: "Rectilinear + Rotational motion" },
      { term: "Correct position of eye while reading a ruler scale", answer: "Directly vertically above the mark (avoids parallax error)" },
      { term: "Tool used to measure length of a curved line accurately", answer: "Thread and metre scale" },
      { term: "Old non-standard body-part unit equal to elbow-to-fingertip length", answer: "Cubit" },
      { term: "Motion of a plucked guitar string", answer: "Periodic / Vibratory motion" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "physics",
    lessonId: "c6_phy_2",
    lessonTitle: "Light, Shadows & Reflections",
    directMcqs: [
      {
        question: "Objects that emit light of their own (such as the Sun and a glowing bulb) are called:",
        answer: "Luminous objects",
        wrongs: ["Opaque objects", "Transparent objects", "Non-luminous objects"],
        explanation: "Luminous bodies generate their own light; the Moon is non-luminous and reflects sunlight.",
      },
      {
        question: "Which type of material casts a sharp, dark shadow?",
        answer: "Opaque material",
        wrongs: ["Transparent material", "Air", "Clear glass"],
        explanation: "Opaque materials block light completely, forming a dark shadow behind them.",
      },
      {
        question: "What kind of image is formed by a pinhole camera?",
        answer: "Real and upside down (inverted)",
        wrongs: ["Virtual and erect", "Magnified and upright", "Always colourless"],
        explanation: "Because light travels in straight lines, rays cross at the pinhole forming an inverted image.",
      },
      {
        question: "A frosted glass window that allows light only partially through it is:",
        answer: "Translucent",
        wrongs: ["Transparent", "Opaque", "Luminous"],
        explanation: "Translucent objects let partial light pass, making objects behind appear blurred.",
      },
    ],
    facts: [
      { term: "Path along which light always travels in a uniform medium", answer: "Straight line (rectilinear propagation)" },
      { term: "Three requirements for shadow formation", answer: "Light source, opaque object, and a screen" },
      { term: "Colour of a shadow formed by any coloured opaque object", answer: "Always dark / black" },
      { term: "Material through which objects are seen clearly (e.g., clear glass)", answer: "Transparent material" },
      { term: "Optical device using two plane mirrors to see over obstacles", answer: "Periscope" },
      { term: "Natural pinhole cameras seen under dense tree shade", answer: "Circular patches of sunlight between leaves" },
      { term: "Bouncing back of light from a polished shiny surface", answer: "Reflection of light" },
      { term: "Why we can see the Moon at night", answer: "It reflects sunlight toward Earth" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "physics",
    lessonId: "c6_phy_3",
    lessonTitle: "Electricity, Circuits & Fun with Magnets",
    directMcqs: [
      {
        question: "The thin coiled wire inside an electric bulb that glows to produce light is made of:",
        answer: "Tungsten filament",
        wrongs: ["Copper", "Plastic", "Rubber"],
        explanation: "Tungsten has a very high melting point (~3400°C) and glows brightly when current passes.",
      },
      {
        question: "In an electric cell, which cap acts as the positive terminal?",
        answer: "Metal cap on top",
        wrongs: ["Flat metal disc at bottom", "Plastic wrapper", "Cardboard cylinder"],
        explanation: "The metal cap is the positive (+) terminal and the flat metal disc base is the negative (-) terminal.",
      },
      {
        question: "Which of the following is a magnetic material?",
        answer: "Cobalt (along with Iron and Nickel)",
        wrongs: ["Plastic", "Copper", "Wood"],
        explanation: "Iron, nickel, and cobalt are attracted by magnets.",
      },
      {
        question: "A freely suspended bar magnet always aligns itself in which direction?",
        answer: "North–South direction",
        wrongs: ["East–West direction", "North-East direction", "Vertical direction"],
        explanation: "Earth's magnetic field aligns a freely suspended magnet along the geographic North-South axis.",
      },
    ],
    facts: [
      { term: "Direction of conventional electric current in a closed circuit", answer: "Positive (+) terminal to Negative (-) terminal" },
      { term: "Materials that do NOT allow electric current to pass through them", answer: "Insulators (rubber, wood, plastic)" },
      { term: "Materials that allow electric current to flow easily", answer: "Conductors (copper, aluminium, graphite)" },
      { term: "Device used to open or close an electric circuit safely", answer: "Electric switch" },
      { term: "Regions of a bar magnet where magnetic attraction is strongest", answer: "Poles (near the two ends)" },
      { term: "Natural magnet discovered in ancient Greece", answer: "Magnetite (Lodestone)" },
      { term: "What happens when North pole of one magnet is brought near North pole of another", answer: "They repel each other" },
      { term: "Ways a magnet can lose its magnetism", answer: "Heating, hammering, or dropping from height" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 8 CHEMISTRY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 8,
    subjectId: "chemistry",
    lessonId: "c8_che_1",
    lessonTitle: "Synthetic Fibres & Plastics",
    directMcqs: [
      {
        question: "Which synthetic fibre is called 'artificial silk' because it is obtained by chemical treatment of wood pulp?",
        answer: "Rayon",
        wrongs: ["Nylon", "Polyester", "Acrylic"],
        explanation: "Rayon resembles silk in texture and is regenerated from natural cellulose (wood pulp).",
      },
      {
        question: "Which was the first fully synthetic fibre made from coal, water, and air, used in parachutes and ropes?",
        answer: "Nylon",
        wrongs: ["Rayon", "Cotton", "Jute"],
        explanation: "Nylon thread is actually stronger than a steel wire of comparable thickness.",
      },
      {
        question: "Plastics like Bakelite and Melamine that CANNOT be softened again on heating are called:",
        answer: "Thermosetting plastics",
        wrongs: ["Thermoplastics", "Elastomers", "Biopolymers"],
        explanation: "Thermosetting plastics keep their moulded shape permanently; Bakelite makes switches and handles.",
      },
      {
        question: "Which plastic is used as a non-stick coating on frying pans?",
        answer: "Teflon",
        wrongs: ["PVC", "Polythene", "Melamine"],
        explanation: "Teflon repels oil and water, making it ideal for non-stick cookware.",
      },
    ],
    facts: [
      { term: "Synthetic fibre resembling wool used for winter sweaters", answer: "Acrylic" },
      { term: "Common polyester fibre used in wrinkle-free shirts", answer: "Terylene" },
      { term: "Polyester used to make transparent water bottles and jars", answer: "PET (Polyethylene Terephthalate)" },
      { term: "Fire-resistant thermosetting plastic coating firefighters' uniforms", answer: "Melamine" },
      { term: "Plastics that deform easily on heating (PVC, Polythene)", answer: "Thermoplastics" },
      { term: "5R principle for sustainable plastic use", answer: "Reduce, Reuse, Recycle, Recover, Refuse" },
      { term: "Small repeating chemical units joining to form a polymer", answer: "Monomers" },
      { term: "Polythene is made by joining monomers of", answer: "Ethene" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "chemistry",
    lessonId: "c8_che_2",
    lessonTitle: "Materials: Metals & Non-Metals",
    directMcqs: [
      {
        question: "Which metal is liquid at room temperature?",
        answer: "Mercury",
        wrongs: ["Sodium", "Zinc", "Magnesium"],
        explanation: "Mercury is the only metal that remains liquid at room temperature (~25°C).",
      },
      {
        question: "Which non-metal is stored under water because it catches fire rapidly in air?",
        answer: "White Phosphorus",
        wrongs: ["Sulphur", "Carbon", "Iodine"],
        explanation: "Phosphorus reacts vigorously with atmospheric oxygen, so it is kept immersed in water.",
      },
      {
        question: "Why are Sodium and Potassium stored under kerosene oil?",
        answer: "They react violently with both oxygen and water",
        wrongs: ["To prevent melting", "To increase lustre", "Because they dissolve in oil"],
        explanation: "Sodium and potassium are highly reactive alkali metals that ignite on contact with water or moist air.",
      },
      {
        question: "The property by which metals can be beaten into thin sheets is called:",
        answer: "Malleability",
        wrongs: ["Ductility", "Sonority", "Conductivity"],
        explanation: "Aluminium foil and silver leaf demonstrate high malleability of metals.",
      },
      {
        question: "Which gas burns with a 'pop' sound when metals react with dilute acids?",
        answer: "Hydrogen (H₂)",
        wrongs: ["Oxygen", "Carbon dioxide", "Nitrogen"],
        explanation: "Metal + Dilute Acid → Salt + Hydrogen gas, which pops with a burning matchstick.",
      },
    ],
    facts: [
      { term: "Property of metals to be drawn into thin wires", answer: "Ductility" },
      { term: "Property of metals to produce a ringing sound when struck", answer: "Sonority" },
      { term: "Chemical nature of metallic oxides (e.g., MgO)", answer: "Basic in nature (turn red litmus blue)" },
      { term: "Chemical nature of non-metallic oxides (e.g., SO₂)", answer: "Acidic in nature (turn blue litmus red)" },
      { term: "Soft metals that can be cut easily with a knife", answer: "Sodium and Potassium" },
      { term: "Only non-metal that is liquid at room temperature", answer: "Bromine" },
      { term: "Lustrous non-metal used in antiseptic tincture", answer: "Iodine" },
      { term: "Greenish coating formed on moist copper vessels", answer: "Mixture of Copper hydroxide and Copper carbonate" },
      { term: "Reaction where Zinc displaces Copper from CuSO₄ solution", answer: "Displacement reaction" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "chemistry",
    lessonId: "c8_che_3",
    lessonTitle: "Coal & Petroleum",
    directMcqs: [
      {
        question: "The slow process of conversion of dead vegetation into coal over millions of years is called:",
        answer: "Carbonisation",
        wrongs: ["Refining", "Distillation", "Fermentation"],
        explanation: "High pressure and temperature under Earth slowly carbonised buried forests into coal.",
      },
      {
        question: "Which pure form of carbon obtained from coal is used in steel manufacture?",
        answer: "Coke",
        wrongs: ["Coal tar", "Bitumen", "Paraffin wax"],
        explanation: "Coke is a tough, porous, almost pure carbon fuel used to reduce iron ores.",
      },
      {
        question: "Which petroleum product is now widely used instead of coal tar for metalling roads?",
        answer: "Bitumen",
        wrongs: ["Kerosene", "Diesel", "Lubricating oil"],
        explanation: "Bitumen is a heavy black petroleum fraction used in road surfacing.",
      },
      {
        question: "The main constituent of Compressed Natural Gas (CNG) is:",
        answer: "Methane (CH₄)",
        wrongs: ["Butane", "Propane", "Hydrogen"],
        explanation: "CNG consists primarily of methane and burns cleanly with minimal smoke.",
      },
    ],
    facts: [
      { term: "Liquid fossil fuel nicknamed 'Black Gold'", answer: "Petroleum (crude oil)" },
      { term: "Process of separating various constituents of petroleum by boiling point", answer: "Fractional distillation (Refining)" },
      { term: "Thick black liquid from coal with ~200 chemical substances", answer: "Coal tar" },
      { term: "Mothballs (naphthalene balls) are obtained from", answer: "Coal tar" },
      { term: "Cleanest fossil fuel used in vehicles and power stations", answer: "CNG (Compressed Natural Gas)" },
      { term: "Petroleum fraction used as fuel for jet aircraft", answer: "Kerosene" },
      { term: "Petroleum product used in ointments, candles and vaseline", answer: "Paraffin wax" },
      { term: "Indian organisation promoting fuel conservation while driving", answer: "PCRA (Petroleum Conservation Research Association)" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "chemistry",
    lessonId: "c8_che_4",
    lessonTitle: "Combustion & Flame",
    directMcqs: [
      {
        question: "The lowest temperature at which a substance catches fire is called its:",
        answer: "Ignition temperature",
        wrongs: ["Boiling point", "Melting point", "Flash point only"],
        explanation: "A substance cannot catch fire until it reaches its ignition temperature.",
      },
      {
        question: "Which zone of a candle flame is the hottest and used by goldsmiths to melt gold?",
        answer: "Outermost non-luminous blue zone (complete combustion)",
        wrongs: ["Innermost dark zone", "Middle luminous yellow zone", "Base wick zone"],
        explanation: "Ample oxygen supply makes complete combustion occur in the outermost blue zone.",
      },
      {
        question: "Which gas is most commonly used in fire extinguishers for electrical and oil fires?",
        answer: "Carbon dioxide (CO₂)",
        wrongs: ["Oxygen", "Hydrogen", "Nitrogen dioxide"],
        explanation: "CO₂ is heavier than oxygen, forms a blanket over fire, and does not conduct electricity.",
      },
      {
        question: "Calorific value of a fuel is expressed in which unit?",
        answer: "kJ/kg (kilojoule per kilogram)",
        wrongs: ["Joule/second", "°C/kg", "Newton/kg"],
        explanation: "Calorific value is the heat produced on complete combustion of 1 kg of fuel.",
      },
    ],
    facts: [
      { term: "Fuel with the highest calorific value (150,000 kJ/kg)", answer: "Hydrogen" },
      { term: "Gas produced by incomplete combustion of fuels (very poisonous)", answer: "Carbon monoxide (CO)" },
      { term: "Combustion that occurs suddenly with heat, light and sound (firecrackers)", answer: "Explosion" },
      { term: "Three conditions required for fire (Fire Triangle)", answer: "Fuel, Oxygen (air), and Ignition temperature" },
      { term: "Unburnt carbon particles glow brightly in which candle zone", answer: "Middle luminous yellow zone" },
      { term: "Least hot zone of a candle flame containing unburnt wax vapours", answer: "Innermost dark black zone" },
      { term: "Global warming is primarily driven by excess atmospheric", answer: "Carbon dioxide (CO₂)" },
      { term: "Oxides causing acid rain when dissolved in rainwater", answer: "Sulphur dioxide & Nitrogen oxides" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 7 CHEMISTRY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 7,
    subjectId: "chemistry",
    lessonId: "c7_che_1",
    lessonTitle: "Acids, Bases & Salts",
    directMcqs: [
      {
        question: "Which acid is present in curd (sour milk)?",
        answer: "Lactic acid",
        wrongs: ["Acetic acid", "Citric acid", "Tartaric acid"],
        explanation: "Lactobacillus bacteria convert lactose sugar in milk into lactic acid.",
      },
      {
        question: "What colour change does a basic (alkaline) solution cause in turmeric paper?",
        answer: "Turns yellow turmeric reddish-brown",
        wrongs: ["Turns blue", "Turns green", "Remains bright pink"],
        explanation: "Turmeric is a natural indicator: yellow in acid/neutral and reddish-brown in bases.",
      },
      {
        question: "Which acid is injected into the skin when an ant bites?",
        answer: "Formic acid (Methanoic acid)",
        wrongs: ["Oxalic acid", "Hydrochloric acid", "Citric acid"],
        explanation: "Ant sting injects formic acid, which is neutralised by rubbing moist baking soda or calamine.",
      },
      {
        question: "Phenolphthalein indicator turns what colour in a basic solution?",
        answer: "Pink",
        wrongs: ["Colourless", "Yellow", "Blue"],
        explanation: "Phenolphthalein stays colourless in acids/neutral solutions and turns pink in bases.",
      },
    ],
    facts: [
      { term: "Acid present in vinegar", answer: "Acetic acid" },
      { term: "Acid present in lemons and oranges", answer: "Citric acid" },
      { term: "Acid present in tamarind and unripe grapes", answer: "Tartaric acid" },
      { term: "Acid present in spinach", answer: "Oxalic acid" },
      { term: "Acid present in amla (Vitamin C)", answer: "Ascorbic acid" },
      { term: "Litmus is extracted naturally from", answer: "Lichens" },
      { term: "Colour change of China rose indicator in basic solution", answer: "Turns green (dark pink in acid)" },
      { term: "Reaction between an acid and a base producing salt and water", answer: "Neutralisation reaction" },
      { term: "Mild base taken as antacid to relieve stomach acidity", answer: "Milk of magnesia (Magnesium hydroxide)" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "chemistry",
    lessonId: "c7_che_2",
    lessonTitle: "Physical & Chemical Changes",
    directMcqs: [
      {
        question: "Depositing a layer of zinc on iron articles to prevent rusting is called:",
        answer: "Galvanisation",
        wrongs: ["Crystallisation", "Sublimation", "Distillation"],
        explanation: "Zinc coating protects iron from reacting with oxygen and moisture.",
      },
      {
        question: "When carbon dioxide is passed through lime water, it turns milky due to the formation of:",
        answer: "Calcium carbonate (CaCO₃)",
        wrongs: ["Calcium oxide", "Calcium chloride", "Sodium carbonate"],
        explanation: "Ca(OH)₂ + CO₂ → CaCO₃ (white precipitate) + H₂O.",
      },
      {
        question: "Which of the following is a physical change?",
        answer: "Melting of ice / dissolving salt in water",
        wrongs: ["Rusting of iron", "Burning of magnesium ribbon", "Curdling of milk"],
        explanation: "No new substance is formed during melting of ice or dissolving salt.",
      },
      {
        question: "When magnesium ribbon burns in air, the white ash formed dissolves in water to give:",
        answer: "Magnesium hydroxide (a base)",
        wrongs: ["Magnesium chloride", "Hydrochloric acid", "Magnesium sulphate"],
        explanation: "2Mg + O₂ → 2MgO; MgO + H₂O → Mg(OH)₂.",
      },
    ],
    facts: [
      { term: "Two essential conditions required for rusting of iron", answer: "Presence of both Oxygen (air) and Water (moisture)" },
      { term: "Chemical formula of rust", answer: "Hydrated iron oxide (Fe₂O₃·xH₂O)" },
      { term: "Alloy of iron mixed with chromium and nickel that does not rust", answer: "Stainless steel" },
      { term: "Process of obtaining large pure crystals of a substance from its solution", answer: "Crystallisation" },
      { term: "Gas evolved when baking soda reacts with vinegar", answer: "Carbon dioxide (CO₂)" },
      { term: "Change in colour when an iron nail is dipped in blue CuSO₄ solution", answer: "Blue turns light green (FeSO₄ formed)" },
      { term: "Protective layer in upper atmosphere absorbing harmful UV rays", answer: "Ozone (O₃) layer" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "chemistry",
    lessonId: "c7_che_3",
    lessonTitle: "Fibre to Fabric & Water Conservation",
    directMcqs: [
      {
        question: "The rearing of silkworms for obtaining silk is called:",
        answer: "Sericulture",
        wrongs: ["Apiculture", "Pisciculture", "Horticulture"],
        explanation: "Sericulture involves cultivating mulberry trees and raising Bombyx mori silkworms.",
      },
      {
        question: "Washing sheared fleece thoroughly in tanks to remove grease, dust and dirt is called:",
        answer: "Scouring",
        wrongs: ["Shearing", "Sorting", "Reeling"],
        explanation: "Wool processing follows: Shearing → Scouring → Sorting → Dyeing → Rolling.",
      },
      {
        question: "World Water Day is celebrated every year on:",
        answer: "22 March",
        wrongs: ["5 June", "22 April", "16 September"],
        explanation: "The United Nations observes 22 March annually as World Water Day.",
      },
      {
        question: "Which chemical is commonly used to disinfect treated water in wastewater plants?",
        answer: "Chlorine (or Ozone)",
        wrongs: ["Ammonia", "Sulfur", "Methane"],
        explanation: "Chlorine kills harmful microbes before releasing treated water.",
      },
    ],
    facts: [
      { term: "Protein that forms natural silk fibres", answer: "Fibroin (protein)" },
      { term: "Fatal bacterial disease sometimes contracted by wool sorters", answer: "Sorter's disease (Anthrax)" },
      { term: "Removal of fleece along with a thin skin layer from sheep", answer: "Shearing" },
      { term: "Taking out silk threads from the cocoon", answer: "Reeling the silk" },
      { term: "Upper limit of soil layer below which all spaces are filled with water", answer: "Water table" },
      { term: "Irrigation technique delivering water drop by drop directly to plant roots", answer: "Drip irrigation" },
      { term: "Solid waste settled at the bottom of wastewater clarification tank", answer: "Sludge" },
      { term: "Tree planted along sewage ponds that absorbs excess wastewater rapidly", answer: "Eucalyptus" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 6 CHEMISTRY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 6,
    subjectId: "chemistry",
    lessonId: "c6_che_1",
    lessonTitle: "Sorting Materials into Groups",
    directMcqs: [
      {
        question: "Which of the following liquids is miscible with water?",
        answer: "Vinegar (or Lemon juice)",
        wrongs: ["Mustard oil", "Coconut oil", "Kerosene"],
        explanation: "Miscible liquids mix completely in all proportions; vinegar dissolves fully in water.",
      },
      {
        question: "Which gas dissolved in water is essential for the survival of aquatic animals and plants?",
        answer: "Oxygen (and CO₂ for aquatic plants)",
        wrongs: ["Argon", "Helium", "Methane"],
        explanation: "Fishes breathe dissolved oxygen using gills.",
      },
      {
        question: "Materials that lose their shine due to action of air and moisture are still classified as having:",
        answer: "Metallic lustre (visible on freshly cut surface)",
        wrongs: ["No density", "Transparency", "Solubility"],
        explanation: "Metals show lustre especially on freshly cut surfaces.",
      },
    ],
    facts: [
      { term: "Substances that completely disappear/mix in water", answer: "Soluble substances (sugar, salt)" },
      { term: "Liquids that do NOT mix with water and form a separate layer", answer: "Immiscible liquids (oil, kerosene)" },
      { term: "Why dried leaves float on water while an iron nail sinks", answer: "Less dense than water floats; denser sinks" },
      { term: "Example of a transparent solid", answer: "Clear glass" },
      { term: "Example of a translucent material", answer: "Oiled paper / frosted glass" },
      { term: "Example of a hard natural material", answer: "Iron / Diamond" },
      { term: "Why metals are used for cooking utensils", answer: "They are good conductors of heat" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "chemistry",
    lessonId: "c6_che_2",
    lessonTitle: "Separation of Substances",
    directMcqs: [
      {
        question: "The process of beating harvested crop stalks to separate grain seeds from stalks is:",
        answer: "Threshing",
        wrongs: ["Winnowing", "Sieving", "Decantation"],
        explanation: "Threshing detaches grains from stalks, after which winnowing removes lighter chaff.",
      },
      {
        question: "Which separation method uses wind or blowing air to separate heavier grains from lighter husk?",
        answer: "Winnowing",
        wrongs: ["Filtration", "Evaporation", "Churning"],
        explanation: "Wind carries lighter husk particles farther away while heavier grains fall straight down.",
      },
      {
        question: "Common salt is obtained from seawater primarily by:",
        answer: "Evaporation",
        wrongs: ["Winnowing", "Sieving", "Magnetic separation"],
        explanation: "Sunlight evaporates water from shallow pits leaving behind solid sea salt.",
      },
      {
        question: "Settling down of heavier insoluble sand particles at the bottom of water is called:",
        answer: "Sedimentation",
        wrongs: ["Condensation", "Churning", "Sublimation"],
        explanation: "After sedimentation, pouring off clear upper water is decantation.",
      },
    ],
    facts: [
      { term: "Method used to separate tea leaves from prepared tea", answer: "Filtration (strainer)" },
      { term: "Method used to separate butter from curd/milk", answer: "Churning (centrifugation)" },
      { term: "Conversion of water vapour into liquid water on cooling", answer: "Condensation" },
      { term: "Solution in which no more solute can dissolve at a given temperature", answer: "Saturated solution" },
      { term: "Substance added to muddy water to settle fine clay particles faster", answer: "Alum (loading)" },
      { term: "Method used to separate stones/pebbles from sand at construction sites", answer: "Sieving" },
      { term: "How solubility of most solids in water changes on heating", answer: "Solubility increases" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "chemistry",
    lessonId: "c6_che_3",
    lessonTitle: "Changes Around Us & Air Around Us",
    directMcqs: [
      {
        question: "Which two gases together make up about 99% of clean dry air?",
        answer: "Nitrogen (78%) and Oxygen (21%)",
        wrongs: ["Oxygen and Carbon dioxide", "Nitrogen and Argon", "Hydrogen and Oxygen"],
        explanation: "Air consists of ~78% Nitrogen, ~21% Oxygen, and ~1% Argon, CO₂, water vapour & dust.",
      },
      {
        question: "Which component of air supports burning (combustion)?",
        answer: "Oxygen",
        wrongs: ["Nitrogen", "Carbon dioxide", "Argon"],
        explanation: "Without oxygen, a burning candle extinguishes immediately.",
      },
      {
        question: "Why do earthworms come out of soil during heavy rains?",
        answer: "Water fills air spaces in soil, making it hard to breathe",
        wrongs: ["To drink rainwater", "Because soil gets too hot", "To find sunlight"],
        explanation: "Soil contains trapped air; rainwater displaces that air.",
      },
    ],
    facts: [
      { term: "Percentage of Nitrogen in atmospheric air", answer: "78%" },
      { term: "Percentage of Oxygen in atmospheric air", answer: "21%" },
      { term: "Layer of air surrounding the Earth", answer: "Atmosphere" },
      { term: "Change that can be undone (e.g., folding paper, stretching rubber band)", answer: "Reversible change" },
      { term: "Change that cannot be reversed (e.g., burning paper, baking chapati)", answer: "Irreversible change" },
      { term: "Why iron rim is heated before fitting onto a wooden cart wheel", answer: "Metals expand on heating and contract on cooling" },
      { term: "Process by which green plants release oxygen into air", answer: "Photosynthesis" },
      { term: "Device mounted on open tops to see wind direction", answer: "Weathercock / Wind vane" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 8 BIOLOGY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 8,
    subjectId: "biology",
    lessonId: "c8_bio_1",
    lessonTitle: "Crop Production & Management",
    directMcqs: [
      {
        question: "Crops sown in the rainy season (June to September), like paddy and maize, are called:",
        answer: "Kharif crops",
        wrongs: ["Rabi crops", "Zaid crops", "Perennial crops"],
        explanation: "Kharif crops depend on monsoon rains; Rabi crops (wheat, gram, mustard) grow in winter.",
      },
      {
        question: "Which tool sows seeds at uniform depth and distance and covers them with soil?",
        answer: "Seed drill",
        wrongs: ["Hoe", "Sickle", "Leveller"],
        explanation: "A tractor-driven seed drill saves time, prevents crowding, and protects seeds from birds.",
      },
      {
        question: "Which bacterium living in root nodules of leguminous plants fixes atmospheric nitrogen?",
        answer: "Rhizobium",
        wrongs: ["Lactobacillus", "Acetobacter", "Amoeba"],
        explanation: "Rhizobium converts N₂ gas into soluble nitrates for plants.",
      },
      {
        question: "Which modern irrigation method sprinkles water over uneven land like natural rain?",
        answer: "Sprinkler system",
        wrongs: ["Moat (pulley)", "Dhekli", "Rahat"],
        explanation: "Sprinklers conserve water effectively on sandy and uneven terrain.",
      },
    ],
    facts: [
      { term: "Examples of Rabi crops (October to March)", answer: "Wheat, Gram, Pea, Mustard, Linseed" },
      { term: "Loosening and turning of soil before sowing", answer: "Tilling or Ploughing" },
      { term: "Three primary nutrients supplied by NPK fertiliser", answer: "Nitrogen, Phosphorus, Potassium" },
      { term: "Chemicals sprayed to kill unwanted weeds (e.g., 2,4-D)", answer: "Weedicides" },
      { term: "Separation of grain from chaff", answer: "Winnowing (or Combine harvester)" },
      { term: "Large-scale storage structures for grains", answer: "Silos and Granaries" },
      { term: "Natural dried leaves used at home to repel storage pests", answer: "Dried neem leaves" },
      { term: "Animal husbandry practice of rearing honeybees", answer: "Apiculture" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "biology",
    lessonId: "c8_bio_2",
    lessonTitle: "Microorganisms: Friend & Foe",
    directMcqs: [
      {
        question: "The process of conversion of sugar into alcohol by yeast is called:",
        answer: "Fermentation",
        wrongs: ["Pasteurisation", "Nitrogen fixation", "Transpiration"],
        explanation: "Louis Pasteur discovered fermentation in 1857.",
      },
      {
        question: "Who discovered the first antibiotic 'Penicillin' in 1929?",
        answer: "Alexander Fleming",
        wrongs: ["Edward Jenner", "Robert Koch", "Louis Pasteur"],
        explanation: "Fleming discovered penicillin from the mould Penicillium notatum.",
      },
      {
        question: "Who discovered the vaccine for smallpox in 1798?",
        answer: "Edward Jenner",
        wrongs: ["Alexander Fleming", "Robert Hooke", "Charles Darwin"],
        explanation: "Jenner pioneered vaccination using cowpox.",
      },
      {
        question: "Malaria is caused by a protozoan Plasmodium and transmitted by which vector?",
        answer: "Female Anopheles mosquito",
        wrongs: ["Female Aedes mosquito", "Housefly", "Sandfly"],
        explanation: "Female Anopheles carries malaria, whereas female Aedes spreads dengue.",
      },
    ],
    facts: [
      { term: "Bacterium that converts milk into curd", answer: "Lactobacillus" },
      { term: "Heating milk to 70°C for 15–30 seconds and suddenly chilling it", answer: "Pasteurisation (Louis Pasteur)" },
      { term: "Microorganisms that reproduce only inside host cells", answer: "Viruses" },
      { term: "Common chemical preservatives used in jams and pickles", answer: "Sodium benzoate & Sodium metabisulphite" },
      { term: "Microbe causing citrus canker in plants", answer: "Bacteria" },
      { term: "Microbe causing rust of wheat", answer: "Fungi" },
      { term: "Vector of dengue virus", answer: "Female Aedes mosquito" },
      { term: "Scientist who discovered Anthrax bacterium (Bacillus anthracis)", answer: "Robert Koch" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "biology",
    lessonId: "c8_bio_3",
    lessonTitle: "Cell Structure, Reproduction & Adolescence",
    directMcqs: [
      {
        question: "Which part is present ONLY in plant cells and gives rigidity, NOT in animal cells?",
        answer: "Cell wall (and plastids/chloroplasts)",
        wrongs: ["Nucleus", "Cell membrane", "Cytoplasm"],
        explanation: "Plant cells have a cellulose cell wall outside the plasma membrane.",
      },
      {
        question: "Who first observed cells in a thin slice of cork under a microscope in 1665?",
        answer: "Robert Hooke",
        wrongs: ["Robert Brown", "Louis Pasteur", "Charles Darwin"],
        explanation: "Hooke coined the term 'cell' from honeycomb-like cork compartments.",
      },
      {
        question: "Which endocrine gland is called the 'Master Gland' and secretes growth hormone?",
        answer: "Pituitary gland",
        wrongs: ["Thyroid gland", "Adrenal gland", "Pancreas"],
        explanation: "The pituitary controls several other endocrine glands including thyroid and adrenals.",
      },
      {
        question: "Deficiency of which mineral in food causes Goitre (swollen thyroid)?",
        answer: "Iodine",
        wrongs: ["Iron", "Calcium", "Potassium"],
        explanation: "Thyroid gland requires iodine to produce thyroxine hormone.",
      },
    ],
    facts: [
      { term: "Single-celled organisms", answer: "Amoeba and Paramecium" },
      { term: "Largest known single cell", answer: "Ostrich egg (170 mm × 130 mm)" },
      { term: "Asexual reproduction method in Hydra", answer: "Budding" },
      { term: "Asexual reproduction method in Amoeba", answer: "Binary fission" },
      { term: "First successfully cloned mammal (1996)", answer: "Dolly the sheep" },
      { term: "Sex chromosomes in human males and females", answer: "XY in males, XX in females" },
      { term: "Hormone regulating blood sugar levels (deficiency causes diabetes)", answer: "Insulin (from Pancreas)" },
      { term: "Hormone helping body cope with stress/anger/excitement", answer: "Adrenaline" },
      { term: "Drastic change transforming a tadpole larva into an adult frog", answer: "Metamorphosis (needs thyroxine)" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "biology",
    lessonId: "c8_bio_4",
    lessonTitle: "Conservation of Plants, Animals & Pollution",
    directMcqs: [
      {
        question: "The book that maintains a record of all endangered animals and plants is called:",
        answer: "Red Data Book",
        wrongs: ["Green Data Book", "Blue Book", "Biosphere Atlas"],
        explanation: "IUCN maintains the Red Data Book to track threatened species.",
      },
      {
        question: "Species found exclusively in a particular geographical area are known as:",
        answer: "Endemic species",
        wrongs: ["Extinct species", "Exotic species", "Migratory species"],
        explanation: "For example, sal and wild mango are endemic to Pachmarhi Biosphere Reserve.",
      },
      {
        question: "Marble cancer (yellowing of the Taj Mahal) is mainly caused by:",
        answer: "Acid rain reacting with marble",
        wrongs: ["Ozone gas", "Nitrogen gas", "Carbon monoxide"],
        explanation: "SO₂ and NO₂ pollutants form sulphuric and nitric acids in rain that corrode marble (CaCO₃).",
      },
      {
        question: "Which chemicals used in old refrigerators and spray cans damaged the ozone layer?",
        answer: "CFCs (Chlorofluorocarbons)",
        wrongs: ["CNG", "LPG", "CO₂"],
        explanation: "CFCs release chlorine radicals in the stratosphere that destroy ozone molecules.",
      },
    ],
    facts: [
      { term: "Conversion of fertile land into barren desert due to deforestation", answer: "Desertification" },
      { term: "India's first reserve forest known for finest Indian teak", answer: "Satpura National Park" },
      { term: "Government project launched in 1973 to save tigers", answer: "Project Tiger" },
      { term: "Restocking destroyed forests by planting new trees", answer: "Reforestation" },
      { term: "Major gases causing the Greenhouse Effect", answer: "Carbon dioxide, Methane, Water vapour, Nitrous oxide" },
      { term: "Water fit and safe for human drinking", answer: "Potable water" },
      { term: "Choking smog mixture formed in winter cities", answer: "Smoke + Fog" },
      { term: "Action Plan launched in 1985 to clean the Ganga river", answer: "Ganga Action Plan" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 7 BIOLOGY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 7,
    subjectId: "biology",
    lessonId: "c7_bio_1",
    lessonTitle: "Nutrition in Plants & Animals",
    directMcqs: [
      {
        question: "Tiny pores on the underside of leaves surrounded by guard cells are called:",
        answer: "Stomata",
        wrongs: ["Villi", "Chloroplasts", "Lenticels"],
        explanation: "Stomata allow CO₂ uptake, oxygen release, and transpiration.",
      },
      {
        question: "Which yellow tubular plant has no chlorophyll and lives as a parasite on host trees?",
        answer: "Cuscuta (Amarbel)",
        wrongs: ["Pitcher plant", "Mushroom", "Lichens"],
        explanation: "Cuscuta absorbs ready-made nutrients from its host plant.",
      },
      {
        question: "Where is bile juice produced and where does fat digestion finish?",
        answer: "Bile is produced in Liver; digestion completes in Small intestine",
        wrongs: ["Stomach; Large intestine", "Pancreas; Stomach", "Kidney; Oesophagus"],
        explanation: "Liver secretes bile stored in gallbladder; small intestine has villi for absorption.",
      },
      {
        question: "Grass-eating animals like cows swallow grass quickly and store it in which part of the stomach?",
        answer: "Rumen",
        wrongs: ["Caecum", "Appendix", "Duodenum"],
        explanation: "Partially digested food in the rumen is called cud, which ruminants chew again.",
      },
    ],
    facts: [
      { term: "Green pigment in leaves that captures sunlight energy", answer: "Chlorophyll" },
      { term: "Symbiotic association between an alga and a fungus", answer: "Lichen" },
      { term: "Insectivorous plant whose modified leaf traps insects", answer: "Pitcher plant" },
      { term: "Fungi like mushrooms obtain food from dead decaying matter", answer: "Saprotrophic nutrition" },
      { term: "Finger-like projections in small intestine increasing absorption surface", answer: "Villi" },
      { term: "Temporary finger-like projections used by Amoeba to capture food", answer: "Pseudopodia (false feet)" },
      { term: "Total number of teeth in an adult human mouth", answer: "32 (incisors, canines, premolars, molars)" },
      { term: "Acid secreted in human stomach to kill bacteria", answer: "Hydrochloric acid (HCl)" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "biology",
    lessonId: "c7_bio_2",
    lessonTitle: "Respiration & Transportation in Organisms",
    directMcqs: [
      {
        question: "During heavy exercise, muscle cramps occur due to accumulation of:",
        answer: "Lactic acid",
        wrongs: ["Acetic acid", "Ethanol", "Hydrochloric acid"],
        explanation: "Anaerobic respiration in muscle cells produces lactic acid causing cramps.",
      },
      {
        question: "Through which structures do insects like cockroaches breathe?",
        answer: "Spiracles and tracheae",
        wrongs: ["Gills", "Lungs", "Moist skin"],
        explanation: "Insects have a network of air tubes called tracheae opening via spiracles.",
      },
      {
        question: "Which blood cells help in clotting of blood at an injury site?",
        answer: "Platelets",
        wrongs: ["Red blood cells (RBC)", "White blood cells (WBC)", "Plasma only"],
        explanation: "Platelets initiate blood clotting; WBCs fight germs and RBCs carry oxygen.",
      },
      {
        question: "In plants, which vascular tissue transports water and minerals from roots to leaves?",
        answer: "Xylem",
        wrongs: ["Phloem", "Stomata", "Guard cells"],
        explanation: "Xylem carries water upward; Phloem transports food from leaves to all parts.",
      },
    ],
    facts: [
      { term: "Red oxygen-carrying pigment in RBCs", answer: "Haemoglobin" },
      { term: "Resting breathing rate of a normal adult human", answer: "15–18 times per minute" },
      { term: "Resting pulse/heart rate of an adult human", answer: "72–80 beats per minute" },
      { term: "Large muscular sheet forming the floor of the chest cavity", answer: "Diaphragm" },
      { term: "Organism that respires through moist skin as well as lungs", answer: "Frog (Earthworm uses moist skin only)" },
      { term: "Blood vessels carrying oxygen-rich blood away from heart", answer: "Arteries (thick elastic walls)" },
      { term: "Filtering units inside human kidneys", answer: "Nephrons" },
      { term: "Instrument used by doctors to amplify heartbeats", answer: "Stethoscope" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "biology",
    lessonId: "c7_bio_3",
    lessonTitle: "Reproduction in Plants & Forests",
    directMcqs: [
      {
        question: "The male reproductive part of a flower is:",
        answer: "Stamen (anther + filament)",
        wrongs: ["Pistil", "Sepal", "Ovary"],
        explanation: "Anther produces pollen grains; pistil (stigma, style, ovary) is the female part.",
      },
      {
        question: "Transfer of pollen from anther to stigma of a flower is called:",
        answer: "Pollination",
        wrongs: ["Fertilisation", "Budding", "Fragmentation"],
        explanation: "Pollination precedes fertilisation (fusion of male and female gametes forming a zygote).",
      },
      {
        question: "After fertilisation in a flower, the ovary develops into the ____ and ovules develop into ____.",
        answer: "fruit, seeds",
        wrongs: ["seed, fruits", "root, leaves", "petal, sepal"],
        explanation: "Ovary swells into fruit; fertilised ovules mature into seeds.",
      },
      {
        question: "Microorganisms that convert dead plants and animals into nutrient-rich humus are called:",
        answer: "Decomposers",
        wrongs: ["Producers", "Herbivores", "Carnivores"],
        explanation: "Bacteria and fungi decompose dead remains into humus, recycling forest nutrients.",
      },
    ],
    facts: [
      { term: "Vegetative propagation part in potato", answer: "Eyes (buds on stem tuber)" },
      { term: "Plant that reproduces vegetatively from leaf margins", answer: "Bryophyllum" },
      { term: "Asexual reproduction in Spirogyra algae", answer: "Fragmentation" },
      { term: "Asexual reproduction in Yeast", answer: "Budding" },
      { term: "Plants producing winged seeds dispersed by wind", answer: "Drumstick and Maple" },
      { term: "Branchy top part of a tall tree above the trunk", answer: "Crown" },
      { term: "Roof-like cover formed by branches of tall trees in a forest", answer: "Canopy" },
      { term: "Why forests are called 'green lungs'", answer: "They maintain the oxygen–CO₂ balance in nature" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 6 BIOLOGY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 6,
    subjectId: "biology",
    lessonId: "c6_bio_1",
    lessonTitle: "Components of Food",
    directMcqs: [
      {
        question: "Which solution turns blue-black in the presence of starch?",
        answer: "Dilute iodine solution",
        wrongs: ["Copper sulphate solution", "Caustic soda", "Lime water"],
        explanation: "Iodine reacts with starch to give a blue-black colour; copper sulphate + caustic soda tests protein (violet).",
      },
      {
        question: "Deficiency of Vitamin C causes which disease characterised by bleeding gums?",
        answer: "Scurvy",
        wrongs: ["Rickets", "Beriberi", "Night blindness"],
        explanation: "Citrus fruits and amla prevent Scurvy (Vitamin C deficiency).",
      },
      {
        question: "Deficiency of Vitamin D leads to soft and bent bones, a condition called:",
        answer: "Rickets",
        wrongs: ["Goitre", "Anaemia", "Scurvy"],
        explanation: "Sunlight helps our body make Vitamin D, essential for absorbing calcium.",
      },
      {
        question: "Dietary fibres that help our body get rid of undigested food are also called:",
        answer: "Roughage",
        wrongs: ["Fats", "Proteins", "Minerals"],
        explanation: "Whole grains, fresh fruits, and vegetables supply roughage.",
      },
    ],
    facts: [
      { term: "Energy-giving nutrients", answer: "Carbohydrates and Fats" },
      { term: "Body-building nutrients", answer: "Proteins" },
      { term: "Deficiency disease caused by lack of Vitamin A", answer: "Loss of vision (Night blindness)" },
      { term: "Deficiency disease caused by lack of Vitamin B₁", answer: "Beriberi" },
      { term: "Deficiency disease caused by lack of Iron", answer: "Anaemia (weakness)" },
      { term: "Deficiency disease caused by lack of Iodine", answer: "Goitre" },
      { term: "Reagents for protein test in food", answer: "Copper sulphate + Caustic soda (gives violet colour)" },
      { term: "Simple test for fats in food", answer: "Oily translucent patch on paper" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "biology",
    lessonId: "c6_bio_2",
    lessonTitle: "Getting to Know Plants & Body Movements",
    directMcqs: [
      {
        question: "Plants with parallel venation in leaves generally have which type of roots?",
        answer: "Fibrous roots",
        wrongs: ["Tap roots", "Aerial roots only", "Prop roots only"],
        explanation: "Parallel venation (grass, wheat) pairs with fibrous roots; reticulate venation pairs with tap roots.",
      },
      {
        question: "The joint that allows movement in ALL directions (such as shoulder and hip) is:",
        answer: "Ball and socket joint",
        wrongs: ["Hinge joint", "Pivot joint", "Fixed joint"],
        explanation: "Ball-shaped bone end fits into a cup-like socket allowing 360° movement.",
      },
      {
        question: "Which joint allows back-and-forth movement only in one plane, like knee and elbow?",
        answer: "Hinge joint",
        wrongs: ["Ball and socket joint", "Pivot joint", "Gliding joint"],
        explanation: "Hinge joints work like a door hinge.",
      },
      {
        question: "Loss of water as vapour from plant leaves through stomata is called:",
        answer: "Transpiration",
        wrongs: ["Photosynthesis", "Respiration", "Germination"],
        explanation: "Transpiration cools plants and creates suction pull for water uptake.",
      },
    ],
    facts: [
      { term: "Green plants with tender stems and short height", answer: "Herbs (e.g., tomato)" },
      { term: "Plants with weak stems that spread on the ground", answer: "Creepers" },
      { term: "Plants with weak stems that climb up with support", answer: "Climbers (e.g., money plant, pea)" },
      { term: "Joint joining the neck and head allowing side-to-side turn", answer: "Pivotal joint" },
      { term: "Joints in the upper jaw and skull bones that cannot move", answer: "Fixed joints" },
      { term: "Total number of bones in the adult human skeleton", answer: "206 bones" },
      { term: "Outer hard skeleton protecting insects, snails and crabs", answer: "Exoskeleton (shell)" },
      { term: "Organisms with streamlined bodies for easy swimming", answer: "Fishes" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "biology",
    lessonId: "c6_bio_3",
    lessonTitle: "The Living Organisms & Their Surroundings",
    directMcqs: [
      {
        question: "Specific features that enable a plant or animal to live naturally in its surroundings are called:",
        answer: "Adaptation",
        wrongs: ["Acclimatisation", "Respiration", "Excretion"],
        explanation: "Adaptation develops over thousands of years, whereas short-term adjustment is acclimatisation.",
      },
      {
        question: "In cactus plants, leaves are modified into spines mainly to:",
        answer: "Reduce water loss by transpiration",
        wrongs: ["Increase photosynthesis", "Attract desert birds", "Store extra nitrogen"],
        explanation: "Green fleshy stems perform photosynthesis and store water in desert plants.",
      },
      {
        question: "Which aquatic mammal breathes air through blowholes located on top of its head?",
        answer: "Dolphins and Whales",
        wrongs: ["Rohu fish", "Octopus", "Crab"],
        explanation: "Dolphins and whales lack gills and surface periodically to breathe through blowholes.",
      },
    ],
    facts: [
      { term: "Natural dwelling place where an organism lives", answer: "Habitat" },
      { term: "Living components of a habitat (plants, animals, microbes)", answer: "Biotic components" },
      { term: "Non-living components (rocks, soil, air, water, light)", answer: "Abiotic components" },
      { term: "Adaptation of mountain trees like pine and deodar", answer: "Cone-shaped with sloping branches & needle leaves" },
      { term: "Adaptation of camel to desert life", answer: "Long legs, padded feet, concentrated urine, hump" },
      { term: "Adaptation of aquatic plant stems (like lotus)", answer: "Long, hollow and light stems" },
      { term: "Process by which living things remove body wastes", answer: "Excretion" },
      { term: "Change in surroundings that makes an organism react", answer: "Stimulus" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 8 HISTORY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 8,
    subjectId: "history",
    lessonId: "c8_his_1",
    lessonTitle: "British Expansion & The Revolt of 1857",
    directMcqs: [
      {
        question: "Who was defeated by the British East India Company in the Battle of Plassey (1757)?",
        answer: "Sirajuddaulah (Nawab of Bengal)",
        wrongs: ["Mir Jafar", "Tipu Sultan", "Shah Alam II"],
        explanation: "Robert Clive defeated Sirajuddaulah in 1757 after Mir Jafar's betrayal.",
      },
      {
        question: "Which Governor-General introduced the 'Doctrine of Lapse' to annex heirless Indian states?",
        answer: "Lord Dalhousie",
        wrongs: ["Lord Wellesley", "Warren Hastings", "Lord Cornwallis"],
        explanation: "Satara, Sambalpur, Udaipur, Nagpur, and Jhansi were annexed under the Doctrine of Lapse.",
      },
      {
        question: "Who led the Revolt of 1857 in Bihar (Jagdishpur, Arrah)?",
        answer: "Babu Kunwar Singh",
        wrongs: ["Tantia Tope", "Nana Saheb", "Birjis Qadr"],
        explanation: "At age 80, Kunwar Singh of Jagdishpur led a heroic armed struggle against British forces.",
      },
      {
        question: "Who was declared the symbolic Emperor of Hindustan by the sepoys in Delhi during May 1857?",
        answer: "Bahadur Shah Zafar",
        wrongs: ["Akbar II", "Nana Saheb", "Wajid Ali Shah"],
        explanation: "Sepoys from Meerut marched to Red Fort on 10–11 May 1857 and proclaimed Bahadur Shah Zafar as leader.",
      },
    ],
    facts: [
      { term: "Battle in 1764 after which Company gained Diwani rights of Bengal, Bihar & Orissa", answer: "Battle of Buxar (1764)" },
      { term: "Ruler of Mysore known as the 'Tiger of Mysore' killed in 1799", answer: "Tipu Sultan" },
      { term: "Policy of 'Subsidiary Alliance' introduced by", answer: "Lord Wellesley" },
      { term: "First Indian sepoy executed in Barrackpore (March 1857) for refusing greased cartridges", answer: "Mangal Pandey" },
      { term: "Queen of Jhansi who fought bravely in the 1857 uprising", answer: "Rani Lakshmibai" },
      { term: "Leader of 1857 Revolt in Lucknow (Awadh)", answer: "Begum Hazrat Mahal" },
      { term: "First Governor-General of India (Warren Hastings was first of Bengal)", answer: "Warren Hastings (1773, Bengal)" },
      { term: "Major administrative change after 1858 Act", answer: "Rule transferred from East India Company directly to British Crown" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "history",
    lessonId: "c8_his_2",
    lessonTitle: "Ruling the Countryside, Tribals & Crafts",
    directMcqs: [
      {
        question: "Who introduced the Permanent Settlement system in Bengal, Bihar and Orissa in 1793?",
        answer: "Lord Cornwallis",
        wrongs: ["Thomas Munro", "Holt Mackenzie", "Lord Dalhousie"],
        explanation: "Under Permanent Settlement, rajas and taluqdars were recognised as zamindars with fixed revenue.",
      },
      {
        question: "Who led the famous 'Ulgulan' (Great Tumult) tribal movement in Chotanagpur in the 1890s?",
        answer: "Birsa Munda",
        wrongs: ["Sidhu Murmu", "Tantia Bhil", "Alluri Sitarama Raju"],
        explanation: "Birsa Munda rallied Mundas against dikus (outsiders), moneylenders, and colonial forest laws.",
      },
      {
        question: "What did the Indigo Rebellion (Blue Rebellion) of 1859 in Bengal protest against?",
        answer: "Forced cultivation of indigo under unfair ryoti contracts",
        wrongs: ["Salt tax", "Tea plantations", "Railway construction"],
        explanation: "Ryots refused to grow indigo that ruined soil fertility and trapped them in lifelong debt.",
      },
    ],
    facts: [
      { term: "Revenue system in South India introduced by Thomas Munro", answer: "Ryotwari system" },
      { term: "Revenue system in North-West India devised by Holt Mackenzie (1822)", answer: "Mahalwari system" },
      { term: "Santhal Hul rebellion of 1855 was led by", answer: "Sidhu and Kanhu Murmu" },
      { term: "Shifting cultivation practised by tribal communities", answer: "Jhum cultivation" },
      { term: "Meaning of 'Dikus' in tribal history", answer: "Outsiders (moneylenders, British officials, traders)" },
      { term: "Fine cotton textiles named after Calicut and Mosul", answer: "Calico and Muslin" },
      { term: "High-carbon steel crafted in South India used in Tipu Sultan's sword", answer: "Wootz steel" },
      { term: "First cotton mill in India (1854) was established in", answer: "Bombay (Mumbai)" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "history",
    lessonId: "c8_his_3",
    lessonTitle: "Social Reform & National Movement (1870–1947)",
    directMcqs: [
      {
        question: "Who founded the Brahmo Samaj and campaigned against Sati, leading to its ban in 1829?",
        answer: "Raja Rammohun Roy",
        wrongs: ["Swami Vivekananda", "Dayanand Saraswati", "Jyotirao Phule"],
        explanation: "Raja Rammohun Roy's campaign led Governor-General William Bentinck to ban Sati in 1829.",
      },
      {
        question: "Who founded the Satyashodhak Samaj and wrote the book 'Gulamgiri'?",
        answer: "Jyotirao Phule",
        wrongs: ["Dr. B.R. Ambedkar", "Periyar", "Keshab Chandra Sen"],
        explanation: "Jyotirao Phule dedicated Gulamgiri (1873) to challenging caste inequality.",
      },
      {
        question: "In which year and place was the Indian National Congress (INC) founded?",
        answer: "1885 in Bombay",
        wrongs: ["1857 in Delhi", "1905 in Calcutta", "1916 in Lucknow"],
        explanation: "72 delegates met in Bombay in December 1885; W.C. Bonnerjee was the first President.",
      },
      {
        question: "Mahatma Gandhi's first major Satyagraha in India (1917) for indigo farmers took place at:",
        answer: "Champaran (Bihar)",
        wrongs: ["Bardoli", "Chauri Chaura", "Dandi"],
        explanation: "Rajkumar Shukla invited Gandhi to Champaran in 1917 against the Tinkathia indigo system.",
      },
    ],
    facts: [
      { term: "Reformer whose efforts led to the Widow Remarriage Act of 1856", answer: "Ishwarchandra Vidyasagar" },
      { term: "Founder of Arya Samaj (1875)", answer: "Swami Dayanand Saraswati" },
      { term: "Founder of Mohammedan Anglo-Oriental College (Aligarh, 1875)", answer: "Sayyid Ahmed Khan" },
      { term: "Book 'Stripurushtulna' critiquing gender inequality was written by", answer: "Tarabai Shinde" },
      { term: "Partition of Bengal took place in 1905 under", answer: "Viceroy Lord Curzon" },
      { term: "Slogan 'Freedom is my birthright and I shall have it!'", answer: "Bal Gangadhar Tilak" },
      { term: "Date of Dandi Salt March started by Mahatma Gandhi", answer: "12 March 1930" },
      { term: "Famous slogan 'Do or Die' during Quit India Movement (August 1942)", answer: "Mahatma Gandhi" },
      { term: "Leader of Indian National Army (Azad Hind Fauj)", answer: "Subhas Chandra Bose" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 7 HISTORY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 7,
    subjectId: "history",
    lessonId: "c7_his_1",
    lessonTitle: "New Kings, Kingdoms & Delhi Sultanate",
    directMcqs: [
      {
        question: "Who among the following built the grand Brihadisvara Temple at Thanjavur?",
        answer: "Rajaraja Chola I",
        wrongs: ["Rajendra I", "Dantidurga", "Prithviraj Chauhan"],
        explanation: "Rajaraja I (985–1014 CE) made Thanjavur a magnificent Chola capital.",
      },
      {
        question: "The tripartite struggle for control over Kannauj took place between which three dynasties?",
        answer: "Gurjara-Pratiharas, Rashtrakutas and Palas",
        wrongs: ["Cholas, Cheras and Pandyas", "Mauryas, Guptas and Kushanas", "Tughlaqs, Khaljis and Lodis"],
        explanation: "For centuries, Palas (Bengal/Bihar), Pratiharas, and Rashtrakutas fought over Kannauj.",
      },
      {
        question: "Who was the ONLY woman ruler of the Delhi Sultanate (1236–1240)?",
        answer: "Raziya Sultan",
        wrongs: ["Nur Jahan", "Chand Bibi", "Durgavati"],
        explanation: "Raziya, daughter of Sultan Iltutmish, ruled Delhi for four years.",
      },
    ],
    facts: [
      { term: "Author of 'Kitab-ul-Hind' written in Arabic", answer: "Al-Biruni" },
      { term: "Chola bronze sculptures were made using", answer: "Lost-wax technique" },
      { term: "First dynasty of the Delhi Sultanate (1206–1290)", answer: "Slave / Mamluk Dynasty (Qutbuddin Aybak)" },
      { term: "Land grants given to Delhi Sultanate military commanders", answer: "Iqta (holders called Iqtadars/Muqtis)" },
      { term: "Sultan famous for market price controls and standing army", answer: "Alauddin Khalji" },
      { term: "Sultan who shifted capital from Delhi to Daulatabad", answer: "Muhammad Tughluq" },
      { term: "Founder of Vikramashila and supporter of Nalanda in Bihar", answer: "Pala dynasty (Dharmapala)" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "history",
    lessonId: "c7_his_2",
    lessonTitle: "The Mughal Empire & Architecture",
    directMcqs: [
      {
        question: "Who defeated Ibrahim Lodi in the First Battle of Panipat (1526) to establish the Mughal Empire?",
        answer: "Babur",
        wrongs: ["Humayun", "Akbar", "Sher Shah Suri"],
        explanation: "Babur used artillery and tulughma tactics to win at Panipat in 1526.",
      },
      {
        question: "Which ruler from Sasaram (Bihar) defeated Humayun and built the Grand Trunk Road?",
        answer: "Sher Shah Suri",
        wrongs: ["Bairam Khan", "Todar Mal", "Man Singh"],
        explanation: "Sher Shah Suri introduced the silver Rupiya and reformed revenue and road networks.",
      },
      {
        question: "Akbar's policy of 'universal peace' promoting tolerance among all religions was called:",
        answer: "Sulh-i kul",
        wrongs: ["Jizya", "Mansab", "Zabt"],
        explanation: "Akbar formulated Sulh-i kul with scholar Abul Fazl.",
      },
      {
        question: "Who built the Taj Mahal at Agra and Red Fort at Delhi?",
        answer: "Shah Jahan",
        wrongs: ["Jahangir", "Akbar", "Aurangzeb"],
        explanation: "Shah Jahan's reign is known for white marble pietra dura architecture.",
      },
    ],
    facts: [
      { term: "Three-volume biography 'Akbar Nama' was written by", answer: "Abul Fazl" },
      { term: "Akbar's revenue minister who introduced the Zabt system", answer: "Todar Mal" },
      { term: "Grading system determining rank, salary and military quota of Mughal nobles", answer: "Mansabdari system" },
      { term: "Persian wheel-like water-lifting or decorative garden layout in Mughal palaces", answer: "Chahar bagh (four-quartered gardens)" },
      { term: "Decorative inlay of coloured stones in white marble (Taj Mahal)", answer: "Pietra dura" },
      { term: "Inlaid stone tomb of Sher Shah Suri is located in", answer: "Sasaram (Bihar)" },
      { term: "Style of temple architecture in North India vs South India", answer: "Nagara (North) and Dravida (South)" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "history",
    lessonId: "c7_his_3",
    lessonTitle: "Devotional Paths (Bhakti-Sufi) & Regional Cultures",
    directMcqs: [
      {
        question: "Who propounded the philosophy of Advaita (oneness of individual soul and Supreme God)?",
        answer: "Shankara (Adi Shankaracharya)",
        wrongs: ["Ramanuja", "Basavanna", "Kabir"],
        explanation: "Shankara taught Advaita; Ramanuja taught Vishishtadvaita.",
      },
      {
        question: "The Virashaiva movement against caste and ritualism was started in Karnataka by:",
        answer: "Basavanna",
        wrongs: ["Tukaram", "Mirabai", "Nanak"],
        explanation: "Basavanna and his companions Allama Prabhu and Akkamahadevi led Virashaivism.",
      },
      {
        question: "Which medieval poet-saint composed 'Ramcharitmanas' in Awadhi?",
        answer: "Tulsidas",
        wrongs: ["Surdas", "Kabir", "Chaitanya"],
        explanation: "Tulsidas wrote Ramcharitmanas in Awadhi; Surdas composed Sur Sagar in Braj.",
      },
    ],
    facts: [
      { term: "Shaiva and Vaishnava poet-saints of South India", answer: "Nayanars (Shiva) and Alvars (Vishnu)" },
      { term: "Sufi hospice / rest house where devotees gathered for spiritual music", answer: "Khanqah" },
      { term: "Famous Chishti Sufi saint whose dargah is in Ajmer", answer: "Khwaja Muinuddin Chishti" },
      { term: "Holy scripture compiled by Guru Arjan Dev (1604)", answer: "Guru Granth Sahib (Adi Granth)" },
      { term: "Collection of Kabir's dohas and pads", answer: "Bijak (and Guru Granth Sahib)" },
      { term: "Classical dance form of Kerala using painted masks and storytelling", answer: "Kathakali" },
      { term: "Rajput-Mughal miniature painting style in Himalayan foothills", answer: "Kangra / Basohli painting" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 6 HISTORY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 6,
    subjectId: "history",
    lessonId: "c6_his_1",
    lessonTitle: "Earliest Societies & The Harappan Cities",
    directMcqs: [
      {
        question: "The Great Bath, a famous waterproof brick tank, was discovered at which Harappan site?",
        answer: "Mohenjodaro",
        wrongs: ["Lothal", "Kalibangan", "Dholavira"],
        explanation: "Mohenjodaro had the Great Bath lined with bricks, plaster, and natural tar (bitumen).",
      },
      {
        question: "Which Harappan port city in Gujarat had a huge brick dockyard for ships?",
        answer: "Lothal",
        wrongs: ["Harappa", "Rakhigarhi", "Banawali"],
        explanation: "Lothal near the Sabarmati river was a major maritime trade and bead-making centre.",
      },
      {
        question: "Around 12,000 years ago, people shifted from hunting-gathering to farming and herding. Which site in Balochistan shows earliest wheat/barley farming?",
        answer: "Mehrgarh",
        wrongs: ["Bhimbetka", "Chirand", "Hallur"],
        explanation: "Mehrgarh (c. 7000 BCE) has early evidence of wheat, barley, sheep, and square houses.",
      },
    ],
    facts: [
      { term: "Ancient name of river Indus from which 'India' derives", answer: "Sindhu" },
      { term: "Rock shelter site in Madhya Pradesh famous for prehistoric cave paintings", answer: "Bhimbetka" },
      { term: "Metal alloy made by mixing Copper and Tin in Harappan Age", answer: "Bronze" },
      { term: "Neolithic bone-tool site located in Saran district of Bihar", answer: "Chirand" },
      { term: "Two main parts of Harappan cities", answer: "Higher Citadel (west) and Lower Town (east)" },
      { term: "Harappan city in Rann of Kutch divided into three parts", answer: "Dholavira" },
      { term: "Oldest scripts on royal seals and stone pillars studied by archaeologists", answer: "Inscriptions" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "history",
    lessonId: "c6_his_2",
    lessonTitle: "Vedic Age, Janapadas & New Ideas",
    directMcqs: [
      {
        question: "Which is the oldest Veda composed about 3,500 years ago?",
        answer: "Rigveda",
        wrongs: ["Samaveda", "Yajurveda", "Atharvaveda"],
        explanation: "Rigveda contains over a thousand hymns (suktas) in Vedic Sanskrit.",
      },
      {
        question: "Which Mahajanapada in ancient Bihar grew into the most powerful empire?",
        answer: "Magadha (capital Rajagriha, later Pataliputra)",
        wrongs: ["Avanti", "Kosala", "Gandhara"],
        explanation: "Fertile Ganga-Son plains, iron mines, forests and elephants helped Magadha rise.",
      },
      {
        question: "Where did Siddhartha Gautama (Buddha) attain enlightenment under a peepal tree?",
        answer: "Bodh Gaya (Bihar)",
        wrongs: ["Sarnath", "Lumbini", "Kushinagar"],
        explanation: "Buddha attained enlightenment at Bodh Gaya and gave his first sermon at Sarnath.",
      },
      {
        question: "Vardhamana Mahavira, the 24th Tirthankara of Jainism, belonged to which gana-sangha?",
        answer: "Vajji (Lichchhavis of Vaishali)",
        wrongs: ["Kuru", "Panchala", "Matsya"],
        explanation: "Mahavira was born near Vaishali (Kundagrama) in Bihar.",
      },
    ],
    facts: [
      { term: "Capital of Vajji confederacy in ancient Bihar", answer: "Vaishali" },
      { term: "Buddha's first sermon at Sarnath was in which common people's language", answer: "Prakrit (Pali)" },
      { term: "Philosophical texts meaning 'approaching and sitting near' a teacher", answer: "Upanishads" },
      { term: "Monasteries built as permanent shelters for Buddhist and Jain monks", answer: "Viharas" },
      { term: "Big stone boulders used to mark ancient burial sites in Deccan/South", answer: "Megaliths" },
      { term: "Author of Sanskrit grammar 'Ashtadhyayi'", answer: "Panini" },
      { term: "Share of agricultural produce (1/6th) collected as regular tax by Mahajanapada kings", answer: "Bhaga" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "history",
    lessonId: "c6_his_3",
    lessonTitle: "Mauryan Empire: Ashoka to Gupta Kingdoms",
    directMcqs: [
      {
        question: "Who founded the Mauryan Empire around 2,300 years ago with the guidance of Chanakya (Kautilya)?",
        answer: "Chandragupta Maurya",
        wrongs: ["Ashoka", "Bindusara", "Samudragupta"],
        explanation: "Chandragupta Maurya established his capital at Pataliputra; Kautilya wrote the Arthashastra.",
      },
      {
        question: "Which war made Emperor Ashoka give up war and embrace Dhamma?",
        answer: "Kalinga War",
        wrongs: ["Battle of Hydaspes", "Panipat War", "Magadha War"],
        explanation: "Horrified by the bloodshed in Kalinga (coastal Odisha), Ashoka renounced war forever.",
      },
      {
        question: "The famous 'Prayaga Prashasti' pillar inscription praising Samudragupta was composed by:",
        answer: "Harishena",
        wrongs: ["Banabhatta", "Kalidasa", "Megasthenes"],
        explanation: "Court poet Harishena composed it in Sanskrit on the Allahabad pillar.",
      },
    ],
    facts: [
      { term: "Greek ambassador sent by Seleucus Nicator to Chandragupta Maurya's court", answer: "Megasthenes (wrote Indica)" },
      { term: "Script used in most of Ashoka's Prakrit inscriptions", answer: "Brahmi script" },
      { term: "National Emblem of India is adapted from", answer: "Ashoka's Sarnath Lion Capital" },
      { term: "Founder of Gupta Empire (320 CE) who assumed title Maharajadhiraja", answer: "Chandragupta I" },
      { term: "Sanskrit dramatist and poet in Chandragupta II's court (wrote Abhijnanashakuntalam)", answer: "Kalidasa" },
      { term: "Biography 'Harshacharita' of King Harshavardhana was written by", answer: "Banabhatta" },
      { term: "Chinese Buddhist pilgrims who visited Nalanda & India", answer: "Fa Xian (Faxian) and Xuanzang (Hiuen Tsang)" },
      { term: "Great astronomer-mathematician of Gupta period who wrote Aryabhatiyam", answer: "Aryabhata" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 8 GEOGRAPHY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 8,
    subjectId: "geography",
    lessonId: "c8_geo_1",
    lessonTitle: "Resources: Land, Soil, Water & Wildlife",
    directMcqs: [
      {
        question: "Things that have utility and value for humans are called:",
        answer: "Resources",
        wrongs: ["Minerals only", "Alloys", "Fossils"],
        explanation: "Utility or usability gives a substance value and turns it into a resource.",
      },
      {
        question: "Planting rows of trees along farm borders in dry/coastal regions to check wind erosion is called:",
        answer: "Shelter belts",
        wrongs: ["Terrace farming", "Mulching", "Intercropping"],
        explanation: "Shelter belts slow wind speed and protect topsoil cover.",
      },
      {
        question: "Which method is best suited for farming on steep mountain slopes to reduce surface runoff?",
        answer: "Terrace farming",
        wrongs: ["Shelter belts", "Shifting cultivation", "Rock dams"],
        explanation: "Flat steps cut into steep slopes slow water flow and trap fertile soil.",
      },
    ],
    facts: [
      { term: "Resources drawn directly from nature without much modification", answer: "Natural resources" },
      { term: "Covering bare ground between plants with straw to retain soil moisture", answer: "Mulching" },
      { term: "Percentage of Earth's total water that is fresh water", answer: "Only ~2.7% (mostly in ice sheets/glaciers)" },
      { term: "Exclusive legal right over an idea or invention", answer: "Patent" },
      { term: "Careful use of resources balancing present needs and future generations", answer: "Sustainable development" },
      { term: "International agreement prohibiting illegal trade of wild animals & birds", answer: "CITES" },
      { term: "Ploughing parallel to the contours of a hill slope", answer: "Contour ploughing" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "geography",
    lessonId: "c8_geo_2",
    lessonTitle: "Minerals, Power Resources & Agriculture",
    directMcqs: [
      {
        question: "Cultivation of grapes is specifically termed:",
        answer: "Viticulture",
        wrongs: ["Sericulture", "Horticulture", "Pisciculture"],
        explanation: "Viticulture = grapes; Horticulture = vegetables/flowers/fruits; Pisciculture = fish.",
      },
      {
        question: "Which crop is nicknamed the 'Golden Fibre' and grows abundantly in Bihar and West Bengal?",
        answer: "Jute",
        wrongs: ["Cotton", "Silk", "Hemp"],
        explanation: "Jute requires high temperature, heavy rainfall, and alluvial soil.",
      },
      {
        question: "Which continent produces more than half of the world's tin and is rich in iron ore?",
        answer: "Asia",
        wrongs: ["Antarctica", "Australia", "Europe"],
        explanation: "China, Malaysia, and Indonesia in Asia lead tin production.",
      },
    ],
    facts: [
      { term: "Extracting minerals near the Earth's surface by simply digging out", answer: "Quarrying" },
      { term: "Deep bores dug to extract petroleum and natural gas", answer: "Drilling" },
      { term: "Clean renewable energy generated from heat inside the Earth", answer: "Geothermal energy" },
      { term: "Leading producer of mica in India (Koderma–Gaya–Hazaribagh belt)", answer: "Jharkhand & Bihar belt" },
      { term: "Soil best suited for growing cotton", answer: "Black lava soil (Regur)" },
      { term: "Coarse grains such as jowar, bajra and ragi are known as", answer: "Millets" },
      { term: "Commercial farming of wheat/maize on vast single-crop farms", answer: "Extensive commercial grain farming" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "geography",
    lessonId: "c8_geo_3",
    lessonTitle: "Industries & Human Resources",
    directMcqs: [
      {
        question: "Which city is famously known as the 'Manchester of India' due to its cotton textile mills?",
        answer: "Ahmedabad (Osaka is Manchester of Japan)",
        wrongs: ["Surat", "Bengaluru", "Jamshedpur"],
        explanation: "Ahmedabad grew near cotton-growing areas with humid climate and port access.",
      },
      {
        question: "Where was India's first successful modern iron and steel plant (TISCO) started in 1907?",
        answer: "Sakchi (now Jamshedpur)",
        wrongs: ["Bhilai", "Rourkela", "Bokaro"],
        explanation: "Located at the confluence of Subarnarekha and Kharkai rivers near iron/coal belts.",
      },
      {
        question: "Which Indian city is known as the Silicon Valley (IT hub) of India?",
        answer: "Bengaluru",
        wrongs: ["Pune", "Kochi", "Jaipur"],
        explanation: "Bengaluru leads India's software and information technology industry.",
      },
    ],
    facts: [
      { term: "Industries owned and operated jointly by state and individuals (e.g., Maruti Udyog)", answer: "Joint sector industries" },
      { term: "Industries owned by producers/suppliers of raw material (e.g., Amul Dairy)", answer: "Cooperative sector industries" },
      { term: "Number of people living per square kilometre of area", answer: "Population density" },
      { term: "Shape of population pyramid for a rapidly growing young population (like India/Kenya)", answer: "Broad base tapering towards top" },
      { term: "Change in population over a specific time", answer: "Population growth rate (births - deaths + migration)" },
      { term: "Average density of population in India (2011 Census)", answer: "382 persons per sq km (Bihar: 1106/sq km)" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 7 GEOGRAPHY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 7,
    subjectId: "geography",
    lessonId: "c7_geo_1",
    lessonTitle: "Environment & Inside Our Earth",
    directMcqs: [
      {
        question: "What are the two main minerals making up the continental crust ('SiAl')?",
        answer: "Silica and Alumina",
        wrongs: ["Silica and Magnesium", "Nickel and Iron", "Calcium and Sodium"],
        explanation: "Continental mass is SiAl (Silica + Alumina); oceanic crust is SiMa (Silica + Magnesium).",
      },
      {
        question: "The innermost layer of the Earth made mainly of Nickel and Iron (NiFe) is the:",
        answer: "Core",
        wrongs: ["Crust", "Mantle", "Lithosphere"],
        explanation: "Crust is thinnest (~35 km), Mantle extends to 2900 km, and Core is radius ~3500 km.",
      },
      {
        question: "Rocks formed by cooling and solidification of molten magma are called:",
        answer: "Igneous rocks (Primary rocks)",
        wrongs: ["Sedimentary rocks", "Metamorphic rocks", "Fossil rocks"],
        explanation: "Granite (intrusive) and Basalt (extrusive) are igneous rocks.",
      },
    ],
    facts: [
      { term: "World Environment Day is celebrated on", answer: "5 June" },
      { term: "Narrow zone where land, water and air interact to support life", answer: "Biosphere" },
      { term: "Example of extrusive igneous rock forming the Deccan Plateau", answer: "Basalt" },
      { term: "Rock formed from limestone under great heat and pressure", answer: "Marble (Metamorphic)" },
      { term: "Rock formed from clay under heat and pressure", answer: "Slate" },
      { term: "Rocks containing fossils of ancient plants and animals", answer: "Sedimentary rocks (e.g., Sandstone)" },
      { term: "Depth of the Mantle layer beneath Earth's crust", answer: "2,900 km" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "geography",
    lessonId: "c7_geo_2",
    lessonTitle: "Our Changing Earth, Air & Water",
    directMcqs: [
      {
        question: "In which layer of the atmosphere do almost all weather phenomena (rain, fog, hailstorm) occur?",
        answer: "Troposphere",
        wrongs: ["Stratosphere", "Mesosphere", "Thermosphere"],
        explanation: "Troposphere (average height 13 km) holds most atmospheric water vapour and clouds.",
      },
      {
        question: "Which layer of the atmosphere contains the Ozone layer protecting us from UV rays?",
        answer: "Stratosphere",
        wrongs: ["Troposphere", "Exosphere", "Ionosphere"],
        explanation: "Stratosphere is free of clouds and ideal for flying aeroplanes.",
      },
      {
        question: "Crescent-shaped lake formed when a river cuts off a meandering loop is called:",
        answer: "Ox-bow lake",
        wrongs: ["Delta", "Levee", "Glacial moraine"],
        explanation: "Meander loops cut off over time leave behind crescent ox-bow lakes (common in Bihar's Ganga plains).",
      },
    ],
    facts: [
      { term: "Place in Earth's crust where earthquake movement starts", answer: "Focus" },
      { term: "Point on Earth's surface directly above the focus", answer: "Epicentre" },
      { term: "Instrument that measures atmospheric air pressure", answer: "Barometer" },
      { term: "Rhythmic rise and fall of ocean water twice a day", answer: "Tide" },
      { term: "Japanese word meaning 'Harbour Waves'", answer: "Tsunami" },
      { term: "Atmospheric layer where meteorites burn up on entering from space", answer: "Mesosphere" },
      { term: "Layer containing ionosphere that helps in radio transmission", answer: "Thermosphere" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "geography",
    lessonId: "c7_geo_3",
    lessonTitle: "Natural Vegetation, Settlements & Deserts",
    directMcqs: [
      {
        question: "Which region has Tropical Evergreen Forests known as the 'lungs of the Earth'?",
        answer: "Amazon Basin (Brazil)",
        wrongs: ["Sahara Desert", "Ladakh", "Prairies"],
        explanation: "Equatorial Amazon rainforest receives heavy daily rainfall and supports rich biodiversity.",
      },
      {
        question: "One-horned rhinoceros is famously found in the marshes of:",
        answer: "Brahmaputra plain (Assam — Kaziranga)",
        wrongs: ["Thar Desert", "Ladakh plateau", "Sundarbans only"],
        explanation: "Kaziranga and Manas in the Brahmaputra basin are home to the one-horned rhino.",
      },
      {
        question: "Which desert is a 'cold desert' located in the Great Himalayas on the eastern side of Jammu & Kashmir?",
        answer: "Ladakh",
        wrongs: ["Sahara", "Thar", "Atacama"],
        explanation: "Ladakh lies in the rain shadow of the Himalayas with high altitude and scanty rainfall.",
      },
    ],
    facts: [
      { term: "Temperate grasslands of North America (known as 'Granaries of the World')", answer: "Prairies" },
      { term: "Temperate grasslands of South Africa", answer: "Velds" },
      { term: "Largest hot desert in the world (North Africa)", answer: "Sahara Desert" },
      { term: "Cold-climate mammal hunted for ultra-light Shahtoosh wool (now protected)", answer: "Chiru (Tibetan antelope)" },
      { term: "Largest snake found in Amazon rainforests", answer: "Anaconda" },
      { term: "Freshwater dolphin found in the Ganga and Brahmaputra rivers (India's National Aquatic Animal)", answer: "Susu (Blind Gangetic dolphin)" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 6 GEOGRAPHY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 6,
    subjectId: "geography",
    lessonId: "c6_geo_1",
    lessonTitle: "Solar System & Globe: Latitudes-Longitudes",
    directMcqs: [
      {
        question: "Which planet is called 'Earth's twin' because its size and shape are very similar to Earth?",
        answer: "Venus",
        wrongs: ["Mars", "Jupiter", "Mercury"],
        explanation: "Venus has nearly the same radius and mass as Earth.",
      },
      {
        question: "What is the latitude of the Tropic of Cancer passing through central India?",
        answer: "23½° N",
        wrongs: ["23½° S", "66½° N", "0°"],
        explanation: "Tropic of Cancer is at 23½° N; Equator is 0°; Tropic of Capricorn is 23½° S.",
      },
      {
        question: "Which meridian is chosen as the Indian Standard Time (IST) meridian (UTC +5:30)?",
        answer: "82½° E",
        wrongs: ["0°", "90° E", "68°7' E"],
        explanation: "82°30' E passes near Mirzapur (UP) and determines IST, 5 hours 30 minutes ahead of GMT.",
      },
    ],
    facts: [
      { term: "Largest planet in the Solar System", answer: "Jupiter" },
      { term: "Nearest planet to the Sun (takes 88 days per orbit)", answer: "Mercury" },
      { term: "0° Longitude passing through Greenwich (UK)", answer: "Prime Meridian" },
      { term: "Heat zone between Tropic of Cancer and Tropic of Capricorn receiving maximum heat", answer: "Torrid Zone" },
      { term: "Time taken by sunlight to reach Earth", answer: "About 8 minutes" },
      { term: "Total number of longitudes around Earth (1° apart)", answer: "360 meridians (15° = 1 hour)" },
      { term: "Constellation of 7 stars forming a Bear/Plough shape used to find Pole Star", answer: "Ursa Major / Saptarishi" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "geography",
    lessonId: "c6_geo_2",
    lessonTitle: "Motions of the Earth & Maps",
    directMcqs: [
      {
        question: "Day and night on Earth are caused by which motion of the Earth?",
        answer: "Rotation on its axis (~24 hours)",
        wrongs: ["Revolution around the Sun", "Precession", "Tidal pull"],
        explanation: "Rotation causes day and night; revolution around the Sun (365¼ days) + axial tilt causes seasons.",
      },
      {
        question: "On which date does the Northern Hemisphere experience the longest day and shortest night (Summer Solstice)?",
        answer: "21 June",
        wrongs: ["22 December", "21 March", "23 September"],
        explanation: "On 21 June sunrays fall vertically on the Tropic of Cancer.",
      },
      {
        question: "The three essential components of a map are:",
        answer: "Distance (Scale), Direction and Symbols",
        wrongs: ["Colours, Borders and Population", "Latitude, Altitude and Rainfall", "Rocks, Rivers and Roads"],
        explanation: "Maps use scale, cardinal directions (N, S, E, W), and conventional symbols.",
      },
    ],
    facts: [
      { term: "Angle of tilt of Earth's axis from vertical / orbital plane", answer: "23½° from vertical (66½° with orbital plane)" },
      { term: "Circle dividing the day from night on the globe", answer: "Circle of illumination" },
      { term: "Equinox dates when whole Earth experiences equal days and equal nights", answer: "21 March and 23 September" },
      { term: "Date of Winter Solstice (shortest day in Northern Hemisphere)", answer: "22 December" },
      { term: "Blue colour on a map represents", answer: "Water bodies (brown = mountains, green = plains)" },
      { term: "Map showing natural features like mountains, plateaus and rivers", answer: "Physical map (political shows boundaries)" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "geography",
    lessonId: "c6_geo_3",
    lessonTitle: "Major Domains, Landforms & Our Country India",
    directMcqs: [
      {
        question: "Which is the largest continent in the world and the only continent through which Equator, Cancer & Capricorn all pass?",
        answer: "Largest: Asia; All 3 latitudes pass through: Africa",
        wrongs: ["Europe; South America", "Asia; Australia", "North America; Asia"],
        explanation: "Asia is largest (~1/3 of land); Africa is crossed by Equator, Tropic of Cancer, and Capricorn.",
      },
      {
        question: "Which is the deepest point on Earth located in the Pacific Ocean?",
        answer: "Mariana Trench (~11,022 m deep)",
        wrongs: ["Java Trench", "Tonga Trench", "Puerto Rico Trench"],
        explanation: "Mariana Trench is deeper than Mount Everest (8,848 m) is tall.",
      },
      {
        question: "Which river system forms the world's largest delta (Sundarbans) in India & Bangladesh?",
        answer: "Ganga and Brahmaputra rivers",
        wrongs: ["Narmada and Tapi", "Godavari and Krishna", "Indus and Satluj"],
        explanation: "The Ganga-Brahmaputra delta is triangular and rich in Sundari mangroves.",
      },
    ],
    facts: [
      { term: "Mountain range separating Europe from Asia", answer: "Ural Mountains" },
      { term: "Smallest continent known as 'Island Continent'", answer: "Australia" },
      { term: "Narrow strip of land joining two landmasses (e.g., Isthmus of Panama)", answer: "Isthmus" },
      { term: "Two major west-flowing Indian rivers draining into the Arabian Sea", answer: "Narmada and Tapi" },
      { term: "North–South and East–West extent of India", answer: "~3,200 km N-S and ~2,900 km E-W" },
      { term: "Indian island groups made of coral polyps in Arabian Sea", answer: "Lakshadweep Islands" },
      { term: "Oldest fold mountain range in India", answer: "Aravali Hills" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 8 POLITY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 8,
    subjectId: "polity",
    lessonId: "c8_pol_1",
    lessonTitle: "The Indian Constitution & Secularism",
    directMcqs: [
      {
        question: "Who was the Chairman of the Drafting Committee of the Indian Constitution?",
        answer: "Dr. B. R. Ambedkar",
        wrongs: ["Dr. Rajendra Prasad", "Jawaharlal Nehru", "Sardar Vallabhbhai Patel"],
        explanation: "Dr. B.R. Ambedkar is known as the Father of the Indian Constitution; Dr. Rajendra Prasad was Constituent Assembly President.",
      },
      {
        question: "Which Fundamental Right guarantees equality before law and prohibits discrimination on caste, religion or gender?",
        answer: "Right to Equality (Articles 14–18)",
        wrongs: ["Right against Exploitation", "Right to Freedom", "Cultural Rights"],
        explanation: "Untouchability is also abolished under Article 17 within Right to Equality.",
      },
      {
        question: "What does 'Secularism' in the Indian Constitution mean?",
        answer: "The State has no official religion and respects/treats all religions equally",
        wrongs: ["State bans all religions", "One majority religion gets priority", "No religious festivals allowed"],
        explanation: "Indian secularism prevents one religious community from dominating another.",
      },
    ],
    facts: [
      { term: "Date when the Indian Constitution came into effect (Republic Day)", answer: "26 January 1950" },
      { term: "Existence of more than one level of government (Centre, State, Panchayati Raj)", answer: "Federalism" },
      { term: "Three organs of the State", answer: "Legislature, Executive and Judiciary" },
      { term: "Fundamental Right banning human trafficking, forced labour & child labour under 14", answer: "Right against Exploitation" },
      { term: "Right enabling citizens to move courts if Fundamental Rights are violated", answer: "Right to Constitutional Remedies (Article 32)" },
      { term: "Nepalese people's struggle of 2006 converted Nepal from monarchy into", answer: "Democracy (2008)" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "polity",
    lessonId: "c8_pol_2",
    lessonTitle: "Parliament, Laws & The Judiciary",
    directMcqs: [
      {
        question: "The Parliament of India consists of:",
        answer: "The President, Lok Sabha and Rajya Sabha",
        wrongs: ["Prime Minister and Supreme Court", "Lok Sabha and Vidhan Sabha", "Rajya Sabha and Governor"],
        explanation: "Parliament has the President plus the two Houses: Lok Sabha (543+2) and Rajya Sabha (up to 250).",
      },
      {
        question: "Who is the ex-officio Chairman of the Rajya Sabha?",
        answer: "The Vice-President of India",
        wrongs: ["The Speaker", "The Prime Minister", "The Chief Justice"],
        explanation: "Lok Sabha is chaired by the Speaker; Rajya Sabha is chaired by the Vice-President.",
      },
      {
        question: "What mechanism introduced by the Supreme Court in the 1980s lets any citizen file a case on behalf of those whose rights are violated?",
        answer: "Public Interest Litigation (PIL)",
        wrongs: ["Zero Hour", "First Information Report (FIR)", "Money Bill"],
        explanation: "PIL simplified legal procedure via even a letter/telegram to Supreme or High Court.",
      },
    ],
    facts: [
      { term: "Maximum elected strength of Lok Sabha", answer: "543 elected constituencies" },
      { term: "Rule stating all citizens are equal before law with no arbitrary privileges", answer: "Rule of Law" },
      { term: "Written report filed with police to begin criminal investigation", answer: "FIR (First Information Report)" },
      { term: "Highest court of appeal at the apex of India's integrated judiciary", answer: "Supreme Court of India (New Delhi)" },
      { term: "Parliamentary hour when MPs question ministers on government working", answer: "Question Hour" },
      { term: "Constitutional Article guaranteeing Right to Life & free legal aid", answer: "Article 21 (and 39A)" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "polity",
    lessonId: "c8_pol_3",
    lessonTitle: "Marginalisation & Social Justice",
    directMcqs: [
      {
        question: "Being pushed to the edge of society with limited access to resources and rights is called:",
        answer: "Marginalisation",
        wrongs: ["Federalism", "Secularism", "Urbanisation"],
        explanation: "Adivasis, Dalits, and certain minorities have historically faced economic and social marginalisation.",
      },
      {
        question: "Which Constitutional Article abolishes Untouchability in any form?",
        answer: "Article 17",
        wrongs: ["Article 15", "Article 19", "Article 21A"],
        explanation: "Article 17 makes practising untouchability a punishable offence.",
      },
      {
        question: "Which Act was passed in 1989 to protect Dalits and Adivasis from atrocities and humiliation?",
        answer: "SC and ST (Prevention of Atrocities) Act, 1989",
        wrongs: ["Rowlatt Act", "Arms Act", "Factory Act"],
        explanation: "The 1989 Act lists crimes of violence and humiliation against Scheduled Castes and Scheduled Tribes.",
      },
    ],
    facts: [
      { term: "Original inhabitants closely associated with forests (about 8% of India's population)", answer: "Adivasis (Scheduled Tribes)" },
      { term: "Article prohibiting discrimination on religion, race, caste, sex or birthplace", answer: "Article 15" },
      { term: "Committee appointed in 2005 to study socio-economic status of Muslims", answer: "Justice Rajindar Sachar Committee" },
      { term: "Act passed in 2006 recognising forest rights of Adivasis", answer: "Scheduled Tribes and Other Traditional Forest Dwellers Act, 2006" },
      { term: "Practice abolished by law (1993 & 2013 Acts) protecting sanitation workers", answer: "Manual scavenging" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 7 POLITY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 7,
    subjectId: "polity",
    lessonId: "c7_pol_1",
    lessonTitle: "On Equality & Role of Government in Health",
    directMcqs: [
      {
        question: "Universal Adult Franchise in India gives the right to vote to every citizen aged:",
        answer: "18 years and above",
        wrongs: ["21 years and above", "25 years and above", "16 years and above"],
        explanation: "Every adult citizen 18+ can vote irrespective of caste, wealth, religion, or education.",
      },
      {
        question: "Which Indian state was the FIRST to introduce the Midday Meal Scheme in government elementary schools?",
        answer: "Tamil Nadu (later ordered nationwide by Supreme Court in 2001)",
        wrongs: ["Kerala", "Bihar", "Punjab"],
        explanation: "Midday Meal improved school attendance, nutrition, and reduced caste prejudices.",
      },
      {
        question: "Which Central American country abolished its army to spend more budget on public health and education?",
        answer: "Costa Rica",
        wrongs: ["Brazil", "Chile", "Mexico"],
        explanation: "Costa Rica is considered one of the healthiest countries in Central America.",
      },
    ],
    facts: [
      { term: "Autobiography of Dalit writer Omprakash Valmiki", answer: "Joothan" },
      { term: "US Civil Rights Act banning racial discrimination was passed in", answer: "1964 (inspired by Rosa Parks)" },
      { term: "Two broad categories of healthcare services in India", answer: "Public Health Services and Private Health Facilities" },
      { term: "In 1996, which Indian state gave 40% of state budget directly to Panchayats", answer: "Kerala" },
      { term: "Main reason poor families fall into debt during illness", answer: "High cost of private healthcare and medicines" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "polity",
    lessonId: "c7_pol_2",
    lessonTitle: "How State Government Works",
    directMcqs: [
      {
        question: "An MLA (Member of Legislative Assembly) is elected directly by voters from a:",
        answer: "Constituency",
        wrongs: ["Rajya Sabha seat", "District court", "Municipality only"],
        explanation: "Each state is divided into assembly constituencies electing one MLA each.",
      },
      {
        question: "Who appoints the Chief Minister and other Ministers of a State?",
        answer: "The Governor of the State",
        wrongs: ["The Speaker", "The Chief Justice", "The Mayor"],
        explanation: "The Governor appoints the leader of the majority party/coalition in the Vidhan Sabha as Chief Minister.",
      },
      {
        question: "In the Legislative Assembly, MLAs belonging to parties other than the ruling coalition form the:",
        answer: "Opposition",
        wrongs: ["Executive", "Judiciary", "Bureaucracy"],
        explanation: "Opposition MLAs debate government policies and question ministers in the Assembly.",
      },
    ],
    facts: [
      { term: "Constitutional head of a State appointed by the Central Government", answer: "Governor" },
      { term: "Political party winning more than half of the constituencies in a State", answer: "Majority / Ruling party" },
      { term: "Two or more parties joining together to form a majority government", answer: "Coalition government" },
      { term: "Real executive head running state departments (e.g., Health, Education)", answer: "Chief Minister & Council of Ministers" },
      { term: "Name of Bihar's State Legislature lower house", answer: "Bihar Vidhan Sabha (Legislative Assembly)" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "polity",
    lessonId: "c7_pol_3",
    lessonTitle: "Understanding Media, Gender & Democracy",
    directMcqs: [
      {
        question: "TV, radio, and newspapers that reach millions of people across the country and world are called:",
        answer: "Mass media",
        wrongs: ["Postal service", "Intercom", "Local notice"],
        explanation: "Media is the plural of 'medium', meaning channels of public communication.",
      },
      {
        question: "When media is prevented by government from publishing a news item, story or movie, it is called:",
        answer: "Censorship",
        wrongs: ["Broadcasting", "Journalism", "Advertising"],
        explanation: "During the Emergency (1975–77), India witnessed strict press censorship.",
      },
      {
        question: "Which Bengali woman learnt to read secretly by candlelight and wrote 'Amar Jiban' (1876), the first known autobiography by an Indian woman?",
        answer: "Rashsundari Devi",
        wrongs: ["Rokeya Sakhawat Hossain", "Pandita Ramabai", "Sarojini Naidu"],
        explanation: "Rokeya Sakhawat Hossain wrote 'Sultana's Dream' (1905); Rashsundari Devi wrote 'Amar Jiban'.",
      },
    ],
    facts: [
      { term: "Date on which International Women's Day is celebrated", answer: "8 March" },
      { term: "Why media needs huge capital today", answer: "Expensive studios, satellites, and technology" },
      { term: "Work done inside the home (cooking, cleaning, caring) that is often unpaid", answer: "Care-giving & housework (invisible labour)" },
      { term: "Giving fixed roles or traits to boys and girls unfairly", answer: "Gender stereotyping" },
      { term: "Newspaper written by rural Dalit women in Chitrakoot (UP)", answer: "Khabar Lahriya" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 6 POLITY
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 6,
    subjectId: "polity",
    lessonId: "c6_pol_1",
    lessonTitle: "Understanding Diversity & Discrimination",
    directMcqs: [
      {
        question: "Who coined the famous phrase 'Unity in Diversity' to describe India in his book 'The Discovery of India'?",
        answer: "Jawaharlal Nehru",
        wrongs: ["Mahatma Gandhi", "Subhas Chandra Bose", "Dr. B.R. Ambedkar"],
        explanation: "Nehru wrote that India's unity comes from deep acceptance and tolerance of diverse cultures.",
      },
      {
        question: "Judging other people negatively or seeing them as inferior before knowing them is called:",
        answer: "Prejudice",
        wrongs: ["Diversity", "Equality", "Secularism"],
        explanation: "Prejudice and stereotypes lead to unfair discrimination when acted upon.",
      },
      {
        question: "Which famous leader of the Dalit community suffered caste discrimination as a child in Koregaon and went on to draft India's Constitution?",
        answer: "Dr. B. R. Ambedkar",
        wrongs: ["Rabindranath Tagore", "Sardar Patel", "C. Rajagopalachari"],
        explanation: "Dr. Ambedkar fought lifelong for Dalit rights and equality for all.",
      },
    ],
    facts: [
      { term: "Cold desert region in north India famous for Pashmina shawls", answer: "Ladakh" },
      { term: "Coastal south-western state famous for spices & Onam boat race", answer: "Kerala" },
      { term: "Fixing people into one rigid image (e.g., 'boys don't cry')", answer: "Stereotype" },
      { term: "Treating someone unfairly based on caste, gender or religion", answer: "Discrimination" },
      { term: "Number of officially recognised languages in the 8th Schedule of Indian Constitution", answer: "22 languages" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "polity",
    lessonId: "c6_pol_2",
    lessonTitle: "What is Government? & Panchayati Raj",
    directMcqs: [
      {
        question: "Who is a member of the Gram Sabha in a village?",
        answer: "Every adult resident (18 years or older) registered as a voter in the Panchayat area",
        wrongs: ["Only the Mukhiya and Sarpanch", "Only government teachers", "Only landowners"],
        explanation: "Gram Sabha oversees the elected Gram Panchayat and approves village development plans.",
      },
      {
        question: "Who is the elected head of a Gram Panchayat (called Sarpanch/Mukhiya in Bihar)?",
        answer: "Sarpanch / Mukhiya (Panchayat President)",
        wrongs: ["District Magistrate", "Tehsildar", "Patwari"],
        explanation: "Ward Panchs and the Sarpanch/Mukhiya together form the Gram Panchayat for 5 years.",
      },
      {
        question: "What are the three tiers of the Panchayati Raj system in India?",
        answer: "Gram Panchayat (village), Panchayat Samiti (block), Zila Parishad (district)",
        wrongs: ["Ward, Lok Sabha, Rajya Sabha", "Tehsil, High Court, Parliament", "Police Station, Bank, School"],
        explanation: "Panchayati Raj operates at village, block (Janpad), and district levels.",
      },
    ],
    facts: [
      { term: "Government officer appointed to record Gram Sabha/Panchayat meetings", answer: "Panchayat Secretary" },
      { term: "Three levels of Indian Government", answer: "Local, State and National (Central)" },
      { term: "Movement by women in Britain and USA demanding women's right to vote", answer: "Suffrage movement" },
      { term: "Two major types of government: rule by elected people vs king/queen", answer: "Democracy vs Monarchy" },
      { term: "Share of Panchayati Raj seats reserved for women nationally (50% in Bihar)", answer: "At least one-third (33% nationally; 50% in Bihar)" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "polity",
    lessonId: "c6_pol_3",
    lessonTitle: "Rural & Urban Administration",
    directMcqs: [
      {
        question: "Which village revenue official measures land and maintains agricultural land records?",
        answer: "Patwari (also called Lekhpal / Karamchari)",
        wrongs: ["Station House Officer (SHO)", "Mayor", "Municipal Commissioner"],
        explanation: "Patwari updates land maps and collects land revenue under the Tehsildar.",
      },
      {
        question: "Under the Hindu Succession (Amendment) Act, 2005, daughters receive:",
        answer: "Equal right with sons in family agricultural land and property",
        wrongs: ["No right in land", "Only movable cash", "Only after marriage"],
        explanation: "The 2005 amendment gave daughters equal inheritance rights.",
      },
      {
        question: "What is the elected urban local body in big cities like Patna or Delhi called?",
        answer: "Municipal Corporation (Nagar Nigam)",
        wrongs: ["Gram Panchayat", "Zila Parishad", "Nagar Panchayat only"],
        explanation: "Smaller towns have a Municipal Council (Nagar Parishad); big cities have a Municipal Corporation.",
      },
    ],
    facts: [
      { term: "Police officer in charge of a local Police Station (Thana)", answer: "Station House Officer (SHO)" },
      { term: "Revenue officer supervising Patwaris in a sub-division/block", answer: "Tehsildar" },
      { term: "Elected councillors take decisions while implementation is led by", answer: "Municipal Commissioner (appointed by government)" },
      { term: "Main tax collected by Municipalities to fund streetlights and garbage collection", answer: "Property tax (house tax)" },
      { term: "Citizen movement in Surat (1994) transformed it after a plague scare into", answer: "One of India's cleanest cities" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 8, 7, 6 ECONOMICS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 8,
    subjectId: "economics",
    lessonId: "c8_eco_1",
    lessonTitle: "Public Facilities, Water & Infrastructure",
    directMcqs: [
      {
        question: "Why must essential public facilities like safe drinking water, sanitation and public transport be provided mainly by the government?",
        answer: "They are basic needs for all citizens regardless of ability to pay, not for private profit",
        wrongs: ["Private firms dislike infrastructure", "Government sells them at luxury rates", "Courts prohibit private schools"],
        explanation: "Public facilities benefit everyone universally and are funded through public taxes.",
      },
      {
        question: "The Supreme Court of India recognised Right to Safe Drinking Water as part of which Fundamental Right?",
        answer: "Right to Life (Article 21)",
        wrongs: ["Right to Property", "Right to Vote", "Right to Trade"],
        explanation: "Clean water and pollution-free environment are intrinsic to Article 21 (Right to Life).",
      },
      {
        question: "Which city in Brazil (Porto Alegre) is famous worldwide for achieving universal clean water supply through its public water department?",
        answer: "Porto Alegre",
        wrongs: ["Cochabamba", "Santiago", "Lima"],
        explanation: "Porto Alegre kept water affordable with public participation in budgeting.",
      },
    ],
    facts: [
      { term: "Main source of government funds for building public hospitals, roads & water pipes", answer: "Taxes collected from citizens" },
      { term: "United Nations declaration in 2002 stated water is", answer: "A basic Human Right" },
      { term: "Public rural sanitation and clean water scheme across India", answer: "Jal Jeevan Mission & Swachh Bharat" },
      { term: "Why private companies rarely invest in rural sanitation", answer: "Low profit margin compared to urban markets" },
    ],
  },
  {
    classLevel: 8,
    subjectId: "economics",
    lessonId: "c8_eco_2",
    lessonTitle: "Law, Workers' Rights & Consumer Protection",
    directMcqs: [
      {
        question: "Why does the government enact a Minimum Wages Act?",
        answer: "To protect workers from exploitation and ensure wages aren't below a fair living threshold",
        wrongs: ["To stop exports", "To freeze factory hiring", "To reduce consumer choice"],
        explanation: "Without minimum wage laws, employers can exploit desperate job seekers.",
      },
      {
        question: "The Bhopal Gas Tragedy (2 December 1984) happened due to leakage of which deadly gas from Union Carbide?",
        answer: "Methyl Isocyanate (MIC)",
        wrongs: ["Carbon monoxide", "Sulphur dioxide", "Ammonia"],
        explanation: "Lax safety enforcement in the pesticide plant caused thousands of deaths and lifelong illnesses.",
      },
      {
        question: "Which quality mark certifies safety and standards of industrial/electrical products in India?",
        answer: "ISI mark (Agmark for agricultural goods)",
        wrongs: ["FSSAI only", "Hallmark only", "Copyright"],
        explanation: "ISI certifies industrial goods, Agmark certifies food/agricultural goods, Hallmark certifies gold.",
      },
    ],
    facts: [
      { term: "Laws against child labour protect children under age", answer: "14 years (Child & Adolescent Labour Act)" },
      { term: "Constitutional Article guaranteeing Right to Life including safe working conditions", answer: "Article 21" },
      { term: "Three-tier quasi-judicial forums protecting buyers under Consumer Protection Act", answer: "District, State and National Consumer Commissions" },
      { term: "National Consumer Rights Day in India is observed on", answer: "24 December" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "economics",
    lessonId: "c7_eco_1",
    lessonTitle: "Markets Around Us & Chain of Markets",
    directMcqs: [
      {
        question: "Why are goods generally cheaper in a weekly haat/market than in a permanent shopping mall?",
        answer: "Weekly market sellers have minimal shop rent, electricity, or salaried staff costs",
        wrongs: ["Goods are illegal", "Mall owners pay zero taxes", "Weekly sellers manufacture everything themselves"],
        explanation: "Lower overhead expenses let weekly traders sell everyday goods at lower prices.",
      },
      {
        question: "Traders who buy goods in huge quantities directly from factories or farms and sell to smaller shopkeepers are:",
        answer: "Wholesalers",
        wrongs: ["Retailers", "Hawkers", "Artisans"],
        explanation: "Chain of markets flows: Producer → Wholesaler → Retailer → Consumer.",
      },
      {
        question: "Shopkeepers who sell goods in small quantities directly to final consumers are:",
        answer: "Retailers",
        wrongs: ["Wholesalers", "Brokers", "Exporters"],
        explanation: "Neighbourhood kirana stores, weekly stalls, and online stores act as retailers.",
      },
    ],
    facts: [
      { term: "Fixed-day markets held once a week in villages and towns", answer: "Weekly markets (Haat)" },
      { term: "Benefit of buying on 'credit' from a familiar neighbourhood shop", answer: "Pay later at month-end" },
      { term: "Large multi-storeyed air-conditioned buildings selling branded goods", answer: "Shopping Malls" },
      { term: "Sequence of intermediaries connecting factory to customer", answer: "Chain of markets" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "economics",
    lessonId: "c7_eco_2",
    lessonTitle: "A Shirt in the Market & Cooperatives",
    directMcqs: [
      {
        question: "Under the 'putting-out system' in cloth production, who provides raw yarn to weavers and takes back finished cloth?",
        answer: "The cloth merchant",
        wrongs: ["The weaver's union", "Cotton farmer", "Supermarket buyer"],
        explanation: "Merchants supply yarn and pay weavers low piece-rates, keeping most of the profit.",
      },
      {
        question: "Who usually earns the LARGEST share of profit in the global garment market chain?",
        answer: "Large garment brands and foreign retail chains",
        wrongs: ["Small cotton farmers", "Handloom weavers", "Factory stitching workers"],
        explanation: "Farmers and workers earn barely subsistence wages while global brands earn maximum profit.",
      },
      {
        question: "How can small weavers or milk farmers increase their bargaining power and reduce dependence on merchants?",
        answer: "By forming Producer Cooperatives",
        wrongs: ["Borrowing at high interest", "Stopping production", "Selling below cost"],
        explanation: "Weaver cooperatives (like Co-optex) and dairy cooperatives (Amul) pool purchases and marketing.",
      },
    ],
    facts: [
      { term: "Famous bi-weekly cloth market in Tamil Nadu", answer: "Erode cloth market" },
      { term: "First stage in making a cotton shirt", answer: "Growing cotton bolls on the farm" },
      { term: "Machine process separating cotton seeds from fibres", answer: "Ginning mill" },
      { term: "Disadvantage of the putting-out system for weavers", answer: "Dependence on merchants for raw material & low wages" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "economics",
    lessonId: "c6_eco_1",
    lessonTitle: "Rural & Urban Livelihoods",
    directMcqs: [
      {
        question: "Why do small agricultural labourers in villages often face debt traps?",
        answer: "They earn seasonal low wages and borrow from moneylenders at high interest during crop failure",
        wrongs: ["They own huge warehouses", "They work only in factories", "Banks refuse deposits"],
        explanation: "Crop failure forces small farmers to borrow repeatedly to survive and repay earlier loans.",
      },
      {
        question: "Which type of urban workers enjoy job security, paid holidays, and provident fund benefits?",
        answer: "Permanent / Regular salaried workers",
        wrongs: ["Casual daily-wage workers", "Street hawkers", "Seasonal rickshaw pullers"],
        explanation: "Casual workers can be laid off without notice and lack medical/pension benefits.",
      },
      {
        question: "Coastal village families depend largely on which non-farming livelihood besides agriculture?",
        answer: "Fishing (during non-breeding months)",
        wrongs: ["Iron smelting", "Call centres", "Aviation"],
        explanation: "Coastal communities fish for ~8 months and face lean periods during monsoon breeding season.",
      },
    ],
    facts: [
      { term: "Terrace farming of paddy in mountainous Nagaland (Chizami village)", answer: "Terrace cultivation" },
      { term: "Migration from villages to cities during lean agricultural months is called", answer: "Seasonal migration" },
      { term: "Collection of forest produce like mahua, tendu leaves and honey", answer: "Rural non-farm forest livelihood" },
      { term: "Organised street vendors given legal vending zones reduce", answer: "Traffic congestion and police harassment" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "economics",
    lessonId: "c6_eco_2",
    lessonTitle: "Economic Activities, Barter & Money Basics",
    directMcqs: [
      {
        question: "Direct exchange of goods for goods without using money is called the:",
        answer: "Barter system",
        wrongs: ["Banking system", "Credit system", "Taxation"],
        explanation: "Barter requires a 'double coincidence of wants', which money solves.",
      },
      {
        question: "Activities performed to earn income or livelihood (like farming, teaching, shopkeeping) are:",
        answer: "Economic activities",
        wrongs: ["Non-economic hobbies", "Charitable volunteering only", "Leisure games"],
        explanation: "Activities generating money or goods/services of economic value are economic activities.",
      },
      {
        question: "Who issues currency notes (₹10 to ₹500) in India?",
        answer: "Reserve Bank of India (RBI)",
        wrongs: ["State Bank of India", "NITI Aayog", "Supreme Court"],
        explanation: "RBI is India's central bank authorised to issue currency notes (₹1 note/coins by Ministry of Finance).",
      },
    ],
    facts: [
      { term: "Major problem in the ancient barter system", answer: "Double coincidence of wants" },
      { term: "Three main sectors of occupation", answer: "Primary (farming), Secondary (manufacturing), Tertiary (services)" },
      { term: "Modern digital payment system widely used in India", answer: "UPI (Unified Payments Interface)" },
      { term: "Safe habit of keeping a portion of income in a bank for future needs", answer: "Saving" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 8 MATHEMATICS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 8,
    subjectId: "mathematics",
    lessonId: "c8_math_1",
    lessonTitle: "Rational Numbers, Squares & Cubes",
    directMcqs: [
      {
        question: "Which rational number is the multiplicative identity for all rational numbers?",
        answer: "1 (Additive identity is 0)",
        wrongs: ["0", "-1", "10"],
        explanation: "a × 1 = a (multiplicative identity); a + 0 = a (additive identity).",
      },
      {
        question: "A natural number ending in which digit can NEVER be a perfect square?",
        answer: "2, 3, 7 or 8",
        wrongs: ["0, 1 or 4", "5 or 6", "9"],
        explanation: "Squares of integers 0–9 end only in 0, 1, 4, 5, 6, or 9.",
      },
      {
        question: "The smallest Hardy-Ramanujan number expressible as sum of two cubes in two different ways is:",
        answer: "1729 (= 1³ + 12³ = 9³ + 10³)",
        wrongs: ["1000", "4104", "1331"],
        explanation: "1729 is the famous Ramanujan taxi-cab number.",
      },
    ],
    facts: [
      { term: "Reciprocal of a non-zero rational number p/q", answer: "q/p" },
      { term: "Rational number that has NO reciprocal", answer: "0" },
      { term: "Rational numbers equal to their own reciprocals", answer: "1 and -1" },
      { term: "Number of non-square numbers between n² and (n+1)²", answer: "2n" },
      { term: "Pythagorean triplet formula for natural number m > 1", answer: "2m, m² - 1, m² + 1" },
      { term: "Sum of first n odd natural numbers", answer: "n²" },
      { term: "Cube of an even number is always", answer: "Even (and cube of odd is odd)" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 16 && qs.length < count; i++) {
        const n = 11 + i;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 8,
            subjectId: "mathematics",
            lessonId: "c8_math_1",
            lessonTitle: "Rational Numbers, Squares & Cubes",
            question: `Find the value of ${n}²:`,
            correctValue: n * n,
            offsets: [10, -10, 20],
            explanation: `${n} × ${n} = ${n * n}.`,
            tag: "Squares Numerical",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
  {
    classLevel: 8,
    subjectId: "mathematics",
    lessonId: "c8_math_2",
    lessonTitle: "Linear Equations & Algebraic Identities",
    directMcqs: [
      {
        question: "What is the standard algebraic identity for (a + b)(a - b)?",
        answer: "a² - b²",
        wrongs: ["a² + b²", "a² - 2ab + b²", "(a - b)²"],
        explanation: "(a + b)(a - b) = a² - ab + ab - b² = a² - b².",
      },
      {
        question: "An equation of the form ax + b = 0 (where a ≠ 0) has:",
        answer: "Exactly one solution (degree 1)",
        wrongs: ["Two solutions", "Infinitely many solutions", "No solution"],
        explanation: "Linear equations in one variable have a unique root x = -b/a.",
      },
      {
        question: "What is the coefficient of xy in 7x² - 5xy + 4y²?",
        answer: "-5",
        wrongs: ["5", "7", "4"],
        explanation: "In the term -5xy, the numerical factor is -5.",
      },
    ],
    facts: [
      { term: "Expansion of (a + b)²", answer: "a² + 2ab + b²" },
      { term: "Expansion of (a - b)²", answer: "a² - 2ab + b²" },
      { term: "Expansion of (x + a)(x + b)", answer: "x² + (a + b)x + ab" },
      { term: "Terms having the exact same algebraic variables with same powers", answer: "Like terms" },
      { term: "Algebraic expression with two unlike terms", answer: "Binomial" },
      { term: "Degree of a linear equation in one variable", answer: "1" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 16 && qs.length < count; i++) {
        const a = 2 + (i % 5);
        const x = 3 + i;
        const b = 4 + (i % 7);
        const c = a * x + b;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 8,
            subjectId: "mathematics",
            lessonId: "c8_math_2",
            lessonTitle: "Linear Equations & Algebraic Identities",
            question: `Solve for x: ${a}x + ${b} = ${c}`,
            correctValue: x,
            offsets: [2, -2, 4],
            explanation: `${a}x = ${c} - ${b} = ${a * x} ⇒ x = ${x}.`,
            tag: "Linear Equation",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
  {
    classLevel: 8,
    subjectId: "mathematics",
    lessonId: "c8_math_3",
    lessonTitle: "Quadrilaterals & Mensuration",
    directMcqs: [
      {
        question: "The sum of all exterior angles of ANY convex polygon is always:",
        answer: "360°",
        wrongs: ["180°", "540°", "720°"],
        explanation: "Regardless of the number of sides, exterior angles of any polygon add up to 360°.",
      },
      {
        question: "The formula for the area of a rhombus whose diagonals are d₁ and d₂ is:",
        answer: "½ × d₁ × d₂",
        wrongs: ["d₁ × d₂", "2(d₁ + d₂)", "½ × (d₁ + d₂)"],
        explanation: "Diagonals of a rhombus bisect each other at 90°, giving area = ½ d₁ d₂.",
      },
      {
        question: "What is the volume of a right circular cylinder of radius r and height h?",
        answer: "πr²h",
        wrongs: ["2πrh", "2πr(r + h)", "⅓πr²h"],
        explanation: "Volume = Base area × height = πr² × h.",
      },
    ],
    facts: [
      { term: "Sum of interior angles of an n-sided polygon", answer: "(n - 2) × 180°" },
      { term: "Each exterior angle of a regular n-sided polygon", answer: "360° / n" },
      { term: "Area of a trapezium with parallel sides a, b and height h", answer: "½ × (a + b) × h" },
      { term: "Total surface area of a cube of side a", answer: "6a² (Lateral SA = 4a²)" },
      { term: "Curved surface area of a cylinder", answer: "2πrh" },
      { term: "1 cubic metre (1 m³) equals how many litres", answer: "1,000 litres (1 cm³ = 1 mL)" },
      { term: "Diagonals of a square and rectangle are", answer: "Equal in length" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 14 && qs.length < count; i++) {
        const d1 = 6 + (i % 6) * 2;
        const d2 = 8 + ((i + 2) % 5) * 2;
        const area = (d1 * d2) / 2;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 8,
            subjectId: "mathematics",
            lessonId: "c8_math_3",
            lessonTitle: "Quadrilaterals & Mensuration",
            question: `Find the area of a rhombus whose diagonals are ${d1} cm and ${d2} cm:`,
            correctValue: area,
            offsets: [4, -4, 8],
            suffix: " cm²",
            explanation: `Area = ½ × ${d1} × ${d2} = ${area} cm².`,
            tag: "Mensuration Numerical",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
  {
    classLevel: 8,
    subjectId: "mathematics",
    lessonId: "c8_math_4",
    lessonTitle: "Comparing Quantities (CI, Discount & Tax)",
    directMcqs: [
      {
        question: "Discount is always calculated on which price?",
        answer: "Marked Price (MP)",
        wrongs: ["Cost Price (CP)", "Selling Price (SP)", "Tax amount"],
        explanation: "Discount = Marked Price - Selling Price, and Discount % = (Discount / MP) × 100.",
      },
      {
        question: "What is the formula for Amount (A) when Principal P is compounded annually at R% for n years?",
        answer: "A = P(1 + R/100)ⁿ",
        wrongs: ["A = P × R × n / 100", "A = P(1 - R/100)ⁿ", "A = P + Rⁿ"],
        explanation: "Compound Interest CI = A - P, where A = P(1 + R/100)ⁿ.",
      },
      {
        question: "When interest is compounded half-yearly, the annual rate R% becomes ____ and time n years becomes ____.",
        answer: "R/2 % per half-year, 2n half-years",
        wrongs: ["2R%, n/2", "R%, 4n", "R/4 %, 2n"],
        explanation: "Half-yearly compounding doubles the number of conversion periods and halves the rate.",
      },
    ],
    facts: [
      { term: "Formula for Selling Price after d% discount on Marked Price MP", answer: "SP = MP × (100 - d) / 100" },
      { term: "Full form of GST introduced in India in July 2017", answer: "Goods and Services Tax" },
      { term: "How GST / Sales Tax affects the bill amount", answer: "Added onto the Selling Price" },
      { term: "Overhead expenses (repair/transport) are always added to", answer: "Cost Price (CP)" },
      { term: "For first year, Simple Interest and Compound Interest on same P and R are", answer: "Equal" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 14 && qs.length < count; i++) {
        const mp = 500 + i * 100;
        const discPct = 10 + (i % 3) * 10;
        const sp = mp - (mp * discPct) / 100;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 8,
            subjectId: "mathematics",
            lessonId: "c8_math_4",
            lessonTitle: "Comparing Quantities (CI, Discount & Tax)",
            question: `An item marked at ₹${mp} is sold at a discount of ${discPct}%. Find its Selling Price:`,
            correctValue: sp,
            offsets: [50, -50, 100],
            suffix: " ₹",
            explanation: `Discount = ${discPct}% of ${mp} = ${(mp * discPct) / 100}. SP = ${mp} - ${(mp * discPct) / 100} = ₹${sp}.`,
            tag: "Discount Numerical",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
  {
    classLevel: 8,
    subjectId: "mathematics",
    lessonId: "c8_math_5",
    lessonTitle: "Exponents, Proportions & Data Handling",
    directMcqs: [
      {
        question: "For any non-zero integer a, what is the value of a⁰?",
        answer: "1",
        wrongs: ["0", "a", "-1"],
        explanation: "By laws of exponents, aᵐ / aᵐ = a⁰ = 1.",
      },
      {
        question: "What is the value of (3⁻¹ + 4⁻¹)⁰?",
        answer: "1",
        wrongs: ["7/12", "12/7", "0"],
        explanation: "Any non-zero base raised to the power 0 equals 1.",
      },
      {
        question: "If x and y are in inverse proportion, then which quantity remains constant?",
        answer: "x × y = k (constant)",
        wrongs: ["x / y = k", "x + y = k", "x - y = k"],
        explanation: "In direct proportion x/y = k; in inverse proportion xy = k.",
      },
    ],
    facts: [
      { term: "Law of negative exponent: a⁻ᵐ equals", answer: "1 / aᵐ" },
      { term: "Product law of exponents: aᵐ × aⁿ equals", answer: "aᵐ⁺ⁿ" },
      { term: "Quotient law of exponents: aᵐ ÷ aⁿ equals", answer: "aᵐ⁻ⁿ" },
      { term: "Total central angle of a pie chart (circle graph)", answer: "360°" },
      { term: "Probability of an impossible event vs a sure event", answer: "0 and 1 respectively" },
      { term: "Relationship for speed and time for a fixed distance", answer: "Inverse proportion" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 7 MATHEMATICS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 7,
    subjectId: "mathematics",
    lessonId: "c7_math_1",
    lessonTitle: "Integers, Fractions & Decimals",
    directMcqs: [
      {
        question: "The product of two negative integers is ALWAYS:",
        answer: "A positive integer",
        wrongs: ["A negative integer", "Zero", "Smaller than both"],
        explanation: "(-) × (-) = (+), e.g., (-4) × (-5) = +20.",
      },
      {
        question: "Division of any non-zero integer by 0 is:",
        answer: "Not defined",
        wrongs: ["0", "1", "The integer itself"],
        explanation: "0 ÷ a = 0 (for a ≠ 0), whereas a ÷ 0 is undefined.",
      },
      {
        question: "A fraction whose numerator is less than its denominator (e.g., 3/7) is called:",
        answer: "Proper fraction",
        wrongs: ["Improper fraction", "Mixed fraction", "Unit fraction only"],
        explanation: "Proper fractions are always less than 1.",
      },
    ],
    facts: [
      { term: "Additive inverse of -15", answer: "+15" },
      { term: "Closure property under division for integers", answer: "Integers are NOT closed under division" },
      { term: "Reciprocal of 2/5", answer: "5/2" },
      { term: "Multiplying a decimal by 100 shifts the decimal point", answer: "Two places to the right" },
      { term: "Dividing a decimal by 10 shifts the decimal point", answer: "One place to the left" },
      { term: "Product of a fraction and its reciprocal", answer: "1" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 16 && qs.length < count; i++) {
        const a = -(4 + (i % 7));
        const b = -(3 + (i % 5));
        const prod = a * b;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 7,
            subjectId: "mathematics",
            lessonId: "c7_math_1",
            lessonTitle: "Integers, Fractions & Decimals",
            question: `Evaluate: (${a}) × (${b}) + ${i + 2}`,
            correctValue: prod + i + 2,
            offsets: [4, -4, 8],
            explanation: `(${a}) × (${b}) = ${prod}; ${prod} + ${i + 2} = ${prod + i + 2}.`,
            tag: "Integers Numerical",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
  {
    classLevel: 7,
    subjectId: "mathematics",
    lessonId: "c7_math_2",
    lessonTitle: "Simple Equations, Lines & Angles",
    directMcqs: [
      {
        question: "Two angles whose sum is 90° are called:",
        answer: "Complementary angles",
        wrongs: ["Supplementary angles", "Vertically opposite angles", "Linear pair"],
        explanation: "Complementary sum = 90°; Supplementary sum = 180°.",
      },
      {
        question: "If two lines intersect at a point, the vertically opposite angles formed are always:",
        answer: "Equal",
        wrongs: ["Complementary", "Unequal", "90° each"],
        explanation: "Vertically opposite angles are equal in measure.",
      },
      {
        question: "When a transversal cuts two parallel lines, each pair of alternate interior angles is:",
        answer: "Equal",
        wrongs: ["Complementary", "Always 90°", "Sum to 90°"],
        explanation: "Corresponding angles and alternate interior angles are equal for parallel lines.",
      },
    ],
    facts: [
      { term: "Sum of two supplementary angles", answer: "180°" },
      { term: "Angle equal to its own complement", answer: "45°" },
      { term: "Angle equal to its own supplement", answer: "90°" },
      { term: "Sum of interior angles on the same side of a transversal for parallel lines", answer: "180° (supplementary)" },
      { term: "A pair of adjacent angles whose non-common arms are opposite rays", answer: "Linear pair (sum 180°)" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 16 && qs.length < count; i++) {
        const angle = 22 + i * 3;
        const supp = 180 - angle;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 7,
            subjectId: "mathematics",
            lessonId: "c7_math_2",
            lessonTitle: "Simple Equations, Lines & Angles",
            question: `Find the supplement of an angle measuring ${angle}°:`,
            correctValue: supp,
            offsets: [10, -10, 20],
            suffix: "°",
            explanation: `Supplementary angle = 180° - ${angle}° = ${supp}°.`,
            tag: "Angles Numerical",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
  {
    classLevel: 7,
    subjectId: "mathematics",
    lessonId: "c7_math_3",
    lessonTitle: "Triangles, Congruence & Symmetry",
    directMcqs: [
      {
        question: "An exterior angle of a triangle is equal to:",
        answer: "Sum of its two interior opposite angles",
        wrongs: ["Sum of all three angles", "Half of adjacent angle", "90° always"],
        explanation: "Exterior angle property: ∠ext = ∠A + ∠B.",
      },
      {
        question: "The sum of the lengths of any two sides of a triangle is always ____ the third side.",
        answer: "Greater than",
        wrongs: ["Less than", "Equal to", "Half of"],
        explanation: "Triangle inequality: a + b > c for any triangle.",
      },
      {
        question: "Which of the following is NOT a valid criterion for congruence of two triangles?",
        answer: "AAA (Angle-Angle-Angle)",
        wrongs: ["SSS", "SAS", "ASA / RHS"],
        explanation: "AAA ensures similarity (same shape), not necessarily same size (congruence).",
      },
    ],
    facts: [
      { term: "Sum of all three interior angles of a triangle", answer: "180°" },
      { term: "Pythagoras property for a right triangle with hypotenuse c", answer: "c² = a² + b²" },
      { term: "Each angle of an equilateral triangle", answer: "60°" },
      { term: "Number of lines of symmetry in an equilateral triangle", answer: "3" },
      { term: "Number of lines of symmetry in a circle", answer: "Infinite" },
      { term: "Line segment joining a vertex of a triangle to midpoint of opposite side", answer: "Median" },
    ],
  },
  {
    classLevel: 7,
    subjectId: "mathematics",
    lessonId: "c7_math_4",
    lessonTitle: "Comparing Quantities (Percentage & Profit-Loss)",
    directMcqs: [
      {
        question: "Profit percent or Loss percent is ALWAYS calculated on:",
        answer: "Cost Price (CP)",
        wrongs: ["Selling Price (SP)", "Marked Price", "Discount"],
        explanation: "Profit % = (Profit / CP) × 100 and Loss % = (Loss / CP) × 100.",
      },
      {
        question: "What is the formula for Simple Interest (SI) on Principal P at rate R% for T years?",
        answer: "SI = (P × R × T) / 100",
        wrongs: ["SI = P × R / T", "SI = P(1 + R/100)ᵀ", "SI = (P + R + T) / 100"],
        explanation: "Amount A = P + SI.",
      },
      {
        question: "Convert the ratio 3 : 4 into a percentage:",
        answer: "75%",
        wrongs: ["25%", "60%", "80%"],
        explanation: "(3 / 4) × 100% = 75%.",
      },
    ],
    facts: [
      { term: "Fraction 1/5 expressed as percentage", answer: "20%" },
      { term: "Decimal 0.45 expressed as percentage", answer: "45%" },
      { term: "Condition for Profit vs Loss", answer: "SP > CP is Profit; CP > SP is Loss" },
      { term: "Formula for Percentage Change", answer: "(Change / Original Value) × 100" },
      { term: "Ratio compares two quantities in", answer: "The same units" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 16 && qs.length < count; i++) {
        const cp = 400 + i * 50;
        const gainPct = 10 + (i % 4) * 5;
        const profit = (cp * gainPct) / 100;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 7,
            subjectId: "mathematics",
            lessonId: "c7_math_4",
            lessonTitle: "Comparing Quantities (Percentage & Profit-Loss)",
            question: `A shopkeeper buys an article for ₹${cp} and sells it at a profit of ${gainPct}%. Find the Selling Price:`,
            correctValue: cp + profit,
            offsets: [20, -20, 40],
            suffix: " ₹",
            explanation: `Profit = ${gainPct}% of ${cp} = ₹${profit}. SP = ${cp} + ${profit} = ₹${cp + profit}.`,
            tag: "Profit-Loss Numerical",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
  {
    classLevel: 7,
    subjectId: "mathematics",
    lessonId: "c7_math_5",
    lessonTitle: "Perimeter, Area, Exponents & Algebra",
    directMcqs: [
      {
        question: "What is the area of a circle of radius r?",
        answer: "πr²",
        wrongs: ["2πr", "πr", "2πr²"],
        explanation: "Circumference of circle = 2πr; Area of circle = πr² (π ≈ 22/7).",
      },
      {
        question: "What is the area of a triangle with base b and corresponding height h?",
        answer: "½ × b × h",
        wrongs: ["b × h", "2(b + h)", "b² × h"],
        explanation: "A triangle's area is half that of a parallelogram on the same base and height.",
      },
      {
        question: "Simplify using laws of exponents: 2³ × 2⁵ equals:",
        answer: "2⁸ (= 256)",
        wrongs: ["2¹⁵", "4⁸", "2²"],
        explanation: "aᵐ × aⁿ = aᵐ⁺ⁿ ⇒ 2³⁺⁵ = 2⁸.",
      },
    ],
    facts: [
      { term: "Area of a parallelogram with base b and height h", answer: "b × h" },
      { term: "Circumference of a circle of diameter d", answer: "πd (= 2πr)" },
      { term: "1 hectare equals", answer: "10,000 m²" },
      { term: "10⁶ in standard scientific notation", answer: "1 × 10⁶ (One million)" },
      { term: "Power law of exponents: (aᵐ)ⁿ", answer: "aᵐⁿ" },
      { term: "Algebraic expression with 3 unlike terms", answer: "Trinomial" },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CLASS 6 MATHEMATICS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    classLevel: 6,
    subjectId: "mathematics",
    lessonId: "c6_math_1",
    lessonTitle: "Knowing & Playing with Numbers (HCF/LCM)",
    directMcqs: [
      {
        question: "Which is the ONLY even prime number?",
        answer: "2",
        wrongs: ["0", "1", "4"],
        explanation: "2 has exactly two factors (1 and 2); 1 is neither prime nor composite.",
      },
      {
        question: "A number is divisible by 3 if and only if:",
        answer: "The sum of its digits is divisible by 3",
        wrongs: ["Its last digit is 3", "Its last digit is even", "It ends in 0 or 5"],
        explanation: "Divisibility rule for 3 and 9 checks the sum of digits.",
      },
      {
        question: "What is 1 Crore equal to in the International Number System?",
        answer: "10 Million",
        wrongs: ["1 Million", "100 Million", "100 Thousand"],
        explanation: "1 Million = 10 Lakhs; therefore 100 Lakhs (1 Crore) = 10 Million.",
      },
    ],
    facts: [
      { term: "Numbers having exactly two factors: 1 and itself", answer: "Prime numbers" },
      { term: "Numbers having more than two factors", answer: "Composite numbers (smallest is 4)" },
      { term: "Number that is neither prime nor composite", answer: "1" },
      { term: "Number equal to sum of all its factors (e.g., 6 and 28) is twice the number", answer: "Perfect number" },
      { term: "Roman numeral symbol for 50 and 100", answer: "L (50) and C (100)" },
      { term: "Roman numeral symbol for 500 and 1000", answer: "D (500) and M (1000)" },
      { term: "Two prime numbers differing by 2 (like 3, 5 or 11, 13)", answer: "Twin primes" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 16 && qs.length < count; i++) {
        const base = 3 + (i % 5);
        const a = base * (2 + (i % 3));
        const b = base * (3 + (i % 4));
        const h = gcd(a, b);
        const l = (a * b) / h;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 6,
            subjectId: "mathematics",
            lessonId: "c6_math_1",
            lessonTitle: "Knowing & Playing with Numbers (HCF/LCM)",
            question: `Find the LCM of ${a} and ${b}:`,
            correctValue: l,
            offsets: [base, -base, base * 2],
            explanation: `HCF(${a}, ${b}) = ${h}. LCM = (${a} × ${b}) / ${h} = ${l}.`,
            tag: "HCF & LCM",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
  {
    classLevel: 6,
    subjectId: "mathematics",
    lessonId: "c6_math_2",
    lessonTitle: "Whole Numbers & Integers",
    directMcqs: [
      {
        question: "What is the smallest Whole Number?",
        answer: "0 (Smallest natural number is 1)",
        wrongs: ["1", "-1", "2"],
        explanation: "Natural numbers begin at 1; adding 0 forms Whole Numbers {0, 1, 2, ...}.",
      },
      {
        question: "Every negative integer is ____ every positive integer.",
        answer: "Less than",
        wrongs: ["Greater than", "Equal to", "Double"],
        explanation: "On the number line, numbers increase from left to right; all negatives lie left of 0.",
      },
      {
        question: "Which whole number has NO predecessor in the set of whole numbers?",
        answer: "0",
        wrongs: ["1", "2", "10"],
        explanation: "The predecessor of 0 is -1, which is an integer, not a whole number.",
      },
    ],
    facts: [
      { term: "Greatest negative integer", answer: "-1" },
      { term: "Integer that is neither positive nor negative", answer: "0" },
      { term: "Property illustrated by a × (b + c) = a × b + a × c", answer: "Distributive property" },
      { term: "Property illustrated by a + b = b + a", answer: "Commutative property" },
      { term: "Additive identity of whole numbers", answer: "0" },
      { term: "Multiplicative identity of whole numbers", answer: "1" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "mathematics",
    lessonId: "c6_math_3",
    lessonTitle: "Fractions & Decimals",
    directMcqs: [
      {
        question: "Fractions with the same denominators (e.g., 2/7 and 5/7) are called:",
        answer: "Like fractions",
        wrongs: ["Unlike fractions", "Mixed fractions", "Equivalent fractions only"],
        explanation: "Like fractions can be added directly by adding their numerators.",
      },
      {
        question: "Which decimal is largest among 0.5, 0.05, 0.55 and 0.505?",
        answer: "0.55",
        wrongs: ["0.5", "0.05", "0.505"],
        explanation: "0.550 > 0.505 > 0.500 > 0.050.",
      },
      {
        question: "Express 3 metres 45 centimetres in metres using decimals:",
        answer: "3.45 m",
        wrongs: ["3.045 m", "34.5 m", "0.345 m"],
        explanation: "1 cm = 0.01 m ⇒ 45 cm = 0.45 m ⇒ 3 + 0.45 = 3.45 m.",
      },
    ],
    facts: [
      { term: "Simplest form of fraction 24/36", answer: "2/3" },
      { term: "1 millimetre in centimetres", answer: "0.1 cm (1/10 cm)" },
      { term: "1 gram in kilograms", answer: "0.001 kg (1/1000 kg)" },
      { term: "1 paisa in rupees", answer: "₹0.01 (1/100 rupee)" },
      { term: "Mixed fraction form of 11/4", answer: "2¾" },
      { term: "Sum of 2/5 + 1/5", answer: "3/5" },
    ],
  },
  {
    classLevel: 6,
    subjectId: "mathematics",
    lessonId: "c6_math_4",
    lessonTitle: "Basic Geometry & Mensuration",
    directMcqs: [
      {
        question: "A line segment has ____ end point(s), while a ray has ____ end point(s).",
        answer: "2, 1",
        wrongs: ["1, 2", "0, 1", "2, 0"],
        explanation: "A line has 0 end points, a ray has 1, and a line segment has 2 end points.",
      },
      {
        question: "What is the perimeter of a regular pentagon of side 6 cm?",
        answer: "30 cm",
        wrongs: ["24 cm", "36 cm", "11 cm"],
        explanation: "A pentagon has 5 equal sides ⇒ 5 × 6 = 30 cm.",
      },
      {
        question: "An angle measuring between 90° and 180° is called an:",
        answer: "Obtuse angle",
        wrongs: ["Acute angle", "Reflex angle", "Right angle"],
        explanation: "Acute < 90°, Right = 90°, Obtuse = 90°–180°, Straight = 180°, Reflex = 180°–360°.",
      },
    ],
    facts: [
      { term: "Longest chord of a circle", answer: "Diameter (= 2 × radius)" },
      { term: "Perimeter of a rectangle of length l and breadth b", answer: "2(l + b)" },
      { term: "Area of a square of side s", answer: "s × s (s²)" },
      { term: "Perimeter of an equilateral triangle of side a", answer: "3a" },
      { term: "Polygon with 6 equal sides and 6 equal angles", answer: "Regular hexagon" },
      { term: "Two lines in a plane that never intersect", answer: "Parallel lines" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 16 && qs.length < count; i++) {
        const l = 8 + i * 2;
        const b = 5 + (i % 6);
        const perim = 2 * (l + b);
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 6,
            subjectId: "mathematics",
            lessonId: "c6_math_4",
            lessonTitle: "Basic Geometry & Mensuration",
            question: `Find the perimeter of a rectangular garden of length ${l} m and breadth ${b} m:`,
            correctValue: perim,
            offsets: [4, -4, 8],
            suffix: " m",
            explanation: `Perimeter = 2 × (${l} + ${b}) = 2 × ${l + b} = ${perim} m.`,
            tag: "Perimeter Numerical",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
  {
    classLevel: 6,
    subjectId: "mathematics",
    lessonId: "c6_math_5",
    lessonTitle: "Algebra, Ratio & Proportion",
    directMcqs: [
      {
        question: "What is the simplest form of the ratio 45 minutes : 2 hours?",
        answer: "3 : 8",
        wrongs: ["45 : 2", "3 : 4", "1 : 3"],
        explanation: "2 hours = 120 minutes; 45 : 120 = 3 : 8.",
      },
      {
        question: "Four numbers a, b, c, d are in proportion (a : b :: c : d) if and only if:",
        answer: "a × d = b × c (Product of extremes = Product of means)",
        wrongs: ["a + d = b + c", "a × b = c × d", "a / d = b / c"],
        explanation: "Cross-multiplication rule: a/b = c/d ⇔ ad = bc.",
      },
      {
        question: "If 7 notebooks cost ₹105, how much will 12 notebooks cost using the unitary method?",
        answer: "₹180",
        wrongs: ["₹150", "₹168", "₹210"],
        explanation: "Cost of 1 notebook = 105 / 7 = ₹15 ⇒ 12 notebooks = 12 × 15 = ₹180.",
      },
    ],
    facts: [
      { term: "Rule for number of matchsticks needed to form n letters of 'L'", answer: "2n" },
      { term: "Algebraic expression for '5 subtracted from 3 times x'", answer: "3x - 5" },
      { term: "Symbol whose value can vary and is not fixed", answer: "Variable (e.g., x, y, n)" },
      { term: "Method of finding value of 1 unit first, then multiplying", answer: "Unitary method" },
      { term: "Simplest form of ratio 36 : 48", answer: "3 : 4" },
      { term: "Ratio 12 : 16 and 15 : 20 are", answer: "Equivalent ratios (both simplify to 3 : 4)" },
    ],
    numericalGenerator: (count, seedPrefix) => {
      const qs: BoardMcqQuestion[] = [];
      for (let i = 0; i < 16 && qs.length < count; i++) {
        const unit = 8 + (i % 7) * 2;
        const qty1 = 5 + (i % 4);
        const qty2 = qty1 + 3 + (i % 3);
        const total1 = unit * qty1;
        const total2 = unit * qty2;
        qs.push(
          makeNumericMcq({
            id: `${seedPrefix}_n_${i + 1}`,
            classLevel: 6,
            subjectId: "mathematics",
            lessonId: "c6_math_5",
            lessonTitle: "Algebra, Ratio & Proportion",
            question: `If ${qty1} pens cost ₹${total1}, find the cost of ${qty2} such pens:`,
            correctValue: total2,
            offsets: [unit, -unit, unit * 2],
            suffix: " ₹",
            explanation: `Cost of 1 pen = ${total1} / ${qty1} = ₹${unit}. Cost of ${qty2} pens = ${qty2} × ${unit} = ₹${total2}.`,
            tag: "Unitary Method",
            seedStr: `${seedPrefix}_n_${i}`,
          })
        );
      }
      return qs;
    },
  },
];

const cache = new Map<string, BoardMcqQuestion[]>();

export function getMiddleCbseQuestions(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  lessonId?: string
): BoardMcqQuestion[] {
  const key = `${classLevel}:${subjectId}`;
  let list = cache.get(key);
  if (!list) {
    list = CBSE_MIDDLE_BLUEPRINTS.filter(
      (bp) => bp.classLevel === classLevel && bp.subjectId === subjectId
    ).flatMap((bp) => compileLesson100Mcqs(bp));
    cache.set(key, list);
  }
  return lessonId ? list.filter((q) => q.lessonId === lessonId) : list;
}
