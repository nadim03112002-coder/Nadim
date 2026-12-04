import { compileLesson100Mcqs, makeNumericMcq } from "./generators";
import type { BoardClassLevel, BoardMcqQuestion } from "./types";

function buildHistoryAndGeographyBank(): BoardMcqQuestion[] {
  const lessons = [
    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 10 HISTORY (5 Lessons × 100 MCQs = 500)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "history",
      lessonId: "c10_his_1",
      lessonTitle: "Rise of Nationalism in Europe",
      directMcqs: [
        {
          question: "Who hosted the Congress of Vienna in 1815?",
          answer: "Duke Metternich (Austrian Chancellor)",
          wrongs: ["Otto von Bismarck", "Giuseppe Mazzini", "Napoleon Bonaparte"],
          explanation: "Duke Metternich hosted the European powers in Vienna after Napoleon's defeat at Waterloo.",
        },
        {
          question: "Which treaty recognised Greece as an independent nation in 1832?",
          answer: "Treaty of Constantinople",
          wrongs: ["Treaty of Versailles", "Treaty of Vienna", "Treaty of Frankfurt"],
          explanation: "The Treaty of Constantinople (1832) formally recognised Greek independence.",
        },
        {
          question: "Who played the chief architect role in the unification of Germany ('Blood and Iron' policy)?",
          answer: "Otto von Bismarck",
          wrongs: ["Count Cavour", "Victor Emmanuel II", "Kaiser William I"],
          explanation: "Prussian Chief Minister Bismarck unified Germany through three wars over seven years (completed 1871).",
        },
        {
          question: "Who founded the secret underground societies 'Young Italy' and 'Young Europe'?",
          answer: "Giuseppe Mazzini",
          wrongs: ["Giuseppe Garibaldi", "Count Camillo de Cavour", "Frederic Sorrieu"],
          explanation: "Italian revolutionary Giuseppe Mazzini founded Young Italy in Marseilles and Young Europe in Berne.",
        },
      ],
      facts: [
        { term: "French artist who painted the 1848 utopian vision series of democratic nations", answer: "Frederic Sorrieu" },
        { term: "Napoleonic Civil Code year (abolishing feudal privileges)", answer: "1804" },
        { term: "Customs union formed in 1834 under Prussian initiative abolishing tariff barriers", answer: "Zollverein" },
        { term: "Female allegory representing the German nation (wearing oak leaves crown)", answer: "Germania" },
        { term: "Female allegory representing the French Republic", answer: "Marianne" },
        { term: "Leader of the 'Red Shirts' volunteers who freed Southern Italy", answer: "Giuseppe Garibaldi" },
        { term: "King proclaimed ruler of united Italy in 1861", answer: "Victor Emmanuel II" },
        { term: "Prussian King proclaimed German Emperor at Versailles in Jan 1871", answer: "Kaiser William I" },
        { term: "Act of Union (1707) between England and Scotland created", answer: "United Kingdom of Great Britain" },
        { term: "Most explosive area of nationalist tension in Europe after 1871", answer: "The Balkans region" },
        { term: "Quote: 'When France sneezes, the rest of Europe catches cold'", answer: "Duke Metternich" },
        { term: "Meaning of 'Liberalism' (root 'liber')", answer: "Freedom for the individual and equality before law" },
        { term: "Meaning of 'Elle' in pre-1834 German states", answer: "A unit used to measure cloth (varied by city)" },
        { term: "Frankfurt Parliament was convened in St. Paul's Church in", answer: "May 1848" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "history",
      lessonId: "c10_his_2",
      lessonTitle: "Nationalism in India",
      directMcqs: [
        {
          question: "In which year did Mahatma Gandhi lead the Champaran Satyagraha in Bihar against the indigo plantation system?",
          answer: "1917",
          wrongs: ["1915", "1919", "1921"],
          explanation: "Champaran Satyagraha (1917) in Bihar was Gandhiji's first major satyagraha in India.",
        },
        {
          question: "The Jallianwala Bagh massacre occurred in Amritsar on:",
          answer: "13 April 1919",
          wrongs: ["13 April 1920", "26 January 1930", "15 August 1919"],
          explanation: "General Dyer opened fire on peaceful Baisakhi pilgrims on 13 April 1919.",
        },
        {
          question: "Why did Mahatma Gandhi abruptly withdraw the Non-Cooperation Movement in February 1922?",
          answer: "Chauri Chaura violent incident in Gorakhpur",
          wrongs: ["Gandhi-Irwin Pact", "Arrival of Simon Commission", "Poona Pact"],
          explanation: "When protesters set fire to a police station killing 22 policemen at Chauri Chaura, Gandhiji called off the movement.",
        },
        {
          question: "Who gave the famous slogan 'Swaraj is my birthright and I shall have it'?",
          answer: "Bal Gangadhar Tilak",
          wrongs: ["Lala Lajpat Rai", "Subhas Chandra Bose", "Jawaharlal Nehru"],
          explanation: "Tilak inspired mass nationalism across India.",
        },
      ],
      facts: [
        { term: "Author of the book 'Hind Swaraj' (1909)", answer: "Mahatma Gandhi" },
        { term: "Date when Dandi Salt March started from Sabarmati Ashram", answer: "12 March 1930 (78 volunteers, 240 miles)" },
        { term: "Date when Gandhiji broke Salt Law at Dandi", answer: "6 April 1930" },
        { term: "Year & Congress session adopting 'Purna Swaraj' resolution", answer: "December 1929, Lahore Session (President: Jawaharlal Nehru)" },
        { term: "1932 agreement between Gandhiji and Dr. B.R. Ambedkar on reserved seats", answer: "Poona Pact" },
        { term: "Year Simon Commission arrived in India (greeted with 'Go Back Simon')", answer: "1928" },
        { term: "Leaders who founded the Swaraj Party within Congress (1923)", answer: "C.R. Das and Motilal Nehru" },
        { term: "Author of 'Vande Mataram' hymn in novel Anandamath", answer: "Bankim Chandra Chattopadhyay" },
        { term: "Painter of the iconic 'Bharat Mata' image (1905)", answer: "Abanindranath Tagore" },
        { term: "Leader of peasant movement in Awadh (Oudh Kisan Sabha)", answer: "Baba Ramchandra" },
        { term: "Tribal guerrilla leader of Gudem Hills (Andhra Pradesh)", answer: "Alluri Sitaram Raju" },
        { term: "Two brothers who led the Khilafat Movement (1919)", answer: "Muhammad Ali and Shaukat Ali" },
        { term: "Act empowering British detention without trial for 2 years (1919)", answer: "Rowlatt Act" },
        { term: "Depressed Classes Association (1930) was organised by", answer: "Dr. B.R. Ambedkar" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "history",
      lessonId: "c10_his_3",
      lessonTitle: "The Making of a Global World",
      directMcqs: [
        {
          question: "Which deadly cattle disease killed nearly 90% of Africa's cattle in the 1890s?",
          answer: "Rinderpest (Cattle Plague)",
          wrongs: ["Anthrax", "Smallpox", "Foot-and-mouth disease"],
          explanation: "Rinderpest destroyed African livelihoods, enabling European colonisers to force Africans into wage labour.",
        },
        {
          question: "What were the Bretton Woods Twins established at the 1944 UN Monetary Conference?",
          answer: "IMF and World Bank (IBRD)",
          wrongs: ["WTO and UNESCO", "UNHCR and UNICEF", "G77 and OPEC"],
          explanation: "International Monetary Fund (IMF) and World Bank were set up to ensure post-WWII financial stability.",
        },
      ],
      facts: [
        { term: "Pre-modern trade network linking Asia with Europe & North Africa", answer: "Silk Routes" },
        { term: "19th-century British laws restricting cheap import of food grains", answer: "Corn Laws" },
        { term: "Deadly disease carried by Spanish conquerors aiding conquest of America", answer: "Smallpox germs" },
        { term: "Year the Great Economic Depression began (Wall Street crash)", answer: "1929" },
        { term: "Automobile pioneer who introduced the Assembly Line mass production", answer: "Henry Ford (Model T)" },
        { term: "1885 conference in Germany where European powers partitioned Africa", answer: "Berlin Conference" },
        { term: "Regions receiving Indian indentured labourers in 19th century", answer: "Caribbean (Trinidad/Guyana), Mauritius, Fiji" },
        { term: "Group of developing nations demanding a New International Economic Order (NIEO)", answer: "G-77" },
        { term: "Famous Potato Famine in mid-1840s struck", answer: "Ireland" },
        { term: "Major Indian banker groups financing Asian export agriculture", answer: "Shikaripuri Shroffs & Nattukottai Chettiars" },
        { term: "First World War duration", answer: "1914 to 1918" },
        { term: "Second World War duration", answer: "1939 to 1945" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "history",
      lessonId: "c10_his_4",
      lessonTitle: "The Age of Industrialisation",
      directMcqs: [
        {
          question: "Who invented the 'Spinning Jenny' in 1764 to speed up cotton spinning?",
          answer: "James Hargreaves",
          wrongs: ["Richard Arkwright", "James Watt", "Samuel Crompton"],
          explanation: "James Hargreaves devised the Spinning Jenny, multiplying thread spun by a single worker.",
        },
        {
          question: "Where was India's first cotton mill set up in 1854?",
          answer: "Bombay (Mumbai)",
          wrongs: ["Calcutta", "Surat", "Ahmedabad"],
          explanation: "The first cotton mill started in Bombay (1854), followed by the first jute mill in Bengal (1855).",
        },
      ],
      facts: [
        { term: "Creator of the improved Steam Engine (patented 1781)", answer: "James Watt" },
        { term: "Creator of the modern Cotton Mill factory system", answer: "Richard Arkwright" },
        { term: "Paid servant appointed by East India Company to supervise weavers", answer: "Gomastha" },
        { term: "Industrialist who started India's first Jute Mill in Calcutta (1917 Indian-owned)", answer: "Seth Hukumchand" },
        { term: "First Indian iron & steel plant (TISCO, 1912) established at Jamshedpur by", answer: "Jamsetji Tata (Dorabji Tata)" },
        { term: "Early phase before factory setup when merchants controlled rural production", answer: "Proto-industrialisation" },
        { term: "Person hired by industrialists to recruit workers from villages", answer: "Jobber" },
        { term: "Famous pre-colonial silk & cotton export port on Gujarat coast", answer: "Surat" },
        { term: "1900 music-book cover 'Dawn of the Century' published by", answer: "E.T. Paull" },
        { term: "Device fitted in looms using ropes & pulleys invented by John Kay", answer: "Fly Shuttle" },
        { term: "Term for pre-1850 merchants associations controlling town trade", answer: "Trade Guilds" },
        { term: "Carders who prepared wool fibres in Britain", answer: "Staplers & Fullers" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "history",
      lessonId: "c10_his_5",
      lessonTitle: "Print Culture & Modern World",
      directMcqs: [
        {
          question: "Who developed the first known printing press with movable metal type in Europe (~1448)?",
          answer: "Johann Gutenberg (Germany)",
          wrongs: ["Marco Polo", "Martin Luther", "Erasmus"],
          explanation: "Gutenberg's first major printed book was the Gutenberg Bible (~180 copies).",
        },
        {
          question: "Who wrote 'Gulamgiri' (1871) exposing the injustices of the caste system?",
          answer: "Jyotiba Phule",
          wrongs: ["Raja Rammohun Roy", "B.R. Ambedkar", "Periyar"],
          explanation: "Jyotiba Phule dedicated Gulamgiri to the American anti-slavery movement.",
        },
      ],
      facts: [
        { term: "Oldest printed Japanese Buddhist book (868 AD)", answer: "Diamond Sutra" },
        { term: "Religious reformer whose '95 Theses' sparked Protestant Reformation (1517)", answer: "Martin Luther" },
        { term: "1878 colonial law restricting Indian-language newspapers", answer: "Vernacular Press Act (modelled on Irish Press Laws)" },
        { term: "Weekly newspaper started by Raja Rammohun Roy (1821)", answer: "Sambad Kaumudi" },
        { term: "Weekly newspaper edited by Bal Gangadhar Tilak", answer: "Kesari" },
        { term: "First Indian woman to write an autobiography ('Amar Jiban', 1876)", answer: "Rashsundari Debi" },
        { term: "First printed book in Europe by Gutenberg", answer: "The Bible" },
        { term: "Country where earliest woodblock printing & paper originated", answer: "China" },
        { term: "Italian explorer who brought woodblock knowledge to Europe (1295)", answer: "Marco Polo" },
        { term: "Cheap pocket-sized blue books sold in France", answer: "Bibliotheque Bleue" },
        { term: "Cheap 1-penny books sold by travelling pedlars (chapmen) in England", answer: "Chapbooks" },
        { term: "First printing press in India brought to Goa (mid-16th century) by", answer: "Portuguese missionaries" },
      ],
    }),

    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 9 HISTORY (4 Lessons × 100 MCQs = 400)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "history",
      lessonId: "c9_his_1",
      lessonTitle: "The French Revolution",
      directMcqs: [
        {
          question: "On which date did the angry crowd storm the fortress-prison of Bastille in Paris?",
          answer: "14 July 1789",
          wrongs: ["4 August 1789", "21 September 1792", "5 May 1789"],
          explanation: "14 July 1789 marks the outbreak of the French Revolution (celebrated as Bastille Day).",
        },
        {
          question: "Who wrote the influential book 'The Social Contract' proposing government based on people's consent?",
          answer: "Jean Jacques Rousseau",
          wrongs: ["Montesquieu", "John Locke", "Voltaire"],
          explanation: "Rousseau proposed Social Contract; Montesquieu wrote 'The Spirit of the Laws'; Locke wrote 'Two Treatises of Government'.",
        },
      ],
      facts: [
        { term: "King of France at the time of 1789 Revolution", answer: "Louis XVI (Bourbon dynasty)" },
        { term: "Tax levied directly by the Church (1/10th of agricultural produce)", answer: "Tithe" },
        { term: "Direct tax paid to the State solely by the Third Estate", answer: "Taille" },
        { term: "Radical Jacobin Club leader who led the 'Reign of Terror' (1793–94)", answer: "Maximilian Robespierre" },
        { term: "Device consisting of two poles & a blade used for executions", answer: "Guillotine" },
        { term: "National Anthem of France composed by Roget de L'Isle", answer: "Marseillaise" },
        { term: "Author of 'Declaration of the Rights of Woman and of the Citizen' (1791)", answer: "Olympe de Gouges" },
        { term: "Year French women finally won the right to vote", answer: "1946" },
        { term: "Year Napoleon Bonaparte crowned himself Emperor of France", answer: "1804" },
        { term: "Battle in 1815 where Napoleon was finally defeated", answer: "Battle of Waterloo" },
        { term: "Social group exclusively exempt from all direct taxes under Old Regime", answer: "Clergy (1st Estate) & Nobility (2nd Estate)" },
        { term: "Two Indian reformers who responded warmly to Revolutionary ideas", answer: "Tipu Sultan & Raja Rammohun Roy" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "history",
      lessonId: "c9_his_2",
      lessonTitle: "Socialism in Europe & Russian Revolution",
      facts: [
        { term: "Leader of the Bolshevik Party during October Revolution (1917)", answer: "Vladimir Lenin" },
        { term: "Tsar (Emperor) of Russia forced to abdicate in February 1917", answer: "Tsar Nicholas II" },
        { term: "Elected consultative Parliament created in Russia after 1905", answer: "Duma" },
        { term: "Three core demands of Lenin's 'April Theses'", answer: "End war, transfer land to peasants & nationalise banks" },
        { term: "1905 event where peaceful workers marching to Winter Palace were shot", answer: "Bloody Sunday" },
        { term: "Author of 'Das Kapital' & 'Communist Manifesto'", answer: "Karl Marx (with Friedrich Engels)" },
        { term: "Well-to-do peasants targeted during Stalin's Collectivisation", answer: "Kulaks" },
        { term: "Collective farms introduced in USSR under Stalin", answer: "Kolkhoz" },
        { term: "Russian Orthodox priest who led workers' march in 1905", answer: "Father Gapon" },
        { term: "Elected councils of workers and soldiers formed across Russia", answer: "Soviets (Petrograd Soviet)" },
        { term: "Secret police created by Bolsheviks to punish anti-revolutionaries", answer: "Cheka" },
        { term: "Year USSR was dissolved (collapse of Soviet Union)", answer: "1991" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "history",
      lessonId: "c9_his_3",
      lessonTitle: "Nazism & the Rise of Hitler",
      facts: [
        { term: "Democratic parliament of Germany formed under Weimar Republic", answer: "Reichstag" },
        { term: "Treaty imposing harsh war reparations & territory loss on Germany (1919)", answer: "Treaty of Versailles" },
        { term: "Autobiography written by Adolf Hitler in prison", answer: "Mein Kampf (My Struggle)" },
        { term: "Date Hitler was appointed Chancellor of Germany", answer: "30 January 1933" },
        { term: "Act of March 1933 giving Hitler full dictatorship powers", answer: "Enabling Act" },
        { term: "Secret state police of Nazi Germany", answer: "Gestapo" },
        { term: "Nazi youth wing for boys aged 14–18", answer: "Hitler Youth (Jungvolk for 10–14)" },
        { term: "Nazi code term for mass murder of Jews in gas chambers", answer: "Final Solution" },
        { term: "Three Axis powers in World War II", answer: "Germany, Italy and Japan" },
        { term: "US naval base bombed by Japan in Dec 1941 drawing USA into WWII", answer: "Pearl Harbor" },
        { term: "Year atomic bombs were dropped on Hiroshima and Nagasaki", answer: "August 1945" },
        { term: "Nazi ideology claiming Germans were superior master race", answer: "Nordic German Aryans" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "history",
      lessonId: "c9_his_4",
      lessonTitle: "Forest Society & Colonialism",
      facts: [
        { term: "First Inspector General of Forests in India (1864)", answer: "Dietrich Brandis (German expert)" },
        { term: "Location where Imperial Forest Research Institute was set up (1906)", answer: "Dehradun" },
        { term: "Method of teaching forestry focusing on single-species straight rows", answer: "Scientific Forestry" },
        { term: "1910 tribal rebellion in Central India led by Gunda Dhur", answer: "Bastar Rebellion" },
        { term: "Wooden planks laid across railway tracks holding rails", answer: "Sleepers (1,760–2,000 per mile)" },
        { term: "Traditional shifting cultivation practised in India (also called Jhum/Podu)", answer: "Swidden (slash-and-burn) agriculture" },
        { term: "Famous nomadic pastoral tribe of Jammu & Kashmir herding goats/sheep", answer: "Gujjar Bakarwals" },
        { term: "Famous shepherd tribe of Himachal Pradesh", answer: "Gaddi shepherds" },
        { term: "Pastoral community of Maharashtra herding sheep & weaving blankets", answer: "Dhangars" },
        { term: "Pastoral community of East Africa losing grazing lands to Kenya/Tanzania parks", answer: "Maasai" },
        { term: "Act passed in 1878 dividing Indian forests into Reserved, Protected & Village", answer: "Indian Forest Act of 1878" },
        { term: "Scorched-earth forest policy practised by Dutch in Java (Indonesia)", answer: "Blandongdiensten system" },
      ],
    }),

    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 10 GEOGRAPHY (6 Lessons × 100 MCQs = 600)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "geography",
      lessonId: "c10_geo_1",
      lessonTitle: "Resources & Development",
      directMcqs: [
        {
          question: "Which soil type is ideal for growing Cotton and is also called Regur soil?",
          answer: "Black soil",
          wrongs: ["Alluvial soil", "Laterite soil", "Arid soil"],
          explanation: "Black (Regur) soil of Deccan plateau retains moisture very well and suits cotton.",
        },
        {
          question: "Where was the first International Earth Summit held in June 1992?",
          answer: "Rio de Janeiro (Brazil)",
          wrongs: ["Geneva", "Kyoto", "New Delhi"],
          explanation: "Over 100 heads of state adopted Agenda 21 for sustainable development at Rio Earth Summit 1992.",
        },
      ],
      facts: [
        { term: "Most widespread & fertile soil covering Northern Plains of India", answer: "Alluvial soil" },
        { term: "New, more fertile fine alluvial soil along river floodplains", answer: "Khadar" },
        { term: "Older alluvial soil with higher kankar nodules", answer: "Bangar" },
        { term: "Soil developed in high-rainfall leached regions (good for cashew/tea)", answer: "Laterite soil" },
        { term: "Deep narrow channels cut by running water in Chambal basin", answer: "Gullies (Badlands / Ravines)" },
        { term: "Soil conservation ploughing along contour lines on hill slopes", answer: "Contour ploughing" },
        { term: "Planting rows of trees along field edges to block desert winds", answer: "Shelter belts" },
        { term: "Author of 'Small is Beautiful' quoting Gandhi on greed vs need", answer: "E.F. Schumacher" },
        { term: "Report introducing 'Sustainable Development' term (1987)", answer: "Brundtland Commission Report" },
        { term: "Percentage of India's land area under plains", answer: "43% (Mountains 30%, Plateaus 27%)" },
        { term: "National Forest Policy target percentage of forest cover", answer: "33% of geographical area" },
        { term: "State with severe land degradation due to over-irrigation", answer: "Punjab & Haryana (waterlogging/salinity)" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "geography",
      lessonId: "c10_geo_2",
      lessonTitle: "Forest, Wildlife & Water Resources",
      facts: [
        { term: "Year the Indian Wildlife (Protection) Act was implemented", answer: "1972" },
        { term: "Year 'Project Tiger' was launched in India", answer: "1973" },
        { term: "Largest tiger reserve in India (Corbett, Sundarbans, Bandhavgarh, etc.)", answer: "Jim Corbett (Uttarakhand — 1st National Park)" },
        { term: "Who called multipurpose river dams 'The Temples of Modern India'?", answer: "Jawaharlal Nehru" },
        { term: "Highest gravity dam on Sutlej river (Punjab/HP)", answer: "Bhakra Nangal Dam" },
        { term: "Longest earthen dam in India built across Mahanadi river (Odisha)", answer: "Hirakud Dam" },
        { term: "Dam on Narmada river in Gujarat opposed by Narmada Bachao Andolan", answer: "Sardar Sarovar Dam" },
        { term: "200-year-old bamboo drip irrigation system practised in", answer: "Meghalaya" },
        { term: "First Indian state making rooftop rainwater harvesting compulsory for all houses", answer: "Tamil Nadu" },
        { term: "Underground rainwater storage tanks in Bikaner, Phalodi & Barmer", answer: "Tankas" },
        { term: "Diversion channels built by villagers in Western Himalayas for farming", answer: "Guls or Kuls" },
        { term: "Movement launched in Tehri & Garhwal for seed diversity conservation", answer: "Beej Bachao Andolan" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "geography",
      lessonId: "c10_geo_3",
      lessonTitle: "Agriculture",
      directMcqs: [
        {
          question: "Which crop is known as the 'Golden Fibre' of India?",
          answer: "Jute",
          wrongs: ["Cotton", "Silk", "Hemp"],
          explanation: "Jute grows well in West Bengal & Bihar floodplains and is called Golden Fibre.",
        },
        {
          question: "Which of the following is a Rabi (winter) crop?",
          answer: "Wheat (along with Gram, Peas, Mustard)",
          wrongs: ["Rice (Paddy)", "Maize", "Groundnut"],
          explanation: "Rabi crops are sown Oct–Dec and harvested April–June.",
        },
      ],
      facts: [
        { term: "Short summer cropping season between Rabi and Kharif (watermelon/cucumber)", answer: "Zaid season" },
        { term: "Most important staple food crop of majority of Indians (Kharif)", answer: "Rice (India ranks 2nd globally)" },
        { term: "Crop both used as food and fodder (Kharif, Bihar also grows in Rabi)", answer: "Maize" },
        { term: "Leguminous crops restoring soil fertility by fixing atmospheric nitrogen", answer: "Pulses (Tur/Arhar, Moong, Urad, Masur)" },
        { term: "Largest sugarcane-producing state in India", answer: "Uttar Pradesh" },
        { term: "Fine Arabica coffee variety initially brought from Yemen grown in", answer: "Baba Budan Hills (Karnataka)" },
        { term: "Rearing of silkworms for raw silk production", answer: "Sericulture" },
        { term: "Slash-and-burn cultivation name in North-Eastern India", answer: "Jhumming" },
        { term: "Leader who started Bhoodan–Gramdan (Bloodless Revolution)", answer: "Vinoba Bhave" },
        { term: "Largest tea-producing state in India", answer: "Assam" },
        { term: "Rubber requires tropical climate with annual rainfall above", answer: "200 cm (Kerala is leading producer)" },
        { term: "Kharif oilseed crop with largest share of Indian oilseed output", answer: "Groundnut (Gujarat is top producer)" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "geography",
      lessonId: "c10_geo_4",
      lessonTitle: "Minerals & Energy Resources",
      facts: [
        { term: "Highest quality iron ore containing up to 70% iron with magnetic properties", answer: "Magnetite" },
        { term: "Most important industrial iron ore (50–60% iron)", answer: "Hematite" },
        { term: "Mineral formed from decomposition leaving aluminium-rich ore", answer: "Bauxite" },
        { term: "State holding largest Bauxite reserves in India", answer: "Odisha" },
        { term: "Koderma–Gaya–Hazaribagh belt (Jharkhand/Bihar) is famous for", answer: "Mica" },
        { term: "Khetri mines in Rajasthan are famous for", answer: "Copper" },
        { term: "Hardest highest-grade coal (80%+ carbon, smokeless)", answer: "Anthracite" },
        { term: "Most widely used commercial metallurgical coal in India", answer: "Bituminous coal" },
        { term: "Low-grade brown soft coal found in Neyveli (Tamil Nadu)", answer: "Lignite" },
        { term: "India's oldest oil-producing field (Assam)", answer: "Digboi" },
        { term: "Largest offshore petroleum producing field in India", answer: "Mumbai High" },
        { term: "Cleanest non-metallic insulating mineral essential for electrical industry", answer: "Mica" },
        { term: "Thorium-rich monazite sands occur along coastal", answer: "Kerala sands" },
        { term: "Major natural gas pipeline linking West to North India", answer: "HVJ Pipeline (Hazira–Vijaipur–Jagdishpur)" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "geography",
      lessonId: "c10_geo_5",
      lessonTitle: "Manufacturing Industries",
      facts: [
        { term: "Basic or key industry on which all heavy, medium & light industries depend", answer: "Iron and Steel Industry" },
        { term: "Largest single agro-based employment-generating industry in India", answer: "Cotton Textile Industry" },
        { term: "Electronic capital of India", answer: "Bengaluru" },
        { term: "First Indian Jute mill (1855) was set up near Kolkata at", answer: "Rishra" },
        { term: "City called 'Manchester of India' for cotton textiles", answer: "Ahmedabad (or Mumbai historically)" },
        { term: "Ratio of iron ore : coking coal : limestone needed to make steel", answer: "4 : 2 : 1" },
        { term: "Region having maximum concentration of iron & steel plants in India", answer: "Chhotanagpur Plateau region" },
        { term: "Public sector agency marketing steel for government plants", answer: "SAIL (Steel Authority of India Ltd.)" },
        { term: "Second most important metallurgical industry in India", answer: "Aluminium Smelting" },
        { term: "First cement plant in India was established in 1904 at", answer: "Chennai" },
        { term: "Gas leak disaster in December 1984 (Methyl Isocyanate)", answer: "Bhopal Gas Tragedy" },
        { term: "Industry known as 'Sunrise Industry' boosting digital exports", answer: "Information Technology (IT) & Electronics" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "geography",
      lessonId: "c10_geo_6",
      lessonTitle: "Lifelines of National Economy",
      facts: [
        { term: "Six-lane superhighway linking Delhi–Kolkata–Chennai–Mumbai", answer: "Golden Quadrilateral" },
        { term: "Northernmost and Southernmost terminals of North–South Corridor", answer: "Srinagar to Kanniyakumari" },
        { term: "Easternmost and Westernmost terminals of East–West Corridor", answer: "Silchar (Assam) to Porbandar (Gujarat)" },
        { term: "Agency building & maintaining Strategic Border Roads in high mountains", answer: "BRO (Border Roads Organisation)" },
        { term: "Fastest, most comfortable and prestigious mode of transport", answer: "Airways" },
        { term: "Cheapest heavy-bulk freight transport mode over rivers & oceans", answer: "Waterways" },
        { term: "National Waterway No. 1 runs along Ganga river between", answer: "Prayagraj (Allahabad) and Haldia (1620 km)" },
        { term: "Oldest artificial port on the east coast of India", answer: "Chennai Port" },
        { term: "Deepest landlocked and well-protected eastern port", answer: "Vishakhapatnam Port" },
        { term: "First port developed after Independence in Gujarat to ease Mumbai load", answer: "Kandla (Deendayal Port, tidal port)" },
        { term: "Number of Railway Zones in India (with headquarters)", answer: "16+ Railway Zones" },
        { term: "Term when value of exports exceeds value of imports", answer: "Favourable Balance of Trade" },
      ],
    }),

    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 9 GEOGRAPHY (5 Lessons × 100 MCQs = 500)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "geography",
      lessonId: "c9_geo_1",
      lessonTitle: "India: Size & Location",
      directMcqs: [
        {
          question: "Which latitude passes almost midway through India dividing it into tropical and subtropical halves?",
          answer: "Tropic of Cancer (23°30'N)",
          wrongs: ["Equator (0°)", "Tropic of Capricorn (23°30'S)", "Arctic Circle"],
          explanation: "Tropic of Cancer passes through 8 Indian states (Gujarat to Mizoram).",
        },
        {
          question: "The Standard Meridian of India (82°30'E) passes through:",
          answer: "Mirzapur (Uttar Pradesh)",
          wrongs: ["Bhopal", "Patna", "Nagpur"],
          explanation: "Indian Standard Time (IST = GMT + 5:30 hrs) is set along 82°30'E longitude.",
        },
      ],
      facts: [
        { term: "Total geographical landmass area of India", answer: "3.28 million sq. km (2.4% of world)" },
        { term: "India's rank in the world by total land area", answer: "7th largest country" },
        { term: "Total length of India's mainland + islands coastline", answer: "7,516.6 km" },
        { term: "Southernmost point of Indian mainland", answer: "Kanniyakumari" },
        { term: "Southernmost point of Indian Union submerged in 2004 tsunami", answer: "Indira Point (Great Nicobar)" },
        { term: "Narrow sea channel separating India from Sri Lanka", answer: "Palk Strait and Gulf of Mannar" },
        { term: "Time lag between Arunachal Pradesh and Gujarat sunrise", answer: "2 hours" },
        { term: "Latitudinal extent of Indian mainland", answer: "8°4'N to 37°6'N" },
        { term: "Longitudinal extent of Indian mainland", answer: "68°7'E to 97°25'E" },
        { term: "Total land boundary length of India", answer: "15,200 km" },
        { term: "Neighbour country sharing longest land border with India", answer: "Bangladesh (4,096 km)" },
        { term: "Canal opened in 1869 cutting Europe–India sea distance by 7,000 km", answer: "Suez Canal" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        const items: [string, number, string][] = [
          ["How many Indian states does the Tropic of Cancer pass through?", 8, "Gujarat, Rajasthan, MP, Chhattisgarh, Jharkhand, WB, Tripura, Mizoram (8 states)."],
          ["How many total states currently exist in the Republic of India?", 28, "India has 28 States and 8 Union Territories."],
          ["How many Union Territories currently exist in India?", 8, "India currently has 8 Union Territories."],
          ["India's global rank in area among all countries:", 7, "Russia, Canada, USA, China, Brazil, Australia, then India (7th)."],
          ["Approximate East–West time difference across India in hours:", 2, "~30° longitude × 4 min = 120 min = 2 hours."],
        ];
        items.forEach(([q, v, e], i) => {
          if (qs.length >= count) return;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_in_${i}`,
              classLevel: 9,
              subjectId: "geography",
              lessonId: "c9_geo_1",
              lessonTitle: "India: Size & Location",
              question: q,
              correctValue: v,
              offsets: [1, -1, 2, 3],
              explanation: e,
              tag: "India Geography Facts",
              seedStr: `${seedPrefix}_in_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "geography",
      lessonId: "c9_geo_2",
      lessonTitle: "Physical Features of India",
      facts: [
        { term: "Highest Himalayan peak in India", answer: "Kanchenjunga (8,598 m)" },
        { term: "Highest mountain peak in the world (Nepal–Tibet border)", answer: "Mount Everest (8,848 m)" },
        { term: "Northernmost continuous lofty range of Himalayas (snow-bound)", answer: "Himadri (Inner Himalayas)" },
        { term: "Outermost foothills range of Himalayas made of loose sediments", answer: "Shiwaliks" },
        { term: "Longitudinal valleys between Lesser Himalaya & Shiwaliks (e.g., Dehradun)", answer: "Duns" },
        { term: "Highest peak of the Western Ghats (Peninsular plateau)", answer: "Anaimudi (2,695 m)" },
        { term: "Highest peak of the Eastern Ghats", answer: "Mahendragiri (1,501 m)" },
        { term: "Only large river flowing through the Great Indian Thar Desert", answer: "Luni River" },
        { term: "Crescent-shaped sand dunes of Thar desert", answer: "Barchans" },
        { term: "Coral origin island group in Arabian Sea", answer: "Lakshadweep Islands" },
        { term: "Active volcanic island located in Andaman & Nicobar", answer: "Barren Island" },
        { term: "Largest inhabited riverine island in the world (Assam)", answer: "Majuli (in Brahmaputra)" },
        { term: "Pebble-rich narrow belt along Shiwalik foothills where streams disappear", answer: "Bhabar" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "geography",
      lessonId: "c9_geo_3",
      lessonTitle: "Drainage & River Systems",
      facts: [
        { term: "Longest river of Peninsular India (called Dakshin Ganga)", answer: "Godavari (1,465 km)" },
        { term: "River known as 'Tsangpo' in Tibet and 'Jamuna' in Bangladesh", answer: "Brahmaputra" },
        { term: "Origin glacier of River Ganga (Bhagirathi)", answer: "Gangotri Glacier" },
        { term: "Point where Alaknanda and Bhagirathi unite to form Ganga", answer: "Devprayag" },
        { term: "Largest delta in the world formed by Ganga and Brahmaputra", answer: "Sundarbans Delta" },
        { term: "Two major west-flowing Peninsular rivers draining into Arabian Sea via estuaries", answer: "Narmada and Tapi" },
        { term: "Source of River Narmada", answer: "Amarkantak Hills (Madhya Pradesh)" },
        { term: "Largest freshwater lake in India (tectonic origin, Kashmir)", answer: "Wular Lake" },
        { term: "Largest brackish-water lagoon lake in India (Odisha)", answer: "Chilika Lake" },
        { term: "River famously known as 'Sorrow of Bihar' for shifting floods", answer: "Kosi River" },
        { term: "1960 treaty sharing Indus basin water (20% to India)", answer: "Indus Waters Treaty" },
        { term: "Famous Jog / Gersoppa Waterfall lies on", answer: "Sharavati River (Karnataka)" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "geography",
      lessonId: "c9_geo_4",
      lessonTitle: "Climate",
      facts: [
        { term: "Place receiving highest average annual rainfall in the world (Meghalaya)", answer: "Mawsynram" },
        { term: "Hot, dry, gusty winds blowing during summer afternoons in North India", answer: "Loo" },
        { term: "Seasonal reversal in wind direction during a year", answer: "Monsoon (from Arabic 'Mausim')" },
        { term: "Pre-monsoon showers in Kerala/Karnataka aiding ripening of mangoes", answer: "Mango Showers" },
        { term: "Violent evening thunderstorms in West Bengal during Baisakh", answer: "Kaal Baisakhi" },
        { term: "Mediterranean cyclonic rains bringing winter rain useful for Rabi wheat", answer: "Western Cyclonic Disturbances (Mahawat)" },
        { term: "Coast receiving bulk of its rainfall in winter (Oct–Nov) from Retreating Monsoon", answer: "Coromandel Coast (Tamil Nadu)" },
        { term: "Apparent deflection of winds due to Earth's rotation (right in North)", answer: "Coriolis Force" },
        { term: "Warm ocean current near Peru weakening Indian monsoon", answer: "El Nino" },
        { term: "Fast narrow air currents blowing in upper troposphere (~12 km altitude)", answer: "Jet Streams" },
        { term: "Coldest inhabited winter temperature town in India (Ladakh)", answer: "Drass (−45°C)" },
        { term: "Lowest rainfall region in mainland India (< 20 cm)", answer: "Western Rajasthan & Leh (Ladakh)" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "geography",
      lessonId: "c9_geo_5",
      lessonTitle: "Natural Vegetation, Wildlife & Population",
      facts: [
        { term: "Forests found in >200 cm rainfall areas staying green year-round (Ebony, Mahogany)", answer: "Tropical Evergreen Forests" },
        { term: "Most widespread forest type in India (Teak, Sal, Bamboo)", answer: "Tropical Deciduous (Monsoon) Forests" },
        { term: "Royal Bengal Tiger's primary coastal mangrove habitat", answer: "Sundarbans (West Bengal)" },
        { term: "Only natural habitat of Asiatic Lion in the world", answer: "Gir Forest (Gujarat)" },
        { term: "National Park famous for Indian One-Horned Rhinoceros", answer: "Kaziranga National Park (Assam)" },
        { term: "First Biosphere Reserve established in India (1986)", answer: "Nilgiri Biosphere Reserve" },
        { term: "Year India's first complete population Census was held", answer: "1881 (first partial 1872)" },
        { term: "Most populous state in India (2011 Census)", answer: "Uttar Pradesh" },
        { term: "State with highest literacy rate & highest sex ratio in India (2011)", answer: "Kerala" },
        { term: "State with highest population density per sq. km (2011 Census: 1,102)", answer: "Bihar" },
        { term: "State with lowest population density in India (17/sq. km)", answer: "Arunachal Pradesh" },
        { term: "Working-age population group as defined in demographics", answer: "15 to 59 years" },
      ],
    }),
  ];

  return lessons.flat();
}

export const HISTORY_GEO_BANK: BoardMcqQuestion[] = buildHistoryAndGeographyBank();

export function getHistoryQuestions(classLevel: BoardClassLevel, lessonId?: string): BoardMcqQuestion[] {
  return HISTORY_GEO_BANK.filter(
    (q) => q.subjectId === "history" && q.classLevel === classLevel && (!lessonId || q.lessonId === lessonId)
  );
}

export function getGeographyQuestions(classLevel: BoardClassLevel, lessonId?: string): BoardMcqQuestion[] {
  return HISTORY_GEO_BANK.filter(
    (q) => q.subjectId === "geography" && q.classLevel === classLevel && (!lessonId || q.lessonId === lessonId)
  );
}
