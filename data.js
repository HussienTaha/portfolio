/* ============================================================
   data.js — single source of truth
   Both modes (IDE + Docs) render from these values.
   Loaded as a classic script: these top-level consts are
   available to app.js (shared global lexical scope).
   ============================================================ */

const PROFILE = {
  name: "Hussein Taha",
  fullName: "Hussein Taha Hussein Ismail",
  title: "Full Stack Developer",
  location: "Cairo, Egypt",
  email: "hussien212258@gmail.com",
  phone: "+20 155 634 4022",
  github: "https://github.com/HussienTaha",
  githubUser: "HussienTaha",
  linkedin: "https://www.linkedin.com/in/hussien-taha-99ba24386",
  followers: 11,
  following: 9,
  achievement: "Pull Shark",
  version: "v2026.1",
  resume: "Hussein Taha CV.pdf",
  logo: "logo.jfif",
  availability: "Available for work",
  summary:
    "Results-driven Full Stack Developer with 3 years of experience in tech, including professional experience in the Information Systems Branch of the Egyptian Naval Forces and end-to-end freelance delivery. Specializing in building scalable web applications, robust APIs, and responsive user interfaces with TypeScript, React, Next.js (Front-End), and NestJS (Back-End). Hands-on with relational (PostgreSQL, MySQL) and non-relational (MongoDB) databases, RESTful APIs, GraphQL, and real-time features. Passionate about writing clean, efficient code and delivering high-quality, performance-optimized solutions. Also experienced in AI-assisted development, directing AI coding agents for scaffolding, debugging and code review while owning the architecture and final code quality.",
};

const SKILLS = [
  { key: "languages", group: "Languages", items: ["TypeScript", "JavaScript", "Python", "Java", "C#"] },
  { key: "frontend", group: "Front-End", items: ["React", "Next.js", "HTML5", "CSS3", "SASS", "Bootstrap", "Tailwind CSS"] },
  { key: "backend", group: "Back-End", items: ["Node.js", "Express.js", "NestJS", "REST APIs", "GraphQL", "Socket.IO"] },
  { key: "databases", group: "Databases", items: ["MongoDB", "MySQL", "PostgreSQL"] },
  { key: "tools", group: "Tools & Platforms", items: ["Git", "Docker", "Postman", "VS Code", "AWS", "Firebase", "CI/CD", "AI Coding Agents"] },
];

const EXPERIENCE = [
  {
    title: "Freelance Full Stack Developer",
    location: "Cairo, Egypt",
    period: "2024 — Present",
    points: [
      "Developed end-to-end web applications using TypeScript, Next.js (front-end), and NestJS (back-end).",
      "Designed and implemented RESTful APIs and GraphQL endpoints.",
      "Built responsive, accessible user interfaces using React, Next.js, Bootstrap, and Tailwind CSS.",
      "Modeled database schemas and optimized queries using MongoDB, MySQL, and PostgreSQL.",
      "Managed full project lifecycles independently, ensuring timely delivery and client satisfaction.",
    ],
  },
  {
    title: "Full-Stack Developer",
    location: "Information Systems Branch, Egyptian Naval Forces",
    period: "2026 — 2027",
    points: [
      "Developed internal full-stack applications for the Egyptian Naval Forces information systems.",
      "Collaborated with cross-functional teams to deliver secure, high-performance solutions.",
      "Maintained and enhanced existing systems, ensuring reliability and compliance."
    ]
  }
];

const EDUCATION = [
  {
    degree: "B.Sc. in Software Engineering",
    org: "Faculty of Computers & Information, Assiut University, Department of Software Engineering",
    period: "Graduated 2025",
    grade: "Grade: Very Good",
  },
  {
    degree: "Full Stack Development Course",
    org: "Route Academy",
    period: "Diploma",
    grade: "",
  },
];

const LANGUAGES = [
  { name: "Arabic", level: "Native" },
  { name: "English", level: "Fluent" },
];

/* Featured projects — rendered as cards (Docs) and files (IDE),
   and starred in the Website mode repo grid. Strongest first. */
