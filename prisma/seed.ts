import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEMO_STUDENT = { email: "student@giki.edu.pk", password: "student123", name: "Demo Student" };
const SOCIETY_PASSWORD = "society123"; // every seeded society account: <slug>@giki.edu.pk

const slugify = (s: string) =>
  s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Build a Date at a Pakistan-time (UTC+5) wall-clock hour, `days` from today. */
function at(days: number, hour: number, minute = 0): Date {
  const pkt = new Date(Date.now() + 5 * 3600 * 1000);
  return new Date(Date.UTC(pkt.getUTCFullYear(), pkt.getUTCMonth(), pkt.getUTCDate() + days, hour - 5, minute));
}

// ---------------------------------------------------------------- Societies
// [shortName, name, category, affiliation, flagships, background]
type Soc = [string, string, string, string | null, string, string];
const E = "ENGINEERING", C = "COMPUTING_SCIENCE", A = "ARTS_MEDIA_COMMUNITY";

const SOCIETIES: Soc[] = [
  ["IET", "IET GIKI Chapter", E, "Institution of Engineering & Technology", "All-Pakistan Engineering Conference, All-Pakistan Business Festival, MATLAB/Simulink/SAP workshops",
    "Founded in 2005 to bridge academia and industry. Hosts the All-Pakistan Engineering Conference and Business Festival and runs software training in SAP, MATLAB, Simulink, Multisim and SolidWorks."],
  ["IEEE", "IEEE GIKI Student Branch", E, "IEEE", "Technical conferences, industrial study tours, IEEE Book Bank",
    "Electrical and electronic engineering branch that organizes technical conferences, advisory sessions and industrial study tours, and runs the IEEE Book Bank that lends textbooks to students for free."],
  ["ASME", "ASME GIKI Chapter", E, "American Society of Mechanical Engineers", "CAD/SolidWorks workshops, design seminars",
    "Supports mechanical engineering development through technical design seminars, CAD and SolidWorks workshops, and exposure to international engineering publications."],
  ["SMEP", "Society of Mechanical Engineers & Professionals", E, null, "Mechanical workshops, industrial liaison sessions",
    "Conducts hands-on mechanical workshops, industrial liaison sessions and applied engineering problem-solving events."],
  ["AIAA", "AIAA GIKI Chapter", E, "American Institute of Aeronautics & Astronautics", "National Design/Build/Fly, Team Invictus, Team Swift, Rocket Engineering Team",
    "Maintains a fleet of radio-controlled aircraft, runs aerospace workshops, hosts the National Design/Build/Fly contest and oversees Team Invictus, Team Swift and the Rocket Engineering Team."],
  ["AIChE", "AIChE GIKI Chapter", E, "American Institute of Chemical Engineers", "Technical courses, industrial visits, Team Chem-E-Car",
    "Builds links with the process industry through technical courses and industrial visits, and oversees Team Chem-E-Car."],
  ["ASM/TMS", "ASM / TMS GIKI Chapter", E, "ASM International / TMS", "All-Pakistan MatTech, Dean's Honour Roll ceremonies",
    "Promotes materials science and metallurgy through seminars, Dean's Honour Roll ceremonies and the annual All-Pakistan MatTech event."],
  ["ASHRAE", "ASHRAE GIKI Chapter", E, "ASHRAE", "ThermoCon, industry talks",
    "Introduces students to HVAC and sustainable thermal energy engineering through industry talks and the annual ThermoCon conference."],
  ["IMechE", "IMechE GIKI Chapter", E, "Institution of Mechanical Engineers", "Career readiness sessions, motorsport engineering",
    "Student-run professional society focused on engineering career readiness, design standards and motorsport engineering."],
  ["SPIE", "SPIE GIKI Chapter", E, "SPIE", "Technical workshops, industrial tours, Industrial Open House",
    "Recognized in 2010. Advances optics, photonics and instrumentation through technical workshops and industrial tours, and co-manages the annual Industrial Open House."],
  ["WES", "Women Engineering Society", E, null, "Mentorship and leadership forums",
    "Supports, mentors and advocates for female engineering students across academic, professional and leadership forums."],
  ["ACM", "ACM GIKI Student Chapter", C, "Association for Computing Machinery", "SoftCom, coding workshops, software house collaborations",
    "GIKI's oldest computing society. Organizes coding workshops and software house collaborations and hosts the annual All-Pakistan SoftCom, a student-run computing competition established in 2000."],
  ["Microsoft Club", "Microsoft Club GIKI", C, "ACM", "Micathon hackathon",
    "Computing club working with ACM that runs Micathon, a multi-day hackathon on collaborative coding, cloud and AI prototyping."],
  ["NETRONiX", "NETRONiX", C, null, "Shut-up N Play, Uber GameX, ICT industry seminars",
    "Operates and administers the campus-wide hostel network and promotes competitive esports through Shut-up N Play (SnP) and the All-Pakistan Uber GameX marathon."],
  ["Science Society", "GIKI Science Society", C, null, "All Pakistan Science Fair, Science Marathon, Astronomy Night, Quiz La' Cafe, Eureka",
    "Funds student scientific projects and hosts the All Pakistan Science Fair (APSF), Science Marathon, Astronomy Night, Science Kasoty, Quiz La' Cafe and Eureka."],
  ["GMS", "GIKI Mathematics Society", C, null, "Mathematical modeling and simulation events",
    "The first mathematics society at a Pakistani engineering institute. Promotes mathematical modeling, simulation skills and quantitative problem-solving."],
  ["WebTeam", "GIK WebTeam", C, null, "Campus web platforms",
    "Student engineering, design and multimedia team that develops and maintains digital platforms and event web infrastructure."],
  ["CDES", "Cultural, Dramatics & Entertainment Society", A, null, "Stage dramas, All-Pakistan Dramafest",
    "GIKI's oldest cultural society. Produces theatrical dramas, cultural showcases and All-Pakistan performing arts festivals."],
  ["Naqsh", "Naqsh Arts Society", A, null, "IRTIQA, Color Festival, Art Night, Mimes",
    "Promotes visual arts, design and fashion through the Color Festival, Art Night, Mimes, IRTIQA and the All Pakistan Arts & Fashion Festival."],
  ["Media Club", "GIKI Media Club", A, null, "All-Pakistan MediaFest, GIKI's Got Talent",
    "Photography, Vision and Desktop Publishing wings. Covers Convocation and Open House, produces GIKI's Got Talent and hosts the All-Pakistan MediaFest."],
  ["LDS", "Literary & Debating Society", A, null, "Open Mic Night, national parliamentary debating squads",
    "Trains competitive English and Urdu parliamentary debaters, hosts open mic nights and literary forums, and prepares squads for national and World Universities Debating Championships."],
  ["LES", "Leadership & Entrepreneurship Society", A, null, "ENOVATE, GIK Consulting Group",
    "Builds business acumen and startup readiness through the All-Pakistan ENOVATE convention and the GIK Consulting Group."],
  ["CBS", "Character Building Society", A, null, "TEDx GIKI, Master Chef GIKI",
    "Nurtures ethics, personal leadership and civic responsibility. Hosts TEDx GIKI and Master Chef GIKI."],
  ["Project Topi", "Project Topi", A, null, "Free schooling, medical and blood camps, micro-financing",
    "Student-run non-profit founded in 2000 that serves Topi and District Swabi through free schooling, medical and blood camps, micro-financing and family support."],
  ["SOPHEP", "SOPHEP", A, null, "SOPHEP Educational Expo",
    "Promotes access to higher education across Pakistan through mentorship drives and the annual SOPHEP Educational Expo."],
  ["AIESEC", "AIESEC in GIKI", A, "AIESEC Pakistan", "International volunteer and internship exchanges",
    "Official local chapter of AIESEC Pakistan, facilitating youth leadership development and international volunteer and internship exchanges."],
  ["Sports Society", "GIKI Sports Society (GSS)", A, null, "Campus leagues, inter-university fixtures",
    "Founding member of the inter-university sports association. Organizes indoor and outdoor campus leagues and fixtures against LUMS, FAST, Bahria, UOL and BNU."],
  ["Graduate Students Society", "Graduate Students Society (GSS)", A, null, "Research colloquia, faculty-student forums",
    "Supports MS and PhD scholars through research colloquia, faculty-student forums, recreational tours and semester sports galas."],
];

