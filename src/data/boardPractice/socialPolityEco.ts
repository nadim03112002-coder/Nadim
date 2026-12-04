import { compileLesson100Mcqs, makeNumericMcq } from "./generators";
import type { BoardClassLevel, BoardMcqQuestion } from "./types";

function buildPolityAndEconomicsBank(): BoardMcqQuestion[] {
  const lessons = [
    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 10 POLITY / CIVICS (5 Lessons × 100 MCQs = 500)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "polity",
      lessonId: "c10_pol_1",
      lessonTitle: "Power Sharing",
      directMcqs: [
        {
          question: "In Belgium, what percentage of the total population speaks Dutch (in Flemish region)?",
          answer: "59%",
          wrongs: ["40%", "80%", "1%"],
          explanation: "59% live in Flanders speaking Dutch, 40% in Wallonia speaking French, 1% speak German; in Brussels capital, 80% speak French.",
        },
        {
          question: "Which form of power sharing exists among Legislature, Executive, and Judiciary?",
          answer: "Horizontal distribution of power (Checks & Balances)",
          wrongs: ["Vertical power sharing", "Community government", "Coalition government"],
          explanation: "Horizontal sharing keeps all three organs at the same level, checking each other's power.",
        },
        {
          question: "In Sri Lanka, the Act of 1956 recognised which language as the only official language?",
          answer: "Sinhala",
          wrongs: ["Tamil", "English", "Hindi"],
          explanation: "Majoritarian Sinhala policies alienated Sri Lankan Tamils and sparked civil war.",
        },
      ],
      facts: [
        { term: "City serving as headquarters of the European Union", answer: "Brussels (Belgium)" },
        { term: "Third tier of government unique to Belgium elected by language groups", answer: "Community Government" },
        { term: "Vertical division of power in India", answer: "Union Government → State Governments → Local Panchayats/Municipalities" },
        { term: "Proportion of Sri Lankan Tamils vs Indian Tamils in Sri Lanka", answer: "13% Sri Lankan Tamils, 5% Indian Tamils (18% total)" },
        { term: "System where two or more political parties unite to form government", answer: "Coalition government" },
        { term: "Reason power sharing is desirable based on reducing social conflict", answer: "Prudential reason" },
        { term: "Reason power sharing is the very spirit of democracy", answer: "Moral reason" },
        { term: "Organisations like trade unions & student groups influencing policy", answer: "Pressure groups & Interest groups" },
        { term: "Year Sri Lanka emerged as an independent country", answer: "1948" },
        { term: "Year Sri Lankan civil war finally ended", answer: "2009" },
        { term: "Religion given special state protection under 1956 Sri Lankan policy", answer: "Buddhism" },
        { term: "Reserved seats in legislatures for weaker sections ensure", answer: "Social group power sharing" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "polity",
      lessonId: "c10_pol_2",
      lessonTitle: "Federalism",
      directMcqs: [
        {
          question: "Which subject falls under the Union List (only Central Government makes laws)?",
          answer: "Defence, Foreign Affairs, Banking & Currency",
          wrongs: ["Police & Agriculture", "Education & Forests", "Local Markets"],
          explanation: "Defence, railways, currency, and foreign affairs are exclusively in the Union List.",
        },
        {
          question: "The 73rd and 74th Constitutional Amendments (1992) strengthened which third tier of Indian federalism?",
          answer: "Local Self-Government (Panchayati Raj & Municipalities)",
          wrongs: ["Supreme Court", "Election Commission", "Rajya Sabha"],
          explanation: "1992 Decentralisation Act mandated regular 5-year elections and at least 1/3rd seat reservation for women.",
        },
      ],
      facts: [
        { term: "Subjects in State List", answer: "Police, Trade, Commerce, Agriculture & Irrigation" },
        { term: "Subjects in Concurrent List (both Centre & State legislate)", answer: "Education, Forests, Marriage, Adoption & Trade Unions" },
        { term: "Authority holding power over Residuary subjects (like IT/Cyber law)", answer: "Union Parliament (Central Govt)" },
        { term: "Type of 'Holding Together' federation examples", answer: "India, Spain, Belgium" },
        { term: "Type of 'Coming Together' federation examples", answer: "USA, Switzerland, Australia" },
        { term: "Fraction of seats reserved for women in Panchayats & Municipalities", answer: "At least One-Third (33%, 50% in Bihar)" },
        { term: "Head of a Gram Panchayat", answer: "Sarpanch / Mukhiya" },
        { term: "Political head of a Municipal Corporation in big cities", answer: "Mayor" },
        { term: "Number of Scheduled Languages recognised in 8th Schedule of Constitution", answer: "22 Languages" },
        { term: "Highest court resolving constitutional disputes between Centre and States", answer: "Supreme Court of India" },
        { term: "First Indian state reorganised on linguistic basis (1953)", answer: "Andhra Pradesh" },
        { term: "Body conducting Panchayat & Municipal elections in each state", answer: "State Election Commission" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "polity",
      lessonId: "c10_pol_3",
      lessonTitle: "Gender, Religion & Caste",
      facts: [
        { term: "Social system giving more value to men over women", answer: "Patriarchy" },
        { term: "A person believing in equal rights & opportunities for women and men", answer: "Feminist" },
        { term: "Act passed in 1976 mandating equal pay for equal work regardless of gender", answer: "Equal Remuneration Act, 1976" },
        { term: "2023 Women's Reservation Act (Nari Shakti Vandan) reserves what share in Lok Sabha & Assemblies?", answer: "33% (One-third seats)" },
        { term: "Secularism as enshrined in Indian Constitution", answer: "No official state religion; equal freedom for all faiths" },
        { term: "When religion is seen as basis of nation & superior to others", answer: "Communalism" },
        { term: "Social reformers who fought caste inequality in India", answer: "Jyotiba Phule, Gandhiji, B.R. Ambedkar, Periyar" },
        { term: "Shift of population from rural areas to towns/cities", answer: "Urbanisation" },
        { term: "Child Sex Ratio in India as per Census 2011 (girls per 1000 boys)", answer: "919" },
        { term: "Shift from hereditary caste jobs to modern careers", answer: "Occupational mobility" },
        { term: "Family Laws deal with", answer: "Marriage, divorce, adoption & inheritance" },
        { term: "Article prohibiting discrimination on grounds of religion, race, caste, sex or birthplace", answer: "Article 15" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "polity",
      lessonId: "c10_pol_4",
      lessonTitle: "Political Parties",
      directMcqs: [
        {
          question: "Which body registers and recognises National and State Political Parties in India and allots symbols?",
          answer: "Election Commission of India",
          wrongs: ["Supreme Court", "Parliament", "President of India"],
          explanation: "ECI grants recognition criteria (6% votes + Lok Sabha/Assembly seats) and official election symbols.",
        },
        {
          question: "Which country is an example of a One-Party System?",
          answer: "China (Communist Party of China)",
          wrongs: ["USA", "United Kingdom", "India"],
          explanation: "China has 1-party system; USA & UK have 2-party systems; India has a Multi-party system.",
        },
      ],
      facts: [
        { term: "Three core components of every political party", answer: "The Leaders, Active Members, and Followers" },
        { term: "Party system followed in India", answer: "Multi-party system" },
        { term: "Criteria for State Party recognition", answer: "≥ 6% votes in State Assembly + at least 2 seats" },
        { term: "Criteria for National Party recognition", answer: "≥ 6% votes in 4 states + at least 4 Lok Sabha seats" },
        { term: "Changing party allegiance after winning election (prevented by Anti-Defection Law)", answer: "Defection (10th Schedule)" },
        { term: "Mandatory document declaring criminal cases & assets by candidates", answer: "Affidavit (Supreme Court mandate)" },
        { term: "Oldest national political party in India (founded 1885)", answer: "Indian National Congress (INC)" },
        { term: "Party founded in 1980 reviving Bharatiya Jana Sangh (Lotus symbol)", answer: "Bharatiya Janata Party (BJP)" },
        { term: "Party founded in 1984 by Kanshi Ram (Elephant symbol)", answer: "Bahujan Samaj Party (BSP)" },
        { term: "Political party founded in 1925 (CPI) and split in 1964", answer: "Communist Party of India / CPI(M)" },
        { term: "Party founded by P.A. Sangma recognised from North-East", answer: "National People's Party (NPP)" },
        { term: "Four major challenges faced by political parties", answer: "Lack of internal democracy, Dynastic succession, Money/Muscle power, Lack of meaningful choice" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "polity",
      lessonId: "c10_pol_5",
      lessonTitle: "Outcomes of Democracy",
      facts: [
        { term: "Most basic outcome expected from any democratic government", answer: "Accountable, responsive and legitimate government" },
        { term: "Right allowing citizens to examine decision-making process", answer: "Transparency (Right to Information / RTI 2005)" },
        { term: "System ruled by elected representatives of the people themselves", answer: "Legitimate government" },
        { term: "Decision-making speed comparison: Democracy vs Dictatorship", answer: "Slower due to deliberation, but widely accepted & durable" },
        { term: "Area where non-democratic regimes sometimes show slightly higher average rate", answer: "Short-term economic growth rate" },
        { term: "Greatest strength of democracy regarding social diversity", answer: "Enhances dignity & freedom of every citizen" },
        { term: "Democracy reduces violent conflict by", answer: "Negotiating social differences peacefully" },
        { term: "Principle of 'One Person, One Vote, One Value' ensures", answer: "Political equality" },
        { term: "Real test of democracy that is never completely finished", answer: "Public expectations rise with every achievement" },
        { term: "Role of Opposition parties in a democracy", answer: "Question government policies & offer alternative" },
        { term: "Protection of minority views against majority tyranny", answer: "Rule by majority opinion, not permanent majority community" },
        { term: "Freedom of press and independent judiciary safeguard", answer: "Fundamental civic rights" },
      ],
    }),

    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 9 POLITY / CIVICS (4 Lessons × 100 MCQs = 400)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "polity",
      lessonId: "c9_pol_1",
      lessonTitle: "What is Democracy? Why Democracy?",
      facts: [
        { term: "Famous definition: 'Government of the people, by the people, for the people'", answer: "Abraham Lincoln" },
        { term: "Greek root words 'Demos' and 'Kratia' mean", answer: "People and Rule (Rule by the people)" },
        { term: "Country where Chinese Parliament elections allow only Communist Party approval", answer: "China (National People's Congress)" },
        { term: "Mexican party winning every election till 2000 using unfair tricks", answer: "PRI (Institutional Revolutionary Party)" },
        { term: "Pakistani General who overthrew elected government in 1999 (Legal Framework Order 2002)", answer: "General Pervez Musharraf" },
        { term: "Country where women did not have voting rights until 2015", answer: "Saudi Arabia" },
        { term: "Zimbabwe ruler from ZANU-PF since 1980 who undermined democracy", answer: "Robert Mugabe" },
        { term: "Universal Adult Franchise in India gives voting right at age", answer: "18 years and above" },
        { term: "Reason democracy prevents severe famines better than dictatorships", answer: "Free press & opposition force quick government action" },
        { term: "Democracy provides a peaceful method to deal with", answer: "Differences and conflicts" },
        { term: "Democracy enhances the dignity of", answer: "Citizens (every adult equal regardless of wealth/education)" },
        { term: "Key feature of democracy allowing correction of own mistakes", answer: "Public discussion & power to change rulers" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "polity",
      lessonId: "c9_pol_2",
      lessonTitle: "Constitutional Design",
      directMcqs: [
        {
          question: "Who was the Chairman of the Drafting Committee of the Indian Constitution?",
          answer: "Dr. B.R. Ambedkar",
          wrongs: ["Dr. Rajendra Prasad", "Jawaharlal Nehru", "Sardar Patel"],
          explanation: "Dr. Rajendra Prasad was President of the Constituent Assembly; Dr. B.R. Ambedkar chaired the Drafting Committee.",
        },
        {
          question: "On which date did the Constitution of India come into effect (celebrated as Republic Day)?",
          answer: "26 January 1950",
          wrongs: ["26 November 1949", "15 August 1947", "2 October 1950"],
          explanation: "Adopted on 26 November 1949 (Constitution Day) and enforced on 26 January 1950.",
        },
      ],
      facts: [
        { term: "President of India's Constituent Assembly", answer: "Dr. Rajendra Prasad" },
        { term: "Date Indian Constitution was adopted by Assembly", answer: "26 November 1949" },
        { term: "Racial segregation system enforced in South Africa till 1994", answer: "Apartheid" },
        { term: "Anti-apartheid leader imprisoned for 28 years on Robben Island (1st Black President 1994)", answer: "Nelson Mandela" },
        { term: "African organisation leading struggle against apartheid", answer: "African National Congress (ANC)" },
        { term: "Introductory statement containing philosophy & values of Constitution", answer: "The Preamble" },
        { term: "Meaning of 'Sovereign' in the Preamble", answer: "Supreme right to make internal & external decisions without foreign control" },
        { term: "Meaning of 'Republic' in the Preamble", answer: "Head of state is an elected person, not hereditary king" },
        { term: "Time taken by Constituent Assembly to draft Indian Constitution", answer: "2 years, 11 months, 18 days" },
        { term: "Journal edited by Gandhiji in 1931 listing constitutional ideals", answer: "Young India" },
        { term: "Leader who gave iconic 'Tryst with Destiny' speech on 15 Aug 1947", answer: "Jawaharlal Nehru" },
        { term: "First Education Minister of independent India & Assembly member", answer: "Abul Kalam Azad" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "polity",
      lessonId: "c9_pol_3",
      lessonTitle: "Electoral Politics",
      facts: [
        { term: "Total Lok Sabha elected parliamentary constituencies in India", answer: "543 constituencies" },
        { term: "Minimum age required to vote in Indian elections", answer: "18 years (reduced from 21 in 1989)" },
        { term: "Minimum age required to contest Lok Sabha / Assembly elections", answer: "25 years" },
        { term: "Official list of all eligible voters in a constituency", answer: "Electoral Roll (Voters' List)" },
        { term: "Body conducting free and fair elections independently", answer: "Election Commission of India (headed by CEC)" },
        { term: "Guidelines regulating parties & ministers during election campaign", answer: "Model Code of Conduct" },
        { term: "Electronic machine used to record votes at polling booths", answer: "EVM (Electronic Voting Machine)" },
        { term: "Seats reserved in Lok Sabha for Scheduled Castes (SC) and STs", answer: "84 SC seats & 47 ST seats" },
        { term: "Election held for only one constituency to fill death/resignation vacancy", answer: "By-election" },
        { term: "Campaign slogan 'Garibi Hatao' (1971) was given by", answer: "Indira Gandhi (Congress)" },
        { term: "Campaign slogan 'Save Democracy' (1977) was given by", answer: "Janata Party (Jayaprakash Narayan)" },
        { term: "1987 Haryana 'Nyaya Yudh' movement was led by", answer: "Chaudhary Devi Lal" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        const items: [string, number, string][] = [
          ["Total elected seats in the Lok Sabha (House of the People):", 543, "India is divided into 543 parliamentary constituencies for Lok Sabha."],
          ["Minimum voting age in India (in years):", 18, "Under 61st Amendment, citizens aged 18+ can vote."],
          ["Minimum age required to contest a Lok Sabha election (in years):", 25, "Minimum age for Lok Sabha/Vidhan Sabha is 25 years."],
          ["Minimum age required to become Member of Rajya Sabha (in years):", 30, "Rajya Sabha candidates must be at least 30 years old."],
          ["Minimum age required to become President of India (in years):", 35, "President/Vice-President minimum age is 35 years."],
          ["Normal tenure of a Lok Sabha / State Assembly in India (in years):", 5, "General elections are held every 5 years."],
          ["Number of Lok Sabha constituencies reserved for Scheduled Castes (SC):", 84, "Currently 84 seats are reserved for SC in Lok Sabha."],
          ["Number of Lok Sabha constituencies reserved for Scheduled Tribes (ST):", 47, "Currently 47 seats are reserved for ST in Lok Sabha."],
        ];
        items.forEach(([q, v, e], i) => {
          if (qs.length >= count) return;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_pol_${i}`,
              classLevel: 9,
              subjectId: "polity",
              lessonId: "c9_pol_3",
              lessonTitle: "Electoral Politics",
              question: q,
              correctValue: v,
              offsets: [2, -2, 5, 10],
              explanation: e,
              tag: "Election Facts",
              seedStr: `${seedPrefix}_pol_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "polity",
      lessonId: "c9_pol_4",
      lessonTitle: "Working of Institutions & Rights",
      facts: [
        { term: "Two Houses of the Indian Parliament", answer: "Lok Sabha (Lower) & Rajya Sabha (Upper)" },
        { term: "Which House has final authority over Money Bills?", answer: "Lok Sabha (Rajya Sabha can only delay 14 days)" },
        { term: "Supreme Commander of the Defence Forces of India", answer: "The President of India" },
        { term: "Real head of the government exercising executive powers", answer: "The Prime Minister" },
        { term: "Commission recommending 27% reservation for SEBC/OBC in govt jobs", answer: "Mandal Commission (1979/1990)" },
        { term: "Number of Fundamental Rights guaranteed by Indian Constitution", answer: "6 Fundamental Rights" },
        { term: "Article Dr. Ambedkar called the 'Heart and Soul of the Constitution'", answer: "Article 32 (Right to Constitutional Remedies)" },
        { term: "Article abolishing 'Untouchability' in any form", answer: "Article 17" },
        { term: "Right guaranteeing free & compulsory education for ages 6–14 (Article 21A)", answer: "Right to Education (RTE)" },
        { term: "Maximum strength of Rajya Sabha (Permanent House, 1/3rd retire every 2 yrs)", answer: "250 members (238 elected + 12 nominated)" },
        { term: "Guardian and final interpreter of the Indian Constitution", answer: "Supreme Court of India" },
        { term: "Writ issued by courts to produce a detained person before judge", answer: "Habeas Corpus" },
      ],
    }),

    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 10 ECONOMICS (5 Lessons × 100 MCQs = 500)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "economics",
      lessonId: "c10_eco_1",
      lessonTitle: "Development",
      facts: [
        { term: "Formula for Per Capita Income (Average Income)", answer: "Total National Income / Total Population" },
        { term: "Main criterion used by World Bank to classify rich/low-income countries", answer: "Per Capita Income" },
        { term: "Three indicators used by UNDP in Human Development Report (HDI)", answer: "Per Capita Income, Health (Life Expectancy), Education (Literacy/Schooling)" },
        { term: "Full form of BMI used to check adult undernutrition", answer: "Body Mass Index (Weight kg / Height² m²)" },
        { term: "Healthy normal range of adult BMI", answer: "18.5 to 24.9" },
        { term: "State with lowest Infant Mortality Rate (IMR) & highest literacy in India", answer: "Kerala" },
        { term: "Number of children dying before age 1 per 1000 live births", answer: "Infant Mortality Rate (IMR)" },
        { term: "Percentage of children aged 14–15 attending school out of total in that age group", answer: "Net Attendance Ratio" },
        { term: "Development meeting present needs without compromising future generations", answer: "Sustainable Development" },
        { term: "Example of renewable resource overused beyond replenishment in Punjab/UP", answer: "Groundwater" },
        { term: "Full form of UNDP", answer: "United Nations Development Programme" },
        { term: "Non-material developmental goals equally important alongside income", answer: "Equal treatment, freedom, security & respect" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "economics",
      lessonId: "c10_eco_2",
      lessonTitle: "Sectors of the Indian Economy",
      directMcqs: [
        {
          question: "Which sector includes agriculture, dairy, fishing, forestry, and mining?",
          answer: "Primary Sector",
          wrongs: ["Secondary Sector", "Tertiary Sector", "Quaternary Sector"],
          explanation: "Primary sector directly exploits natural resources to produce raw goods.",
        },
        {
          question: "Under MGNREGA 2005, the government guarantees how many days of wage employment per year in rural areas?",
          answer: "100 days of employment",
          wrongs: ["365 days", "50 days", "150 days"],
          explanation: "Mahatma Gandhi National Rural Employment Guarantee Act 2005 guarantees 100 days work or unemployment allowance.",
        },
      ],
      facts: [
        { term: "Sector converting raw materials into finished goods via factories", answer: "Secondary Sector (Industrial)" },
        { term: "Sector generating services (Banking, Transport, Teaching, IT)", answer: "Tertiary Sector (Service Sector)" },
        { term: "Sector currently contributing the largest share to India's GDP", answer: "Tertiary Sector" },
        { term: "Sector still employing the largest percentage of India's workforce", answer: "Primary Sector (Agriculture)" },
        { term: "Situation where more people work on a farm than actually required (marginal productivity = 0)", answer: "Disguised Unemployment (Underemployment)" },
        { term: "Full form of GDP", answer: "Gross Domestic Product" },
        { term: "Value counted when calculating GDP to avoid double counting", answer: "Value of ALL final goods and services only" },
        { term: "Sector where terms of employment are regular, registered & give PF/paid leave", answer: "Organised Sector" },
        { term: "Sector having low-paid, irregular jobs without job security", answer: "Unorganised Sector" },
        { term: "Enterprises owned & operated by government (Railways, Post Office)", answer: "Public Sector" },
        { term: "Enterprises owned by private individuals/companies aiming at profit (TISCO, Reliance)", answer: "Private Sector" },
        { term: "Full form of MGNREGA (passed in 2005)", answer: "Mahatma Gandhi National Rural Employment Guarantee Act" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "economics",
      lessonId: "c10_eco_3",
      lessonTitle: "Money & Credit",
      directMcqs: [
        {
          question: "Which institution issues currency notes on behalf of the Central Government in India?",
          answer: "Reserve Bank of India (RBI)",
          wrongs: ["State Bank of India", "Ministry of Commerce", "SEBI"],
          explanation: "RBI holds sole authority to issue currency notes (except ₹1 note/coins by Finance Ministry) and supervises formal banks.",
        },
        {
          question: "A major shortcoming of the traditional Barter System eliminated by money is:",
          answer: "Double coincidence of wants",
          wrongs: ["High interest rates", "Bank loans", "Digital payment"],
          explanation: "Money acts as a common medium of exchange, removing the need for both parties to want each other's goods.",
        },
      ],
      facts: [
        { term: "An asset pledged by borrower as guarantee to lender until loan repayment", answer: "Collateral" },
        { term: "Main source of income for commercial banks", answer: "Difference between interest charged on borrowers & paid to depositors" },
        { term: "Minimum cash percentage banks keep with themselves for daily withdrawals in India", answer: "Around 15% of deposits" },
        { term: "Deposits withdrawable anytime by cheque or ATM", answer: "Demand Deposits" },
        { term: "Formal sources of credit in India supervised by RBI", answer: "Commercial Banks & Cooperative Societies" },
        { term: "Informal sources of credit charging high interest", answer: "Moneylenders, Traders, Employers, Relatives" },
        { term: "Rural women's micro-credit groups pooling small savings (15–20 members)", answer: "Self-Help Groups (SHGs)" },
        { term: "Founder of famous Grameen Bank of Bangladesh (Nobel Peace Prize)", answer: "Prof. Muhammad Yunus" },
        { term: "Situation pushing borrower into worse debt where new loan is needed to repay old", answer: "Debt-trap" },
        { term: "Four components forming 'Terms of Credit'", answer: "Interest rate, Collateral, Documentation & Mode of repayment" },
        { term: "Paper instructing bank to pay specific amount from one account to another", answer: "Cheque" },
        { term: "Year Reserve Bank of India (RBI) was established", answer: "1935 (headquarters: Mumbai)" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "economics",
      lessonId: "c10_eco_4",
      lessonTitle: "Globalisation & Indian Economy",
      facts: [
        { term: "Rapid integration and interconnection between countries via trade & investment", answer: "Globalisation" },
        { term: "Company owning or controlling production in more than one nation", answer: "MNC (Multinational Corporation)" },
        { term: "Investment made directly by MNCs to buy land, machines & buildings", answer: "Foreign Direct Investment (FDI)" },
        { term: "International body setting & liberalising global trade rules (set up 1995)", answer: "WTO (World Trade Organization)" },
        { term: "Removing government trade barriers and restrictions on foreign business", answer: "Liberalisation" },
        { term: "Example of a trade barrier imposed by governments on imports", answer: "Tax on imports (Tariff / Quota)" },
        { term: "Year India adopted New Economic Policy (LPG reforms)", answer: "1991" },
        { term: "Industrial zones offering world-class facilities & tax holidays to attract foreign firms", answer: "SEZ (Special Economic Zones)" },
        { term: "Successful Indian MNCs exporting globally", answer: "Tata Motors, Infosys, Ranbaxy, Asian Paints" },
        { term: "Factor enabling fastest global connectivity of services (BPO/IT)", answer: "Information & Communication Technology (ICT)" },
        { term: "Organisation headquarters of WTO", answer: "Geneva (Switzerland)" },
        { term: "Fair globalisation aims to protect", answer: "Small producers and workers alongside global trade growth" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 10,
      subjectId: "economics",
      lessonId: "c10_eco_5",
      lessonTitle: "Consumer Rights",
      facts: [
        { term: "Year Consumer Protection Act (COPRA) was enacted in India", answer: "1986 (updated 2019)" },
        { term: "National Consumer Day observed annually in India", answer: "24 December" },
        { term: "World Consumer Rights Day observed annually", answer: "15 March" },
        { term: "Quality certification mark for electrical & industrial goods", answer: "ISI mark (BIS)" },
        { term: "Quality certification mark for agricultural & food products (honey/spices/oil)", answer: "AGMARK" },
        { term: "Quality certification mark for gold jewellery purity", answer: "Hallmark" },
        { term: "Three-tier quasi-judicial consumer dispute machinery", answer: "District, State & National Consumer Commissions" },
        { term: "Right empowering citizens to ask details of ingredients, MRP & expiry", answer: "Right to be Informed" },
        { term: "Right to seek compensation against unfair trade practices", answer: "Right to Seek Redressal" },
        { term: "Popular consumer awareness campaign slogan of Govt of India", answer: "Jago Grahak Jago" },
        { term: "Right protecting consumers from hazardous goods like faulty pressure cookers", answer: "Right to Safety" },
        { term: "District Consumer Commission handles claims up to (under COPRA)", answer: "₹50 Lakh / ₹1 Crore (updated limits)" },
      ],
    }),

    // ═══════════════════════════════════════════════════════════════════════
    // CLASS 9 ECONOMICS (4 Lessons × 100 MCQs = 400)
    // ═══════════════════════════════════════════════════════════════════════
    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "economics",
      lessonId: "c9_eco_1",
      lessonTitle: "The Story of Village Palampur",
      facts: [
        { term: "Main economic production activity in Palampur village", answer: "Farming (75% working people)" },
        { term: "Four essential requirements (factors) of production", answer: "Land, Labour, Physical Capital & Human Capital" },
        { term: "Standard local unit for measuring land area in North India / Palampur", answer: "Hectare (1 hectare = 10,000 sq. m; Bigha locally)" },
        { term: "Growing more than one crop on the same piece of land during a year", answer: "Multiple cropping" },
        { term: "Fixed Capital items usable over many years", answer: "Tools, Machines, Buildings (Tractors, Turbines)" },
        { term: "Working Capital items used up in single production cycle", answer: "Raw materials and Money in hand" },
        { term: "Two Indian states first to try modern Green Revolution HYV farming", answer: "Punjab, Haryana & Western Uttar Pradesh" },
        { term: "Full form of HYV seeds", answer: "High Yielding Variety seeds" },
        { term: "Non-farm activities in Indian villages", answer: "Dairy, Small manufacturing, Shopkeeping & Transport" },
        { term: "Negative ecological impact of overuse of chemical fertilisers & tubewells", answer: "Loss of soil fertility & water table depletion" },
        { term: "Crop grown in Palampur during Kharif rainy season", answer: "Jowar and Bajra (cattle feed)" },
        { term: "Crop grown between October & December in Palampur", answer: "Potato (followed by Wheat in Rabi)" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "economics",
      lessonId: "c9_eco_2",
      lessonTitle: "People as Resource",
      facts: [
        { term: "Stock of skill and productive knowledge embodied in population", answer: "Human Capital" },
        { term: "Two key investments turning population into an asset", answer: "Education and Healthcare" },
        { term: "Central scheme providing cooked lunch in govt schools to improve attendance & nutrition", answer: "Mid-Day Meal Scheme (PM POSHAN)" },
        { term: "Universal elementary education mission for ages 6–14 launched in 2001", answer: "Sarva Shiksha Abhiyan (SSA)" },
        { term: "Activities performed for pay or profit counting in National Income", answer: "Market (Economic) activities" },
        { term: "Activities performed for self-consumption (e.g. household cooking)", answer: "Non-market activities" },
        { term: "Country investing heavily in human capital despite lacking rich natural minerals", answer: "Japan" },
        { term: "Type of unemployment common in rural agriculture across off-seasons", answer: "Seasonal & Disguised unemployment" },
        { term: "Type of unemployment common among urban degree holders", answer: "Educated unemployment" },
        { term: "Age group considered part of India's working labour force", answer: "15 to 59 years" },
        { term: "Two determinants of quality of population", answer: "Literacy rate & Health (Life Expectancy)" },
        { term: "Number of births per 1,000 people per year", answer: "Birth Rate" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "economics",
      lessonId: "c9_eco_3",
      lessonTitle: "Poverty as a Challenge",
      facts: [
        { term: "Recommended daily calorie intake per person in RURAL India", answer: "2400 calories per day" },
        { term: "Recommended daily calorie intake per person in URBAN India", answer: "2100 calories per day" },
        { term: "Organisational agency conducting sample poverty surveys in India", answer: "NSSO (National Sample Survey Organisation)" },
        { term: "International poverty line threshold set by World Bank (purchasing power parity)", answer: "$1.90 / $2.15 per person per day" },
        { term: "Most vulnerable social groups to poverty in India", answer: "Scheduled Castes (SC) & Scheduled Tribes (ST)" },
        { term: "Most vulnerable economic households in India", answer: "Rural agricultural labour & urban casual labour" },
        { term: "Rural self-employment scheme promoting SHGs & bank credit (1999)", answer: "SGSY (Swarnajayanti Gram Swarozgar Yojana)" },
        { term: "2000 scheme providing subsidised grain to poorest of the poor families", answer: "AAY (Antyodaya Anna Yojana)" },
        { term: "States showing sharpest poverty decline through land reforms & human resource", answer: "West Bengal (land reforms) & Kerala (education/health)" },
        { term: "States with historically high poverty rates still working to catch up", answer: "Bihar and Odisha" },
        { term: "Condition where people lack basic food, shelter, healthcare & dignity", answer: "Social Exclusion & Vulnerability" },
        { term: "UN Sustainable Development Goal 1 targets", answer: "Ending poverty in all forms everywhere by 2030" },
      ],
    }),

    compileLesson100Mcqs({
      classLevel: 9,
      subjectId: "economics",
      lessonId: "c9_eco_4",
      lessonTitle: "Food Security in India",
      facts: [
        { term: "Three core dimensions of Food Security", answer: "Availability, Accessibility & Affordability" },
        { term: "Most devastating famine in India (1943) killing ~30 lakh people", answer: "Famine of Bengal (1943)" },
        { term: "Stock of foodgrains (wheat/rice) procured by government via FCI", answer: "Buffer Stock" },
        { term: "Full form of FCI", answer: "Food Corporation of India" },
        { term: "Pre-announced price paid by government to farmers before sowing season", answer: "MSP (Minimum Support Price)" },
        { term: "Subsidised low price at which FCI distributes grain at ration shops", answer: "Issue Price" },
        { term: "Full form of PDS (network of ~5.5 lakh Fair Price Shops)", answer: "Public Distribution System" },
        { term: "Year Antyodaya Anna Yojana (AAY) was launched for poorest families", answer: "December 2000" },
        { term: "Quantity of subsidised grain allocated monthly per AAY family", answer: "35 kg foodgrain (₹2/kg wheat, ₹3/kg rice)" },
        { term: "Famous dairy cooperative founded in Gujarat (Anand)", answer: "Amul (White Revolution)" },
        { term: "Maharashtra NGO building Grain Banks in tribal regions", answer: "ADS (Academy of Development Science)" },
        { term: "Chronic hunger results from", answer: "Persistently inadequate diet in quantity & quality" },
      ],
    }),
  ];

  return lessons.flat();
}

export const POLITY_ECO_BANK: BoardMcqQuestion[] = buildPolityAndEconomicsBank();

export function getPolityQuestions(classLevel: BoardClassLevel, lessonId?: string): BoardMcqQuestion[] {
  return POLITY_ECO_BANK.filter(
    (q) => q.subjectId === "polity" && q.classLevel === classLevel && (!lessonId || q.lessonId === lessonId)
  );
}

export function getEconomicsQuestions(classLevel: BoardClassLevel, lessonId?: string): BoardMcqQuestion[] {
  return POLITY_ECO_BANK.filter(
    (q) => q.subjectId === "economics" && q.classLevel === classLevel && (!lessonId || q.lessonId === lessonId)
  );
}