const PROJECTS = [
  {
    name: "mat3my",
    repo: "mat3my",
    language: "TypeScript",
    tech: ["React", "TypeScript", "Tailwind CSS", "Node.js", "Express", "PostgreSQL", "Prisma", "Socket.IO"],
    description:
      "Latest project — Mat3my, a complete full-stack restaurant system: each table has its own QR code and, once the session is opened, customers order from their phones through a menu in 5 languages with per-item ingredient customization. Orders go straight to a realtime Socket.IO kitchen display, customers track their order live, and the back office covers cashier invoices and shifts, day-by-day accounts, inventory with recipes, reports, and per-user section permissions.",
  },
  {
    name: "TaskFlow-jira",
    repo: "TaskFlow-jira",
    language: "TypeScript",
    tech: ["TypeScript", "Next.js", "NestJS"],
    description:
      "Full-stack, real-time task & team management system (Jira-style) — boards, teams and progress tracking that feels fast and organized, built with Next.js and NestJS.",
  },
  {
    name: "E-commerceApp-Nestjs",
    repo: "E-commerceApp-Nestjs",
    language: "TypeScript",
    tech: ["TypeScript", "NestJS", "MongoDB", "Stripe", "AWS S3", "Redis"],
    description:
      "Orderaty e-commerce platform backend — JWT authentication, role-based access control, Stripe payments, AWS S3 file storage and Redis caching in a clean, modular NestJS architecture.",
  },
  {
    name: "socialApp",
    repo: "socialApp",
    language: "TypeScript",
    tech: ["Node.js", "Express.js", "MongoDB", "GraphQL", "Socket.IO"],
    description:
      "Social networking platform — accounts, posts, likes, comments and live interaction, with GraphQL APIs and Socket.IO real-time features on a modular backend.",
  },
  {
    name: "Chat_Social_App",
    repo: "Chat_Social_App",
    language: "JavaScript",
    tech: ["JavaScript", "Socket.IO", "Node.js"],
    description:
      "Real-time social chatting app: connect with friends, create groups and conversations. Real-time messaging built with Socket.IO on client and server.",
  },
  {
    name: "FreshCart-E-commerce-App",
    repo: "FreshCart-E-commerce-App",
    language: "JavaScript",
    tech: ["JavaScript", "React", "Vite", "Tailwind CSS"],
    description:
      "Responsive e-commerce storefront with product listing, cart, checkout UI and secure login/signup, built with React, Vite and Tailwind CSS.",
  },
];

/* Smaller / practice repos shown compactly */
const ARCHIVE = [
  "Kalematy",
  "sarahaApp",
  "LibraryManagementSystem_Backend_Node.js",
  "nexori",
  "movies",
  "FoodDex",
  "game-project",
  "crudsystem",
  "weather",
  "loginsystem",
];

/* Every public GitHub repository, strongest first.
   Shown in full on the Website mode Projects section. */
const REPOS = [
  { name: "mat3my", language: "TypeScript", updated: "Dec 2026", description: "Latest project — Mat3my, a complete full-stack restaurant system: table QR ordering from the customer's phone after the session opens, a menu in 5 languages with ingredient customization, realtime Socket.IO kitchen display and live customer tracking, cashier invoices and shifts, daily accounts, inventory with recipes, reports and per-user permissions — React, TypeScript, Tailwind CSS, Node.js, Express, PostgreSQL, Prisma, Socket.IO." },
  { name: "TaskFlow-jira", language: "TypeScript", updated: "Aug 2026", description: "Full-stack, real-time task & team management system (Jira-style) — boards, teams and progress tracking with Next.js and NestJS." },
  { name: "E-commerceApp-Nestjs", language: "TypeScript", updated: "Jan 2026", description: "Orderaty e-commerce platform backend — JWT auth, role-based access, Stripe payments, AWS S3 storage and Redis caching in a modular NestJS architecture." },
  { name: "socialApp", language: "TypeScript", updated: "Nov 2025", description: "Social networking platform — accounts, posts, likes, comments and live interaction, with GraphQL and Socket.IO real-time features." },
  { name: "Chat_Social_App", language: "JavaScript", updated: "Nov 2025", description: "Real-time social chatting app: connect with friends, create groups and conversations — powered by Socket.IO on client and server." },
  { name: "FreshCart-E-commerce-App", language: "JavaScript", updated: "Feb 2025", description: "Responsive e-commerce storefront with product listing, cart, checkout UI and secure login/signup — React, Vite and Tailwind CSS." },
  { name: "Kalematy", language: "TypeScript", updated: "May 2026", description: "A content-driven TypeScript web application." },
  { name: "sarahaApp", language: "JavaScript", updated: "Nov 2025", description: "Anonymous messaging application (Saraha-style) with a simple, friendly flow." },
  { name: "LibraryManagementSystem_Backend_Node.js", language: "JavaScript", updated: "Sep 2025", description: "Node.js back-end for a library management system: books, members and borrowing workflows." },
  { name: "nexori", language: "JavaScript", updated: "Jul 2026", description: "A JavaScript web project." },
  { name: "movies", language: "JavaScript", updated: "Mar 2025", description: "A movie browsing app that lists and searches films from a public API." },
  { name: "FoodDex", language: "JavaScript", updated: "Feb 2025", description: "A food discovery / recipes application." },
  { name: "game-project", language: "JavaScript", updated: "Feb 2025", description: "An interactive browser game." },
  { name: "crudsystem", language: "JavaScript", updated: "Dec 2024", description: "A CRUD operations system demo (create, read, update, delete)." },
  { name: "weather", language: "JavaScript", updated: "Dec 2024", description: "A weather forecast web app." },
  { name: "loginsystem", language: "HTML", updated: "Dec 2024", description: "A login / authentication UI." },
];