// ------------------------------------------------------------------- Events
type Past = { year: number; when: string; summary: string };
type Ev = {
  title: string; soc: string; day: number; h: number; m?: number; hours?: number; spanDays?: number;
  venue: string; cat: string; desc: string; past?: Past[];
};

const EVENTS: Ev[] = [
  { title: "Quiz La' Cafe", soc: "Science Society", day: 1, h: 20, hours: 2, venue: "Campus Cafe", cat: "COMPETITION",
    desc: "Team quiz night covering science, technology and general knowledge, hosted by the Science Society." },
  { title: "Technical Workshop on Rocketry", soc: "IET", day: 2, h: 15, hours: 3, venue: "FME Seminar Hall", cat: "WORKSHOP",
    desc: "Hands-on aerospace workshop introducing model rocket design, propulsion fundamentals, flight stability and aerodynamics, run with the GIKI Rocket Engineering Team.",
    past: [{ year: 2024, when: "Sep 20, 2024", summary: "Run by IET together with the GIKI Rocket Engineering Team; covered model rocket design, propulsion, flight stability and aerodynamics." }] },
  { title: "Shut-up N Play (SnP)", soc: "NETRONiX", day: 4, h: 18, hours: 5, venue: "Student Activity Center", cat: "COMPETITION",
    desc: "Intra-GIK e-gaming tournament bringing campus players together across multiplayer titles to build teamwork and strategic play.",
    past: [{ year: 2024, when: "Sep 13, 2024", summary: "Intra-GIK e-gaming tournament across multiple multiplayer titles." }] },
  { title: "SolidWorks Workshop", soc: "ASME", day: 6, h: 14, hours: 3, venue: "CAD Lab", cat: "WORKSHOP",
    desc: "Practical computer-aided design and simulation training that equips students with industry-standard mechanical modeling tools, with SMEP.",
    past: [{ year: 2024, when: "Oct 7 & Oct 14, 2024", summary: "Two-session SolidWorks and mechanical workshop series run by ASME and SMEP." }] },
  { title: "Astronomy Night", soc: "Science Society", day: 8, h: 21, hours: 3, venue: "Academic Block Lawn", cat: "SOCIAL",
    desc: "Evening of stargazing and short talks on astronomy under the Topi night sky." },
  { title: "Open Mic Night", soc: "LDS", day: 9, h: 19, hours: 2, venue: "Main Auditorium", cat: "CULTURAL",
    desc: "Open stage for spoken word, poetry, stand-up and storytelling in English and Urdu.",
    past: [{ year: 2025, when: "Feb 10-14, 2025", summary: "Held during LDS inductions week alongside parliamentary debating trials and spoken-word performances." }] },
  { title: "Inter-University Sports Fixtures", soc: "Sports Society", day: 10, h: 10, spanDays: 2, venue: "Sports Complex", cat: "SPORTS",
    desc: "Multi-sport tournament against leading Pakistani universities including LUMS, FAST, Bahria, UOL and BNU." },
  { title: "Art Night", soc: "Naqsh", day: 12, h: 19, hours: 3, venue: "Student Activity Center", cat: "CULTURAL",
    desc: "Live painting, sketching and design showcases from GIKI's student artists." },
  { title: "National Design/Build/Fly (DBF) Competition", soc: "AIAA", day: 15, h: 9, spanDays: 3, venue: "Campus Airstrip & Hangar", cat: "COMPETITION",
    desc: "National aerospace contest where student teams design, fabricate and flight-test radio-controlled aircraft against specific mission criteria.",
    past: [{ year: 2024, when: "Nov 29 - Dec 1, 2024", summary: "Three-day national contest hosted by the AIAA GIKI Chapter." }] },
  { title: "Blood Donation Camp", soc: "Project Topi", day: 18, h: 10, hours: 6, venue: "Medical Center Lawn", cat: "SOCIAL",
    desc: "Campus blood and medical camp run by Project Topi's student volunteers in support of the Topi and Swabi community." },
  { title: "ENOVATE (All-Pakistan)", soc: "LES", day: 21, h: 9, spanDays: 3, venue: "Main Auditorium", cat: "CONFERENCE",
    desc: "Three-day All-Pakistan entrepreneurship and innovation convention with startup pitch competitions, business case challenges and leadership panels.",
    past: [{ year: 2024, when: "Oct 18-20, 2024", summary: "Three-day All-Pakistan edition with startup pitches, business case challenges and leadership panels." }] },
  { title: "SoftCom (All-Pakistan Software Competition)", soc: "ACM", day: 35, h: 9, spanDays: 3, venue: "FCSE Labs & Auditorium", cat: "COMPETITION",
    desc: "Pakistan's flagship student-run computing competition, established in 2000, with algorithmic programming, software engineering tracks and industry networking.",
    past: [
      { year: 2025, when: "Jan 24-26, 2025", summary: "Three-day All-Pakistan edition hosted by the ACM GIKI Student Chapter." },
      { year: 2025, when: "Dec 19-21, 2025", summary: "Second edition of the 2025 academic year, again over three days." },
    ] },
  { title: "Science Marathon", soc: "Science Society", day: -52, h: 10, hours: 4, venue: "FES Lecture Theatre", cat: "COMPETITION",
    desc: "Intra-GIK scientific challenge testing analytical reasoning, applied physics, mathematics and rapid interdisciplinary problem-solving.",
    past: [{ year: 2024, when: "Sep 9, 2024", summary: "Intra-GIK edition testing analytical reasoning, applied physics and mathematics." }] },
  { title: "HUAWEI ICT Road Show Session", soc: "NETRONiX", day: -35, h: 11, hours: 2, venue: "Main Auditorium", cat: "ACADEMIC",
    desc: "Industry-academia seminar on advances in information and communication technologies, network infrastructure and ICT careers.",
    past: [{ year: 2024, when: "Oct 7, 2024", summary: "Seminar on ICT, network infrastructure and careers." }] },
];

