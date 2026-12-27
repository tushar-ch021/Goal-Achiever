export interface StudyQuote {
  text: string;
  author: string;
}

const DAILY_QUOTES: StudyQuote[] = [
  { text: "Small daily improvements over time lead to decisive results.", author: "Anonymous" },
  { text: "We are what we repeatedly do. Excellence is a habit.", author: "Will Durant" },
  { text: "Consistency beats intensity when the horizon is long.", author: "Anonymous" },
  { text: "Focus on the next question, not the whole mountain.", author: "Anonymous" },
  { text: "Discipline is choosing what you want most over what you want now.", author: "Anonymous" },
  { text: "A clear mistake today is one mark saved on exam day.", author: "Anonymous" },
  { text: "Patience and repetition turn hard problems into routine.", author: "Anonymous" },
  { text: "Show up even on low-energy days; momentum keeps the chain alive.", author: "Anonymous" },
  { text: "Master the fundamentals and speed follows naturally.", author: "Anonymous" },
  { text: "Energy flows where attention goes.", author: "Anonymous" },
  { text: "Do the difficult thing first, while your mind is sharpest.", author: "Anonymous" },
  { text: "Progress is quiet until suddenly it isn't.", author: "Anonymous" },
  { text: "Review what you missed; that is where growth hides.", author: "Anonymous" },
  { text: "One honest hour of deep focus beats four distracted hours.", author: "Anonymous" },
  { text: "Build the routine so you don't have to negotiate with yourself.", author: "Anonymous" },
  { text: "Accuracy first, then rhythm, then speed.", author: "Anonymous" },
  { text: "You don't need a perfect day, only a completed checklist.", author: "Anonymous" },
  { text: "Every page finished reduces the weight of tomorrow.", author: "Anonymous" },
  { text: "Calm execution under pressure comes from calm practice daily.", author: "Anonymous" },
  { text: "Start before you feel ready.", author: "Anonymous" },
  { text: "Keep your desk clear, your target narrow, and your timer running.", author: "Anonymous" },
  { text: "What gets measured and reviewed gets improved.", author: "Anonymous" },
  { text: "Rest is part of preparation; quit scrolling, sleep well.", author: "Anonymous" },
  { text: "Never break the chain twice.", author: "Anonymous" },
  { text: "Solve it slowly enough to understand why it works.", author: "Anonymous" },
  { text: "Confidence is earned through completed reps.", author: "Anonymous" },
  { text: "Hard concepts yield to patient pencil work.", author: "Anonymous" },
  { text: "Finish today's plan before planning tomorrow's ambitions.", author: "Anonymous" },
  { text: "Let your notes be short and your practice volume steady.", author: "Anonymous" },
  { text: "The gap between wishing and scoring is daily execution.", author: "Anonymous" },
  { text: "End the day knowing you gave it an honest effort.", author: "Anonymous" },
];

export function getDailyQuote(dateKey: string): StudyQuote {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return DAILY_QUOTES[hash % DAILY_QUOTES.length];
}
