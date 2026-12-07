export const COMMON_BOOK_PRESETS = [
  { name: "Physics", icon: "⚛️", category: "Science" },
  { name: "Chemistry", icon: "🧪", category: "Science" },
  { name: "Biology", icon: "🧬", category: "Science" },
  { name: "Mathematics", icon: "📐", category: "Core" },
  { name: "History", icon: "🏛️", category: "Social" },
  { name: "Geography", icon: "🗺️", category: "Social" },
  { name: "Civics", icon: "⚖️", category: "Social" },
  { name: "Economics", icon: "📈", category: "Social" },
  { name: "Hindi", icon: "📖", category: "Language" },
  { name: "English", icon: "📘", category: "Language" },
  { name: "Sanskrit", icon: "📜", category: "Language" },
  { name: "EVS", icon: "🌿", category: "Junior" },
  { name: "Computer / IT", icon: "💻", category: "Technical" },
  { name: "General Knowledge (GK)", icon: "🧠", category: "General" },
  { name: "Drawing & Art", icon: "🎨", category: "Creative" },
  { name: "Moral Science", icon: "🕊️", category: "General" },
  { name: "Physical Education", icon: "🏃", category: "Sports" },
  { name: "Urdu", icon: "🕌", category: "Language" },
  { name: "Rhymes & Oral", icon: "🎵", category: "Junior" },
  { name: "Accountancy", icon: "📑", category: "Commerce" },
  { name: "Business Studies", icon: "💼", category: "Commerce" },
  { name: "Political Science", icon: "⚖️", category: "Arts" },
  { name: "Sociology", icon: "👥", category: "Arts" },
  { name: "Informatics Practices", icon: "🖥️", category: "Technical" },
];

export const PRESET_BOOK_BUNDLES = [
  {
    label: "🎓 Class 6–10 Complete Pack (Separate Subjects)",
    desc: "Physics, Chemistry, Biology, Math, History, Geography, Civics, Economics, Hindi, English, Sanskrit",
    books: ["Physics", "Chemistry", "Biology", "Mathematics", "History", "Geography", "Civics", "Economics", "Hindi", "English", "Sanskrit"],
  },
  {
    label: "⚡ Core Science + Math Pack",
    desc: "Physics, Chemistry, Biology, Mathematics, Computer / IT",
    books: ["Physics", "Chemistry", "Biology", "Mathematics", "Computer / IT"],
  },
  {
    label: "🏛️ Social Studies Separate Pack",
    desc: "History, Geography, Civics, Economics",
    books: ["History", "Geography", "Civics", "Economics"],
  },
  {
    label: "📚 Primary 1–5 Standard Pack",
    desc: "Hindi, English, Mathematics, EVS, Computer / IT, GK, Drawing & Art",
    books: ["Hindi", "English", "Mathematics", "EVS", "Computer / IT", "General Knowledge (GK)", "Drawing & Art"],
  },
  {
    label: "🎒 Nursery / KG Pack",
    desc: "Rhymes, Balgeet, Numbers, Art, GK",
    books: ["English Rhymes", "Hindi Balgeet", "Numbers & Maths", "Drawing & Art", "General Knowledge (GK)"],
  },
  {
    label: "🔬 Class 11–12 Science Pack",
    desc: "Physics, Chemistry, Mathematics, Biology, English, Computer / IT",
    books: ["Physics", "Chemistry", "Mathematics", "Biology", "English", "Computer / IT", "Physical Education"],
  },
  {
    label: "📊 Class 11–12 Commerce Pack",
    desc: "Accountancy, Business Studies, Economics, English, Mathematics, IP",
    books: ["Accountancy", "Business Studies", "Economics", "English", "Mathematics", "Informatics Practices"],
  },
  {
    label: "🎨 Class 11–12 Arts / Humanities Pack",
    desc: "History, Political Science, Geography, Economics, English, Hindi, Sociology",
    books: ["History", "Political Science", "Geography", "Economics", "English", "Hindi", "Sociology"],
  },
];