// ------------------------------------------------------------------- Places
// Costs are PKR per person and distances are approximate. They are editable seed estimates.
type Pl = { name: string; kind: string; category: string; location: string; description: string;
  avg: number; min: number; max: number; km: number; mins?: number; tags: string };
const PLACES: Pl[] = [
  { name: "Campus Cafe", kind: "DINE", category: "Cafe & snacks", location: "GIKI campus", description: "Walkable on-campus cafe for coffee, fast food, shakes and group hangouts.", avg: 350, min: 150, max: 600, km: 0.3, mins: 45, tags: "cafe,snacks,fast food,on-campus,budget" },
  { name: "Campus Restaurants Area", kind: "DINE", category: "Desi & mixed", location: "GIKI campus", description: "Cluster of on-campus restaurants for full meals: biryani, karahi, rolls and burgers.", avg: 550, min: 300, max: 900, km: 0.4, mins: 60, tags: "desi,biryani,karahi,on-campus,dinner" },
  { name: "Raju's", kind: "DINE", category: "Local eatery", location: "Near the campus gate", description: "Popular local eatery close to the gate for quick, cheap meals and chai.", avg: 300, min: 150, max: 500, km: 1.0, mins: 40, tags: "local,budget,chai,quick" },
  { name: "Ayan's", kind: "DINE", category: "Local eatery", location: "Near the campus gate", description: "Student-favourite local spot for filling meals at gate-side prices.", avg: 350, min: 200, max: 550, km: 1.5, mins: 40, tags: "local,budget,desi,quick" },
  { name: "Topi Bazaar Chapli Kabab", kind: "DINE", category: "Pashtun BBQ", location: "Topi bazaar", description: "Chapli kabab, tikka and naan in Topi's main bazaar; a classic off-campus dinner run.", avg: 650, min: 400, max: 1000, km: 6, mins: 90, tags: "bbq,chapli kabab,topi,dinner" },
  { name: "Ghazi Fish & Karahi", kind: "DINE", category: "Fish & karahi", location: "Ghazi", description: "Fresh river fish and karahi in Ghazi, good for a group dinner outing.", avg: 950, min: 700, max: 1400, km: 14, mins: 120, tags: "fish,karahi,ghazi,group,dinner" },
  { name: "Campus Hill Hike", kind: "TRIP", category: "Nature & hiking", location: "Hills around GIKI", description: "Short guided or self-paced hill walk with views over the campus and Tarbela lake.", avg: 100, min: 0, max: 300, km: 0.5, mins: 150, tags: "hike,free,sunset,nature,on-campus" },
  { name: "Topi Bazaar Evening Walk", kind: "TRIP", category: "Bazaar & street food", location: "Topi", description: "Wander the bazaar, pick up snacks and sweets, and get back before curfew.", avg: 500, min: 250, max: 900, km: 6, mins: 120, tags: "bazaar,street food,topi,short" },
  { name: "Ghazi Lakeside", kind: "TRIP", category: "Lakeside & scenery", location: "Ghazi", description: "Scenic water-side stop near Ghazi; pairs well with a fish dinner.", avg: 1200, min: 800, max: 1800, km: 14, mins: 180, tags: "lake,scenic,ghazi,photos,group" },
  { name: "Tarbela Dam Viewpoint", kind: "TRIP", category: "Landmark & day trip", location: "Tarbela", description: "One of the world's largest earth-filled dams; viewpoint and lake views for a half-day trip.", avg: 1800, min: 1200, max: 2800, km: 22, mins: 240, tags: "dam,landmark,day trip,photos,tarbela" },
  { name: "Swabi Viewpoint & Bazaar", kind: "TRIP", category: "City outing", location: "Swabi", description: "Half-day city outing with viewpoint stops, shopping and a local lunch.", avg: 1600, min: 1000, max: 2500, km: 25, mins: 300, tags: "swabi,city,shopping,day trip" },
];

// ----------------------------------------------------------------- Expenses
function seededRandom(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function buildExpenses(userId: string) {
  const rand = seededRandom(2024332);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const rows: { userId: string; category: string; amount: number; note: string; placeName: string | null; spentAt: Date }[] = [];
  for (let d = 0; d < 30; d++) {
    const day = -d;
    if (rand() < 0.55) rows.push({ userId, category: "CAMPUS_CAFE", amount: pick([150, 200, 250, 350, 420, 500]), note: pick(["Coffee and fries", "Shake", "Late-night snack", "Sandwich"]), placeName: "Campus Cafe", spentAt: at(day, pick([13, 16, 21]), 15) });
    if (rand() < 0.25) rows.push({ userId, category: "CAMPUS_RESTAURANT", amount: pick([450, 600, 700, 850]), note: pick(["Biryani", "Karahi with friends", "Burger meal"]), placeName: "Campus Restaurants Area", spentAt: at(day, 20, 0) });
    if (rand() < 0.35) rows.push({ userId, category: "MESS", amount: pick([80, 120, 200, 250]), note: pick(["Mess extras", "Guest meal", "Extra dessert"]), placeName: null, spentAt: at(day, 13, 0) });
    if (d % 10 === 4) rows.push({ userId, category: "TRIP_OUTING", amount: pick([800, 1500, 2200]), note: pick(["Topi bazaar trip", "Ghazi dinner outing", "Tarbela day trip"]), placeName: null, spentAt: at(day, 17, 0) });
  }
  return rows;
}

// --------------------------------------------------------------------- Main
async function main() {
  console.log("Seeding Gikronicles database...");
  await prisma.expense.deleteMany();
  await prisma.event.deleteMany();
  await prisma.society.deleteMany();
  await prisma.user.deleteMany();
  await prisma.place.deleteMany();

  const studentHash = bcrypt.hashSync(DEMO_STUDENT.password, 10);
  const societyHash = bcrypt.hashSync(SOCIETY_PASSWORD, 10);

  const student = await prisma.user.create({
    data: { email: DEMO_STUDENT.email, name: DEMO_STUDENT.name, passwordHash: studentHash, role: "STUDENT" },
  });

  const societyByShort = new Map<string, { id: string; background: string }>();
  for (const [shortName, name, category, affiliation, flagships, background] of SOCIETIES) {
    const slug = slugify(shortName);
    const society = await prisma.society.create({
      data: {
        name, shortName, slug, category, affiliation, flagships, background,
        user: { create: { email: `${slug}@giki.edu.pk`, name, passwordHash: societyHash, role: "SOCIETY" } },
      },
    });
    societyByShort.set(shortName, { id: society.id, background });
  }

  for (const ev of EVENTS) {
    const soc = societyByShort.get(ev.soc);
    if (!soc) throw new Error(`Unknown society in seed: ${ev.soc}`);
    const startsAt = at(ev.day, ev.h, ev.m ?? 0);
    const endsAt = ev.spanDays ? at(ev.day + ev.spanDays - 1, 17) : new Date(startsAt.getTime() + (ev.hours ?? 2) * 3600 * 1000);
    await prisma.event.create({
      data: {
        title: ev.title, societyId: soc.id, startsAt, endsAt, venue: ev.venue, category: ev.cat,
        description: ev.desc, pastEditions: JSON.stringify(ev.past ?? []), societyBackground: soc.background,
      },
    });
  }

  for (const p of PLACES) {
    await prisma.place.create({
      data: { name: p.name, kind: p.kind, category: p.category, location: p.location, description: p.description,
        avgCost: p.avg, minCost: p.min, maxCost: p.max, distanceKm: p.km, durationMinutes: p.mins ?? null, tags: p.tags },
    });
  }

  await prisma.expense.createMany({ data: buildExpenses(student.id) });

  const counts = await Promise.all([prisma.user.count(), prisma.society.count(), prisma.event.count(), prisma.place.count(), prisma.expense.count()]);
  console.log(`Done: ${counts[0]} users, ${counts[1]} societies, ${counts[2]} events, ${counts[3]} places, ${counts[4]} expenses.`);
  console.log(`Student login:  ${DEMO_STUDENT.email} / ${DEMO_STUDENT.password}`);
  console.log(`Society login:  acm@giki.edu.pk / ${SOCIETY_PASSWORD}  (any <slug>@giki.edu.pk works)`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
