/* ============================================================
   app.js — dual-mode portfolio engine (vanilla JS)
   Modes: "IDE" (VS Code-style) + "Docs" (UI library docs).
   Content is rendered from data.js (single source of truth).
   ============================================================ */

(function () {
  "use strict";

  /* ------------------------------------------------------------
     State
     ------------------------------------------------------------ */
  let currentMode = "ide";
  let currentPage = "introduction";
  let activePath = null;
  let openTabs = [];
  let viewMode = "code"; // code | preview | split
  let tocObserver = null;

  let PALETTE_CMDS = [];
  let paletteFiltered = [];
  let paletteSel = 0;

  /* ------------------------------------------------------------
     Tiny utilities
     ------------------------------------------------------------ */
  const byId = (id) => document.getElementById(id);
  const RESUME_URL = encodeURI(PROFILE.resume);

  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v === null ? d : v;
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v);
      } catch (e) {}
    },
  };

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function slug(s) {
    return String(s)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
  }

  const gh = (repo) => PROFILE.github + "/" + repo;

  function fileIcon(lang) {
    if (lang === "jsx") return { cls: "ico-jsx", txt: "⚛" };
    if (lang === "json") return { cls: "ico-json", txt: "{}" };
    if (lang === "md") return { cls: "ico-md", txt: "#" };
    return { cls: "", txt: "▤" };
  }

  /* ------------------------------------------------------------
     Lightweight syntax highlighter (no dependencies)
     Single-pass tokenizer -> escaped, span-wrapped HTML.
     ------------------------------------------------------------ */
  const TOKEN = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|(`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(import|from|export|default|function|return|const|let|var|new|await|async|if|else|for|while|class|extends|typeof|of|in|null|true|false|this|void)\b|(\b\d+(?:\.\d+)?\b)|(<\/?[A-Za-z][A-Za-z0-9.]*|\/?>)/g;

  function highlight(code) {
    let out = "";
    let last = 0;
    let m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(code))) {
      out += escapeHtml(code.slice(last, m.index));
      let cls = "";
      if (m[1]) cls = "tk-com";
      else if (m[2]) cls = "tk-str";
      else if (m[3]) cls = "tk-kw";
      else if (m[4]) cls = "tk-num";
      else if (m[5]) cls = "tk-tag";
      out += '<span class="' + cls + '">' + escapeHtml(m[0]) + "</span>";
      last = m.index + m[0].length;
    }
    out += escapeHtml(code.slice(last));
    return out;
  }

  function codeBlock(code, lang) {
    const src = code.replace(/\n+$/, "");
    const lines = src.split("\n");
    const gutter = lines.map((_, i) => i + 1).join("\n");
    const body = lang === "md" ? escapeHtml(src) : highlight(src);
    return (
      '<div class="code-wrap"><div class="code-scroll">' +
      '<pre class="code-gutter">' +
      gutter +
      "</pre>" +
      '<pre class="code-body"><code>' +
      body +
      "</code></pre>" +
      "</div></div>"
    );
  }

  /* ------------------------------------------------------------
     Section builders — rendered previews (theme-adaptive).
     Reused by IDE previews and the Docs component demos.
     ------------------------------------------------------------ */
  function buildHero() {
    return `
      <section class="preview-section" style="padding:56px 24px;text-align:center">
        <span style="display:inline-flex;align-items:center;gap:8px;border:1px solid rgba(16,185,129,.4);background:rgba(16,185,129,.1);color:#10b981;border-radius:999px;padding:5px 12px;font-size:12px;font-weight:600">
          <span style="width:8px;height:8px;border-radius:50%;background:#10b981" class="animate-pulse"></span> ${PROFILE.availability}
        </span>
        <h1 style="margin:22px 0 0;font-size:clamp(32px,5vw,52px);font-weight:800;letter-spacing:-.02em">${PROFILE.name}</h1>
        <p style="margin:12px 0 0;font-size:18px;color:var(--muted)">${PROFILE.title} · ${PROFILE.location}</p>
        <div style="margin-top:26px;display:flex;flex-wrap:wrap;gap:12px;justify-content:center">
          <a href="#" data-goto="projects" style="border-radius:10px;background:var(--accent);color:#fff;padding:11px 20px;font-size:14px;font-weight:600;text-decoration:none">View projects</a>
          <a href="${RESUME_URL}" download style="border-radius:10px;border:1px solid var(--border);padding:11px 20px;font-size:14px;font-weight:600;text-decoration:none;color:var(--fg)">Download résumé</a>
        </div>
      </section>`;
  }

  function buildAbout() {
    const stack = ["TypeScript", "React", "Next.js", "NestJS", "Node.js", "Tailwind CSS"];
    return `
      <section class="preview-section" style="padding:40px 24px;max-width:680px;margin:0 auto">
        <h2 style="font-size:24px;font-weight:800;margin:0">About me</h2>
        <p style="margin:16px 0 0;line-height:1.7;color:var(--muted)">${PROFILE.summary}</p>
        <ul style="margin:20px 0 0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:8px">
          ${stack.map((t) => `<li class="chip">${t}</li>`).join("")}
        </ul>
      </section>`;
  }

  function buildSkills() {
    return `
      <section class="preview-section" style="padding:40px 24px;max-width:820px;margin:0 auto">
        <h2 style="font-size:24px;font-weight:800;margin:0 0 20px">Tech stack</h2>
        <div style="display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">
          ${SKILLS.map(
            (g) => `
            <div style="border:1px solid var(--border);border-radius:14px;padding:16px;background:var(--card)">
              <h3 style="margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--accent)">${g.group}</h3>
              <ul style="margin:12px 0 0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:8px">
                ${g.items.map((i) => `<li class="chip">${i}</li>`).join("")}
              </ul>
            </div>`
          ).join("")}
        </div>
      </section>`;
  }

  function buildExperience() {
    return `
      <section class="preview-section" style="padding:40px 24px;max-width:760px;margin:0 auto">
        <h2 style="font-size:24px;font-weight:800;margin:0 0 20px">Experience</h2>
        <div style="display:flex;flex-direction:column;gap:18px">
          ${EXPERIENCE.map(
            (r) => `
            <article style="border:1px solid var(--border);border-radius:14px;padding:18px;background:var(--card)">
              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:baseline">
                <h3 style="margin:0;font-weight:700">${r.title}</h3>
                <span style="font-size:12px;color:var(--muted)">${r.period}</span>
              </div>
              <p style="margin:4px 0 0;font-size:13px;color:var(--muted)">${r.location}</p>
              <ul style="margin:12px 0 0;padding-left:18px;line-height:1.7;font-size:14px;color:var(--muted)">
                ${r.points.map((p) => `<li>${p}</li>`).join("")}
              </ul>
            </article>`
          ).join("")}
        </div>
      </section>`;
  }

  function projectCards(filter) {
    const list =
      !filter || filter === "All"
        ? PROJECTS
        : PROJECTS.filter((p) => p.language === filter);
    return list
      .map(
        (p) => `
        <a href="${gh(p.repo)}" target="_blank" rel="noreferrer" class="proj-card" style="display:block;border:1px solid var(--border);border-radius:14px;padding:18px;background:var(--card);text-decoration:none;color:var(--fg);transition:border-color .15s,transform .15s">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
            <h3 style="margin:0;font-weight:700;font-size:15px">${p.name}</h3>
            <span style="color:var(--muted)">↗</span>
          </div>
          <p style="margin:8px 0 0;font-size:13px;line-height:1.6;color:var(--muted)">${p.description}</p>
          <div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:6px">
            ${p.tech.map((t) => `<span class="chip chip-sm">${t}</span>`).join("")}
          </div>
        </a>`
      )
      .join("");
  }

  function buildProjects() {
    return `
      <section class="preview-section" style="padding:40px 24px;max-width:900px;margin:0 auto">
        <h2 style="font-size:24px;font-weight:800;margin:0 0 20px">Projects</h2>
        <div style="display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">
          ${projectCards("All")}
        </div>
      </section>`;
  }

  function buildContact() {
    return `
      <section class="preview-section" style="padding:48px 24px;text-align:center;max-width:560px;margin:0 auto">
        <h2 style="font-size:24px;font-weight:800;margin:0">Get in touch</h2>
        <p style="margin:12px 0 0;color:var(--muted)">Fastest way to reach me is email — I usually reply within a day.</p>
        <a href="mailto:${PROFILE.email}" style="display:inline-block;margin-top:22px;border-radius:10px;background:var(--accent);color:#fff;padding:12px 22px;font-weight:600;text-decoration:none">${PROFILE.email}</a>
        <div style="margin-top:18px;display:flex;gap:16px;justify-content:center;font-size:14px">
          <a class="link" href="${PROFILE.github}" target="_blank" rel="noreferrer">GitHub</a>
          <a class="link" href="${PROFILE.linkedin}" target="_blank" rel="noreferrer">LinkedIn</a>
        </div>
      </section>`;
  }

  function buildAppPreview() {
    return `<div>${buildHero()}${buildAbout()}${buildSkills()}${buildExperience()}${buildProjects()}${buildContact()}</div>`;
  }

  function buildPackagePreview() {
    return `
      <section class="preview-section" style="padding:40px 24px;max-width:460px;margin:0 auto">
        <div style="border:1px solid var(--border);border-radius:16px;padding:22px;background:var(--card)">
          <div style="display:flex;align-items:center;gap:12px">
            <div style="width:44px;height:44px;border-radius:12px;background:var(--accent);color:#fff;display:grid;place-items:center;font-weight:800;font-size:20px">H</div>
            <div>
              <h3 style="margin:0;font-weight:700">hussein-taha-portfolio</h3>
              <p style="margin:2px 0 0;font-size:12px;color:var(--muted)">${PROFILE.version} · MIT</p>
            </div>
          </div>
          <p style="margin:16px 0 0;font-size:14px;color:var(--muted)">Full Stack Developer — TypeScript, React, Next.js, NestJS</p>
          <div style="margin-top:16px;display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px">
            <div class="chip" style="justify-content:center">react ^18.3</div>
            <div class="chip" style="justify-content:center">react-dom ^18.3</div>
            <div class="chip" style="justify-content:center">tailwindcss ^3.4</div>
            <div class="chip" style="justify-content:center">vite ^5.4</div>
          </div>
        </div>
      </section>`;
  }

  function buildReadmePreview() {
    return `
      <section class="preview-section prose-docs" style="padding:40px 24px;max-width:680px;margin:0 auto">
        <h1 style="font-size:28px">Hussein Taha — Portfolio</h1>
        <p>Full Stack Developer based in ${PROFILE.location} with 3 years of experience in tech. Building scalable web apps with TypeScript, React, Next.js and NestJS, relational &amp; non-relational databases, and AI-assisted development.</p>
        <h2>Run locally</h2>
        <div class="codecard"><span class="cmd-prompt">$</span> npm install
<span class="cmd-prompt">$</span> npm run dev</div>
        <h2>Contact</h2>
        <ul>
          <li>Email: ${PROFILE.email}</li>
          <li>GitHub: ${PROFILE.github}</li>
          <li>LinkedIn: ${PROFILE.linkedin}</li>
        </ul>
      </section>`;
  }

  const PREVIEWS = {
    hero: buildHero,
    about: buildAbout,
    skills: buildSkills,
    experience: buildExperience,
    projects: buildProjects,
    contact: buildContact,
    app: buildAppPreview,
    pkg: buildPackagePreview,
    readme: buildReadmePreview,
  };

  /* ------------------------------------------------------------
     Virtual project files (the "source code" shown in IDE mode).
     NOTE: these code strings intentionally avoid backticks and
     ${ } so they can live safely inside template literals.
     ------------------------------------------------------------ */
  const USAGE_SNIPPET =
`import { Hussein } from "hussein-taha";

export default function Team() {
  return (
    <Hussein
      role="Full Stack Developer"
      stack={["TypeScript", "React", "Next.js", "NestJS"]}
      location="Cairo, Egypt"
      available
    />
  );
}`;

  const FILES = {
    "src/components/Hero.jsx": {
      name: "Hero.jsx",
      lang: "jsx",
      preview: "hero",
      code:
`export default function Hero() {
  const profile = {
    name: "Hussein Taha",
    role: "Full Stack Developer",
    location: "Cairo, Egypt",
    available: true,
  };

  return (
    <section id="hero" className="hero">
      {profile.available && <span className="badge">Available for work</span>}
      <h1 className="title">{profile.name}</h1>
      <p className="subtitle">{profile.role} — {profile.location}</p>
      <div className="cta">
        <a href="#projects">View projects</a>
        <a href="/resume.pdf" download>Download résumé</a>
      </div>
    </section>
  );
}`,
    },
    "src/components/About.jsx": {
      name: "About.jsx",
      lang: "jsx",
      preview: "about",
      code:
`export default function About() {
  const dev = {
    name: "Hussein Taha",
    role: "Full Stack Developer",
    stack: ["TypeScript", "React", "Next.js", "NestJS"],
  };

  return (
    <section id="about" className="about">
      <h2>About me</h2>
      <p>
        Results-driven Full Stack Developer with 3 years of experience in tech, including professional experience in the Information Systems Branch of the Egyptian Naval Forces and end-to-end freelance delivery. I build scalable web applications, robust APIs, and responsive interfaces with relational and non-relational databases — and I work effectively with AI coding agents while owning architecture and code quality.
      </p>
      <ul className="chips">
        {dev.stack.map((tech) => (
          <li key={tech} className="chip">{tech}</li>
        ))}
      </ul>
    </section>
  );
}`,
    },
    "src/components/Skills.jsx": {
      name: "Skills.jsx",
      lang: "jsx",
      preview: "skills",
      code:
`const SKILLS = {
  languages: ["TypeScript", "JavaScript", "Python", "Java", "C#"],
  frontend: ["React", "Next.js", "HTML5", "CSS3", "SASS", "Bootstrap", "Tailwind CSS"],
  backend: ["Node.js", "Express.js", "NestJS"],
  databases: ["MongoDB", "MySQL", "PostgreSQL"],
  tools: ["Git", "Docker", "Postman", "VS Code", "AWS", "Firebase", "CI/CD"],
};

export default function Skills() {
  return (
    <section id="skills" className="skills">
      <h2>Tech stack</h2>
      {Object.entries(SKILLS).map(([group, items]) => (
        <div key={group} className="skill-group">
          <h3>{group}</h3>
          <ul>
            {items.map((s) => (
              <li key={s} className="chip">{s}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}`,
    },
    "src/components/Experience.jsx": {
      name: "Experience.jsx",
      lang: "jsx",
      preview: "experience",
      code:
`const roles = [
  {
    title: "Freelance Full Stack Developer",
    location: "Cairo, Egypt",
    period: "2024 — Present",
    points: [
      "Built end-to-end apps with Next.js (front-end) and NestJS (back-end).",
      "Designed RESTful APIs and GraphQL endpoints.",
      "Crafted responsive, accessible UIs with React and Tailwind CSS.",
      "Modeled schemas and optimized queries on MongoDB and MySQL.",
      "Owned full project lifecycles with on-time delivery.",
    ],
  },
];

export default function Experience() {
  return (
    <section id="experience" className="experience">
      <h2>Experience</h2>
      {roles.map((role) => (
        <article key={role.title} className="role">
          <h3>{role.title}</h3>
          <p className="meta">{role.location} — {role.period}</p>
          <ul>
            {role.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  );
}`,
    },
    "src/components/Projects.jsx": {
      name: "Projects.jsx",
      lang: "jsx",
      preview: "projects",
      code:
`const USER = "HussienTaha";

const projects = [
  { name: "TaskFlow-jira", tech: ["TypeScript", "Next.js", "NestJS"], desc: "Real-time task & team management, Jira-style." },
  { name: "Chat_Social_App", tech: ["JavaScript", "Socket.IO"], desc: "Real-time social chat with friends & groups." },
  { name: "E-commerceApp-Nestjs", tech: ["TypeScript", "NestJS"], desc: "E-commerce app with a NestJS back-end." },
  { name: "Kalematy", tech: ["TypeScript"], desc: "A content-driven TypeScript web app." },
  { name: "sarahaApp", tech: ["JavaScript"], desc: "Anonymous messaging app." },
  { name: "FreshCart-E-commerce-App", tech: ["JavaScript"], desc: "E-commerce storefront UI." },
];

export default function Projects() {
  return (
    <section id="projects" className="projects">
      <h2>Projects</h2>
      <div className="grid">
        {projects.map((p) => (
          <a
            key={p.name}
            className="card"
            href={"https://github.com/" + USER + "/" + p.name}
            target="_blank"
            rel="noreferrer"
          >
            <h3>{p.name}</h3>
            <p>{p.desc}</p>
            <ul>
              {p.tech.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </a>
        ))}
      </div>
    </section>
  );
}`,
    },
    "src/components/Contact.jsx": {
      name: "Contact.jsx",
      lang: "jsx",
      preview: "contact",
      code:
`export default function Contact() {
  const contact = {
    email: "hussien212258@gmail.com",
    phone: "+20 155 634 4022",
    github: "https://github.com/HussienTaha",
    linkedin: "https://www.linkedin.com/in/hussien-taha-99ba24386",
  };

  return (
    <section id="contact" className="contact">
      <h2>Get in touch</h2>
      <p>Fastest way to reach me is email — I usually reply within a day.</p>
      <a className="btn" href={"mailto:" + contact.email}>
        {contact.email}
      </a>
      <div className="socials">
        <a href={contact.github}>GitHub</a>
        <a href={contact.linkedin}>LinkedIn</a>
      </div>
    </section>
  );
}`,
    },
    "src/App.jsx": {
      name: "App.jsx",
      lang: "jsx",
      preview: "app",
      code:
`import Hero from "./components/Hero";
import About from "./components/About";
import Skills from "./components/Skills";
import Experience from "./components/Experience";
import Projects from "./components/Projects";
import Contact from "./components/Contact";

export default function App() {
  return (
    <main className="portfolio">
      <Hero />
      <About />
      <Skills />
      <Experience />
      <Projects />
      <Contact />
    </main>
  );
}`,
    },
    "src/main.jsx": {
      name: "main.jsx",
      lang: "jsx",
      preview: "app",
      code:
`import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

const root = ReactDOM.createRoot(document.getElementById("root"));

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);`,
    },
    "package.json": {
      name: "package.json",
      lang: "json",
      preview: "pkg",
      code:
`{
  "name": "hussein-taha-portfolio",
  "version": "2025.1.0",
  "private": true,
  "author": "Hussein Taha <hussien212258@gmail.com>",
  "description": "Full Stack Developer — TypeScript, React, Next.js, NestJS",
  "homepage": "https://github.com/HussienTaha",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "tailwindcss": "^3.4.10",
    "vite": "^5.4.2"
  }
}`,
    },
    "README.md": {
      name: "README.md",
      lang: "md",
      preview: "readme",
      code:
`# Hussein Taha — Portfolio

Full Stack Developer based in Cairo, Egypt.
Building scalable web apps with TypeScript, React, Next.js and NestJS.

## Run locally

    npm install
    npm run dev

## Contact

- Email: hussien212258@gmail.com
- GitHub: https://github.com/HussienTaha
- LinkedIn: https://www.linkedin.com/in/hussien-taha-99ba24386

Tip: use the "IDE / Docs" switch (top-right) to change how you read this portfolio.`,
    },
  };

  const TREE = [
    {
      type: "folder",
      name: "src",
      open: true,
      children: [
        {
          type: "folder",
          name: "components",
          open: true,
          children: [
            { type: "file", path: "src/components/Hero.jsx" },
            { type: "file", path: "src/components/About.jsx" },
            { type: "file", path: "src/components/Skills.jsx" },
            { type: "file", path: "src/components/Experience.jsx" },
            { type: "file", path: "src/components/Projects.jsx" },
            { type: "file", path: "src/components/Contact.jsx" },
          ],
        },
        { type: "file", path: "src/App.jsx" },
        { type: "file", path: "src/main.jsx" },
      ],
    },
    { type: "file", path: "package.json" },
    { type: "file", path: "README.md" },
  ];

  /* ============================================================
     IDE MODE
     ============================================================ */
  function renderIDE() {
    byId("ide-root").innerHTML = `
    <div class="ide-window">
      <div class="ide-titlebar">
        <div class="ide-traffic"><span class="dot red"></span><span class="dot yellow"></span><span class="dot green"></span></div>
        <button class="ide-menu-btn" id="ide-drawer-btn" aria-label="Toggle explorer">☰</button>
        <div class="ide-title">Hussein-Taha — portfolio — Visual Studio Code</div>
      </div>
      <div class="ide-body">
        <div class="ide-activity">
          <button class="act active" title="Explorer" aria-label="Explorer">🗎</button>
          <button class="act" title="Search" aria-label="Search">🔍</button>
          <button class="act" title="Source Control" aria-label="Source Control">⑂</button>
          <button class="act" title="Run and Debug" aria-label="Run and Debug">▷</button>
          <button class="act" title="Extensions" aria-label="Extensions">▦</button>
          <div class="act-spacer"></div>
          <button class="act" title="Account" aria-label="Account">◯</button>
          <button class="act" title="Settings" aria-label="Settings">⚙</button>
        </div>
        <aside class="ide-side">
          <div class="side-head">Explorer</div>
          <div class="side-project">PORTFOLIO</div>
          <div class="tree" id="ide-tree"></div>
        </aside>
        <div class="ide-main">
          <div class="ide-tabs" id="ide-tabs"></div>
          <div class="editor-toolbar">
            <div class="crumb" id="ide-crumb"></div>
            <div class="view-switch" id="ide-viewswitch">
              <button data-view="code" class="active">Code</button>
              <button data-view="preview">▶ Preview</button>
              <button data-view="split">Split</button>
            </div>
          </div>
          <div class="editor-content" id="ide-editor"></div>
          <div class="ide-terminal" id="ide-terminal">
            <div class="term-head">
              <span class="term-tabs"><span class="active">TERMINAL</span><span>PROBLEMS</span><span>OUTPUT</span><span>DEBUG CONSOLE</span></span>
              <span class="term-shell">zsh — portfolio</span>
            </div>
            <div class="term-body" id="term-body"></div>
            <form class="term-line" id="term-form" autocomplete="off">
              <span class="term-prompt">hussein@portfolio</span><span class="term-sep">:</span><span class="term-path">~/portfolio</span><span class="term-dollar">$</span>
              <input id="term-input" name="cmd" autocomplete="off" spellcheck="false" aria-label="Terminal input" />
            </form>
          </div>
        </div>
      </div>
      <div class="ide-status">
        <div class="st-left"><span class="st-item">⑂ main*</span><span class="st-item">⨯ 0&nbsp;&nbsp;⚠ 0</span><span class="st-item">Vite</span></div>
        <div class="st-right"><span class="st-item" id="st-lncol">Ln 1, Col 1</span><span class="st-item">Spaces: 2</span><span class="st-item">UTF-8</span><span class="st-item">LF</span><span class="st-item" id="st-lang">JavaScript React</span><span class="st-item">Prettier ✓</span></div>
      </div>
    </div>`;
    renderTree();
  }

  function renderTree() {
    byId("ide-tree").innerHTML = TREE.map((n) => treeNode(n, 0)).join("");
  }

  function treeNode(node, depth) {
    const pad = 8 + depth * 14;
    if (node.type === "folder") {
      const kids = node.open
        ? node.children.map((c) => treeNode(c, depth + 1)).join("")
        : "";
      return (
        `<button class="tree-row" data-folder="${node.name}" style="padding-left:${pad}px">` +
        `<span class="tree-caret ${node.open ? "open" : ""}">▶</span>` +
        `<span class="tree-ico ico-folder">▸</span>${node.name}</button>` +
        kids
      );
    }
    const f = FILES[node.path];
    const icon = fileIcon(f.lang);
    const active = node.path === activePath ? " active" : "";
    return (
      `<button class="tree-row${active}" data-path="${node.path}" style="padding-left:${pad + 14}px">` +
      `<span class="tree-ico ${icon.cls}">${icon.txt}</span>${f.name}</button>`
    );
  }

  function toggleFolder(name) {
    (function walk(nodes) {
      nodes.forEach((n) => {
        if (n.type === "folder") {
          if (n.name === name) n.open = !n.open;
          walk(n.children);
        }
      });
    })(TREE);
    renderTree();
  }

  function openFile(path) {
    if (!FILES[path]) return;
    if (!openTabs.includes(path)) openTabs.push(path);
    activePath = path;
    renderTabs();
    renderEditor();
    renderTree();
  }

  function closeTab(path) {
    const i = openTabs.indexOf(path);
    if (i < 0) return;
    openTabs.splice(i, 1);
    if (activePath === path) {
      activePath = openTabs[i] || openTabs[i - 1] || openTabs[openTabs.length - 1] || null;
    }
    renderTabs();
    renderEditor();
    renderTree();
  }

  function renderTabs() {
    byId("ide-tabs").innerHTML = openTabs
      .map((p) => {
        const f = FILES[p];
        const icon = fileIcon(f.lang);
        return (
          `<div class="ide-tab${p === activePath ? " active" : ""}" data-tab-path="${p}">` +
          `<span class="tree-ico ${icon.cls}">${icon.txt}</span><span>${f.name}</span>` +
          `<span class="tab-close" data-close-path="${p}" role="button" aria-label="Close">✕</span></div>`
        );
      })
      .join("");
  }

  function renderEditor() {
    const host = byId("ide-editor");
    if (!activePath) {
      host.innerHTML =
        '<div style="padding:40px;color:#8b8b8b;font-family:JetBrains Mono,monospace">// open a file from the explorer</div>';
      updateCrumb();
      return;
    }
    const f = FILES[activePath];
    if (viewMode === "code") {
      host.innerHTML = codeBlock(f.code, f.lang);
    } else if (viewMode === "preview") {
      host.innerHTML = `<div class="preview-canvas">${PREVIEWS[f.preview]()}</div>`;
    } else {
      host.innerHTML =
        `<div class="editor-split"><div class="split-code">${codeBlock(f.code, f.lang)}</div>` +
        `<div class="split-preview"><div class="preview-canvas">${PREVIEWS[f.preview]()}</div></div></div>`;
    }
    document
      .querySelectorAll("#ide-viewswitch button")
      .forEach((b) => b.classList.toggle("active", b.getAttribute("data-view") === viewMode));
    updateCrumb();
    updateStatus();
  }

  function setView(mode) {
    viewMode = mode;
    renderEditor();
  }

  function updateCrumb() {
    const el = byId("ide-crumb");
    if (!activePath) {
      el.textContent = "";
      return;
    }
    const parts = activePath.split("/");
    el.innerHTML = parts
      .map((s, i) =>
        i === parts.length - 1
          ? `<span style="color:#ddd">${s}</span>`
          : `<span>${s}</span>`
      )
      .join('<span class="crumb-sep">›</span>');
  }

  function updateStatus() {
    const f = activePath ? FILES[activePath] : null;
    const lang = byId("st-lang");
    if (lang && f) {
      lang.textContent =
        f.lang === "jsx"
          ? "JavaScript React"
          : f.lang === "json"
          ? "JSON"
          : f.lang === "md"
          ? "Markdown"
          : "JavaScript";
    }
  }

  /* ---------- interactive terminal ---------- */
  function termAppend(html) {
    const b = byId("term-body");
    b.insertAdjacentHTML("beforeend", html);
    b.scrollTop = b.scrollHeight;
  }

  function bootTerminal() {
    const lines = [
      '<span class="t-dim">$ npm run dev</span>',
      "",
      '<span class="t-accent">VITE v5.4.2</span>  ready in 312 ms',
      "",
      "  ➜  Local:   http://localhost:5173/",
      "  ➜  Network: use --host to expose",
      "",
      '<span class="t-dim">Type </span><span class="t-key">help</span><span class="t-dim"> to explore this portfolio from the terminal.</span>',
    ];
    byId("term-body").innerHTML = lines
      .map((l) => `<div class="term-out">${l}</div>`)
      .join("");
  }

  function termEcho(cmd) {
    termAppend(
      `<div class="term-out term-echo"><span class="term-prompt">hussein@portfolio</span><span class="term-sep">:</span><span class="term-path">~/portfolio</span><span class="term-dollar">$</span> ${escapeHtml(
        cmd
      )}</div>`
    );
  }

  function resolveFile(name) {
    const n = name.trim().toLowerCase();
    const keys = Object.keys(FILES);
    let hit = keys.find((k) => k.toLowerCase() === n);
    if (hit) return hit;
    hit = keys.find((k) => FILES[k].name.toLowerCase() === n);
    if (hit) return hit;
    const base = n.replace(/\.\w+$/, "");
    hit = keys.find((k) => FILES[k].name.toLowerCase().replace(/\.\w+$/, "") === base);
    return hit || null;
  }

  function neofetch() {
    return [
      '<span class="t-accent">      __ </span>  hussein@portfolio',
      '<span class="t-accent">  |__|  |</span>  ------------------',
      '<span class="t-accent">  |  |  |</span>  <span class="t-key">role</span>:  ' + PROFILE.title,
      '<span class="t-accent">  |  |__|</span>  <span class="t-key">loc</span>:   ' + PROFILE.location,
      "           <span class=\"t-key\">stack</span>: TS · React · Next.js · NestJS",
      "           <span class=\"t-key\">edu</span>:   B.Sc. Software Engineering (2025)",
    ].join("\n");
  }

  const TERM_CMDS = {
    help: () =>
      [
        "Available commands:",
        '  <span class="t-key">whoami</span>      who is Hussein',
        '  <span class="t-key">about</span>       professional summary',
        '  <span class="t-key">skills</span>      tech stack',
        '  <span class="t-key">projects</span>    featured work',
        '  <span class="t-key">experience</span>  work history',
        '  <span class="t-key">education</span>   degrees & courses',
        '  <span class="t-key">socials</span>     links & contact',
        '  <span class="t-key">resume</span>      open the CV',
        '  <span class="t-key">ls</span>          list project files',
        '  <span class="t-key">open</span> &lt;file&gt; open a file in the editor',
        '  <span class="t-key">neofetch</span>    system-style summary',
        '  <span class="t-key">clear</span>       clear the terminal',
      ].join("\n"),
    whoami: () =>
      `${PROFILE.fullName}\n<span class="t-dim">${PROFILE.title} · ${PROFILE.location}</span>`,
    about: () => PROFILE.summary,
    skills: () =>
      SKILLS.map(
        (g) => `<span class="t-key">${g.group}:</span> ${g.items.join(", ")}`
      ).join("\n"),
    projects: () =>
      PROJECTS.map(
        (p) =>
          `<span class="t-accent">${p.name}</span>  <span class="t-dim">${gh(
            p.repo
          )}</span>\n  ${p.description}`
      ).join("\n"),
    experience: () =>
      EXPERIENCE.map(
        (r) =>
          `<span class="t-accent">${r.title}</span> <span class="t-dim">(${r.period})</span>\n` +
          r.points.map((pt) => "  • " + pt).join("\n")
      ).join("\n"),
    education: () =>
      EDUCATION.map(
        (e) =>
          `<span class="t-accent">${e.degree}</span>\n  ${e.org} <span class="t-dim">${e.period}${
            e.grade ? " · " + e.grade : ""
          }</span>`
      ).join("\n"),
    socials: () =>
      [
        `Email:    ${PROFILE.email}`,
        `Phone:    ${PROFILE.phone}`,
        `GitHub:   ${PROFILE.github}`,
        `LinkedIn: ${PROFILE.linkedin}`,
      ].join("\n"),
    resume: () => {
      window.open(RESUME_URL, "_blank");
      return `Opening résumé… <span class="t-dim">${PROFILE.resume}</span>`;
    },
    ls: () => Object.keys(FILES).join("\n"),
    clear: () => {
      byId("term-body").innerHTML = "";
      return "";
    },
    open: (a) => {
      if (!a) return "usage: open &lt;file&gt;  (e.g. open Projects.jsx)";
      const path = resolveFile(a);
      if (!path) return `no such file: ${escapeHtml(a)}`;
      setMode("ide");
      openFile(path);
      setView("code");
      return `opening <span class="t-accent">${FILES[path].name}</span>…`;
    },
    neofetch: () => neofetch(),
    echo: (a) => escapeHtml(a),
    sudo: (a) =>
      a.trim().indexOf("hire") === 0
        ? "🎉 Access granted — Hussein is available! Email hussien212258@gmail.com"
        : '<span class="t-dim">With great power comes great responsibility. (try: sudo hire)</span>',
  };

  function runCommand(raw) {
    const cmd = (raw || "").trim();
    if (!cmd) return;
    termEcho(cmd);
    const parts = cmd.split(/\s+/);
    const name = parts.shift().toLowerCase();
    const arg = parts.join(" ");
    if (!TERM_CMDS[name]) {
      termAppend(
        `<div class="term-out"><span style="color:#f48771">command not found: ${escapeHtml(
          name
        )}</span> — try <span class="t-key">help</span></div>`
      );
      return;
    }
    const out = TERM_CMDS[name](arg);
    if (out !== "" && out != null) {
      termAppend(`<div class="term-out">${out}</div>`);
    }
  }

  /* ============================================================
     DOCS MODE
     ============================================================ */
  function propsTable(rows) {
    return (
      '<table class="docs-table"><thead><tr><th>Prop</th><th>Type</th><th>Default</th><th>Description</th></tr></thead><tbody>' +
      rows
        .map(
          (r) =>
            `<tr><td><code>${r.prop}</code></td><td><code class="t-type">${r.type}</code></td><td>${
              r.def ? `<code>${r.def}</code>` : '<span style="color:var(--muted)">—</span>'
            }</td><td>${r.desc}</td></tr>`
        )
        .join("") +
      "</tbody></table>"
    );
  }

  function componentDoc(o) {
    return `
      <h1 id="${slug(o.title)}">${o.title}</h1>
      <p class="lead">${o.lead}</p>
      ${o.extra || ""}
      <h2 id="preview">Preview</h2>
      <div class="doc-demo">
        <div class="demo-tabs">
          <button data-tab="preview" class="active">Preview</button>
          <button data-tab="code">Code</button>
        </div>
        <div class="demo-panel demo-body-preview" data-panel="preview">${o.preview}</div>
        <div class="demo-panel demo-body-code" data-panel="code" hidden>${codeBlock(o.code, "jsx")}</div>
      </div>
      <h2 id="props">Props</h2>
      ${propsTable(o.props)}`;
  }

  const DOCS_PAGES = [
    {
      id: "introduction",
      group: "Getting Started",
      title: "Introduction",
      navTitle: "Introduction",
      render: () => `
        <h1>Introduction</h1>
        <p class="lead">Meet <strong>${PROFILE.fullName}</strong> — a ${PROFILE.title} from ${PROFILE.location}, documented like your favourite component library.</p>
        <p>${PROFILE.summary}</p>
        <div class="fact-grid">
          <div class="fact"><div class="fact-k">Role</div><div class="fact-v">${PROFILE.title}</div></div>
          <div class="fact"><div class="fact-k">Location</div><div class="fact-v">${PROFILE.location}</div></div>
          <div class="fact"><div class="fact-k">Experience</div><div class="fact-v">3+ yr Freelance</div></div>
          <div class="fact"><div class="fact-k">Education</div><div class="fact-v">B.Sc. SW Eng · 2025</div></div>
        </div>
        <div class="callout"><div class="callout-title">💡 Tip</div>This site has two modes. Use the <strong>IDE / Docs</strong> switch (top-right) or press <kbd>⌘</kbd><kbd>K</kbd> to jump anywhere.</div>
        <h2 id="explore">Explore</h2>
        <p>Browse Hussein's profile as documented components, or flip to IDE mode to read the source.</p>
        <div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:8px">
          <a data-goto="projects" href="#" style="border-radius:10px;background:var(--accent);color:#fff;padding:11px 20px;font-size:14px;font-weight:600;text-decoration:none">Browse components</a>
          <a href="${RESUME_URL}" download style="border-radius:10px;border:1px solid var(--border);padding:11px 20px;font-size:14px;font-weight:600;text-decoration:none;color:var(--fg)">Download résumé</a>
          <a href="${PROFILE.github}" target="_blank" rel="noreferrer" style="border-radius:10px;border:1px solid var(--border);padding:11px 20px;font-size:14px;font-weight:600;text-decoration:none;color:var(--fg)">GitHub ↗</a>
        </div>`,
    },
    {
      id: "installation",
      group: "Getting Started",
      title: "Installation",
      navTitle: "Installation",
      render: () => `
        <h1>Installation</h1>
        <p class="lead">Add Hussein to your team in one step.</p>
        <div class="codecard"><span class="cmd-prompt">$</span> npm i hussein-taha</div>
        <p>or, if you prefer:</p>
        <div class="codecard"><span class="cmd-prompt">$</span> npx hire hussein-taha --role "Full Stack Developer"</div>
        <h2 id="usage">Usage</h2>
        <p>Drop the component into your project and pass the props you need:</p>
        ${codeBlock(USAGE_SNIPPET, "jsx")}
        <div class="callout"><div class="callout-title">✅ Note</div>${PROFILE.availability} — open to freelance & full-time roles. See the <a data-goto="contact" href="#">Contact</a> page.</div>`,
    },
    {
      id: "profile",
      group: "Foundations",
      title: "Profile",
      navTitle: "Profile",
      render: () => `
        <h1>Profile</h1>
        <p class="lead">The core identity — everything you need to reach out.</p>
        <h2 id="details">Details</h2>
        <table class="docs-table"><tbody>
          <tr><td>Full name</td><td>${PROFILE.fullName}</td></tr>
          <tr><td>Title</td><td>${PROFILE.title}</td></tr>
          <tr><td>Location</td><td>${PROFILE.location}</td></tr>
          <tr><td>Email</td><td><a class="link" href="mailto:${PROFILE.email}">${PROFILE.email}</a></td></tr>
          <tr><td>Phone</td><td><a class="link" href="tel:${PROFILE.phone.replace(/\s/g, "")}">${PROFILE.phone}</a></td></tr>
          <tr><td>GitHub</td><td><a class="link" target="_blank" rel="noreferrer" href="${PROFILE.github}">@${PROFILE.githubUser}</a></td></tr>
          <tr><td>LinkedIn</td><td><a class="link" target="_blank" rel="noreferrer" href="${PROFILE.linkedin}">hussien-taha</a></td></tr>
        </tbody></table>
        <h2 id="education">Education</h2>
        <ul>${EDUCATION.map(
          (e) =>
            `<li><strong>${e.degree}</strong> — ${e.org} <span style="color:var(--muted)">(${e.period}${
              e.grade ? ", " + e.grade : ""
            })</span></li>`
        ).join("")}</ul>
        <h2 id="languages">Languages</h2>
        <ul>${LANGUAGES.map(
          (l) => `<li>${l.name} — <span style="color:var(--muted)">${l.level}</span></li>`
        ).join("")}</ul>
        <h2 id="github">GitHub</h2>
        <div class="fact-grid">
          <div class="fact"><div class="fact-k">Followers</div><div class="fact-v">${PROFILE.followers}</div></div>
          <div class="fact"><div class="fact-k">Following</div><div class="fact-v">${PROFILE.following}</div></div>
          <div class="fact"><div class="fact-k">Achievement</div><div class="fact-v">${PROFILE.achievement}</div></div>
        </div>`,
    },
    {
      id: "tech-stack",
      group: "Foundations",
      title: "Tech Stack",
      navTitle: "Tech Stack",
      render: () => `
        <h1>Tech Stack</h1>
        <p class="lead">The technologies Hussein builds with, grouped by category.</p>
        <h2 id="preview">Preview</h2>
        <div class="doc-demo">
          <div class="demo-tabs">
            <button data-tab="preview" class="active">Preview</button>
            <button data-tab="code">Code</button>
          </div>
          <div class="demo-panel demo-body-preview" data-panel="preview">${buildSkills()}</div>
          <div class="demo-panel demo-body-code" data-panel="code" hidden>${codeBlock(
            FILES["src/components/Skills.jsx"].code,
            "jsx"
          )}</div>
        </div>
        <h2 id="categories">Categories</h2>
        <table class="docs-table"><thead><tr><th>Category</th><th>Technologies</th></tr></thead><tbody>
        ${SKILLS.map(
          (g) =>
            `<tr><td><code>${g.key}</code></td><td>${g.items
              .map((i) => `<span class="chip chip-sm" style="margin:2px">${i}</span>`)
              .join(" ")}</td></tr>`
        ).join("")}
        </tbody></table>`,
    },
    {
      id: "hero",
      group: "Components",
      title: "Hero",
      navTitle: "Hero",
      render: () =>
        componentDoc({
          title: "Hero",
          lead: "The landing section — name, role and primary calls to action.",
          preview: buildHero(),
          code: FILES["src/components/Hero.jsx"].code,
          props: [
            { prop: "name", type: "string", def: '"Hussein Taha"', desc: "Display name." },
            { prop: "role", type: "string", def: '"Full Stack Developer"', desc: "Professional title." },
            { prop: "location", type: "string", def: '"Cairo, Egypt"', desc: "Base location." },
            { prop: "available", type: "boolean", def: "true", desc: "Shows the availability badge." },
          ],
        }),
    },
    {
      id: "about",
      group: "Components",
      title: "About",
      navTitle: "About",
      render: () =>
        componentDoc({
          title: "About",
          lead: "A short professional summary with a highlighted stack.",
          preview: buildAbout(),
          code: FILES["src/components/About.jsx"].code,
          props: [
            { prop: "summary", type: "string", def: "", desc: "Professional summary paragraph." },
            { prop: "stack", type: "string[]", def: "[…]", desc: "Highlighted technologies." },
          ],
        }),
    },
    {
      id: "skills",
      group: "Components",
      title: "Skills",
      navTitle: "Skills",
      render: () =>
        componentDoc({
          title: "Skills",
          lead: "Tech stack grouped by category, rendered as badges.",
          preview: buildSkills(),
          code: FILES["src/components/Skills.jsx"].code,
          props: [
            { prop: "languages", type: "string[]", def: "", desc: "Programming languages." },
            { prop: "frontend", type: "string[]", def: "", desc: "Front-end technologies." },
            { prop: "backend", type: "string[]", def: "", desc: "Back-end technologies." },
            { prop: "databases", type: "string[]", def: "", desc: "Databases." },
            { prop: "tools", type: "string[]", def: "", desc: "Tools & platforms." },
          ],
        }),
    },
    {
      id: "experience",
      group: "Components",
      title: "Experience",
      navTitle: "Experience",
      render: () =>
        componentDoc({
          title: "Experience",
          lead: "Professional experience rendered as a list of roles.",
          preview: buildExperience(),
          code: FILES["src/components/Experience.jsx"].code,
          props: [
            { prop: "title", type: "string", def: "", desc: "Role title." },
            { prop: "location", type: "string", def: "", desc: "Where the role was based." },
            { prop: "period", type: "string", def: "", desc: "Duration of the role." },
            { prop: "points", type: "string[]", def: "", desc: "Key achievements & responsibilities." },
          ],
        }),
    },
    {
      id: "projects",
      group: "Components",
      title: "Projects",
      navTitle: "Projects",
      render: () => `
        <h1>Projects</h1>
        <p class="lead">A gallery of featured work. Each card links to its GitHub repository.</p>
        <h2 id="gallery">Gallery</h2>
        <div class="proj-wrap">
          <div class="filter-bar">
            ${["All", "TypeScript", "JavaScript"]
              .map(
                (l, i) =>
                  `<button class="filter-btn${i === 0 ? " active" : ""}" data-lang="${l}">${l}</button>`
              )
              .join("")}
          </div>
          <div class="proj-grid" style="display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">${projectCards(
            "All"
          )}</div>
        </div>
        <h2 id="props">Props</h2>
        ${propsTable([
          { prop: "name", type: "string", def: "", desc: "Repository name." },
          { prop: "tech", type: "string[]", def: "", desc: "Stack tags shown on the card." },
          { prop: "description", type: "string", def: "", desc: "Short project summary." },
          { prop: "repoUrl", type: "string", def: "", desc: "Link to the GitHub repo." },
        ])}
        <h2 id="archive">Archive</h2>
        <p>More practice & smaller repositories:</p>
        <ul style="display:flex;flex-wrap:wrap;gap:8px;padding-left:0;list-style:none">
          ${ARCHIVE.map(
            (a) =>
              `<li><a class="chip chip-sm" style="text-decoration:none;color:var(--chip-fg)" target="_blank" rel="noreferrer" href="${gh(
                a
              )}">${a} ↗</a></li>`
          ).join("")}
        </ul>`,
    },
    {
      id: "resume",
      group: "Resources",
      title: "Résumé",
      navTitle: "Résumé",
      render: () => `
        <h1>Résumé</h1>
        <p class="lead">Download the full CV or preview it right here.</p>
        <div style="display:flex;flex-wrap:wrap;gap:12px">
          <a href="${RESUME_URL}" download style="border-radius:10px;background:var(--accent);color:#fff;padding:11px 20px;font-size:14px;font-weight:600;text-decoration:none">⬇ Download PDF</a>
          <a href="${RESUME_URL}" target="_blank" rel="noreferrer" style="border-radius:10px;border:1px solid var(--border);padding:11px 20px;font-size:14px;font-weight:600;text-decoration:none;color:var(--fg)">Open in new tab ↗</a>
        </div>
        <h2 id="highlights">Highlights</h2>
        <ul>
          <li>Full Stack Developer — TypeScript, React, Next.js, NestJS, with AI-assisted development.</li>
          <li>3 years in tech: professional experience (Information Systems Branch, Egyptian Naval Forces) + freelance end-to-end apps, REST & GraphQL APIs, real-time features.</li>
          <li>B.Sc. Software Engineering, Assiut University (2025, Very Good).</li>
          <li>Databases: relational (PostgreSQL, MySQL) and non-relational (MongoDB).</li>
        </ul>
        <h2 id="preview">Preview</h2>
        <div style="border:1px solid var(--border);border-radius:14px;overflow:hidden;height:560px">
          <iframe src="${RESUME_URL}" title="Résumé preview" style="width:100%;height:100%;border:0"></iframe>
        </div>`,
    },
    {
      id: "contact",
      group: "Resources",
      title: "Contact",
      navTitle: "Contact",
      render: () => `
        <h1>Contact</h1>
        <p class="lead">Let's build something. The fastest way to reach me is email.</p>
        <div class="callout"><div class="callout-title">💡 Tip</div>I usually reply within a day. For freelance work, include a short brief and timeline.</div>
        <h2 id="channels">Channels</h2>
        <div class="fact-grid">
          <div class="fact"><div class="fact-k">Email</div><div class="fact-v"><a class="link" href="mailto:${PROFILE.email}">${PROFILE.email}</a></div></div>
          <div class="fact"><div class="fact-k">Phone</div><div class="fact-v"><a class="link" href="tel:${PROFILE.phone.replace(/\s/g, "")}">${PROFILE.phone}</a></div></div>
          <div class="fact"><div class="fact-k">GitHub</div><div class="fact-v"><a class="link" target="_blank" rel="noreferrer" href="${PROFILE.github}">@${PROFILE.githubUser}</a></div></div>
          <div class="fact"><div class="fact-k">LinkedIn</div><div class="fact-v"><a class="link" target="_blank" rel="noreferrer" href="${PROFILE.linkedin}">Profile</a></div></div>
        </div>
        <h2 id="message">Send a message</h2>
        <form id="contact-form" style="max-width:560px;display:grid;gap:12px">
          <input required name="name" placeholder="Your name" style="padding:11px 13px;border:1px solid var(--border);border-radius:10px;background:var(--card);color:var(--fg);font:inherit" />
          <input required type="email" name="from" placeholder="Your email" style="padding:11px 13px;border:1px solid var(--border);border-radius:10px;background:var(--card);color:var(--fg);font:inherit" />
          <textarea required name="msg" rows="4" placeholder="Your message" style="padding:11px 13px;border:1px solid var(--border);border-radius:10px;background:var(--card);color:var(--fg);font:inherit;resize:vertical"></textarea>
          <button type="submit" style="justify-self:start;border-radius:10px;background:var(--accent);color:#fff;padding:11px 22px;font-weight:600;border:none;cursor:pointer">Send via email</button>
        </form>`,
      after: () => {
        const f = byId("contact-form");
        if (!f) return;
        f.addEventListener("submit", (e) => {
          e.preventDefault();
          const fd = new FormData(f);
          const subject = encodeURIComponent(
            "Portfolio contact from " + (fd.get("name") || "")
          );
          const body = encodeURIComponent(
            (fd.get("msg") || "") +
              "\n\n— " +
              (fd.get("name") || "") +
              " (" +
              (fd.get("from") || "") +
              ")"
          );
          window.location.href =
            "mailto:" + PROFILE.email + "?subject=" + subject + "&body=" + body;
        });
      },
    },
  ];

  function renderDocs() {
    byId("docs-root").innerHTML = `
    <div class="docs-shell" id="docs-shell">
      <header class="docs-nav">
        <button class="docs-icon-btn docs-burger" id="docs-burger" aria-label="Menu">☰</button>
        <a class="docs-brand" data-goto="introduction" href="#"><img src="${encodeURI(
          PROFILE.logo
        )}" alt="logo" /><span>${PROFILE.name}</span></a>
        <span class="docs-ver">${PROFILE.version}</span>
        <div class="docs-nav-spacer"></div>
        <button class="docs-search" id="docs-search" aria-label="Search"><span>🔍</span><span class="docs-search-lbl">Search…</span><kbd>⌘K</kbd></button>
        <div class="docs-nav-links">
          <a class="docs-icon-btn" href="${PROFILE.github}" target="_blank" rel="noreferrer" title="GitHub" aria-label="GitHub">GH</a>
          <a class="docs-icon-btn" href="${PROFILE.linkedin}" target="_blank" rel="noreferrer" title="LinkedIn" aria-label="LinkedIn">in</a>
        </div>
      </header>
      <div class="docs-layout">
        <aside class="docs-sidebar" id="docs-sidebar">${docsSidebar()}</aside>
        <main class="docs-content">
          <nav class="docs-crumb" id="docs-crumb"></nav>
          <article class="prose-docs" id="docs-article"></article>
          <nav class="docs-pager" id="docs-pager"></nav>
        </main>
        <aside class="docs-toc" id="docs-toc"></aside>
      </div>
    </div>`;
  }

  function docsSidebar() {
    const groups = [];
    DOCS_PAGES.forEach((p) => {
      let g = groups.find((x) => x.name === p.group);
      if (!g) {
        g = { name: p.group, items: [] };
        groups.push(g);
      }
      g.items.push(p);
    });
    return groups
      .map(
        (g) => `
        <div class="docs-group">
          <div class="docs-group-title">${g.name}</div>
          ${g.items
            .map(
              (p) => `<button class="docs-navlink" data-page="${p.id}">${p.navTitle}</button>`
            )
            .join("")}
        </div>`
      )
      .join("");
  }

  function navigateDocs(id) {
    const page = DOCS_PAGES.find((p) => p.id === id) || DOCS_PAGES[0];
    currentPage = page.id;
    store.set("htp.page", page.id);

    const article = byId("docs-article");
    article.innerHTML = page.render();

    buildToc(article);

    byId("docs-crumb").innerHTML =
      `<span data-goto="introduction" style="cursor:pointer">Docs</span>` +
      `<span class="crumb-sep">/</span><span>${page.group}</span>` +
      `<span class="crumb-sep">/</span><span style="color:var(--fg)">${page.title}</span>`;

    buildPager(page);

    document
      .querySelectorAll(".docs-navlink")
      .forEach((b) => b.classList.toggle("active", b.getAttribute("data-page") === page.id));

    if (typeof page.after === "function") page.after();

    window.scrollTo(0, 0);
    byId("docs-shell") && byId("docs-shell").classList.remove("nav-open");
  }

  function buildToc(article) {
    const toc = byId("docs-toc");
    const heads = Array.prototype.slice.call(article.querySelectorAll("h2, h3"));
    if (!heads.length) {
      toc.innerHTML = "";
      return;
    }
    const items = heads.map((h) => {
      if (!h.id) h.id = slug(h.textContent);
      return { id: h.id, text: h.textContent, lvl: h.tagName === "H3" ? 3 : 2 };
    });
    toc.innerHTML =
      '<div class="toc-title">On this page</div>' +
      items
        .map(
          (i) =>
            `<a href="#${i.id}" class="toc-link lvl-${i.lvl}" data-toc="${i.id}">${i.text}</a>`
        )
        .join("");

    if (tocObserver) tocObserver.disconnect();
    tocObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            toc
              .querySelectorAll("a")
              .forEach((a) =>
                a.classList.toggle("active", a.getAttribute("data-toc") === en.target.id)
              );
          }
        });
      },
      { rootMargin: "0px 0px -75% 0px", threshold: 0 }
    );
    heads.forEach((h) => tocObserver.observe(h));
  }

  function buildPager(page) {
    const i = DOCS_PAGES.findIndex((p) => p.id === page.id);
    const prev = DOCS_PAGES[i - 1];
    const next = DOCS_PAGES[i + 1];
    byId("docs-pager").innerHTML =
      (prev
        ? `<a class="pager-link prev" data-page="${prev.id}"><div class="pager-dir">← Previous</div><div class="pager-title">${prev.title}</div></a>`
        : "<span></span>") +
      (next
        ? `<a class="pager-link next" data-page="${next.id}"><div class="pager-dir">Next →</div><div class="pager-title">${next.title}</div></a>`
        : "<span></span>");
  }

  function gotoSection(name) {
    if (currentMode === "docs") {
      navigateDocs(name);
    } else {
      const map = {
        hero: "src/components/Hero.jsx",
        about: "src/components/About.jsx",
        skills: "src/components/Skills.jsx",
        experience: "src/components/Experience.jsx",
        projects: "src/components/Projects.jsx",
        contact: "src/components/Contact.jsx",
        introduction: "src/App.jsx",
      };
      openFile(map[name] || "src/App.jsx");
    }
  }

  /* ============================================================
     WEBSITE MODE — THE CREATIVE WORKSPACE
     Three.js desk scene + editorial HTML, following the v12
     reference Hussien supplied, rendered only from his own
     data.js. IDE and Docs modes above are untouched; the 3D
     scene starts lazily the first time Website mode is shown
     and pauses while another mode is active.
     ============================================================ */
  /* v2 is the approved default (also explicit ?v=2); ?v=1 keeps
     the calmer first version available for instant rollback. Both
     share the same room, data and photo wall. ?v=3 is the Digital
     Universe preview, gated so the default never changes. */
  const cwParam = new URLSearchParams(location.search).get("v");
  const cwV3 = cwParam === "3";
  const cwV2 = !cwV3 && cwParam !== "1";
  window.__cwVersion = cwV3 ? 3 : cwV2 ? 2 : 1;
  const cwState = {
    progress: 0,
    projectFloat: -1,
    activeProjects: new Set(),
    night: true,
    sceneStarted: false,
    sceneFailed: false,
  };
  /* Hussien's nine personal photos replace the nine most visible
     frames on the front wall; the remaining frames stay project
     posters. Slot -> photo number, arranged so similar colours
     are not side by side. */
  const cwPhotoSlots = [
    [4, 1], [6, 2], [2, 3], [8, 4], [12, 5], [15, 6],
    [0, 7], [9, 9], [14, 8],
  ];
  function cwFrameItems() {
    const items = [
      { title: "Hussein Taha", meta: "Full Stack Developer \u00b7 Cairo, Egypt" },
      ...REPOS.map((r) => ({
        title: r.name,
        meta: (r.language || "Code") + " \u00b7 Updated " + (r.updated || ""),
      })),
    ];
    cwPhotoSlots.forEach(([slot, n]) => {
      items[slot] = {
        title: "Hussein Taha",
        meta: "Photo " + n + " of 9",
        photo: "photos/photo-" + n + ".jpg",
      };
    });
    return items;
  }
  window.__cwFrames = {
    items: cwFrameItems().map((i) => ({ title: i.title, photo: i.photo || null })),
  };
  const cwProjects = PROJECTS.map((p) => ({
    name: p.name,
    repo: p.repo,
    desc: p.description,
    tech: p.tech,
    language: p.language,
  }));

  function renderSite() {
    if (cwV3) { renderUniverse(); return; }
    const phoneHref = PROFILE.phone.replace(/\s/g, "");
    const whatsappHref = "https://wa.me/" + PROFILE.phone.replace(/[^0-9]/g, "");
    const archiveRepos = REPOS.filter((r) => !PROJECTS.some((p) => p.name === r.name));

    byId("site-root").classList.toggle("cw-night", cwState.night);
    byId("site-root").classList.toggle("cw-v2", cwV2);
    const cwLetters = (word) =>
      word.split("").map((ch) => `<span class="cw-letter">${ch}</span>`).join("");
    const cwHeroTitle = cwV2
      ? `<h1 class="cw-hero-title" aria-label="Hussein Taha"><span aria-hidden="true">${cwLetters("Hussein")}<br /><em>${cwLetters("Taha")}</em></span></h1>`
      : `<h1 class="reveal">Hussein<br /><em>Taha</em></h1>`;
    const cwV2Chrome = cwV2
      ? `
      <div class="cw-loader" id="cw-loader" aria-hidden="true">
        <div class="cw-loader-mark">H<em>T</em></div>
        <div class="cw-loader-line"><span id="cw-loader-bar"></span></div>
        <p id="cw-loader-text">Entering the workspace</p>
      </div>
      <div class="cw-progress" aria-hidden="true"><span id="cw-progress-bar"></span></div>
      <div class="cw-cursor-glow" id="cw-cursor-glow" aria-hidden="true"></div>
      <nav class="cw-dots" aria-label="Sections">
        ${[["home","Home"],["about","About"],["projects","Projects"],["skills","Skills"],["experience","Experience"],["contact","Contact"]]
          .map(([id, label], i) => `<button type="button" data-scroll="${id}" data-cw-dot="${id}" aria-label="${label}"><span>${String(i + 1).padStart(2, "0")}</span><i></i></button>`)
          .join("")}
      </nav>
      <div class="cw-toast" id="cw-toast" role="status" aria-live="polite"></div>
      <div class="cw-frame-tip" id="cw-frame-tip" aria-hidden="true"></div>`
      : "";
    byId("site-root").innerHTML = `
    <div class="cw-shell">
      <div class="cw-fallback-bg" aria-hidden="true"></div>
      <canvas id="cw-stage" aria-hidden="true"></canvas>${cwV2Chrome}

      <nav class="cw-nav" aria-label="Main navigation">
        <a class="cw-brand" data-scroll="home" href="#">Hussein <b>Taha</b></a>
        <div class="cw-links">
          <a data-scroll="about" href="#">About</a>
          <a data-scroll="projects" href="#">Projects</a>
          <a data-scroll="skills" href="#">Skills</a>
          <a data-scroll="experience" href="#">Experience</a>
          <a data-scroll="contact" href="#">Contact</a>
          <button id="cw-theme-toggle" type="button" aria-label="Toggle day and night">${cwState.night ? "☀ Day" : "☾ Night"}</button>
        </div>
      </nav>

      <main class="cw-main">
        <section class="cw-section" id="cw-home">
          <div class="cw-col">
            <p class="cw-eyebrow reveal">The Creative Workspace</p>
            ${cwHeroTitle}
            <p class="cw-role reveal">${escapeHtml(PROFILE.title)} — React · Next.js · NestJS</p>
            <p class="cw-lede reveal">
              I build scalable web platforms and APIs from a quiet desk in
              ${escapeHtml(PROFILE.location)}. Scroll slowly — the workspace will show you the work.
            </p>
            <div class="cw-btn-row reveal">
              <a class="cw-btn cw-btn--solid" data-scroll="projects" href="#">See the projects</a>
              <a class="cw-btn" href="${RESUME_URL}" download>Download CV</a>
            </div>
            ${cwV2 ? `<button class="cw-scroll-cue" type="button" data-scroll="about" aria-label="Scroll to About"><span></span>Scroll</button>` : ""}
          </div>
        </section>

        <section class="cw-section" id="cw-about">
          <div class="cw-col cw-col--right cw-panel reveal">
            <p class="cw-eyebrow">About</p>
            <h2>Software, built<br /><em>with care.</em></h2>
            <p>${escapeHtml(PROFILE.summary)}</p>
            <p>
              B.Sc. in Software Engineering from Assiut University (2025, Very Good),
              working across the full stack — TypeScript, React and Next.js on the
              front end, NestJS and Node.js behind them, with relational and
              non-relational databases and AI-assisted development.
            </p>
            <div class="cw-stats">
              <div><b>${REPOS.length}+</b><span>Projects</span></div>
              <div><b>3+</b><span>Years in tech</span></div>
              <div><b>1+</b><span>Year professional</span></div>
              <div><b>5</b><span>Languages</span></div>
            </div>
          </div>
        </section>

        <div id="cw-projects">
          ${cwProjects
            .map(
              (p, i) => `
          <section class="cw-section cw-project" data-cw-project="${i}">
            <div class="cw-col ${i % 2 ? "cw-col--right" : ""} cw-panel reveal">
              <p class="cw-num">Project ${String(i + 1).padStart(2, "0")} / ${String(cwProjects.length).padStart(2, "0")}</p>
              <h3>${escapeHtml(p.name)}</h3>
              <p class="cw-context">${escapeHtml(p.language)} · GitHub</p>
              <p>${escapeHtml(p.desc)}</p>
              <div class="cw-tags">${p.tech.map((t) => `<span>${escapeHtml(t)}</span>`).join("")}</div>
              <a class="cw-visit" href="${gh(p.repo)}" target="_blank" rel="noreferrer">View the code on GitHub →</a>
            </div>
          </section>`
            )
            .join("")}

          <section class="cw-section cw-project">
            <div class="cw-col cw-panel reveal">
              <p class="cw-num">The archive</p>
              <h3>More from the desk</h3>
              <p>Smaller builds, experiments and practice projects — every public repository, one click away.</p>
              <div class="cw-archive">
                ${archiveRepos
                  .map(
                    (r) =>
                      `<a href="${gh(r.name)}" target="_blank" rel="noreferrer" title="${escapeHtml(r.description || r.name)}">${escapeHtml(r.name)}</a>`
                  )
                  .join("")}
              </div>
              <p style="margin-top:1.4rem">
                <a class="cw-visit" href="${PROFILE.github}?tab=repositories" target="_blank" rel="noreferrer">All repositories on GitHub →</a>
              </p>
            </div>
          </section>
        </div>

        <section class="cw-section" id="cw-skills">
          <div class="cw-col cw-col--right cw-col--wide cw-panel reveal">
            <p class="cw-eyebrow">Skills</p>
            <h2>The tools on<br /><em>the desk.</em></h2>
            <div class="cw-skills-grid">
              ${SKILLS.map(
                (g) => `<div><h4>${escapeHtml(g.group)}</h4><p>${g.items.map(escapeHtml).join(", ")}</p></div>`
              ).join("")}
              <div><h4>Spoken</h4><p>${LANGUAGES.map((l) => `${escapeHtml(l.name)} (${escapeHtml(l.level.toLowerCase())})`).join(", ")}</p></div>
            </div>
          </div>
        </section>

        <section class="cw-section" id="cw-experience">
          <div class="cw-col cw-col--wide cw-panel reveal">
            <p class="cw-eyebrow">Experience</p>
            <h2>The journey<br /><em>so far.</em></h2>
            <div class="cw-timeline">
              ${EXPERIENCE.map(
                (r) => `
              <article>
                <p class="cw-when">${escapeHtml(r.period)}</p>
                <h4>${escapeHtml(r.title)}</h4>
                <p class="cw-org">${escapeHtml(r.location)}</p>
                <ul>${r.points.map((point) => `<li>${escapeHtml(point)}</li>`).join("")}</ul>
              </article>`
              ).join("")}
            </div>
            <div class="cw-education">
              <p class="cw-eyebrow">Education</p>
              ${EDUCATION.map(
                (e) => `
              <h4>${escapeHtml(e.degree)}</h4>
              <p>${escapeHtml(e.org)} · ${escapeHtml(e.period)}${e.grade ? " · " + escapeHtml(e.grade) : ""}</p>`
              ).join("")}
            </div>
          </div>
        </section>

        <section class="cw-section" id="cw-contact">
          <div class="cw-col">
            <p class="cw-eyebrow reveal">Contact</p>
            <h2 class="reveal">Let's build<br /><em>something together.</em></h2>
            <p class="cw-lede reveal">
              A product, a platform, an API — my inbox is always open.
              ${escapeHtml(PROFILE.availability)} · ${escapeHtml(PROFILE.location)}.
            </p>
            <div class="cw-contact-links reveal">
              <button class="cw-btn cw-btn--solid" id="cw-copy-email" type="button">Copy my email</button>
              <a class="cw-btn" href="${PROFILE.github}" target="_blank" rel="noreferrer">GitHub</a>
              <a class="cw-btn" href="${PROFILE.linkedin}" target="_blank" rel="noreferrer">LinkedIn</a>
              <a class="cw-btn" href="${whatsappHref}" target="_blank" rel="noreferrer">WhatsApp</a>
              <a class="cw-btn" href="tel:${phoneHref}">${escapeHtml(PROFILE.phone)}</a>
            </div>
          </div>
        </section>
      </main>

      <div id="cw-art-hint">${cwV2 ? "✨ Click a framed photo, the lamp, or just scroll — the room is alive" : "🖼 Click any framed photo or project on the wall to view it"}</div>
      <div id="cw-art-caption" role="dialog" aria-label="Framed project">
        <div><h4 id="cw-art-title"></h4><p id="cw-art-meta"></p></div>
        <button id="cw-art-prev" type="button">← Prev</button>
        <button id="cw-art-next" type="button">Next →</button>
        <button id="cw-art-close" type="button">✕ Back to desk</button>
      </div>

      <footer class="cw-footer">
        ${escapeHtml(PROFILE.fullName)} · ${escapeHtml(PROFILE.location)} · Built with Three.js &amp; GSAP
      </footer>
    </div>`;
  }

  function scrollToSection(id) {
    const pfx = cwV3 ? "du-" : "cw-";
    const aliases = {
      home: pfx + "home",
      about: pfx + "about",
      services: pfx + "skills",
      skills: pfx + "skills",
      experience: pfx + "experience",
      projects: pfx + "projects",
      portfolio: pfx + "projects",
      contact: pfx + "contact",
    };
    const target = document.getElementById(aliases[id] || id);
    if (!target) return;
    const y = target.getBoundingClientRect().top + window.pageYOffset;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  }

  function gotoSite(id) {
    if (currentMode !== "site") {
      setMode("site");
      requestAnimationFrame(() => scrollToSection(id));
    } else {
      scrollToSection(id);
    }
  }

  function wireSite() {
    if (cwV3) { wireUniverse(); return; }
    const root = byId("site-root");
    if (!root) return;
    root.addEventListener("click", async (e) => {
      const themeBtn = e.target.closest("#cw-theme-toggle");
      if (themeBtn) {
        cwState.night = !cwState.night;
        root.classList.toggle("cw-night", cwState.night);
        themeBtn.textContent = cwState.night ? "☀ Day" : "☾ Night";
        return;
      }
      const copy = e.target.closest("#cw-copy-email");
      if (copy) {
        try {
          await navigator.clipboard.writeText(PROFILE.email);
          copy.textContent = "Email copied ✓";
          if (cwV2) cwEmailBurst(copy);
        } catch (_) {
          copy.textContent = PROFILE.email;
        }
        setTimeout(() => (copy.textContent = "Copy my email"), 2600);
      }
    });
  }

  /* v2: a small burst of golden dust when the email is copied */
  function cwEmailBurst(anchor) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = anchor.getBoundingClientRect();
    for (let i = 0; i < 22; i++) {
      const s = document.createElement("span");
      s.className = "cw-burst-dot";
      s.style.left = r.left + r.width / 2 + "px";
      s.style.top = r.top + r.height / 2 + "px";
      document.body.appendChild(s);
      const a = (i / 22) * Math.PI * 2 + Math.random() * 0.5;
      const d = 46 + Math.random() * 84;
      s.animate(
        [
          { transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
          {
            transform: `translate(${Math.cos(a) * d - 3}px, ${Math.sin(a) * d - 34}px) scale(0.15)`,
            opacity: 0,
          },
        ],
        { duration: 780 + Math.random() * 420, easing: "cubic-bezier(.17,.84,.44,1)" }
      ).onfinish = () => s.remove();
    }
  }

  function cwHideLoader() {
    const loader = byId("cw-loader");
    if (loader) loader.classList.add("done");
  }

  function setupSiteObservers() {
    if (cwV3) { setupUniverseObservers(); return; }
    const root = byId("site-root");
    if (!root) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reveals = Array.prototype.slice.call(root.querySelectorAll(".reveal"));

    if (cwV2) {
      setTimeout(cwHideLoader, 4200);
      const glow = byId("cw-cursor-glow");
      if (glow && !reduced && window.matchMedia("(pointer: fine)").matches) {
        let gx = innerWidth / 2, gy = innerHeight / 2, tx = gx, ty = gy;
        addEventListener("pointermove", (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });
        (function glowLoop() {
          gx += (tx - gx) * 0.08; gy += (ty - gy) * 0.08;
          glow.style.transform = `translate(${gx}px, ${gy}px) translate(-50%, -50%)`;
          requestAnimationFrame(glowLoop);
        })();
      } else if (glow) {
        glow.style.display = "none";
      }
      const bar = byId("cw-progress-bar");
      const hint = byId("cw-art-hint");
      let hintTimedOut = false;
      setTimeout(() => { hintTimedOut = true; onScroll(); }, 10000);
      const dots = Array.prototype.slice.call(root.querySelectorAll("[data-cw-dot]"));
      const dotSections = ["home", "about", "projects", "skills", "experience", "contact"];
      const onScroll = () => {
        if (currentMode !== "site") return;
        const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
        const p = Math.min(1, Math.max(0, window.pageYOffset / max));
        if (bar) bar.style.transform = `scaleX(${p})`;
        let active = 0;
        dotSections.forEach((id, i) => {
          const el = document.getElementById("cw-" + id);
          if (el && el.getBoundingClientRect().top <= innerHeight * 0.45) active = i;
        });
        dots.forEach((d, i) => d.classList.toggle("active", i === active));
        if (hint) {
          const atHero = window.pageYOffset < innerHeight * 0.35;
          hint.style.opacity = atHero && !hintTimedOut ? "1" : "0";
        }
      };
      addEventListener("scroll", onScroll, { passive: true });
      window.__cwRefreshChrome = onScroll;
      addEventListener("keydown", (e) => {
        if (currentMode !== "site" || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.target.closest("input, textarea, select, [contenteditable]")) return;
        const idx = ["1", "2", "3", "4", "5", "6"].indexOf(e.key);
        if (idx >= 0) gotoSite(dotSections[idx]);
      });
      onScroll();
      if (window.gsap && !reduced) {
        window.gsap.fromTo(".cw-letter",
          { opacity: 0, y: 70, rotateX: -70 },
          { opacity: 1, y: 0, rotateX: 0, duration: 1.15, ease: "power3.out", stagger: 0.055, delay: 0.55 });
      }
    }

    if (window.gsap && window.ScrollTrigger && !reduced) {
      window.gsap.registerPlugin(window.ScrollTrigger);
      reveals.forEach((el) => {
        window.gsap.fromTo(el,
          cwV2 ? { opacity: 0, y: 46, filter: "blur(10px)" } : { opacity: 0, y: 26 },
          {
            opacity: 1,
            y: 0,
            filter: "blur(0px)",
            duration: cwV2 ? 1.25 : 1.1,
            ease: cwV2 ? "power3.out" : "power2.out",
            scrollTrigger: { trigger: el, start: "top 88%" },
          });
      });
    } else if ("IntersectionObserver" in window && !reduced) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => {
            if (en.isIntersecting) {
              en.target.classList.add("in-view");
              io.unobserve(en.target);
            }
          });
        },
        { threshold: 0.12 }
      );
      reveals.forEach((el) => io.observe(el));
    } else {
      reveals.forEach((el) => el.classList.add("in-view"));
    }

    if ("IntersectionObserver" in window) {
      const projectIo = new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => {
            const i = Number(en.target.getAttribute("data-cw-project"));
            if (en.isIntersecting) {
              cwState.projectFloat = i;
              cwState.activeProjects.add(i);
            } else {
              cwState.activeProjects.delete(i);
            }
          });
        },
        { rootMargin: "-30% 0px -30% 0px", threshold: 0 }
      );
      root.querySelectorAll("[data-cw-project]").forEach((s) => projectIo.observe(s));

      const spy = new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => {
            if (en.isIntersecting) {
              const key = en.target.id.replace("cw-", "");
              root
                .querySelectorAll(".cw-links a[data-scroll]")
                .forEach((a) => a.classList.toggle("active", a.getAttribute("data-scroll") === key));
            }
          });
        },
        { rootMargin: "-40% 0px -55% 0px", threshold: 0 }
      );
      root.querySelectorAll("section[id^='cw-']").forEach((s) => spy.observe(s));
    }
  }

  async function initCreativeWorkspace() {
    if (cwV3) { initUniverse(); return; }
    if (cwState.sceneStarted || cwState.sceneFailed) return;
    cwState.sceneStarted = true;
    let THREE;
    try {
      THREE = await import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js");
    } catch (e) {
      cwState.sceneFailed = true;
      const canvas = byId("cw-stage");
      if (canvas) canvas.style.display = "none";
      const hint = byId("cw-art-hint");
      if (hint) hint.style.display = "none";
      cwHideLoader();
      return;
    }
    try {
      runCreativeWorkspace(THREE);
      if (cwV2) setTimeout(cwHideLoader, 900);
    } catch (e) {
      cwState.sceneFailed = true;
      const canvas = byId("cw-stage");
      if (canvas) canvas.style.display = "none";
      const hint = byId("cw-art-hint");
      if (hint) hint.style.display = "none";
      cwHideLoader();
    }
  }

  function runCreativeWorkspace(THREE) {
    const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let isMobile=innerWidth<820;
    let renderer;
    try{
      renderer=new THREE.WebGLRenderer({canvas:byId('cw-stage'),antialias:true});
    }catch(e){byId('cw-stage').style.display='none';throw e;}
    renderer.setPixelRatio(Math.min(devicePixelRatio,isMobile?1.4:1.8));
    renderer.setSize(innerWidth,innerHeight);
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.06;
    const cwLoadManager=cwV2?new THREE.LoadingManager():null;
    if(cwLoadManager){
      cwLoadManager.onProgress=(url,loaded,total)=>{
        const pct=total?Math.round(loaded/total*100):100;
        const bar=byId('cw-loader-bar'),txt=byId('cw-loader-text');
        if(bar){bar.style.animation='none';bar.style.width=pct+'%';}
        if(txt)txt.textContent='Entering the workspace · '+pct+'%';
      };
      cwLoadManager.onLoad=()=>setTimeout(cwHideLoader,650);
    }
    const scene=new THREE.Scene();
    scene.background=new THREE.Color(0xf6f1e8);
    scene.fog=new THREE.Fog(0xf6f1e8,26,60);
    const camera=new THREE.PerspectiveCamera(42,innerWidth/innerHeight,.1,120);
    camera.position.set(7.5,4.6,13);

    /* natural light: soft daylight from the window, gentle fill */
    scene.add(new THREE.HemisphereLight(0xfff6e8,0xcbb99e,.85));
    const sun=new THREE.DirectionalLight(0xffe9c4,2.5);
    sun.position.set(-11,9,5);sun.castShadow=true;
    sun.shadow.mapSize.set(isMobile?1024:2048,isMobile?1024:2048);
    sun.shadow.camera.left=-14;sun.shadow.camera.right=14;
    sun.shadow.camera.top=14;sun.shadow.camera.bottom=-8;
    sun.shadow.radius=cwV2?11:6;sun.shadow.bias=cwV2?-.0009:-.0004;
    scene.add(sun);
    const fill=new THREE.DirectionalLight(0xe8eef7,.5);
    fill.position.set(9,6,10);scene.add(fill);

    /* materials */
    function woodTexture(base='#c8a06b',dark='#a87f4e'){
      const c=document.createElement('canvas');c.width=512;c.height=512;
      const g=c.getContext('2d');g.fillStyle=base;g.fillRect(0,0,512,512);
      for(let i=0;i<90;i++){
        g.strokeStyle=dark;g.globalAlpha=.05+Math.random()*.12;
        g.lineWidth=.6+Math.random()*2.2;g.beginPath();
        const y=Math.random()*512;g.moveTo(0,y);
        for(let x=0;x<=512;x+=32)g.lineTo(x,y+Math.sin(x*.02+i)*3);
        g.stroke();
      }
      const tex=new THREE.CanvasTexture(c);
      tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.colorSpace=THREE.SRGBColorSpace;
      return tex;
    }
    const oak=new THREE.MeshStandardMaterial({map:woodTexture(),roughness:.62});
    const oakDark=new THREE.MeshStandardMaterial({map:woodTexture('#a87f4e','#8a663c'),roughness:.68});
    const wallMat=new THREE.MeshStandardMaterial({color:0xf1e9db,roughness:.95});
    const floorMat=new THREE.MeshStandardMaterial({map:woodTexture('#d9bd92','#c2a374'),roughness:.8});
    floorMat.map.repeat.set(6,6);
    const whiteMat=new THREE.MeshStandardMaterial({color:0xfbf8f2,roughness:.5});
    const graphite=new THREE.MeshStandardMaterial({color:0x35322e,roughness:.45,metalness:.35});
    const alu=new THREE.MeshStandardMaterial({color:0xc9ccd1,roughness:.32,metalness:.85});
    const fabric=new THREE.MeshStandardMaterial({color:0xb9ac97,roughness:.95});
    const ceramic=new THREE.MeshStandardMaterial({color:0xe9e2d4,roughness:.35});
    const leafMat=new THREE.MeshStandardMaterial({color:0x6d8a60,roughness:.8,side:THREE.DoubleSide});

    function box(w,h,d,mat,x=0,y=0,z=0){
      const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
      m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;
    }
    const room=new THREE.Group();scene.add(room);

    /* room: floor, back wall, side wall, rug */
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(60,44),floorMat);
    floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;room.add(floor);
    const backWall=new THREE.Mesh(new THREE.PlaneGeometry(60,26),wallMat);
    backWall.position.set(0,13,-4.6);backWall.receiveShadow=true;room.add(backWall);
    const sideWall=new THREE.Mesh(new THREE.PlaneGeometry(44,26),
      new THREE.MeshStandardMaterial({color:0xece2d2,roughness:.95}));
    sideWall.rotation.y=Math.PI/2;sideWall.position.set(-11,13,6);
    sideWall.receiveShadow=true;room.add(sideWall);
    const rug=box(13,.06,8,new THREE.MeshStandardMaterial({color:0xe4d8c3,roughness:1}),.4,.03,2.6);
    rug.castShadow=false;room.add(rug);

    /* window on the side wall: frame, bright panes, soft light patch */
    const windowGroup=new THREE.Group();
    windowGroup.position.set(-10.9,6.4,1.5);windowGroup.rotation.y=Math.PI/2;
    const paneMat=new THREE.MeshBasicMaterial({color:0xfff3da});
    const pane=new THREE.Mesh(new THREE.PlaneGeometry(6.4,8.6),paneMat);
    windowGroup.add(pane);
    [[0,4.4,6.8,.28],[0,-4.4,6.8,.28],[-3.35,0,.28,9.1],[3.35,0,.28,9.1],
     [0,0,.14,8.6],[-1.65,0,.1,8.6],[1.65,0,.1,8.6],[0,1.45,6.4,.1],[0,-1.45,6.4,.1]]
     .forEach(([x,y,w,h])=>windowGroup.add(box(w,h,.22,whiteMat,x,y,.06)));
    room.add(windowGroup);
    const lightPatch=new THREE.Mesh(new THREE.PlaneGeometry(11,7),
      new THREE.MeshBasicMaterial({color:0xffedc9,transparent:true,opacity:.16,depthWrite:false}));
    lightPatch.rotation.x=-Math.PI/2;lightPatch.rotation.z=.5;
    lightPatch.position.set(-4.4,.08,2.4);room.add(lightPatch);

    /* framed print + small shelf with books on the back wall */
    const frame=box(3.3,3.9,.14,oakDark,5.6,7.7,-4.45);room.add(frame);
    const matBoard=box(2.95,3.55,.05,whiteMat,5.6,7.7,-4.36);room.add(matBoard);
    const portraitTex=new THREE.TextureLoader(cwLoadManager||undefined).load(PROFILE.logo);
    portraitTex.colorSpace=THREE.SRGBColorSpace;
    const portrait=new THREE.Mesh(new THREE.PlaneGeometry(2.4,2.4),
      new THREE.MeshBasicMaterial({map:portraitTex}));
    portrait.position.set(5.6,7.95,-4.32);room.add(portrait);
    const namePlate=box(1.5,.3,.04,alu,5.6,6.32,-4.34);room.add(namePlate);
    room.add(box(4.4,.16,1,oak,5.6,4.6,-4.05));
    ['#8a4b3a','#274690','#5d7a52','#c8a06b','#35322e'].forEach((c,i)=>{
      room.add(box(.42,1.5+((i*37)%3)*.16,.72,
        new THREE.MeshStandardMaterial({color:c,roughness:.8}),4.05+i*.5,5.45,-4.05));
    });
    const shelfPlantPot=new THREE.Mesh(new THREE.CylinderGeometry(.34,.27,.55,20),ceramic);
    shelfPlantPot.position.set(7.3,4.96,-4.05);shelfPlantPot.castShadow=true;room.add(shelfPlantPot);

    /* the desk */
    const desk=new THREE.Group();room.add(desk);
    const deskTop=box(10.6,.32,4.4,oak,0,3.05,-.6);desk.add(deskTop);
    [[-4.9,-2.4],[4.9,-2.4],[-4.9,1.2],[4.9,1.2]].forEach(([x,z])=>{
      desk.add(box(.3,2.9,.3,oakDark,x,1.45,z));
    });
    desk.add(box(3.4,2.1,3.9,whiteMat,3.4,1.6,-.65)); /* drawer unit */
    [2.35,1.62,.9].forEach(y=>{
      desk.add(box(3.0,.05,.06,alu,3.4,y,1.33));
    });

    /* monitor: the showcase screen */
    const monitor=new THREE.Group();monitor.position.set(.7,3.21,-1.7);desk.add(monitor);
    monitor.add(box(2.3,.14,1.5,graphite,0,.07,0));
    monitor.add(box(.34,1.7,.24,graphite,0,.95,-.28));
    const monitorFrame=box(6.1,3.7,.18,graphite,0,3.05,0);monitor.add(monitorFrame);
    function screenCanvas(draw){
      const c=document.createElement('canvas');c.width=1024;c.height=600;
      draw(c.getContext('2d'),1024,600);
      const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex;
    }
    const homeScreen=screenCanvas((g,w,h)=>{
      g.fillStyle='#faf6ee';g.fillRect(0,0,w,h);
      g.fillStyle='#274690';g.font='500 30px Inter,sans-serif';
      g.fillText('H U S S E I N   T A H A',70,120);
      g.fillStyle='#26231f';g.font='400 92px Georgia,serif';
      g.fillText('Full Stack',66,248);g.fillText('Developer',66,352);
      g.fillStyle='#5c564c';g.font='300 36px Inter,sans-serif';
      g.fillText('React \u00b7 Next.js \u00b7 NestJS \u00b7 TypeScript',70,438);
      g.fillStyle='#c8a06b';g.fillRect(70,486,180,6);
    });
    const monitorScreen=new THREE.Mesh(new THREE.PlaneGeometry(5.78,3.38),
      new THREE.MeshBasicMaterial({map:homeScreen}));
    monitorScreen.position.set(0,3.05,.11);monitor.add(monitorScreen);

    /* generated canvas artwork in the same warm v12 palette */
    const CW_PALETTES=[
      ['#f6f1e8','#e0aa6e','#274690'],['#efe7da','#c8a06b','#35322e'],
      ['#fbf8f2','#b07a56','#5d7a52'],['#f1e9db','#8a4b3a','#274690'],
      ['#ece2d2','#c0563a','#35322e'],['#f6f1e8','#5d7a52','#8a663c']
    ];
    function cwInitials(name){
      const parts=String(name).split(/[^A-Za-z0-9]+/).filter(Boolean);
      if(!parts.length)return 'HT';
      if(parts.length===1)return parts[0].slice(0,2).toUpperCase();
      return (parts[0][0]+parts[1][0]).toUpperCase();
    }
    function cwWrap(g,text,x,y,maxWidth,lineHeight,maxLines){
      const words=String(text||'').split(/\s+/).filter(Boolean);
      let line='',lines=0;
      for(const word of words){
        const test=line?line+' '+word:word;
        if(g.measureText(test).width>maxWidth&&line){
          g.fillText(line,x,y);y+=lineHeight;lines++;line=word;
          if(maxLines&&lines>=maxLines-1)break;
        }else line=test;
      }
      if(line&&(!maxLines||lines<maxLines))g.fillText(line,x,y);
      return y;
    }
    function cwRoundRect(g,x,y,w,h,r){
      g.beginPath();
      if(g.roundRect)g.roundRect(x,y,w,h,r);else g.rect(x,y,w,h);
      g.fill();
    }
    /* monitor = the current project, drawn as a browser window */
    function browserTexture(project,index){
      const c=document.createElement('canvas');c.width=1280;c.height=748;
      const g=c.getContext('2d');
      const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
      const url='github.com/HussienTaha/'+project.repo;
      const pal=CW_PALETTES[index%CW_PALETTES.length];
      /* browser chrome */
      g.fillStyle='#1b1d23';g.fillRect(0,0,1280,748);
      g.fillStyle='#262932';g.fillRect(0,0,1280,92);
      ['#ff5f57','#febc2e','#28c840'].forEach((col,i)=>{
        g.fillStyle=col;g.beginPath();g.arc(42+i*38,34,11,0,7);g.fill();});
      g.fillStyle='#343945';cwRoundRect(g,170,12,430,46,12);
      g.fillStyle='#e8e2d4';g.font='500 25px Inter,sans-serif';
      g.fillText(project.name.slice(0,26),196,44);
      g.fillStyle='#1e2129';g.fillRect(0,58,1280,52);
      g.fillStyle='#9aa3b2';g.font='400 30px Inter,sans-serif';
      g.fillText('\u2039  \u203a  \u27f3',34,96);
      g.fillStyle='#2c303c';cwRoundRect(g,190,66,900,38,19);
      g.fillStyle='#e0aa6e';g.font='500 23px Inter,sans-serif';
      g.fillText('\uD83D\uDD12',214,94);
      g.fillStyle='#d9d3c4';g.font='400 24px Inter,sans-serif';
      g.fillText(url,252,94);
      /* generated project poster preview (warm v12 palette) */
      const grad=g.createLinearGradient(0,110,1280,748);
      grad.addColorStop(0,pal[0]);grad.addColorStop(1,'#e4d8c3');
      g.fillStyle=grad;g.fillRect(0,110,1280,638);
      g.globalAlpha=.16;g.fillStyle=pal[1];
      g.beginPath();g.arc(1080,300,300,0,7);g.fill();
      g.beginPath();g.arc(150,690,190,0,7);g.fill();
      g.globalAlpha=1;
      g.fillStyle=pal[2];g.font='500 30px Inter,sans-serif';
      g.fillText('H U S S E I N   T A H A   \u00b7   P R O J E C T',80,220);
      g.fillStyle='#26231f';g.font='400 84px Georgia,serif';
      cwWrap(g,project.name,76,330,900,92,2);
      g.fillStyle='#5c564c';g.font='300 34px Inter,sans-serif';
      cwWrap(g,project.desc,80,520,880,46,3);
      g.fillStyle=pal[1];g.fillRect(80,660,180,7);
      g.fillStyle=pal[2];g.font='500 28px Inter,sans-serif';
      g.fillText(project.tech.join('  \u00b7  '),290,672);
      g.fillStyle=pal[2];g.globalAlpha=.85;g.font='400 150px Georgia,serif';
      g.fillText(cwInitials(project.name),1010,650);g.globalAlpha=1;
      tex.needsUpdate=true;
      return tex;
    }
    const projectTextures=cwProjects.map(browserTexture);

    /* laptop, open, angled */
    const laptop=new THREE.Group();laptop.position.set(-3.6,3.21,-.5);laptop.rotation.y=.42;desk.add(laptop);
    laptop.add(box(2.9,.12,2,alu,0,.06,0));
    const laptopScreenGroup=new THREE.Group();
    laptopScreenGroup.position.set(0,.1,-.95);laptopScreenGroup.rotation.x=-1.88;
    laptop.add(laptopScreenGroup);
    laptopScreenGroup.add(box(2.9,1.95,.09,alu,0,.97,0));
    const codeScreen=screenCanvas((g,w,h)=>{
      g.fillStyle='#2b2926';g.fillRect(0,0,w,h);
      const colors=['#c8a06b','#9db8e8','#a8c69f','#e8e2d4','#8a8578'];
      let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
      for(let row=0;row<15;row++){
        let x=56+((row%4)*36);
        for(let seg=0;seg<4;seg++){
          const len=60+rnd()*190;
          g.fillStyle=colors[Math.floor(rnd()*colors.length)];
          g.globalAlpha=.85;g.fillRect(x,52+row*36,len,15);x+=len+26;
          if(x>900)break;
        }
      }
    });
    const laptopScreen=new THREE.Mesh(new THREE.PlaneGeometry(2.66,1.72),
      new THREE.MeshBasicMaterial({map:codeScreen}));
    /* v2: code that types itself on the laptop */
    let laptopCanvas=null,laptopCtx=null,laptopTex=null;
    if(cwV2){
      laptopCanvas=document.createElement('canvas');
      laptopCanvas.width=1024;laptopCanvas.height=600;
      laptopCtx=laptopCanvas.getContext('2d');
      laptopTex=new THREE.CanvasTexture(laptopCanvas);
      laptopTex.colorSpace=THREE.SRGBColorSpace;
      laptopScreen.material.map=laptopTex;
    }
    const CW_CODE=[
      ['const developer = {','#e0aa6e'],['  name: "Hussein Taha",','#a8c69f'],
      ['  stack: ["React","Next.js","NestJS"],','#9db8e8'],
      ['  databases: ["MongoDB","PostgreSQL"],','#a8c69f'],
      ['  aiAssisted: true,','#e8e2d4'],['};','#e0aa6e'],['','#e8e2d4'],
      ['async function build(product) {','#9db8e8'],
      ['  const api = await nest.create();','#e8e2d4'],
      ['  const ui = await next.render();','#e8e2d4'],
      ['  return ship(api, ui);','#a8c69f'],['}','#9db8e8']];
    let laptopTypedAt=0;
    function drawLaptopCode(t){
      if(!laptopCtx)return;
      const g=laptopCtx;
      g.fillStyle='#232019';g.fillRect(0,0,1024,600);
      g.fillStyle='#171410';g.fillRect(0,0,1024,54);
      ['#ff5f57','#febc2e','#28c840'].forEach((col,i)=>{
        g.fillStyle=col;g.beginPath();g.arc(34+i*34,27,10,0,7);g.fill();});
      g.fillStyle='#b3ab9c';g.font='500 24px Inter,sans-serif';
      g.fillText('hussein.ts — creative workspace',150,36);
      const total=CW_CODE.reduce((n,l)=>n+l[0].length+1,0);
      let budget=Math.floor((t*14)%(total+90));
      g.font='400 33px "JetBrains Mono",monospace';
      let cx=56,cy=118;
      for(const [line,col] of CW_CODE){
        if(budget<=0)break;
        const shown=line.slice(0,Math.max(0,Math.min(line.length,budget)));
        g.fillStyle=col;g.fillText(shown,56,cy);
        cx=56+g.measureText(shown).width;cy+=40;budget-=line.length+1;
        if(budget<0){cy-=40;break;}
      }
      if(Math.floor(t*2)%2===0){g.fillStyle='#e0aa6e';g.fillRect(cx+6,cy-26,14,32);}
      laptopTex.needsUpdate=true;
    }
    laptopScreen.position.set(0,.97,.06);laptopScreenGroup.add(laptopScreen);
    if(cwV2){laptop.scale.setScalar(1.2);laptop.position.set(-3.85,3.21,-.3);laptop.rotation.y=.58;}

    /* keyboard + mouse */
    const keyboard=new THREE.Group();keyboard.position.set(.7,3.27,.85);desk.add(keyboard);
    keyboard.add(box(4.3,.14,1.45,whiteMat,0,0,0));
    {
      const keyGeo=new THREE.BoxGeometry(.24,.09,.24);
      const keys=new THREE.InstancedMesh(keyGeo,
        new THREE.MeshStandardMaterial({color:0xece5d8,roughness:.6}),70);
      const dummy=new THREE.Object3D();let idx=0;
      for(let r=0;r<5;r++)for(let c=0;c<14;c++){
        dummy.position.set(-1.95+c*.3,.1,-.52+r*.27);
        dummy.updateMatrix();keys.setMatrixAt(idx++,dummy.matrix);
      }
      keys.castShadow=true;keyboard.add(keys);
    }
    const mouseMesh=new THREE.Mesh(new THREE.SphereGeometry(.34,24,18),whiteMat);
    mouseMesh.scale.set(.85,.5,1.25);mouseMesh.position.set(3.35,3.36,.85);
    mouseMesh.castShadow=true;desk.add(mouseMesh);

    /* mug, notebook, pencil, plant, lamp */
    const mug=new THREE.Group();mug.position.set(-1.9,3.21,1.05);desk.add(mug);
    const mugBody=new THREE.Mesh(new THREE.CylinderGeometry(.34,.3,.72,26),ceramic);
    mugBody.position.y=.36;mugBody.castShadow=true;mug.add(mugBody);
    const coffee=new THREE.Mesh(new THREE.CircleGeometry(.3,26),
      new THREE.MeshStandardMaterial({color:0x4a3220,roughness:.25}));
    coffee.rotation.x=-Math.PI/2;coffee.position.y=.68;mug.add(coffee);
    const handle=new THREE.Mesh(new THREE.TorusGeometry(.22,.055,12,26,Math.PI),ceramic);
    handle.position.set(.36,.38,0);handle.rotation.z=-Math.PI/2;mug.add(handle);

    const notebook=box(1.7,.09,2.3,new THREE.MeshStandardMaterial({color:0x274690,roughness:.75}),
      -3.1,3.26,1.15);
    notebook.rotation.y=-.28;desk.add(notebook);
    const pages=box(1.58,.1,2.18,whiteMat,-3.08,3.27,1.13);pages.rotation.y=-.28;desk.add(pages);
    const pencil=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,1.5,8),
      new THREE.MeshStandardMaterial({color:0xc8a06b,roughness:.6}));
    pencil.rotation.set(Math.PI/2,0,.9);pencil.position.set(-2.2,3.3,1.5);
    pencil.castShadow=true;desk.add(pencil);

    function plant(x,y,z,scale=1){
      const g=new THREE.Group();g.position.set(x,y,z);g.scale.setScalar(scale);
      const pot=new THREE.Mesh(new THREE.CylinderGeometry(.42,.33,.68,22),
        new THREE.MeshStandardMaterial({color:0xb07a56,roughness:.85}));
      pot.position.y=.34;pot.castShadow=true;g.add(pot);
      for(let i=0;i<11;i++){
        const leaf=new THREE.Mesh(new THREE.SphereGeometry(.5,10,8),leafMat);
        const a=i/11*Math.PI*2;
        leaf.scale.set(.16,1.15,.42);
        leaf.position.set(Math.cos(a)*.3,1.15+((i*29)%4)*.14,Math.sin(a)*.3);
        leaf.rotation.set(Math.sin(a)*.55,0,Math.cos(a)*.55);
        leaf.castShadow=true;g.add(leaf);
      }
      return g;
    }
    const deskPlant=plant(4.55,3.21,-1.9,.95);desk.add(deskPlant);
    const floorPlant=plant(cwV2?-8.55:-9.3,0,cwV2?4.9:3.9,1.75);room.add(floorPlant);

    const lamp=new THREE.Group();lamp.position.set(-4.7,3.21,-2);desk.add(lamp);
    const lampBase=new THREE.Mesh(new THREE.CylinderGeometry(.55,.62,.14,26),graphite);
    lampBase.position.y=.07;lampBase.castShadow=true;lamp.add(lampBase);
    const lampArm=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,3.4,12),graphite);
    lampArm.position.set(.55,1.7,0);lampArm.rotation.z=-.34;lampArm.castShadow=true;lamp.add(lampArm);
    const shade=new THREE.Mesh(new THREE.ConeGeometry(.72,1.05,28,1,true),
      new THREE.MeshStandardMaterial({color:0xe9e2d4,roughness:.6,side:THREE.DoubleSide}));
    shade.position.set(1.35,3.45,0);shade.rotation.z=.5;shade.castShadow=true;lamp.add(shade);


    /* night extras: moon, stars, string lights, clock, steam */
    const moon=new THREE.Mesh(new THREE.CircleGeometry(.85,40),
      new THREE.MeshBasicMaterial({color:0xf7ecd2,transparent:true,opacity:0}));
    moon.position.set(1.1,2.9,.02);windowGroup.add(moon);
    const moonGlow=new THREE.Mesh(new THREE.CircleGeometry(1.5,40),
      new THREE.MeshBasicMaterial({color:0xf7ecd2,transparent:true,opacity:0,depthWrite:false}));
    moonGlow.position.set(1.1,2.9,.01);windowGroup.add(moonGlow);
    const starGeo=new THREE.BufferGeometry();
    {
      const pts=[];
      for(let i=0;i<140;i++)pts.push((Math.random()-.5)*6.2,(Math.random()-.5)*8.4,.03);
      starGeo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    }
    const stars=new THREE.Points(starGeo,new THREE.PointsMaterial({
      color:0xfff6dd,size:.055,transparent:true,opacity:0}));
    windowGroup.add(stars);

    const bulbMat=new THREE.MeshBasicMaterial({color:0xffc98a,transparent:true,opacity:0});
    for(let i=0;i<13;i++){
      const x=3.6+i*.34,y=4.42-Math.sin(i/12*Math.PI)*.34;
      const bulb=new THREE.Mesh(new THREE.SphereGeometry(.075,12,10),bulbMat);
      bulb.position.set(x,y,-3.5);room.add(bulb);
    }
    const stringLight=new THREE.PointLight(0xffbe78,0,13,1.8);
    stringLight.position.set(5.6,4.6,-2.6);room.add(stringLight);

    const clockGroup=new THREE.Group();clockGroup.position.set(-6.9,8.6,-4.42);room.add(clockGroup);
    const clockFace=new THREE.Mesh(new THREE.CylinderGeometry(1.05,1.05,.12,44),whiteMat);
    clockFace.rotation.x=Math.PI/2;clockGroup.add(clockFace);
    const clockRim=new THREE.Mesh(new THREE.TorusGeometry(1.05,.07,12,48),oakDark);
    clockGroup.add(clockRim);
    function hand(len,w,mat){
      const g=new THREE.Group();
      const m=box(w,len,.04,mat,0,len/2-.12,.09);g.add(m);clockGroup.add(g);return g;
    }
    const hourHand=hand(.55,.09,graphite),minuteHand=hand(.82,.06,graphite);
    const secondHand=hand(.9,.03,new THREE.MeshBasicMaterial({color:0xc0563a}));

    const steamMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false});
    const steam=[];
    if(cwV2){
      /* soft radial-gradient sprites: a wispy column, not bubbles */
      const sc=document.createElement('canvas');sc.width=sc.height=128;
      const sg=sc.getContext('2d');
      const sgrad=sg.createRadialGradient(64,64,2,64,64,62);
      sgrad.addColorStop(0,'rgba(255,246,232,.85)');
      sgrad.addColorStop(.45,'rgba(255,246,232,.32)');
      sgrad.addColorStop(1,'rgba(255,246,232,0)');
      sg.fillStyle=sgrad;sg.fillRect(0,0,128,128);
      const steamTex=new THREE.CanvasTexture(sc);
      for(let i=0;i<11;i++){
        const puff=new THREE.Sprite(new THREE.SpriteMaterial({
          map:steamTex,transparent:true,opacity:0,depthWrite:false}));
        puff.position.set(-1.9,3.98,1.05);
        puff.userData.phase=i/11;desk.add(puff);steam.push(puff);
      }
    }else{
      for(let i=0;i<7;i++){
        const puff=new THREE.Mesh(new THREE.SphereGeometry(.11,12,10),steamMat);
        puff.position.set(-1.9,3.95+i*.17,1.05);
        puff.userData.phase=i*.9;desk.add(puff);steam.push(puff);
      }
    }
    const lampLight=new THREE.PointLight(0xffc98a,0,17,1.7);
    lampLight.position.set(-3.3,6.6,-2);lampLight.castShadow=true;
    lampLight.shadow.mapSize.set(1024,1024);desk.add(lampLight);
    const bulbGlow=new THREE.Mesh(new THREE.SphereGeometry(.3,18,14),
      new THREE.MeshBasicMaterial({color:0xffd9a0,transparent:true,opacity:0,depthWrite:false}));
    bulbGlow.position.set(-3.35,6.66,-2);desk.add(bulbGlow);
    const screenGlow=new THREE.PointLight(0xdfe8ff,0,13,1.8);
    screenGlow.position.set(.7,6.2,.6);desk.add(screenGlow);

    /* ---- v2 atmosphere: dust motes, sun shaft, floor sheen ---- */
    let cwDust=null,cwDustBase=null,cwSunShaft=null,cwFloorSheen=null;
    let cwSunDisc=null,cwSunGlow=null,cwGalleryLight=null;
    let lampOn=true,lampMix=1,hoveredFrame=null;
    if(cwV2){
      const dustCount=reducedMotion?0:(isMobile?130:340);
      if(dustCount){
        const pos=new Float32Array(dustCount*3);cwDustBase=[];
        for(let i=0;i<dustCount;i++){
          const x=-9+Math.random()*19,y=.6+Math.random()*9.5,z=-4+Math.random()*11;
          pos.set([x,y,z],i*3);
          cwDustBase.push({x,y,z,phase:Math.random()*7,speed:.12+Math.random()*.3});
        }
        const dustGeo=new THREE.BufferGeometry();
        dustGeo.setAttribute('position',new THREE.BufferAttribute(pos,3));
        cwDust=new THREE.Points(dustGeo,new THREE.PointsMaterial({
          color:0xffd9a0,size:.045,transparent:true,opacity:.5,
          blending:THREE.AdditiveBlending,depthWrite:false}));
        room.add(cwDust);
      }
      cwSunShaft=new THREE.Mesh(new THREE.PlaneGeometry(13,7.5),
        new THREE.MeshBasicMaterial({color:0xffedc9,transparent:true,opacity:0,
          blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
      cwSunShaft.position.set(-5.5,4.6,1.8);
      cwSunShaft.rotation.set(.2,.9,-.55);
      room.add(cwSunShaft);
      cwFloorSheen=new THREE.Mesh(new THREE.PlaneGeometry(17,9),
        new THREE.MeshBasicMaterial({color:0xe0aa6e,transparent:true,opacity:.06,
          blending:THREE.AdditiveBlending,depthWrite:false}));
      cwFloorSheen.rotation.x=-Math.PI/2;
      cwFloorSheen.position.set(.5,.09,1.6);
      room.add(cwFloorSheen);
      lamp.traverse(o=>{o.userData.isLamp=true;});
      cwSunDisc=new THREE.Mesh(new THREE.CircleGeometry(.52,40),
        new THREE.MeshBasicMaterial({color:0xffc46b,transparent:true,opacity:0}));
      cwSunDisc.position.set(-.82,2.45,.045);windowGroup.add(cwSunDisc);
      cwSunGlow=new THREE.Mesh(new THREE.CircleGeometry(1.1,40),
        new THREE.MeshBasicMaterial({color:0xffbe78,transparent:true,opacity:0,depthWrite:false}));
      cwSunGlow.position.set(-.82,2.45,.035);windowGroup.add(cwSunGlow);
      cwGalleryLight=new THREE.PointLight(0xffc98a,20,24,1.7);
      cwGalleryLight.position.set(0,8.6,2.2);room.add(cwGalleryLight);
      /* calmer day shadows: plants stop throwing giant silhouettes */
      floorPlant.traverse(o=>{o.castShadow=false;});
      deskPlant.traverse(o=>{if(o!==deskPlant)o.castShadow=false;});
    }


    /* ---- gallery wall: framed posters of Hussien's projects ---- */
    const FRAME_ITEMS=cwFrameItems();
    function framePhotoTexture(item,w,h){
      const tex=new THREE.TextureLoader(cwLoadManager||undefined).load(item.photo,loaded=>{
        const img=loaded.image;
        if(img&&img.width&&img.height){
          const frameAspect=w/h,imageAspect=img.width/img.height;
          if(imageAspect>frameAspect){
            loaded.repeat.set(frameAspect/imageAspect,1);
            loaded.offset.set((1-loaded.repeat.x)/2,0);
          }else{
            loaded.repeat.set(1,imageAspect/frameAspect);
            loaded.offset.set(0,(1-loaded.repeat.y)/2);
          }
          loaded.needsUpdate=true;
        }
      });
      tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
      return tex;
    }
    function framePosterTexture(item,index){
      const c=document.createElement('canvas');c.width=512;c.height=660;
      const g=c.getContext('2d');
      const pal=CW_PALETTES[index%CW_PALETTES.length];
      const grad=g.createLinearGradient(0,0,512,660);
      grad.addColorStop(0,pal[0]);grad.addColorStop(1,'#e4d8c3');
      g.fillStyle=grad;g.fillRect(0,0,512,660);
      g.globalAlpha=.18;g.fillStyle=pal[1];
      g.beginPath();g.arc(420,140,170,0,7);g.fill();
      g.beginPath();g.arc(60,580,130,0,7);g.fill();
      g.globalAlpha=.5;g.strokeStyle=pal[1];g.lineWidth=3;
      g.strokeRect(26,26,460,608);g.globalAlpha=1;
      g.fillStyle=pal[2];g.font='400 150px Georgia,serif';g.textAlign='center';
      g.fillText(cwInitials(item.title),256,300);
      g.fillStyle=pal[1];g.fillRect(196,345,120,6);
      g.fillStyle='#26231f';g.font='500 40px Georgia,serif';
      cwWrap(g,item.title,256,430,420,48,3);
      g.fillStyle='#5c564c';g.font='400 25px Inter,sans-serif';
      cwWrap(g,item.meta,256,575,420,34,2);
      g.fillStyle=pal[2];g.font='500 20px Inter,sans-serif';
      g.fillText('H U S S E I N   T A H A',256,628);
      g.textAlign='left';
      const tex=new THREE.CanvasTexture(c);
      tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
      return tex;
    }
    const rightWall=new THREE.Mesh(new THREE.PlaneGeometry(44,26),
      new THREE.MeshStandardMaterial({color:0xe9dfcf,roughness:.95}));
    rightWall.rotation.y=-Math.PI/2;rightWall.position.set(12.5,13,6);
    rightWall.receiveShadow=true;room.add(rightWall);
    const artFrames=[];
    function hangArt(index,x,y,z,rotY,w=2.05,h=2.65){
      if(cwV2){ /* photos are the hero backdrop: a touch larger and proud of the wall */
        if(rotY===0)z+=.07;else x-=.07;
        if(y>9)y-=.6; /* top row fully in frame under the nav */
      }
      const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=rotY;
      if(cwV2)g.scale.setScalar(1.1);
      const fr=box(w+.24,h+.24,.13,oakDark,0,0,0);g.add(fr);
      const mat=box(w+.06,h+.06,.05,whiteMat,0,0,.05);g.add(mat);
      const item=FRAME_ITEMS[index];
      const tex=item.photo?framePhotoTexture(item,w,h):framePosterTexture(item,index);
      const art=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
        new THREE.MeshBasicMaterial({map:tex}));
      art.position.z=.09;g.add(art);
      if(cwV2){
        const halo=new THREE.Mesh(new THREE.PlaneGeometry(w+.55,h+.55),
          new THREE.MeshBasicMaterial({color:0xe0aa6e,transparent:true,opacity:.07,
            blending:THREE.AdditiveBlending,depthWrite:false}));
        halo.position.z=-.04;g.add(halo);
      }
      const spotBar=box(w*.7,.07,.07,
        cwV2?graphite.clone():graphite,0,h/2+.32,.3);g.add(spotBar);
      g.userData={index,title:FRAME_ITEMS[index].title,meta:FRAME_ITEMS[index].meta+' · Hussein Taha',
        photo:FRAME_ITEMS[index].photo||null,
        photoNo:FRAME_ITEMS[index].photo?Number(FRAME_ITEMS[index].photo.match(/photo-(\d+)/)[1]):0,
        spotBar:spotBar,artMesh:art,baseRotY:rotY,baseScale:cwV2?1.1:1,
        camPos:new THREE.Vector3(),lookPos:new THREE.Vector3(x,y,z)};
      const dir=new THREE.Vector3(Math.sin(rotY),0,Math.cos(rotY));
      const dist=innerWidth<820?8.6:5.4;
      g.userData.camPos.set(x+dir.x*dist,y+.15,z+dir.z*dist);
      room.add(g);artFrames.push(g);
      fr.userData.artGroup=g;art.userData.artGroup=g;mat.userData.artGroup=g;
      return g;
    }
    /* back wall gallery (around clock, monitor and portrait) */
    hangArt(4,-9.3,8.7,-4.42,0,2.3,2.9);
    hangArt(6,-3.9,9.3,-4.42,0,2.15,2.75);
    hangArt(2,-1.1,9.5,-4.42,0,2.0,2.55);
    hangArt(8,1.7,9.4,-4.42,0,2.05,2.65);
    hangArt(12,9.4,8.9,-4.42,0,2.15,2.75);
    hangArt(0,-9.2,5.2,-4.42,0,1.9,2.45);
    hangArt(14,-4.1,5.9,-4.42,0,1.8,2.3);
    hangArt(9,-6.35,5.15,-4.42,0,1.85,2.4);
    hangArt(15,9.5,5.3,-4.42,0,1.95,2.5);
    hangArt(13,-1.2,12.3,-4.42,0,1.9,2.4);
    /* right wall gallery */
    hangArt(1,12.35,8.8,-1.5,-Math.PI/2,2.05,2.65);
    hangArt(5,12.35,8.8,2.2,-Math.PI/2,2.05,2.65);
    hangArt(7,12.35,8.8,5.9,-Math.PI/2,2.05,2.65);
    hangArt(10,12.35,5.1,-1.5,-Math.PI/2,1.95,2.5);
    hangArt(11,12.35,5.1,2.2,-Math.PI/2,1.95,2.5);
    hangArt(3,12.35,5.1,5.9,-Math.PI/2,1.95,2.5);
    /* click a frame -> camera glides to it */
    let focusedArt=null,focusBlend=0;
    const portraitFocus=cwV2?{userData:{index:FRAME_ITEMS.length,portrait:true,photoNo:10,
      title:'Hussein Taha',meta:'Beach portrait',
      camPos:new THREE.Vector3(5.6,7.9,1.4),lookPos:new THREE.Vector3(5.6,7.7,-4.4)}}:null;
    /* one photo sequence: the nine wall photos, then the portrait */
    const cwPhotoGallery=cwV2?artFrames.filter(g=>g.userData.photo)
      .sort((a,b)=>a.userData.photoNo-b.userData.photoNo).concat(portraitFocus?[portraitFocus]:[]):[];
    if(portraitFocus){
      portrait.userData.artGroup=portraitFocus;
      frame.userData.artGroup=portraitFocus;
      matBoard.userData.artGroup=portraitFocus;
    }
    const cwClickTargets=cwV2?artFrames.concat([portrait,frame,matBoard]):artFrames;
    const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
    const captionEl=byId('cw-art-caption');
    function focusArt(g){
      focusedArt=g;
      byId('cw-art-title').textContent=g.userData.title;
      if(cwV2&&(g.userData.photo||g.userData.portrait)){
        byId('cw-art-meta').textContent=
          (g.userData.portrait?'Beach portrait':'Photo '+g.userData.photoNo+' of 9')+
          ' · '+(cwPhotoGallery.indexOf(g)+1)+' / '+cwPhotoGallery.length+
          ' · ← → to browse · Esc to return';
      }else{
        byId('cw-art-meta').textContent=g.userData.meta+' · '+(g.userData.index+1)+' / '+FRAME_ITEMS.length+
          (cwV2?' · ← → to browse · Esc to return':'');
      }
      captionEl.classList.add('show');
      byId('cw-art-hint').style.opacity=0;
      const tip=byId('cw-frame-tip');if(tip)tip.classList.remove('show');
    }
    function unfocusArt(){
      focusedArt=null;captionEl.classList.remove('show');
    }
    function stepArt(dir){
      if(!focusedArt)return;
      if(cwV2&&(focusedArt.userData.photo||focusedArt.userData.portrait)){
        const at=cwPhotoGallery.indexOf(focusedArt);
        focusArt(cwPhotoGallery[(at+dir+cwPhotoGallery.length)%cwPhotoGallery.length]);
        return;
      }
      const pool=cwV2?artFrames.filter(g=>!g.userData.photo):artFrames;
      const at=pool.indexOf(focusedArt);
      focusArt(pool[(at+dir+pool.length)%pool.length]);
    }
    byId('cw-art-close').addEventListener('click',unfocusArt);
    byId('cw-art-prev').addEventListener('click',()=>stepArt(-1));
    byId('cw-art-next').addEventListener('click',()=>stepArt(1));
    addEventListener('keydown',e=>{
      if(currentMode!=='site')return;
      if(e.key==='Escape')unfocusArt();
      if(e.key==='ArrowRight')stepArt(1);
      if(e.key==='ArrowLeft')stepArt(-1);
    });
    addEventListener('wheel',()=>{if(currentMode==='site'&&focusedArt)unfocusArt();},{passive:true});
    let downPos=null;
    renderer.domElement.style.touchAction='pan-y';
    addEventListener('pointerdown',e=>{if(currentMode==='site')downPos=[e.clientX,e.clientY];});
    addEventListener('pointerup',e=>{
      if(!downPos)return;
      const moved=Math.hypot(e.clientX-downPos[0],e.clientY-downPos[1]);
      downPos=null;
      if(currentMode!=='site'||moved>6||e.target.closest('a,button,.cw-nav,.cw-panel,#cw-art-caption'))return;
      pointer.x=e.clientX/innerWidth*2-1;
      pointer.y=-(e.clientY/innerHeight*2-1);
      raycaster.setFromCamera(pointer,camera);
      if(cwV2){
        const lampHits=raycaster.intersectObjects([lamp],true);
        if(lampHits.length){
          lampOn=!lampOn;
          const toast=byId('cw-toast');
          if(toast){
            toast.textContent=lampOn?'💡 Lamp on':'🌙 Lamp off';
            toast.classList.add('show');
            clearTimeout(toast._cwTimer);
            toast._cwTimer=setTimeout(()=>toast.classList.remove('show'),1800);
          }
          return;
        }
      }
      const hits=raycaster.intersectObjects(cwClickTargets,true);
      if(hits.length&&hits[0].object.userData.artGroup){
        focusArt(hits[0].object.userData.artGroup);
      }
    });
    addEventListener('pointermove',e=>{
      if(currentMode!=='site'||focusedArt)return;
      pointer.x=e.clientX/innerWidth*2-1;
      pointer.y=-(e.clientY/innerHeight*2-1);
      raycaster.setFromCamera(pointer,camera);
      const hits=raycaster.intersectObjects(cwClickTargets,true);
      hoveredFrame=hits.length&&artFrames.includes(hits[0].object.userData.artGroup)?hits[0].object.userData.artGroup:null;
      if(cwV2){
        const tip=byId('cw-frame-tip');
        const g=hits.length?hits[0].object.userData.artGroup:null;
        if(tip&&g&&g.userData){
          tip.textContent=g.userData.portrait?'Hussein Taha · Beach portrait'
            :g.userData.photo?'Hussein Taha · Photo '+g.userData.photoNo+' of 9'
            :g.userData.title;
          tip.style.left=e.clientX+'px';tip.style.top=e.clientY+'px';
          tip.classList.add('show');
        }else if(tip)tip.classList.remove('show');
      }
      let cursor=hits.length?'pointer':'';
      if(cwV2&&!cursor&&raycaster.intersectObjects([lamp],true).length)cursor='pointer';
      const rootEl=byId('site-root');if(rootEl)rootEl.style.cursor=cursor;
    });

    /* ---- camera choreography: small, slow, reversible ---- */
    let keyframes=[];
    function buildKeyframes(){
      const max=document.documentElement.scrollHeight-innerHeight;
      const at=(id,frac)=>{
        const el=document.getElementById(id);
        if(!el)return 1;
        const top=el.getBoundingClientRect().top+window.pageYOffset;
        return Math.min(1,Math.max(0,(top+el.offsetHeight*frac-innerHeight*.5)/max));
      };
      keyframes=(cwV2?[
       {p:0,cam:[8.9,5.8,17.2],look:[-1.2,5.15,-.8]},
       {p:at('cw-about',.45),cam:[1.6,6.3,11.2],look:[4.6,7.2,-4.2]},
       {p:at('cw-projects',.08),cam:[3.1,5.5,7.9],look:[.4,5.9,-1.7]},
       {p:at('cw-projects',.75),cam:[-1.1,5.7,7.4],look:[-3.8,4.7,-.7]},
       {p:at('cw-skills',.45),cam:[-1.8,6.1,10.8],look:[-6.5,5.6,-1]},
       {p:at('cw-experience',.4),cam:[.6,6.6,11.6],look:[-4.8,7.6,-4.3]},
       {p:at('cw-contact',.45),cam:[-2.6,5.4,10.6],look:[-10.4,6.3,1.4]},
       {p:1,cam:[8.8,5.6,15.8],look:[-.8,4.2,-.8]}
      ]:[
       {p:0,cam:[7.6,4.7,13.2],look:[-.6,3.9,-.8]},
       {p:at('cw-about',.45),cam:[-6.4,4.4,11.6],look:[1.4,3.8,-.8]},
       {p:at('cw-projects',.1),cam:[5.4,4.5,10.6],look:[-.8,4.4,-1.4]},
       {p:at('cw-skills',.45),cam:[-5.6,5.1,12.4],look:[1.2,4,-.8]},
       {p:at('cw-experience',.4),cam:[6.8,4.9,12.8],look:[-1.2,3.9,-.8]},
       {p:1,cam:[8.4,5.3,15.2],look:[-.8,4.1,-.8]}
      ]).sort((a,b)=>a.p-b.p);
    }
    buildKeyframes();
    addEventListener('resize',()=>{
      isMobile=innerWidth<820;
      camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(devicePixelRatio,isMobile?1.4:1.8));
      renderer.setSize(innerWidth,innerHeight);
      buildKeyframes();
    });
    const mouse={x:0,y:0};
    addEventListener('pointermove',e=>{
      if(currentMode!=='site')return;
      mouse.x=e.clientX/innerWidth*2-1;
      mouse.y=-(e.clientY/innerHeight*2-1);
    });

    /* ---- day / night ---- */
    let nightTarget=cwState.night?1:0,nightMix=nightTarget;
    const dayState=cwV2
      ?{bg:new THREE.Color(0xf3ead9),wall:new THREE.Color(0xece0cb),
        side:new THREE.Color(0xe6d8c2),pane:new THREE.Color(0xf0d6a8),
        sun:1.85,sunColor:new THREE.Color(0xffe2b8),hemi:.68,fill:.32,exposure:.98}
      :{bg:new THREE.Color(0xf6f1e8),wall:new THREE.Color(0xf1e9db),
        side:new THREE.Color(0xece2d2),pane:new THREE.Color(0xfff3da),
        sun:2.5,sunColor:new THREE.Color(0xffe9c4),hemi:.85,fill:.5,exposure:1.06};
    const nightState={bg:new THREE.Color(0x17181d),wall:new THREE.Color(0x2a2b31),
      side:new THREE.Color(0x23242a),pane:new THREE.Color(0x1b2742),
      sun:.55,sunColor:new THREE.Color(0xa9c3e8),hemi:.22,fill:.08,exposure:1.0};
    const hemi=scene.children.find(o=>o.isHemisphereLight);
    function applyTheme(m){
      scene.background.lerpColors(dayState.bg,nightState.bg,m);
      scene.fog.color.copy(scene.background);
      wallMat.color.lerpColors(dayState.wall,nightState.wall,m);
      sideWall.material.color.lerpColors(dayState.side,nightState.side,m);
      rightWall.material.color.lerpColors(dayState.side,nightState.side,m);
      paneMat.color.lerpColors(dayState.pane,nightState.pane,m);
      sun.color.lerpColors(dayState.sunColor,nightState.sunColor,m);
      hemi.intensity=dayState.hemi+(nightState.hemi-dayState.hemi)*m;
      fill.intensity=dayState.fill+(nightState.fill-dayState.fill)*m;
      renderer.toneMappingExposure=dayState.exposure+(nightState.exposure-dayState.exposure)*m;
      moon.material.opacity=m;moonGlow.material.opacity=m*.18;
      stars.material.opacity=m*.95;
      bulbMat.opacity=m;stringLight.intensity=m*26;
      lampLight.intensity=m*95;bulbGlow.material.opacity=m*.55;
      screenGlow.intensity=m*30;
      steamMat.opacity=m*.32;
      lightPatch.material.opacity=.16*(1-m)+.05*m;
      lightPatch.material.color.setHex(m>.5?0xa9c3e8:0xffedc9);
      if(cwV2){
        lampLight.intensity=m*95*lampMix;
        bulbGlow.material.opacity=m*.55*lampMix;
        if(cwSunShaft)cwSunShaft.material.opacity=(1-m)*.04;
        if(cwSunDisc)cwSunDisc.material.opacity=(1-m);
        if(cwSunGlow)cwSunGlow.material.opacity=(1-m)*.4;
        lightPatch.material.opacity=.09*(1-m)+.05*m;
        if(cwGalleryLight)cwGalleryLight.intensity=7+15*m;
        if(cwFloorSheen)cwFloorSheen.material.opacity=.04+.09*m*lampMix;
        if(cwDust)cwDust.material.opacity=.28+.4*m;
        moon.position.x=2.2-1.6*m;
        moon.position.y=1.6+1.7*m;
        moonGlow.position.copy(moon.position);moonGlow.position.z=.01;
        sun.position.x=-11+3*(1-m);
        sun.position.y=6+4*(1-m);
      }
    }
    applyTheme(nightMix);

    /* adaptive quality: step pixel ratio down if frames run long */
    let cwQualityStep=0,cwFrameAcc=0,cwFrameCount=0,cwLastFrameAt=performance.now();
    function cwAdaptQuality(){
      const nowMs=performance.now();
      cwFrameAcc+=nowMs-cwLastFrameAt;cwLastFrameAt=nowMs;cwFrameCount++;
      if(cwFrameCount<140)return;
      const avg=cwFrameAcc/cwFrameCount;
      cwFrameAcc=0;cwFrameCount=0;
      if(avg>24&&cwQualityStep<2){
        cwQualityStep++;
        renderer.setPixelRatio(Math.min(devicePixelRatio,[1.8,1.35,1.1][cwQualityStep]));
        if(cwDust)cwDust.geometry.setDrawRange(0,Math.floor(cwDustBase.length*(cwQualityStep===1?.65:.4)));
      }
    }
    const smoothstep=t=>t*t*(3-2*t);
    let smoothProgress=0,currentProject=-2,cwHeroSince=null;
    const clock=new THREE.Clock();

    function animate(){
      requestAnimationFrame(animate);
      if(currentMode!=='site'||document.hidden)return;
      const t=clock.getElapsedTime();
      const maxScroll=Math.max(1,document.documentElement.scrollHeight-innerHeight);
      cwState.progress=Math.min(1,Math.max(0,window.pageYOffset/maxScroll));
      const target=cwState.progress;
      smoothProgress+=(target-smoothProgress)*(reducedMotion?1:.045);
      const p=smoothProgress;
      let i=0;
      while(i<keyframes.length-2&&p>keyframes[i+1].p)i++;
      const k0=keyframes[i],k1=keyframes[i+1];
      const local=smoothstep(Math.min(1,Math.max(0,(p-k0.p)/Math.max(.0001,k1.p-k0.p))));
      const L=(a,b)=>a+(b-a)*local;
      const mob=isMobile?1:0;
      const par=cwV2?1:0;
      const scrollPos=new THREE.Vector3(
        L(k0.cam[0],k1.cam[0])*(1-mob*.45)+mouse.x*(.35+par*.55),
        L(k0.cam[1],k1.cam[1])+mob*1.6+mouse.y*(.2+par*.3),
        L(k0.cam[2],k1.cam[2])+mob*7.5);
      let introMix=1;
      if(cwV2&&!reducedMotion){
        introMix=Math.min(1,t/3.1);
        const e=1-Math.pow(1-introMix,3);
        scrollPos.x+=(13.5-scrollPos.x)*(1-e);
        scrollPos.y+=(9.5-scrollPos.y)*(1-e);
        scrollPos.z+=(25-scrollPos.z)*(1-e);
      }
      const scrollLook=new THREE.Vector3(
        L(k0.look[0],k1.look[0]),L(k0.look[1],k1.look[1]),L(k0.look[2],k1.look[2]));
      focusBlend+=((focusedArt?1:0)-focusBlend)*.05;
      if(focusedArt&&focusBlend>.001){
        const e=smoothstep(Math.min(1,focusBlend));
        camera.position.lerpVectors(scrollPos,focusedArt.userData.camPos,e);
        camera.lookAt(scrollLook.lerp(focusedArt.userData.lookPos,e));
      }else{
        camera.position.copy(scrollPos);
        camera.lookAt(scrollLook);
      }
      if(cwV2&&!reducedMotion)camera.rotation.z+=mouse.x*.012;

      /* monitor shows the current project, home screen otherwise */
      const projectFloat=cwState.projectFloat;
      const inProjects=cwState.activeProjects.size>0;
      let wanted=inProjects?Math.round(projectFloat):-1;
      if(cwV2){
        if(p<.02){ /* back at the hero: home screen first, cycle later */
          if(cwHeroSince===null)cwHeroSince=t;
          const heroFor=t-cwHeroSince;
          wanted=(!reducedMotion&&heroFor>8)
            ?(Math.floor((heroFor-8)/4.2)%(cwProjects.length+1))-1:-1;
        }else cwHeroSince=null;
      }
      if(wanted!==currentProject){
        currentProject=wanted;
        monitorScreen.material.map=wanted>=0?projectTextures[wanted]:homeScreen;
        monitorScreen.material.needsUpdate=true;
      }
      nightTarget=cwState.night?1:0;
      nightMix+=(nightTarget-nightMix)*(cwV2?.018:.035);
      lampMix+=((lampOn?1:0)-lampMix)*.07;
      if(cwV2||Math.abs(nightTarget-nightMix)>.001||nightMix>.001)applyTheme(nightMix);
      if(cwV2&&!reducedMotion&&introMix<1){
        const ramp=.35+.65*introMix;
        sun.intensity*=ramp;hemi.intensity*=ramp;
        renderer.toneMappingExposure*=.55+.45*introMix;
      }
      sun.intensity=(dayState.sun+(nightState.sun-dayState.sun)*nightMix)+Math.sin(t*.14)*.06;
      const now=new Date();
      secondHand.rotation.z=-(now.getSeconds()+now.getMilliseconds()/1000)/60*Math.PI*2;
      minuteHand.rotation.z=-(now.getMinutes()+now.getSeconds()/60)/60*Math.PI*2;
      hourHand.rotation.z=-((now.getHours()%12)+now.getMinutes()/60)/12*Math.PI*2;
      steam.forEach(puff=>{
        if(cwV2){
          const cycle=(t*.13+puff.userData.phase)%1;
          puff.position.y=3.98+cycle*1.45;
          puff.position.x=-1.9+Math.sin(cycle*5.2+puff.userData.phase*9)*.13*cycle;
          puff.position.z=1.05+Math.cos(cycle*4.1+puff.userData.phase*7)*.05*cycle;
          puff.scale.set(.34+cycle*.85,.55+cycle*1.25,1);
          puff.material.rotation=Math.sin(t*.5+puff.userData.phase*6)*.35;
          puff.material.opacity=(reducedMotion?.05:.30)*Math.sin(Math.PI*cycle)*(.45+.55*nightMix);
        }else{
          const cycle=((t*.24+puff.userData.phase)%1.6)/1.6;
          puff.position.y=3.95+cycle*1.25;
          puff.position.x=-1.9+Math.sin(t*1.3+puff.userData.phase)*.09;
          puff.scale.setScalar(.6+cycle*1.5);
        }
      });
      if(cwV2){
        if(cwDust&&!reducedMotion){
          const attr=cwDust.geometry.getAttribute('position');
          for(let di=0;di<cwDustBase.length;di++){
            const b=cwDustBase[di];
            const rise=((t*b.speed+b.phase)%9.5);
            attr.setXYZ(di,
              b.x+Math.sin(t*.35+b.phase)*.35,
              .6+((b.y-.6+rise)%9.5),
              b.z+Math.cos(t*.28+b.phase)*.3);
          }
          attr.needsUpdate=true;
        }
        stars.material.opacity=nightMix*(.75+.25*Math.sin(t*2.4));
        stars.material.size=.05+.018*Math.sin(t*3.1);
        bulbMat.opacity=nightMix*(.82+.18*Math.sin(t*2.2));
        if(!reducedMotion){
          deskPlant.rotation.z=Math.sin(t*.9)*.018;
          floorPlant.rotation.z=Math.sin(t*.7+1.4)*.014;
          artFrames.forEach(g=>{
            const target=(g.userData.baseScale||1)*(g===hoveredFrame&&!focusedArt?1.045:1);
            const s=g.scale.x+(target-g.scale.x)*.12;
            g.scale.setScalar(s);
            const tilt=g===hoveredFrame&&!focusedArt?mouse.x*.05:0;
            g.rotation.y=(Number.isFinite(g.userData.baseRotY)?g.userData.baseRotY:0)+tilt;
            if(g.userData.spotBar&&g.userData.spotBar.material.emissive){
              const sweep=Math.max(0,Math.sin(t*.55-g.userData.index*.55));
              g.userData.spotBar.material.emissive.setHex(0xe0aa6e);
              g.userData.spotBar.material.emissiveIntensity=
                g===hoveredFrame&&!focusedArt?.95:.16+sweep*sweep*.38;
            }
            if(g.userData.artMesh){
              const b=g===hoveredFrame&&!focusedArt?1.16:1.06;
              g.userData.artMesh.material.color.setScalar(b);
            }
          });
        }
        if(t-laptopTypedAt>.12){laptopTypedAt=t;drawLaptopCode(t);}
        if(cwGalleryLight&&!reducedMotion){
          cwGalleryLight.position.x=Math.sin(t*.32)*4.6;
        }
      }
      renderer.render(scene,camera);
      if(cwV2)cwAdaptQuality();
    }

    animate();
  }

  /* ============================================================
     COMMAND PALETTE (⌘K) — shared across both modes
     ============================================================ */
  function paletteCommands() {
    const cmds = [
      { ico: "🌐", label: "Switch to Website mode", hint: "Mode", run: () => setMode("site") },
      { ico: "🖥️", label: "Switch to IDE mode", hint: "Mode", run: () => setMode("ide") },
      { ico: "📖", label: "Switch to Docs mode", hint: "Mode", run: () => setMode("docs") },
      { ico: "🌓", label: "Toggle theme", hint: "Appearance", run: toggleTheme },
    ];
    [
      ["home", "Home"],
      ["about", "About"],
      ["skills", "Skills"],
      ["experience", "Experience"],
      ["projects", "Projects"],
      ["contact", "Contact"],
    ].forEach((s) =>
      cmds.push({ ico: "🌐", label: "Website · " + s[1], hint: "Section", run: () => gotoSite(s[0]) })
    );
    DOCS_PAGES.forEach((p) =>
      cmds.push({
        ico: "📄",
        label: "Docs · " + p.title,
        hint: "Page",
        run: () => {
          setMode("docs");
          navigateDocs(p.id);
        },
      })
    );
    Object.keys(FILES).forEach((path) =>
      cmds.push({
        ico: "{}",
        label: "Open " + FILES[path].name,
        hint: "File",
        run: () => {
          setMode("ide");
          openFile(path);
          setView("code");
        },
      })
    );
    cmds.push({ ico: "↗", label: "GitHub", hint: "Link", run: () => window.open(PROFILE.github, "_blank") });
    cmds.push({ ico: "↗", label: "LinkedIn", hint: "Link", run: () => window.open(PROFILE.linkedin, "_blank") });
    cmds.push({
      ico: "✉",
      label: "Email Hussein",
      hint: "Link",
      run: () => {
        window.location.href = "mailto:" + PROFILE.email;
      },
    });
    cmds.push({ ico: "⬇", label: "Download résumé", hint: "Link", run: () => window.open(RESUME_URL, "_blank") });
    return cmds;
  }

  function buildPalette() {
    PALETTE_CMDS = paletteCommands();
  }

  function openPalette() {
    const p = byId("palette");
    p.hidden = false;
    const input = byId("palette-input");
    input.value = "";
    renderPaletteList("");
    setTimeout(() => input.focus(), 0);
  }

  function closePalette() {
    const p = byId("palette");
    if (p) p.hidden = true;
  }

  function togglePalette() {
    const p = byId("palette");
    if (p.hidden) openPalette();
    else closePalette();
  }

  function renderPaletteList(q) {
    const query = (q || "").toLowerCase().trim();
    paletteFiltered = PALETTE_CMDS.filter(
      (c) =>
        !query ||
        c.label.toLowerCase().includes(query) ||
        (c.hint && c.hint.toLowerCase().includes(query))
    );
    paletteSel = 0;
    const list = byId("palette-list");
    if (!paletteFiltered.length) {
      list.innerHTML = '<li class="palette-empty">No results</li>';
      return;
    }
    list.innerHTML = paletteFiltered
      .map(
        (c, i) =>
          `<li class="palette-item${i === 0 ? " active" : ""}" data-index="${i}"><span class="pi-ico">${c.ico}</span><span class="pi-label">${c.label}</span><span class="pi-hint">${c.hint}</span></li>`
      )
      .join("");
  }

  function moveSel(d) {
    if (!paletteFiltered.length) return;
    paletteSel = (paletteSel + d + paletteFiltered.length) % paletteFiltered.length;
    const items = document.querySelectorAll(".palette-item");
    items.forEach((it, i) => it.classList.toggle("active", i === paletteSel));
    if (items[paletteSel]) items[paletteSel].scrollIntoView({ block: "nearest" });
  }

  function runSel() {
    runPaletteIndex(paletteSel);
  }

  function runPaletteIndex(i) {
    const c = paletteFiltered[i];
    if (!c) return;
    closePalette();
    c.run();
  }

  /* ============================================================
     WEBSITE MODE v3 (preview, ?v=3) — THE DIGITAL UNIVERSE
     Cinematic midnight universe: identity core, project worlds,
     skills constellation, experience timeline, contact portal.
     Rendered only from Hussien's data.js + his nine photos and
     portrait. Default stays v2; ?v=1 stays v1; IDE/Docs untouched.
     ============================================================ */
  const duState = { sceneStarted: false, sceneFailed: false, introDone: false };
  const duPhotos = [
    ...Array.from({ length: 9 }, (_, i) => ({
      src: "photos/photo-" + (i + 1) + ".jpg",
      label: "Photo " + (i + 1) + " of 10",
      short: "Photo " + (i + 1),
    })),
    { src: PROFILE.logo, label: "Beach portrait · 10 of 10", short: "Portrait" },
  ];
  const duPlanetColors = ["#d8a37e", "#e3c188", "#e8d9b0", "#7fa8d8", "#e8c48a"];
  /* imagined fantasy realms for the About panel — pure CSS orbs, no
     photography; Hussien's own photos stay orbiting the core above */
  const duRealms = [
    { name: "Nebula Isles", shape: "isle", c: ["#f0abfc", "#a855f7", "#312e81"],
      line: "Floating islands adrift in a magenta nebula sea, lit by crystal lighthouses." },
    { name: "Crystal Moon", shape: "crystal", c: ["#a5f3fc", "#22d3ee", "#164e63"],
      line: "A moon carved from one glowing crystal, humming with teal light." },
    { name: "Aurora Gate", shape: "gate", c: ["#6ee7b7", "#14b8a6", "#1e1b4b"],
      line: "A doorway of northern lights — step through and the sky changes colour." },
    { name: "Ember Realm", shape: "ember", c: ["#fde68a", "#f97316", "#7c2d12"],
      line: "A molten dream-world of golden rivers and slow, warm starfire." },
    { name: "Violet Abyss", shape: "abyss", c: ["#c4b5fd", "#7c3aed", "#0b0620"],
      line: "The deep violet dark between galaxies, where forgotten stars glow." },
    { name: "Rose Nebula", shape: "aurora", c: ["#fbcfe8", "#ec4899", "#500724"],
      line: "A rose-pink cloud nursery where new suns are being dreamed into being." },
  ];
  const duSections = [
    ["home", "Arrival"], ["about", "About"], ["projects", "Projects"],
    ["skills", "Skills"], ["experience", "Experience"], ["contact", "Contact"],
  ];
  window.__duUniverse = { photos: duPhotos.map((p) => p.src), realms: duRealms.map((r) => r.name), sections: duSections.map((s) => s[0]) };

  function renderUniverse() {
    const root = byId("site-root");
    const phoneHref = PROFILE.phone.replace(/\s/g, "");
    const whatsappHref = "https://wa.me/" + PROFILE.phone.replace(/[^0-9]/g, "");
    const archiveRepos = REPOS.filter((r) => !PROJECTS.some((p) => p.name === r.name));
    root.classList.remove("cw-night", "cw-v2");
    root.classList.add("du-v3");
    const letters = (w) => w.split("").map((ch) => `<span class="du-letter">${ch}</span>`).join("");
    root.innerHTML = `
    <div class="du-shell">
      <div class="du-fallback-bg" aria-hidden="true"></div>
      <canvas id="du-stage" aria-hidden="true"></canvas>

      <div class="du-intro" id="du-intro" role="dialog" aria-label="Entering the digital universe">
        <p class="du-intro-eyebrow">The Digital Universe</p>
        <div class="du-intro-name">HUSSEIN <em>TAHA</em></div>
        <div class="du-intro-line"><span id="du-intro-bar"></span></div>
        <p class="du-intro-status" id="du-intro-status">Entering the universe…</p>
        <button class="du-btn du-skip" id="du-skip-intro" type="button">Skip intro →</button>
      </div>

      <div class="du-progress" aria-hidden="true"><span id="du-progress-bar"></span></div>
      <nav class="du-dots" aria-label="Universe sections">
        ${duSections.map(([id, label], i) => `<button type="button" data-scroll="${id}" data-du-dot="${id}" aria-label="${label}"><span>${String(i + 1).padStart(2, "0")}</span><i></i></button>`).join("")}
      </nav>
      <div class="du-toast" id="du-toast" role="status" aria-live="polite"></div>
      <div class="du-tip" id="du-tip" aria-hidden="true"></div>

      <nav class="du-nav" aria-label="Main navigation">
        <a class="du-brand" data-scroll="home" href="#"><span class="du-brand-mark">HT</span> Hussein <b>Taha</b><span class="du-badge">v3 preview</span></a>
        <div class="du-links">
          <a data-scroll="about" href="#">About</a>
          <a data-scroll="projects" href="#">Projects</a>
          <a data-scroll="skills" href="#">Skills</a>
          <a data-scroll="experience" href="#">Experience</a>
          <a data-scroll="contact" href="#">Contact</a>
        </div>
      </nav>

      <main class="du-main">
        <section class="du-section du-arrival" id="du-home">
          <div class="du-hero">
            <p class="du-eyebrow reveal">Scene 01 — The Arrival · The Digital Universe</p>
            <h1 class="du-hero-title" aria-label="Hussein Taha"><span aria-hidden="true">${letters("HUSSEIN")}<br /><em>${letters("TAHA")}</em></span></h1>
            <p class="du-role reveal">${escapeHtml(PROFILE.title)} — React · Next.js · NestJS · TypeScript</p>
            <p class="du-lede reveal">I build scalable web platforms, robust APIs and responsive interfaces
              from ${escapeHtml(PROFILE.location)} — three years in tech, end to end.
              Scroll, and travel through the universe behind the work.</p>
            <div class="du-btn-row reveal">
              <a class="du-btn du-btn--solid" data-scroll="about" href="#">Enter the universe</a>
              <a class="du-btn" data-scroll="projects" href="#">Project worlds</a>
              <a class="du-btn" href="${RESUME_URL}" download>Download CV</a>
            </div>
            <p class="du-availability reveal"><span class="du-pulse-dot"></span>${escapeHtml(PROFILE.availability)} · ${escapeHtml(PROFILE.location)}</p>
          </div>
          <button class="du-scroll-cue" type="button" data-scroll="about" aria-label="Scroll to About"><span></span>Scroll to travel</button>
        </section>

        <section class="du-section" id="du-about">
          <div class="du-col du-col--right du-panel reveal">
            <p class="du-eyebrow">Scene 02 — My Universe · About</p>
            <h2>The identity<br /><em>behind the core.</em></h2>
            <p>${escapeHtml(PROFILE.summary)}</p>
            <div class="du-stats">
              <div><b>${REPOS.length}+</b><span>Public projects</span></div>
              <div><b>3</b><span>Years in tech</span></div>
              <div><b>2025</b><span>B.Sc. Software Eng.</span></div>
              <div><b>${SKILLS.reduce((n, g) => n + g.items.length, 0)}</b><span>Technologies</span></div>
            </div>
            <p class="du-holo-label">Realms of imagination — tap a realm</p>
            <div class="du-realm-grid">
              ${duRealms.map((r, i) => `<button type="button" class="du-realm du-realm--${r.shape}" data-du-realm="${i}" style="--c1:${r.c[0]};--c2:${r.c[1]};--c3:${r.c[2]};--i:${i}" aria-label="Imagine ${escapeHtml(r.name)}"><i class="du-realm-orb" aria-hidden="true"></i><span>${escapeHtml(r.name)}</span></button>`).join("")}
            </div>
            <p class="du-realm-readout" id="du-realm-readout" aria-live="polite">✦ Six imagined worlds — no maps, only wonder. Tap one.</p>
          </div>
        </section>

        <div id="du-projects">
          <section class="du-section du-projects-intro">
            <div class="du-col du-panel reveal">
              <p class="du-eyebrow">Scene 03 — Projects as Living Worlds</p>
              <h2>Five worlds,<br /><em>built for real.</em></h2>
              <p>Every featured project is its own planet in this universe. Keep scrolling —
                the camera travels to each world, or tap a planet to fly straight there.</p>
            </div>
          </section>
          ${PROJECTS.map((p, i) => `
          <section class="du-section du-project" data-du-project="${i}">
            <div class="du-col ${i % 2 ? "du-col--right" : ""} du-panel reveal">
              <p class="du-num"><span class="du-planet-dot" style="--planet:${duPlanetColors[i]}"></span>World ${String(i + 1).padStart(2, "0")} / ${String(PROJECTS.length).padStart(2, "0")} · ${escapeHtml(p.language)}</p>
              <h3>${escapeHtml(p.name)}</h3>
              <p>${escapeHtml(p.description)}</p>
              <div class="du-tags">${p.tech.map((t) => `<span>${escapeHtml(t)}</span>`).join("")}</div>
              <a class="du-visit" href="${gh(p.repo)}" target="_blank" rel="noreferrer">Enter this world on GitHub →</a>
            </div>
          </section>`).join("")}
          <section class="du-section">
            <div class="du-col du-panel reveal">
              <p class="du-num">The outer belt</p>
              <h3>More worlds in orbit</h3>
              <p>Smaller builds, experiments and practice projects — every other public repository.</p>
              <div class="du-archive">
                ${archiveRepos.map((r) => `<a href="${gh(r.name)}" target="_blank" rel="noreferrer" title="${escapeHtml(r.description || r.name)}">${escapeHtml(r.name)}</a>`).join("")}
              </div>
              <p style="margin-top:1.4rem"><a class="du-visit" href="${PROFILE.github}?tab=repositories" target="_blank" rel="noreferrer">All repositories on GitHub →</a></p>
            </div>
          </section>
        </div>

        <section class="du-section" id="du-skills">
          <div class="du-col du-col--right du-col--wide du-panel reveal">
            <p class="du-eyebrow">Scene 04 — Skills Constellation</p>
            <h2>A constellation<br /><em>of craft.</em></h2>
            <p class="du-constellation-readout" id="du-skill-readout" aria-live="polite">Hover or tap a star to name it.</p>
            <div class="du-skills-grid">
              ${SKILLS.map((g) => `
              <div><h4>${escapeHtml(g.group)}</h4><div class="du-chips">
                ${g.items.map((t) => `<button type="button" class="du-chip" data-du-skill="${escapeHtml(t)}" data-du-group="${escapeHtml(g.group)}">${escapeHtml(t)}</button>`).join("")}
              </div></div>`).join("")}
              <div><h4>Spoken</h4><div class="du-chips">
                ${LANGUAGES.map((l) => `<button type="button" class="du-chip" data-du-skill="${escapeHtml(l.name)}" data-du-group="Spoken · ${escapeHtml(l.level)}">${escapeHtml(l.name)} (${escapeHtml(l.level.toLowerCase())})</button>`).join("")}
              </div></div>
            </div>
          </div>
        </section>

        <section class="du-section" id="du-experience">
          <div class="du-col du-col--wide du-panel reveal">
            <p class="du-eyebrow">Scene 05 — Experience Timeline</p>
            <h2>The journey<br /><em>through space.</em></h2>
            <div class="du-timeline">
              ${EXPERIENCE.map((r) => `
              <article>
                <p class="du-when">${escapeHtml(r.period)}</p>
                <h4>${escapeHtml(r.title)}</h4>
                <p class="du-org">${escapeHtml(r.location)}</p>
                <ul>${r.points.map((point) => `<li>${escapeHtml(point)}</li>`).join("")}</ul>
              </article>`).join("")}
            </div>
            <div class="du-education">
              <p class="du-eyebrow">Education milestones</p>
              ${EDUCATION.map((e) => `
              <h4>${escapeHtml(e.degree)}</h4>
              <p>${escapeHtml(e.org)} · ${escapeHtml(e.period)}${e.grade ? " · " + escapeHtml(e.grade) : ""}</p>`).join("")}
            </div>
          </div>
        </section>

        <section class="du-section du-contact" id="du-contact">
          <div class="du-col du-panel du-portal-panel reveal">
            <p class="du-eyebrow">Scene 06 — Contact Portal</p>
            <h2>Step through<br /><em>the portal.</em></h2>
            <p>The journey ends where the next one begins. ${escapeHtml(PROFILE.availability)} ·
              ${escapeHtml(PROFILE.location)} · ${escapeHtml(PROFILE.email)}</p>
            <div class="du-btn-row">
              <button class="du-btn du-btn--solid" id="du-copy-email" type="button">Copy my email</button>
              <a class="du-btn" href="${PROFILE.github}" target="_blank" rel="noreferrer">GitHub</a>
              <a class="du-btn" href="${PROFILE.linkedin}" target="_blank" rel="noreferrer">LinkedIn</a>
              <a class="du-btn" href="${whatsappHref}" target="_blank" rel="noreferrer">WhatsApp</a>
              <a class="du-btn" href="tel:${phoneHref}">${escapeHtml(PROFILE.phone)}</a>
            </div>
          </div>
        </section>
      </main>

      <div id="du-hint">✦ Move your cursor — the universe follows. Tap a hologram photo, a fantasy realm, or a project world.</div>
      <div class="du-lightbox" id="du-lightbox" role="dialog" aria-label="Universe viewer" hidden>
        <figure>
          <img id="du-lightbox-img" alt="" />
          <figcaption><b id="du-lightbox-title"></b><span id="du-lightbox-meta"></span></figcaption>
        </figure>
        <div class="du-lightbox-btns">
          <button id="du-photo-prev" type="button">← Prev</button>
          <button id="du-photo-next" type="button">Next →</button>
          <button id="du-photo-close" type="button">✕ Back to the universe</button>
        </div>
      </div>

      <footer class="du-footer">
        ${escapeHtml(PROFILE.fullName)} · ${escapeHtml(PROFILE.location)} · The Digital Universe — built with Three.js · Milky Way sky © ESO/S. Brunier (CC BY 4.0)
      </footer>
    </div>`;
  }

  let duPhotoIndex = 0;
  function duOpenPhoto(i) {
    duPhotoIndex = (i + duPhotos.length) % duPhotos.length;
    const box = byId("du-lightbox");
    if (!box) return;
    const p = duPhotos[duPhotoIndex];
    byId("du-lightbox-img").src = p.src;
    byId("du-lightbox-img").alt = "Hussein Taha — " + p.label;
    byId("du-lightbox-title").textContent = "Hussein Taha";
    byId("du-lightbox-meta").textContent =
      p.label + " · ← → to browse · Esc to return";
    box.hidden = false;
    requestAnimationFrame(() => box.classList.add("open"));
  }
  function duClosePhoto() {
    const box = byId("du-lightbox");
    if (!box) return;
    box.classList.remove("open");
    box.hidden = true;
  }
  function duToast(msg) {
    const t = byId("du-toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(duToast._h);
    duToast._h = setTimeout(() => t.classList.remove("show"), 2600);
  }
  function duDismissIntro(scrollOn) {
    if (duState.introDone) return;
    duState.introDone = true;
    const intro = byId("du-intro");
    if (intro) {
      intro.classList.add("done");
      setTimeout(() => intro.remove(), 900);
    }
    if (scrollOn) gotoSite("about");
  }

  function wireUniverse() {
    const root = byId("site-root");
    if (!root) return;
    root.addEventListener("click", async (e) => {
      if (e.target.closest("#du-skip-intro")) { duDismissIntro(true); return; }
      const realm = e.target.closest("[data-du-realm]");
      if (realm) {
        const r = duRealms[Number(realm.getAttribute("data-du-realm"))];
        root.querySelectorAll(".du-realm").forEach((b) => b.classList.toggle("active", b === realm));
        const out = byId("du-realm-readout");
        if (out && r) out.textContent = "✦ " + r.name + " — " + r.line;
        try { cwEmailBurst(realm); } catch (_) {}
        return;
      }
      if (e.target.closest("#du-photo-close")) { duClosePhoto(); return; }
      if (e.target.closest("#du-photo-prev")) { duOpenPhoto(duPhotoIndex - 1); return; }
      if (e.target.closest("#du-photo-next")) { duOpenPhoto(duPhotoIndex + 1); return; }
      if (e.target.id === "du-lightbox") { duClosePhoto(); return; }
      const copy = e.target.closest("#du-copy-email");
      if (copy) {
        try {
          await navigator.clipboard.writeText(PROFILE.email);
          copy.textContent = "Email copied ✓";
          duToast("Email copied — see you on the other side of the portal ✦");
          cwEmailBurst(copy);
        } catch (_) {
          copy.textContent = PROFILE.email;
        }
        setTimeout(() => (copy.textContent = "Copy my email"), 2600);
      }
    });
    const readout = () => byId("du-skill-readout");
    root.addEventListener("pointerover", (e) => {
      const chip = e.target.closest("[data-du-skill]");
      if (chip && readout()) {
        readout().textContent = "✦ " + chip.getAttribute("data-du-skill") + " — " + chip.getAttribute("data-du-group");
      }
    });
    root.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-du-skill]");
      if (chip && readout()) {
        readout().textContent = "✦ " + chip.getAttribute("data-du-skill") + " — " + chip.getAttribute("data-du-group");
      }
    });
    addEventListener("keydown", (e) => {
      if (currentMode !== "site") return;
      const box = byId("du-lightbox");
      if (box && !box.hidden) {
        if (e.key === "Escape") duClosePhoto();
        if (e.key === "ArrowRight") duOpenPhoto(duPhotoIndex + 1);
        if (e.key === "ArrowLeft") duOpenPhoto(duPhotoIndex - 1);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
      const idx = ["1", "2", "3", "4", "5", "6"].indexOf(e.key);
      if (idx >= 0) gotoSite(duSections[idx][0]);
    });
  }

  function setupUniverseObservers() {
    const root = byId("site-root");
    if (!root) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) duDismissIntro(false);
    else setTimeout(() => duDismissIntro(false), 3400);
    const bar = byId("du-progress-bar");
    const hint = byId("du-hint");
    let hintTimedOut = false;
    setTimeout(() => { hintTimedOut = true; onScroll(); }, 12000);
    const dots = Array.prototype.slice.call(root.querySelectorAll("[data-du-dot]"));
    const onScroll = () => {
      if (currentMode !== "site") return;
      const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
      const p = Math.min(1, Math.max(0, window.pageYOffset / max));
      if (bar) bar.style.transform = `scaleX(${p})`;
      let active = 0;
      duSections.forEach(([id], i) => {
        const el = document.getElementById("du-" + id);
        if (el && el.getBoundingClientRect().top <= innerHeight * 0.45) active = i;
      });
      dots.forEach((d, i) => d.classList.toggle("active", i === active));
      root.querySelectorAll(".du-links a[data-scroll]").forEach((a) =>
        a.classList.toggle("active", a.getAttribute("data-scroll") === duSections[active][0]));
      if (hint) hint.style.opacity = window.pageYOffset < innerHeight * 0.4 && !hintTimedOut ? "1" : "0";
    };
    addEventListener("scroll", onScroll, { passive: true });
    window.__cwRefreshChrome = onScroll;
    onScroll();

    const reveals = Array.prototype.slice.call(root.querySelectorAll(".reveal"));
    if (window.gsap && !reduced) {
      window.gsap.fromTo(".du-letter",
        { opacity: 0, y: 80, rotateX: -80, filter: "blur(8px)" },
        { opacity: 1, y: 0, rotateX: 0, filter: "blur(0px)", duration: 1.2, ease: "power3.out", stagger: 0.05, delay: 0.9,
          clearProps: "opacity,transform,filter" });
    }
    if (window.gsap && window.ScrollTrigger && !reduced) {
      window.gsap.registerPlugin(window.ScrollTrigger);
      reveals.forEach((el) => {
        window.gsap.fromTo(el,
          { opacity: 0, y: 26, filter: "blur(4px)" },
          { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.7, ease: "power2.out",
            scrollTrigger: { trigger: el, start: "top 94%" } });
      });
    } else if ("IntersectionObserver" in window && !reduced) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) { en.target.classList.add("in-view"); io.unobserve(en.target); }
        });
      }, { threshold: 0.1 });
      reveals.forEach((el) => io.observe(el));
    } else {
      reveals.forEach((el) => el.classList.add("in-view"));
    }
  }

  async function initUniverse() {
    if (duState.sceneStarted || duState.sceneFailed) return;
    duState.sceneStarted = true;
    let THREE;
    try {
      THREE = await import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js");
    } catch (e) {
      duState.sceneFailed = true;
      duSceneUnavailable();
      return;
    }
    try {
      runUniverse(THREE);
    } catch (e) {
      duState.sceneFailed = true;
      duSceneUnavailable();
    }
  }
  function duSceneUnavailable() {
    const canvas = byId("du-stage");
    if (canvas) canvas.style.display = "none";
    const hint = byId("du-hint");
    if (hint) hint.style.display = "none";
    duDismissIntro(false);
  }

  function runUniverse(THREE) {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isMobile = innerWidth < 820;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: byId("du-stage"), antialias: true, alpha: true });
    } catch (e) { byId("du-stage").style.display = "none"; throw e; }
    let pixelRatio = Math.min(devicePixelRatio || 1, isMobile ? 1.4 : 1.8);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(innerWidth, innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    const loadManager = new THREE.LoadingManager();
    loadManager.onProgress = (url, loaded, total) => {
      const pct = total ? Math.round((loaded / total) * 100) : 100;
      const barEl = byId("du-intro-bar");
      const status = byId("du-intro-status");
      if (barEl) barEl.style.width = pct + "%";
      if (status) status.textContent = "Entering the universe… " + pct + "%";
    };
    loadManager.onLoad = () => {
      const barEl = byId("du-intro-bar");
      if (barEl) barEl.style.width = "100%";
      setTimeout(() => duDismissIntro(false), reduced ? 0 : 1100);
    };

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x04061a, 0.0105);
    /* Milky Way sky: ESO 360° panorama (S. Brunier, CC BY 4.0) as the
       main background layer — dense diagonal star band in teal, rose
       and amber behind every scene, tilted for drama, dimmed so text
       stays readable; slow drift + mouse parallax in the loop */
    const skyBaseY = 2.35;
    new THREE.TextureLoader(loadManager).load("planets/sky-milky-way.jpg", (tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      tex.needsUpdate = true;
      scene.background = tex;
      scene.backgroundIntensity = 0.52;
      /* gentle blur kills JPEG weave/dither in the panorama while the
         dense star band stays clearly readable */
      scene.backgroundBlurriness = 0.45;
      if (scene.backgroundRotation) scene.backgroundRotation.set(0.12, skyBaseY, 0.38);
    });
    const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 220);
    camera.position.set(0, 0.6, 11);

    scene.add(new THREE.HemisphereLight(0xbdd3f2, 0x141024, 0.38));
    /* one distant sun: every planet gets a real lit side and a soft
       terminator falling into night, like photography */
    const sunLight = new THREE.DirectionalLight(0xfff2df, 2.9);
    sunLight.position.set(24, 12, 10);
    scene.add(sunLight);
    const keyLight = new THREE.PointLight(0x9fc8ee, 52, 90, 1.8);
    keyLight.position.set(6, 7, 8);
    scene.add(keyLight);
    const violetLight = new THREE.PointLight(0x9a8fd0, 34, 90, 1.8);
    violetLight.position.set(-8, -4, -6);
    scene.add(violetLight);
    const magentaLight = new THREE.PointLight(0xb98fc4, 30, 100, 1.9);
    magentaLight.position.set(10, -6, -40);
    scene.add(magentaLight);
    const tealLight = new THREE.PointLight(0x6fb3a8, 30, 100, 1.9);
    tealLight.position.set(-10, 6, -78);
    scene.add(tealLight);
    const amberLight = new THREE.PointLight(0xe3c188, 36, 80, 2);
    amberLight.position.set(9, 4, -112);
    scene.add(amberLight);

    const glowTexture = (inner, outer) => {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const g = c.getContext("2d");
      const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      grad.addColorStop(0, inner);
      grad.addColorStop(0.4, outer);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 256);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    /* nebula cloud texture: dozens of overlapping soft blobs clustered
       off-centre, so the clouds have real wispy structure and texture */
    const nebulaTexture = (inner, outer) => {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const g = c.getContext("2d");
      g.globalCompositeOperation = "lighter";
      for (let i = 0; i < 110; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.pow(Math.random(), 1.6) * 92;
        const x = 128 + Math.cos(a) * d * 1.25;
        const y = 128 + Math.sin(a) * d * 0.72;
        const r = 14 + Math.random() * 52;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, i % 3 ? inner : outer);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        g.globalAlpha = 0.025 + Math.random() * 0.07;
        g.fillStyle = grad;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
      /* bright young stars embedded in the cloud */
      g.globalAlpha = 1;
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.pow(Math.random(), 1.4) * 104;
        g.fillStyle = "rgba(255,255,255," + (0.15 + Math.random() * 0.4) + ")";
        g.beginPath();
        g.arc(128 + Math.cos(a) * d * 1.25, 128 + Math.sin(a) * d * 0.72,
          Math.random() < 0.12 ? 1.7 : 0.8, 0, Math.PI * 2);
        g.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    const addNebula = (x, y, z, scale, inner, outer, opacity) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: nebulaTexture(inner, outer), transparent: true, opacity: opacity * 0.36,
        depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        rotation: Math.random() * Math.PI * 2,
      }));
      s.position.set(x, y, z);
      s.scale.set(scale * 1.45, scale * 0.85, 1);
      scene.add(s);
      return s;
    };
    addNebula(-15, 7, -26, 48, "rgba(56,130,246,.6)", "rgba(76,29,149,.32)", 0.62);
    addNebula(16, -8, -58, 58, "rgba(139,92,246,.5)", "rgba(30,27,120,.3)", 0.46);
    addNebula(-16, 9, -96, 54, "rgba(34,211,238,.42)", "rgba(76,29,149,.26)", 0.42);
    addNebula(0, 2, -126, 44, "rgba(129,140,248,.55)", "rgba(56,189,248,.2)", 0.5);
    /* living nebula: magenta, teal and planetary-amber clouds layered
       through the whole journey so every scene feels like deep space */
    const nebulae = [
      addNebula(-18, -7, -34, 52, "rgba(217,70,239,.42)", "rgba(88,28,135,.26)", 0.46),
      addNebula(19, 9, -48, 48, "rgba(20,184,166,.4)", "rgba(8,47,73,.28)", 0.44),
      addNebula(-15, 11, -72, 56, "rgba(124,58,237,.46)", "rgba(219,39,119,.2)", 0.46),
      addNebula(17, -9, -88, 50, "rgba(249,115,22,.3)", "rgba(124,45,18,.22)", 0.38),
      addNebula(-19, -5, -108, 54, "rgba(34,211,238,.42)", "rgba(30,27,120,.28)", 0.44),
      addNebula(14, 10, -122, 46, "rgba(236,72,153,.36)", "rgba(76,29,149,.26)", 0.42),
      addNebula(0, -12, -18, 40, "rgba(37,99,235,.4)", "rgba(76,29,149,.24)", 0.4),
      addNebula(-20, 12, -44, 44, "rgba(236,72,153,.4)", "rgba(88,28,135,.28)", 0.5),
      addNebula(21, -11, -62, 46, "rgba(34,211,238,.44)", "rgba(8,47,73,.3)", 0.5),
      addNebula(-18, -12, -92, 48, "rgba(249,115,22,.34)", "rgba(124,45,18,.26)", 0.44),
      addNebula(18, 12, -114, 44, "rgba(139,92,246,.48)", "rgba(219,39,119,.24)", 0.5),
    ];

    /* starfield + drifting dust (round soft sprites, never square pixels) */
    const starTexture = glowTexture("rgba(255,255,255,1)", "rgba(191,219,254,.55)");
    const makePoints = (count, spread, size, color, opacity) => {
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * spread[0];
        pos[i * 3 + 1] = (Math.random() - 0.5) * spread[1];
        pos[i * 3 + 2] = 14 - Math.random() * spread[2];
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        size, color, map: starTexture, transparent: true, opacity, depthWrite: false,
        blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
      }));
      scene.add(pts);
      return pts;
    };
    const stars = makePoints(isMobile ? 1100 : 2600, [100, 62, 175], 0.15, 0xe8eef7, 0.82);
    const dust = makePoints(isMobile ? 260 : 650, [52, 34, 160], 0.08, 0xb9c9de, 0.34);
    /* coloured star layers at different depths, twinkling out of phase */
    /* real stellar colours: mostly white, some pale blue, some pale gold */
    const starPalette = [0xffffff, 0xffffff, 0xf4f7fb, 0xdbe9fa, 0xc9dcf5, 0xf7ead2, 0xefe0c4];
    const makeColoredStars = (count, spread, size, opacity) => {
      const pos = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      const c = new THREE.Color();
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * spread[0];
        pos[i * 3 + 1] = (Math.random() - 0.5) * spread[1];
        pos[i * 3 + 2] = 14 - Math.random() * spread[2];
        c.setHex(starPalette[(Math.random() * starPalette.length) | 0]);
        col.set([c.r, c.g, c.b], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        size, vertexColors: true, map: starTexture, transparent: true, opacity,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
      }));
      scene.add(pts);
      return pts;
    };
    const starLayerA = makeColoredStars(isMobile ? 600 : 1500, [120, 72, 185], 0.23, 0.9);
    const starLayerB = makeColoredStars(isMobile ? 450 : 1100, [80, 50, 170], 0.12, 0.78);
    /* milky-way band: a dense diagonal river of faint stars */
    const milkyWay = (() => {
      const count = isMobile ? 900 : 2800;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const along = (Math.random() - 0.5) * 150;
        const band = (Math.random() + Math.random() + Math.random() - 1.5) * 5.2;
        pos[i * 3] = along * 0.82 + band * 0.57;
        pos[i * 3 + 1] = along * 0.57 - band * 0.82 + 6;
        pos[i * 3 + 2] = -30 - Math.random() * 130;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        size: 0.13, color: 0xe9edf4, map: starTexture, transparent: true, opacity: 0.85,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
      }));
      scene.add(pts);
      return pts;
    })();
    /* milky-way glow: a soft diagonal river of light behind the stars,
       clearly visible from the arrival scene */
    const milkyGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: nebulaTexture("rgba(191,219,254,.5)", "rgba(147,197,253,.3)"),
      transparent: true, opacity: 0.09, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false, rotation: -0.62,
    }));
    milkyGlow.position.set(-4, 10, -72);
    milkyGlow.scale.set(130, 30, 1);
    scene.add(milkyGlow);
    /* frequent shooting stars streaking across the dark */
    const shootingStars = [];
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture("rgba(255,255,255,1)", "rgba(125,211,252,.5)"),
        transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      s.scale.set(3.6, 0.07, 1);
      s.userData = { next: 1.2 + i * 2.1 + Math.random() * 2.5, t0: -1, from: new THREE.Vector3(), vel: new THREE.Vector3() };
      scene.add(s);
      shootingStars.push(s);
    }

    /* ---- Scene 01: the identity core ---- */
    const core = new THREE.Group();
    scene.add(core);
    const coreShader = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } },
      vertexShader: `
        varying vec3 vNormal; varying vec3 vView;
        void main(){
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime; uniform float uOpacity; varying vec3 vNormal; varying vec3 vView;
        void main(){
          float fresnel = pow(1.0 - abs(dot(vNormal, vView)), 2.2);
          float pulse = 0.5 + 0.5 * sin(uTime * 0.65);
          vec3 deep = vec3(0.05, 0.08, 0.2);
          vec3 blue = vec3(0.16, 0.42, 0.72);
          vec3 violet = vec3(0.38, 0.32, 0.66);
          /* slow swirling surface bands so the core has a face */
          float swirl = 0.5 + 0.5 * sin(vNormal.y * 9.0 + sin(vNormal.x * 5.0 + uTime * 0.12) * 2.2
                        + sin(vNormal.z * 7.0 - uTime * 0.09) * 1.6);
          float grain = 0.5 + 0.5 * sin(vNormal.x * 26.0 + vNormal.y * 18.0 + uTime * 0.05);
          vec3 surface = mix(deep, vec3(0.1, 0.2, 0.42), swirl * 0.75 + grain * 0.18);
          vec3 col = mix(surface, blue, fresnel);
          col = mix(col, violet, fresnel * (0.35 + 0.3 * pulse));
          col += vec3(0.35, 0.55, 0.8) * pow(fresnel, 3.0) * (0.4 + 0.25 * pulse);
          col += vec3(0.55, 0.42, 0.72) * pow(fresnel, 5.0) * (0.16 + 0.12 * pulse);
          gl_FragColor = vec4(col, uOpacity);
        }`,
    });
    const coreBall = new THREE.Mesh(new THREE.IcosahedronGeometry(2.15, 5), coreShader);
    core.add(coreBall);
    const coreWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.42, 2),
      new THREE.MeshBasicMaterial({ color: 0x7fb2dd, wireframe: true, transparent: true, opacity: 0.07 })
    );
    core.add(coreWire);
    const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture("rgba(165,205,240,.8)", "rgba(110,130,200,.3)"),
      transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    coreGlow.scale.set(11, 11, 1);
    core.add(coreGlow);
    const rings = [];
    [[3.4, 0x8ec9f5, 1.15, 0.3], [4.05, 0xa79bdb, 1.35, -0.5], [4.7, 0x7fc9bd, 0.9, 0.9]].forEach(([r, color, rx, rz]) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.022, 10, 160),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending })
      );
      ring.rotation.set(rx, 0, rz);
      core.add(ring);
      rings.push(ring);
    });

    /* asteroid belt: a tilted river of tiny rocks around the core,
       inside the photo orbit */
    const asteroidBelt = (() => {
      const count = isMobile ? 380 : 950;
      const pos = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      const c = new THREE.Color();
      const rockPalette = [0xd6c7a8, 0xa8a29e, 0xfcd9a8, 0xbfdbfe, 0xe7e5e4];
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 5.5 + (Math.random() + Math.random() - 1) * 0.85;
        pos[i * 3] = Math.cos(a) * r;
        pos[i * 3 + 1] = (Math.random() - 0.5) * 0.55;
        pos[i * 3 + 2] = Math.sin(a) * r;
        c.setHex(rockPalette[(Math.random() * rockPalette.length) | 0]);
        col.set([c.r, c.g, c.b], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        size: 0.07, vertexColors: true, map: starTexture, transparent: true,
        opacity: 0.62, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      }));
      pts.rotation.set(1.18, 0, 0.32);
      scene.add(pts);
      return pts;
    })();

    /* aurora ribbons: slow surreal curtains of teal/magenta light
       draped over the arrival, breathing gently */
    const auroras = [
      ["rgba(110,190,175,.34)", "rgba(70,140,135,.16)", -6, 8.5, -30, 64, 15, -0.32],
      ["rgba(180,160,220,.3)", "rgba(130,115,190,.14)", 8, 10, -38, 72, 17, 0.26],
      ["rgba(225,195,145,.22)", "rgba(200,150,95,.1)", 0, -9.5, -34, 58, 13, -0.18],
    ].map(([inner, outer, x, y, z, sx, sy, rot]) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: nebulaTexture(inner, outer), transparent: true, opacity: 0.2,
        depthWrite: false, blending: THREE.AdditiveBlending, fog: false, rotation: rot,
      }));
      s.position.set(x, y, z);
      s.scale.set(sx, sy, 1);
      s.userData = { baseRot: rot, baseOpacity: 0.2 };
      scene.add(s);
      return s;
    });

    /* Hussien's photos as holograms orbiting the core */
    const texLoader = new THREE.TextureLoader(loadManager);
    const photoOrbit = new THREE.Group();
    scene.add(photoOrbit);
    const photoMeshes = duPhotos.map((p, i) => {
      const tex = texLoader.load(p.src);
      tex.colorSpace = THREE.SRGBColorSpace;
      const frame = new THREE.Group();
      const img = new THREE.Mesh(
        new THREE.PlaneGeometry(1.24, 1.56),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.96, side: THREE.DoubleSide })
      );
      const border = new THREE.Mesh(
        new THREE.PlaneGeometry(1.37, 1.69),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0xa79bdb : 0x8ec9f5, transparent: true, opacity: 0.26, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      border.position.z = -0.015;
      img.userData = { kind: "photo", index: i, label: "Hussein Taha · " + p.label };
      frame.add(border, img);
      const angle = (i / duPhotos.length) * Math.PI * 2;
      frame.userData = { angle, radius: 7.1, speed: 0.036, bob: Math.random() * Math.PI * 2 };
      photoOrbit.add(frame);
      return { frame, img };
    });

    /* ---- Scene 02: about world ---- */
    /* real planet textures: NASA equirectangular maps for Earth/Mars,
       band profiles derived from real disc photography for the giants */
    const planetTexture = (name) => {
      const tex = texLoader.load("planets/tex-" + name + ".jpg");
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return tex;
    };
    const ringTexture = () => {
      const c = document.createElement("canvas");
      c.width = 256; c.height = 16;
      const g = c.getContext("2d");
      const grad = g.createLinearGradient(0, 0, 256, 0);
      grad.addColorStop(0, "rgba(214,196,160,0)");
      grad.addColorStop(0.25, "rgba(226,208,170,.85)");
      grad.addColorStop(0.55, "rgba(190,170,140,.45)");
      grad.addColorStop(0.8, "rgba(232,216,184,.7)");
      grad.addColorStop(1, "rgba(214,196,160,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 16);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    const makePlanet = (radius, colorHex, x, y, z, withRing, textureName) => {
      const group = new THREE.Group();
      group.position.set(x, y, z);
      const tex = textureName ? planetTexture(textureName) : null;
      /* gentle photographic tint per world — Venus truly golden,
         Saturn pale gold, Neptune deep blue, Earth untouched */
      const tints = { venus: 0xf0bd76, saturn: 0xf2dfae, jupiter: 0xf5e6cc,
        neptune: 0xd7e6fb, uranus: 0xd9f2ee, mars: 0xffffff, earth: 0xffffff };
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 48, 32),
        tex
          ? new THREE.MeshStandardMaterial({
              /* mostly sun-lit with a whisper of self-light, so the
                 terminator is real: bright day side, night side dark */
              map: tex, color: tints[textureName] || 0xffffff,
              emissiveMap: tex, emissive: 0xffffff,
              emissiveIntensity: 0.07, roughness: 0.92, metalness: 0,
            })
          : new THREE.MeshStandardMaterial({
              color: new THREE.Color(colorHex), roughness: 0.32, metalness: 0.25,
              emissive: new THREE.Color(colorHex), emissiveIntensity: 0.22,
            })
      );
      /* axial tilt + own slow spin speed, like a real world */
      const tilts = { earth: 0.41, mars: 0.44, saturn: 0.47, jupiter: 0.05,
        neptune: 0.49, venus: 0.05, uranus: 1.4 };
      /* solid worlds never enter the transparency fade system:
         registerFade toggles visibility instead of ghosting them */
      ball.material.userData.duSolid = true;
      ball.rotation.z = tilts[textureName] || 0.18;
      ball.userData.spin = 0.05 + Math.random() * 0.05;
      group.add(ball);
      /* atmosphere rim so every world glows against the dark */
      const atmosphere = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 1.035, 48, 32),
        new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(colorHex) }, uOpacity: { value: 0.34 } },
          vertexShader: `varying vec3 vN; varying vec3 vV;
            void main(){ vN = normalize(normalMatrix * normal);
              vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz);
              gl_Position = projectionMatrix * mv; }`,
          fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vV;
            void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.6);
              gl_FragColor = vec4(uColor * f * 1.15, f * uOpacity); }`,
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
        })
      );
      group.add(atmosphere);
      const wire = new THREE.Mesh(
        new THREE.IcosahedronGeometry(radius * 1.14, 2),
        new THREE.MeshBasicMaterial({
          color: colorHex, wireframe: true, transparent: true,
          /* barely-there over real photography, stronger on plain worlds */
          opacity: 0.05,
        })
      );
      if (textureName) wire.visible = false;
      group.add(wire);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture("rgba(165,243,252,.75)", "rgba(99,102,241,.28)"),
        transparent: true, opacity: textureName ? 0.06 : 0.2,
        depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      }));
      glow.scale.set(radius * 3.4, radius * 3.4, 1);
      group.add(glow);
      if (withRing) {
        const ringGeo = new THREE.RingGeometry(radius * 1.35, radius * 2.25, 96, 1);
        const uv = ringGeo.attributes.uv;
        const posA = ringGeo.attributes.position;
        for (let i = 0; i < uv.count; i++) {
          const d = Math.hypot(posA.getX(i), posA.getY(i));
          uv.setXY(i, (d / radius - 1.35) / 0.9, 0.5);
        }
        const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
          map: ringTexture(), transparent: true, opacity: 0.82,
          side: THREE.DoubleSide, depthWrite: false,
        }));
        ring.rotation.set(1.25, 0, 0.35);
        group.add(ring);
      }
      scene.add(group);
      return { group, ball, wire };
    };
    const aboutWorld = makePlanet(1.9, "#38bdf8", -7.5, 0.6, -20, false, "earth");

    /* fantasy layer: glowing crystals, floating isles and magic rings —
       imagined, surreal, saturated; no realism required */
    const fantasyItems = [];
    const crystalColors = [0xc49bd8, 0x7fc9bd, 0xe3c188, 0xa79bdb, 0x8fc7a8, 0xd8a7b8];
    const makeCrystal = (x, y, z, s, color) => {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(s),
        new THREE.MeshStandardMaterial({
          color, emissive: color, emissiveIntensity: 0.18,
          roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.8,
        })
      );
      m.scale.y = 2.3;
      m.position.set(x, y, z);
      m.userData = { baseY: y, phase: Math.random() * Math.PI * 2, spin: 0.4 + Math.random() * 0.7 };
      scene.add(m);
      fantasyItems.push(m);
      return m;
    };
    const makeIsle = (x, y, z, s, color) => {
      const g = new THREE.Group();
      const rock = new THREE.Mesh(
        new THREE.ConeGeometry(s, s * 1.9, 7),
        new THREE.MeshStandardMaterial({
          color: 0x3a3358, emissive: color, emissiveIntensity: 0.12,
          roughness: 0.9, flatShading: true,
        })
      );
      rock.rotation.x = Math.PI;
      rock.position.y = -s * 0.95;
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(s * 1.02, s * 0.86, s * 0.22, 24),
        new THREE.MeshStandardMaterial({
          color, emissive: color, emissiveIntensity: 0.24, roughness: 0.4,
        })
      );
      const spire = new THREE.Mesh(
        new THREE.OctahedronGeometry(s * 0.34),
        new THREE.MeshStandardMaterial({
          color: 0xffffff, emissive: color, emissiveIntensity: 0.25, roughness: 0.1,
        })
      );
      spire.scale.y = 2.4;
      spire.position.y = s * 0.75;
      g.add(rock, cap, spire);
      g.position.set(x, y, z);
      g.userData = { baseY: y, phase: Math.random() * Math.PI * 2, spin: 0.12 + Math.random() * 0.2 };
      scene.add(g);
      fantasyItems.push(g);
      return g;
    };
    const fantasyAbout = new THREE.Group();
    scene.add(fantasyAbout);
    /* crystals + isles crowning the About world (left side, clear of text) */
    [[-11.5, 3.4, -21, 0.24], [-4.2, 3.9, -22, 0.18], [-11, -2.6, -19, 0.21],
     [-4.6, -2.9, -21.5, 0.16], [-7.6, 4.6, -23, 0.14]].forEach(([x, y, z, s], i) => {
      fantasyAbout.add(makeCrystal(x, y, z, s, crystalColors[i % crystalColors.length]));
    });
    [[-12.2, 0.4, -24, 0.85], [-3.4, 1.6, -25, 0.65], [-10.6, -3.8, -26, 0.55]].forEach(([x, y, z, s], i) => {
      fantasyAbout.add(makeIsle(x, y, z, s, crystalColors[(i + 2) % crystalColors.length]));
    });
    /* magic rings tilted around the About world */
    [[3.1, 0xc49bd8, 1.2, 0.4], [3.7, 0x7fc9bd, 1.45, -0.6], [4.3, 0xe3c188, 1.05, 1.0]].forEach(([r, color, rx, rz]) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.028, 10, 160),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, fog: false })
      );
      ring.position.set(-7.5, 0.6, -20);
      ring.rotation.set(rx, 0, rz);
      ring.userData = { baseY: 0.6, phase: Math.random() * Math.PI * 2, spin: 0.25, magicRing: true };
      fantasyAbout.add(ring);
      fantasyItems.push(ring);
    });
    /* stray crystals + isles drifting through the whole journey */
    const fantasyJourney = new THREE.Group();
    scene.add(fantasyJourney);
    [[-13.5, 4.5, -54], [13.5, -4, -65], [-13.5, -4.5, -86], [13.5, 4.8, -99],
     [-13.5, 5, -118], [13.5, -5, -130]].forEach(([x, y, z], i) => {
      fantasyJourney.add(makeCrystal(x, y, z, 0.17 + (i % 3) * 0.05, crystalColors[i % crystalColors.length]));
    });
    [[12.5, 2.5, -76, 0.7], [-12.5, 2, -108, 0.8]].forEach(([x, y, z, s], i) => {
      fantasyJourney.add(makeIsle(x, y, z, s, crystalColors[(i + 4) % crystalColors.length]));
    });

    /* ---- Scene 03: project worlds ---- */
    const projectTextures = ["mars", "jupiter", "saturn", "neptune", "venus"];
    const projectWorlds = PROJECTS.map((p, i) => {
      const side = i % 2 ? 1 : -1;
      const w = makePlanet(1.45 - i * 0.05, duPlanetColors[i], side * 7.4, (i % 3 - 1) * 1.1, -36 - i * 11,
        projectTextures[i] === "saturn" || projectTextures[i] === "jupiter", projectTextures[i]);
      w.ball.userData = { kind: "project", index: i, label: p.name + " — tap to fly there" };
      return w;
    });

    /* real little moons on visible elliptical orbits around every
       project world — grey rock, sun-lit, with a faint orbit path */
    const projectMoons = projectWorlds.map((w, i) => {
      const pivot = new THREE.Group();
      const a = 2.5 + i * 0.16, b = a * 0.72;
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(0.22 + (i % 3) * 0.05, 28, 20),
        new THREE.MeshStandardMaterial({
          color: 0xcac4bb, roughness: 0.98, metalness: 0,
          emissive: 0x8a8578, emissiveIntensity: 0.1,
        })
      );
      moon.material.userData.duSolid = true;
      const pathPts = [];
      for (let s = 0; s <= 72; s++) {
        const th = (s / 72) * Math.PI * 2;
        pathPts.push(new THREE.Vector3(Math.cos(th) * a, 0, Math.sin(th) * b));
      }
      const path = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pathPts),
        new THREE.LineBasicMaterial({ color: 0xb9c9de, transparent: true, opacity: 0.16 })
      );
      pivot.rotation.set(0.42 + i * 0.16, 0, 0.24 - i * 0.1);
      pivot.add(path, moon);
      w.group.add(pivot);
      return { pivot, moon, a, b, speed: 0.16 + i * 0.025, phase: i * 1.7 };
    });

    /* giant real worlds looming in the far background — another world,
       not a backdrop: Saturn over the arrival, Neptune by the skills,
       Jupiter behind the timeline, Uranus watching the portal */
    const bgWorlds = [
      /* Saturn: a true giant looming over the arrival, high and to the
         right so it never hides behind the name or the photo orbit */
      makePlanet(6.8, "#e7c98a", 19, 9.5, -46, true, "saturn"),
      makePlanet(4.0, "#3b82f6", -18, 7.5, -110, false, "neptune"),
      makePlanet(4.8, "#f59e0b", -19, -8, -132, false, "jupiter"),
      makePlanet(3.5, "#5eead4", 18, 8, -148, true, "uranus"),
      makePlanet(2.9, "#f97316", 19, -8, -74, false, "mars"),
    ];
    bgWorlds.forEach((w) => {
      w.wire.visible = false;
      w.group.userData.baseY = w.group.position.y;
      /* background giants: sun-lit like everything else, faint self-light */
      w.ball.material.emissiveIntensity = 0.16;
    });

    /* ---- Scene 04: skills constellation ---- */
    const constellation = new THREE.Group();
    constellation.position.set(0, 0.5, -96);
    scene.add(constellation);
    const skillNodes = [];
    SKILLS.forEach((g, gi) => {
      const cx = (gi - (SKILLS.length - 1) / 2) * 5.4;
      const cy = (gi % 2 ? 2.2 : -1.6);
      g.items.forEach((name, ii) => {
        const a = (ii / Math.max(1, g.items.length)) * Math.PI * 2;
        const r = 1.5 + (ii % 3) * 0.55;
        skillNodes.push({
          name, group: g.group,
          pos: new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.72, (Math.random() - 0.5) * 2.4),
        });
      });
    });
    const nodePos = new Float32Array(skillNodes.length * 3);
    skillNodes.forEach((n, i) => { nodePos.set([n.pos.x, n.pos.y, n.pos.z], i * 3); });
    const nodeGeo = new THREE.BufferGeometry();
    nodeGeo.setAttribute("position", new THREE.BufferAttribute(nodePos, 3));
    const nodePoints = new THREE.Points(nodeGeo, new THREE.PointsMaterial({
      size: 0.3, color: 0xd7e6f5, map: starTexture, transparent: true, opacity: 0.95,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    constellation.add(nodePoints);
    const linePts = [];
    let nodeCursor = 0;
    SKILLS.forEach((g) => {
      for (let i = 0; i < g.items.length - 1; i++) {
        linePts.push(skillNodes[nodeCursor + i].pos, skillNodes[nodeCursor + i + 1].pos);
      }
      nodeCursor += g.items.length;
    });
    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    constellation.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({
      color: 0x8fa8cc, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending,
    })));
    const constGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture("rgba(129,140,248,.6)", "rgba(56,189,248,.2)"),
      transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    constGlow.scale.set(30, 16, 1);
    constellation.add(constGlow);

    /* ---- Scene 05: experience timeline beam ---- */
    const timeline = new THREE.Group();
    timeline.position.set(8.4, 0, -112);
    scene.add(timeline);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 11, 8),
      new THREE.MeshBasicMaterial({ color: 0x8ec9f5, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending })
    );
    beam.rotation.z = Math.PI / 2.6;
    timeline.add(beam);
    const milestones = [];
    for (let i = 0; i < 5; i++) {
      const t = i / 4 - 0.5;
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.26 - Math.abs(t) * 0.1),
        new THREE.MeshStandardMaterial({
          color: i % 2 ? 0xa79bdb : 0x8ec9f5, emissive: i % 2 ? 0xa79bdb : 0x8ec9f5,
          emissiveIntensity: 0.4, roughness: 0.25, metalness: 0.3,
        })
      );
      m.position.set(Math.sin(Math.PI / 2.6) * t * 11 * -1, Math.cos(Math.PI / 2.6) * t * 11, 0);
      timeline.add(m);
      milestones.push(m);
    }

    /* ---- Scene 06: contact portal ---- */
    const portal = new THREE.Group();
    portal.position.set(0, 0.4, -130);
    scene.add(portal);
    const portalRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.7, 0.16, 18, 180),
      new THREE.MeshStandardMaterial({ color: 0x8ec9f5, emissive: 0x4a74b8, emissiveIntensity: 0.6, roughness: 0.25, metalness: 0.5 })
    );
    portal.add(portalRing);
    const portalRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(5.55, 0.06, 12, 180),
      new THREE.MeshBasicMaterial({ color: 0xb9aede, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending })
    );
    portal.add(portalRing2);
    const portalDisc = new THREE.Mesh(
      new THREE.CircleGeometry(4.55, 64),
      new THREE.MeshBasicMaterial({
        map: glowTexture("rgba(224,242,254,.95)", "rgba(99,102,241,.55)"),
        transparent: true, opacity: 0.52, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      })
    );
    portal.add(portalDisc);
    const portalGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture("rgba(190,215,245,.85)", "rgba(140,150,210,.3)"),
      transparent: true, opacity: 0.48, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    portalGlow.scale.set(23, 23, 1);
    portal.add(portalGlow);

    /* camera journey keyed to section offsets */
    const stopsDef = [
      ["du-home", new THREE.Vector3(0, 0.6, 11), new THREE.Vector3(0, 0.2, 0)],
      ["du-about", new THREE.Vector3(-3.4, 0.8, -11), new THREE.Vector3(-7.5, 0.6, -20)],
      ...PROJECTS.map((p, i) => [
        null,
        new THREE.Vector3((i % 2 ? 1 : -1) * 2.6, 0.7, -28.5 - i * 11),
        new THREE.Vector3((i % 2 ? 1 : -1) * 7.4, (i % 3 - 1) * 1.1, -36 - i * 11),
      ]),
      ["du-skills", new THREE.Vector3(0, 1.2, -84), new THREE.Vector3(0, 0.5, -96)],
      ["du-experience", new THREE.Vector3(1.5, 0.9, -103), new THREE.Vector3(8.4, 0, -112)],
      ["du-contact", new THREE.Vector3(0, 0.5, -119), new THREE.Vector3(0, 0.4, -130)],
    ];
    let stops = [];
    const measureStops = () => {
      const projectEls = document.querySelectorAll("[data-du-project]");
      stops = stopsDef.map(([id, pos, look], i) => {
        let el = id ? document.getElementById(id) : projectEls[i - 2];
        const y = el ? el.getBoundingClientRect().top + window.pageYOffset : i * innerHeight;
        return { y, pos, look };
      }).sort((a, b) => a.y - b.y);
    };
    measureStops();
    setTimeout(measureStops, 600);
    addEventListener("resize", () => {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
      measureStops();
    });

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    if (!reduced && matchMedia("(pointer: fine)").matches) {
      addEventListener("pointermove", (e) => {
        mouse.tx = (e.clientX / innerWidth - 0.5) * 2;
        mouse.ty = (e.clientY / innerHeight - 0.5) * 2;
      }, { passive: true });
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const clickables = [
      ...photoMeshes.map((p) => p.img),
      ...projectWorlds.map((w) => w.ball),
    ];
    const tip = byId("du-tip");
    let downPos = null;
    const pick = (e) => {
      pointer.x = (e.clientX / innerWidth) * 2 - 1;
      pointer.y = -(e.clientY / innerHeight) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, false);
      for (const hit of hits) {
        /* only the scene the camera is actually visiting can be named:
           photos near the core, a project planet within visiting range */
        if (hit.distance > 16) continue;
        if (hit.object.userData.kind === "photo" && camera.position.z < -6) continue;
        if (hit.object.userData.kind === "project") {
          const dz = camera.position.z - hit.object.getWorldPosition(new THREE.Vector3()).z;
          if (dz < 3 || dz > 15) continue;
        }
        return hit.object;
      }
      return null;
    };
    addEventListener("pointerdown", (e) => { if (currentMode === "site") downPos = [e.clientX, e.clientY]; }, { passive: true });
    addEventListener("pointerup", (e) => {
      if (currentMode !== "site" || !downPos) return;
      const moved = Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]);
      downPos = null;
      if (moved > 6 || e.target.closest("a, button, .du-nav, .du-panel, .du-lightbox, .du-intro")) return;
      const hit = pick(e);
      if (!hit) return;
      if (hit.userData.kind === "photo") duOpenPhoto(hit.userData.index);
      else if (hit.userData.kind === "project") {
        const el = document.querySelector(`[data-du-project="${hit.userData.index}"]`);
        if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.pageYOffset, behavior: "smooth" });
      }
    }, { passive: true });
    const hideTip = () => { if (tip) tip.style.opacity = "0"; document.body.style.cursor = ""; };
    addEventListener("scroll", hideTip, { passive: true });
    addEventListener("wheel", hideTip, { passive: true });
    document.addEventListener("pointerleave", hideTip);
    addEventListener("pointermove", (e) => {
      if (currentMode !== "site" || !tip || reduced) return;
      if (e.target.closest("a, button, .du-nav, .du-panel, .du-lightbox, .du-intro")) {
        tip.style.opacity = "0";
        document.body.style.cursor = "";
        return;
      }
      const hit = pick(e);
      if (hit) {
        tip.textContent = hit.userData.label;
        tip.style.left = e.clientX + 16 + "px";
        tip.style.top = e.clientY + 16 + "px";
        tip.style.opacity = "1";
        document.body.style.cursor = "pointer";
      } else {
        tip.style.opacity = "0";
        document.body.style.cursor = "";
      }
    }, { passive: true });

    /* scene fades: previous worlds dissolve quickly once the camera
       travels past them, so mid-scroll frames never look broken */
    const fadeGroups = [];
    const registerFade = (obj, fadeInZ, fadeOutZ) => {
      const mats = [];
      obj.traverse((o) => {
        const list = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        list.forEach((m) => {
          if (m.userData.__duFade) return;
          m.userData.__duFade = true;
          if (m.userData.duSolid) {
            mats.push({ m, base: 1, solid: true });
          } else if (m.uniforms && m.uniforms.uOpacity) {
            mats.push({ m, base: m.uniforms.uOpacity.value, shader: true });
          } else if ("opacity" in m) {
            m.transparent = true;
            mats.push({ m, base: m.opacity });
          }
        });
      });
      fadeGroups.push({ obj, mats, fadeInZ, fadeOutZ });
    };
    registerFade(core, null, -7);
    registerFade(asteroidBelt, null, -7);
    auroras.forEach((a) => registerFade(a, null, -9));
    registerFade(photoOrbit, null, -7);
    registerFade(aboutWorld.group, -1, -29);
    registerFade(fantasyAbout, -2, -27);
    projectWorlds.forEach((w, i) => registerFade(w.group, -19 - i * 11, -44 - i * 11));
    registerFade(constellation, -74, -93);
    registerFade(timeline, -94, -110);
    registerFade(portal, -108, null);
    const applySceneFades = (camZ) => {
      fadeGroups.forEach(({ obj, mats, fadeInZ, fadeOutZ }) => {
        let f = 1;
        if (fadeInZ !== null && camZ > fadeInZ) f = Math.min(f, 1 - Math.min(1, (camZ - fadeInZ) / 7));
        if (fadeOutZ !== null && camZ < fadeOutZ) f = Math.min(f, 1 - Math.min(1, (fadeOutZ - camZ) / 5));
        obj.visible = f > 0.01;
        if (!obj.visible) return;
        mats.forEach(({ m, base, shader, solid }) => {
          if (solid) m.visible = f > 0.22;
          else if (shader) m.uniforms.uOpacity.value = base * f;
          else m.opacity = base * f;
        });
      });
    };

    /* smootherstep: zero velocity and acceleration at both ends,
       so camera travel feels like gliding, not sliding */
    const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const camPos = new THREE.Vector3().copy(stopsDef[0][1]);
    const camLook = new THREE.Vector3().copy(stopsDef[0][2]);
    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();
    const clock = new THREE.Clock();
    let frames = 0, slowTime = 0, qualityStep = 0;

    const animate = () => {
      requestAnimationFrame(animate);
      if (currentMode !== "site" || document.hidden) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      /* scroll-driven camera travel */
      const y = window.pageYOffset;
      let a = stops[0], b = stops[stops.length - 1];
      for (let i = 0; i < stops.length - 1; i++) {
        if (y >= stops[i].y && y <= stops[i + 1].y) { a = stops[i]; b = stops[i + 1]; break; }
        if (y > stops[i + 1].y) { a = stops[i + 1]; b = stops[i + 1]; }
      }
      const span = Math.max(1, b.y - a.y);
      const k = smooth(Math.min(1, Math.max(0, (y - a.y) / span)));
      targetPos.lerpVectors(a.pos, b.pos, k);
      targetLook.lerpVectors(a.look, b.look, k);
      const mouseK = reduced ? 1 : 1 - Math.exp(-dt * 2.6);
      mouse.x += (mouse.tx - mouse.x) * mouseK;
      mouse.y += (mouse.ty - mouse.y) * mouseK;
      if (!reduced) {
        targetPos.x += mouse.x * 1.2;
        targetPos.y += -mouse.y * 0.8 + Math.sin(t * 0.32) * 0.08;
      }
      const ease = reduced ? 1 : 1 - Math.exp(-dt * 2.1);
      camPos.lerp(targetPos, ease);
      camLook.lerp(targetLook, ease);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      if (scene.backgroundRotation) {
        scene.backgroundRotation.y = skyBaseY + (reduced ? 0 : t * 0.0016 + mouse.x * 0.03);
        scene.backgroundRotation.x = 0.12 + (reduced ? 0 : mouse.y * 0.02);
      }
      applySceneFades(camPos.z);

      if (!reduced) {
        coreShader.uniforms.uTime.value = t;
        coreBall.rotation.y += dt * 0.07;
        coreBall.rotation.x = Math.sin(t * 0.18) * 0.14;
        coreWire.rotation.y -= dt * 0.04;
        coreWire.rotation.z += dt * 0.025;
        core.position.y = Math.sin(t * 0.42) * 0.13;
        coreGlow.material.opacity = 0.38 + Math.sin(t * 0.65) * 0.07;
        rings.forEach((r, i) => { r.rotation.z += dt * (0.07 + i * 0.03) * (i % 2 ? -1 : 1); });
        asteroidBelt.rotation.y += dt * 0.03;
        photoMeshes.forEach(({ frame }) => {
          const u = frame.userData;
          const ang = u.angle + t * u.speed;
          const front = Math.max(0, Math.sin(ang));
          frame.position.set(
            Math.cos(ang) * u.radius,
            Math.sin(ang) * 2.5 + Math.sin(t * 0.4 + u.bob) * 0.18,
            Math.sin(ang) * u.radius * 0.36
          );
          const s = 1 - front * 0.22;
          frame.scale.set(s, s, 1);
          frame.lookAt(camera.position);
          frame.rotateZ(Math.sin(ang + Math.PI / 2) * 0.05);
        });
        fantasyItems.forEach((m) => {
          m.position.y = m.userData.baseY + Math.sin(t * 0.42 + m.userData.phase) * 0.18;
          m.rotation.y += dt * m.userData.spin * 0.5;
          if (m.userData.magicRing) m.rotation.z += dt * 0.1;
        });
        aboutWorld.ball.rotation.y += dt * aboutWorld.ball.userData.spin;
        aboutWorld.group.position.y = 0.6 + Math.sin(t * 0.34) * 0.15;
        projectMoons.forEach(({ moon, a, b, speed, phase }) => {
          const th = phase + t * speed;
          moon.position.set(Math.cos(th) * a, Math.sin(th * 2) * 0.06, Math.sin(th) * b);
          moon.rotation.y += dt * 0.2;
        });
        projectWorlds.forEach((w, i) => {
          w.ball.rotation.y += dt * w.ball.userData.spin;
          w.group.position.y = (i % 3 - 1) * 1.1 + Math.sin(t * 0.3 + i * 1.7) * 0.13;
        });
        constellation.rotation.y = Math.sin(t * 0.07) * 0.13;
        nodePoints.material.opacity = 0.72 + Math.sin(t * 0.9) * 0.12;
        milestones.forEach((m, i) => {
          m.rotation.y += dt * (0.24 + i * 0.05);
          m.rotation.x += dt * 0.14;
          const s = 1 + Math.sin(t * 0.9 + i) * 0.07;
          m.scale.set(s, s, s);
        });
        portalRing.rotation.z += dt * 0.1;
        portalRing2.rotation.z -= dt * 0.07;
        portalDisc.material.opacity = 0.48 + Math.sin(t * 0.9) * 0.09;
        portalGlow.material.opacity = 0.44 + Math.sin(t * 0.9) * 0.1;
        /* living sky, slow and calm: each star layer drifts at its own
           gentle pace and parallaxes against mouse + scroll depth */
        stars.rotation.y = t * 0.0016;
        stars.position.x = mouse.x * -0.7;
        stars.position.y = mouse.y * 0.45 + camPos.z * 0.012;
        dust.rotation.y = -t * 0.0024;
        dust.position.x = mouse.x * -1.6;
        dust.position.y = Math.sin(t * 0.12) * 0.4 + mouse.y * 0.9;
        starLayerA.material.opacity = 0.84 + Math.sin(t * 0.45) * 0.07;
        starLayerB.material.opacity = 0.72 + Math.sin(t * 0.6 + 2.1) * 0.08;
        starLayerA.material.size = 0.23 + Math.sin(t * 0.35) * 0.018;
        starLayerB.material.size = 0.12 + Math.sin(t * 0.5 + 1.3) * 0.012;
        starLayerA.rotation.y = t * 0.0011;
        starLayerA.position.x = mouse.x * -1.1;
        starLayerA.position.y = mouse.y * 0.7 + camPos.z * 0.02;
        starLayerB.rotation.y = -t * 0.0015;
        starLayerB.position.x = mouse.x * -2.1;
        starLayerB.position.y = mouse.y * 1.2 + camPos.z * 0.032;
        milkyWay.rotation.y = t * 0.0008;
        milkyWay.position.x = mouse.x * -0.9;
        milkyGlow.position.x = -4 + mouse.x * -1.4 + Math.sin(t * 0.05) * 1.6;
        auroras.forEach((a, i) => {
          a.material.opacity = a.userData.baseOpacity + Math.sin(t * 0.2 + i * 2.1) * 0.06;
          a.material.rotation = a.userData.baseRot + Math.sin(t * 0.045 + i * 1.4) * 0.04;
        });
        coreGlow.scale.setScalar(10.4 + Math.sin(t * 0.45) * 0.6);
        milkyWay.material.opacity = 0.68 + Math.sin(t * 0.35) * 0.08;
        milkyGlow.material.opacity = 0.085 + Math.sin(t * 0.28) * 0.02;
        nebulae.forEach((n, i) => {
          n.material.opacity = (i % 2 ? 0.13 : 0.16) + Math.sin(t * 0.2 + i * 1.9) * 0.03;
          n.material.rotation = Math.sin(t * 0.03 + i) * 0.1;
        });
        bgWorlds.forEach((w, i) => {
          w.ball.rotation.y += dt * w.ball.userData.spin * 0.7;
          w.group.position.y = w.group.userData.baseY + Math.sin(t * 0.16 + i * 2.2) * 0.35;
        });
        shootingStars.forEach((s) => {
          const u = s.userData;
          if (u.t0 < 0 && t > u.next) {
            u.t0 = t;
            u.from.set(camPos.x + (Math.random() - 0.5) * 26, camPos.y + 7 + Math.random() * 6, camPos.z - 34 - Math.random() * 20);
            u.vel.set((Math.random() > 0.5 ? 1 : -1) * (13 + Math.random() * 7), -5.5 - Math.random() * 4, 0);
            s.material.rotation = Math.atan2(u.vel.y, u.vel.x);
          }
          if (u.t0 >= 0) {
            const k = (t - u.t0) / 0.95;
            if (k >= 1) { u.t0 = -1; u.next = t + 7 + Math.random() * 8; s.material.opacity = 0; }
            else {
              s.position.copy(u.from).addScaledVector(u.vel, t - u.t0);
              s.material.opacity = Math.sin(k * Math.PI) * 0.85;
            }
          }
        });
      } else {
        photoMeshes.forEach(({ frame }) => {
          const u = frame.userData;
          frame.position.set(Math.cos(u.angle) * u.radius, Math.sin(u.angle) * 2.5, Math.sin(u.angle) * u.radius * 0.36);
          frame.lookAt(camera.position);
        });
      }

      /* adaptive quality: shed pixel ratio, then dust, if slow */
      frames++;
      slowTime += dt;
      if (frames >= 90) {
        const fps = frames / Math.max(0.001, slowTime);
        frames = 0; slowTime = 0;
        if (fps < 34 && qualityStep < 3) {
          qualityStep++;
          if (qualityStep === 1) { pixelRatio = Math.max(1, pixelRatio - 0.35); renderer.setPixelRatio(pixelRatio); }
          else if (qualityStep === 2) { dust.visible = false; milkyWay.visible = false; milkyGlow.visible = false; starLayerB.visible = false; }
          else { pixelRatio = 1; renderer.setPixelRatio(1); stars.material.opacity = 0.6; }
        }
      }

      renderer.render(scene, camera);
    };
    animate();
    window.__duSceneReady = true;
  }

  /* ============================================================
     MODE + THEME
     ============================================================ */
  const cwModeScroll = { site: 0, ide: 0, docs: 0 };
  if (cwV2 || cwV3) window.__cwModeScroll = cwModeScroll;

  function setMode(mode) {
    if ((cwV2 || cwV3) && currentMode !== mode) {
      cwModeScroll[currentMode] = window.pageYOffset || 0;
    }
    currentMode = mode;
    store.set("htp.mode", mode);
    const roots = { site: byId("site-root"), ide: byId("ide-root"), docs: byId("docs-root") };
    Object.keys(roots).forEach((k) => {
      if (roots[k]) roots[k].hidden = k !== mode;
    });
    const active = roots[mode] || roots.site;
    active.style.animation = "none";
    void active.offsetWidth;
    active.style.animation = "";

    document.querySelectorAll(".seg-btn").forEach((b) => {
      const on = b.getAttribute("data-mode") === mode;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });

    if (cwV2 || cwV3) {
      const restoreY = cwModeScroll[mode] || 0;
      requestAnimationFrame(() => {
        const el = document.documentElement;
        const prev = el.style.scrollBehavior;
        el.style.scrollBehavior = "auto";
        window.scrollTo(0, restoreY);
        el.style.scrollBehavior = prev;
        if (window.ScrollTrigger) window.ScrollTrigger.refresh();
        if (typeof window.__cwRefreshChrome === "function") window.__cwRefreshChrome();
      });
    }
    if (mode === "site") {
      initCreativeWorkspace();
      if (window.ScrollTrigger) {
        requestAnimationFrame(() => window.ScrollTrigger.refresh());
      }
      if (typeof window.__cwRefreshChrome === "function") {
        requestAnimationFrame(() => window.__cwRefreshChrome());
        setTimeout(() => window.__cwRefreshChrome(), 380);
      }
    }
    if ((location.hash || "").replace("#", "") !== mode) {
      history.replaceState(null, "", location.pathname + location.search + "#" + mode);
    }
    closePalette();
    closeSettings();
  }

  function setTheme(t) {
    document.documentElement.classList.toggle("dark", t !== "light");
    store.set("htp.theme", t);
    const ico = document.querySelector("#theme-toggle .theme-ico");
    if (ico) ico.textContent = t === "light" ? "☀️" : "🌙";
    const lbl = document.querySelector("#theme-toggle .settings-row-lbl");
    if (lbl) lbl.textContent = t === "light" ? "Light mode" : "Dark mode";
  }

  function toggleTheme() {
    const cur = document.documentElement.classList.contains("dark") ? "dark" : "light";
    setTheme(cur === "dark" ? "light" : "dark");
  }

  /* settings popover (bottom-right gear) */
  function openSettings() {
    const p = byId("settings-panel");
    if (!p) return;
    p.hidden = false;
    const c = byId("app-controls");
    if (c) c.classList.add("open");
    const t = byId("settings-toggle");
    if (t) t.setAttribute("aria-expanded", "true");
  }
  function closeSettings() {
    const p = byId("settings-panel");
    if (!p || p.hidden) return;
    p.hidden = true;
    const c = byId("app-controls");
    if (c) c.classList.remove("open");
    const t = byId("settings-toggle");
    if (t) t.setAttribute("aria-expanded", "false");
  }
  function toggleSettings() {
    const p = byId("settings-panel");
    if (!p) return;
    p.hidden ? openSettings() : closeSettings();
  }

  /* ============================================================
     EVENT WIRING
     ============================================================ */
  function wireIDE() {
    const root = byId("ide-root");
    root.addEventListener("click", (e) => {
      const close = e.target.closest("[data-close-path]");
      if (close) {
        e.stopPropagation();
        closeTab(close.getAttribute("data-close-path"));
        return;
      }
      const tab = e.target.closest("[data-tab-path]");
      if (tab) {
        openFile(tab.getAttribute("data-tab-path"));
        return;
      }
      const folder = e.target.closest("[data-folder]");
      if (folder) {
        toggleFolder(folder.getAttribute("data-folder"));
        return;
      }
      const file = e.target.closest("[data-path]");
      if (file) {
        openFile(file.getAttribute("data-path"));
        if (window.innerWidth <= 768) {
          const w = root.querySelector(".ide-window");
          if (w) w.classList.remove("explorer-open");
        }
        return;
      }
      const view = e.target.closest("#ide-viewswitch button");
      if (view) {
        setView(view.getAttribute("data-view"));
        return;
      }
      const drawer = e.target.closest("#ide-drawer-btn");
      if (drawer) {
        const w = root.querySelector(".ide-window");
        if (w) w.classList.toggle("explorer-open");
        return;
      }
      const act = e.target.closest(".ide-activity .act");
      if (act) {
        const title = act.getAttribute("title");
        if (title === "Search") {
          openPalette();
          return;
        }
        root
          .querySelectorAll(".ide-activity .act")
          .forEach((a) => a.classList.toggle("active", a === act));
        if (title === "Explorer" && window.innerWidth <= 768) {
          const w = root.querySelector(".ide-window");
          if (w) w.classList.toggle("explorer-open");
        }
        return;
      }
    });

    const form = byId("term-form");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const inp = byId("term-input");
        runCommand(inp.value);
        inp.value = "";
      });
    }
    const term = byId("ide-terminal");
    if (term) {
      term.addEventListener("click", (e) => {
        if (!e.target.closest("a")) {
          const inp = byId("term-input");
          if (inp) inp.focus();
        }
      });
    }
  }

  function wireGlobal() {
    document.addEventListener("click", (e) => {
      // close the settings popover when clicking anywhere outside it
      if (!byId("settings-panel").hidden && !e.target.closest("#app-controls")) {
        closeSettings();
      }
      const pit = e.target.closest(".palette-item");
      if (pit) {
        runPaletteIndex(parseInt(pit.getAttribute("data-index"), 10));
        return;
      }
      const pclose = e.target.closest("[data-close]");
      if (pclose) {
        closePalette();
        return;
      }
      const dt = e.target.closest(".demo-tabs button");
      if (dt) {
        const demo = dt.closest(".doc-demo");
        const tab = dt.getAttribute("data-tab");
        demo.querySelectorAll(".demo-tabs button").forEach((b) => b.classList.toggle("active", b === dt));
        demo
          .querySelectorAll(".demo-panel")
          .forEach((p) => (p.hidden = p.getAttribute("data-panel") !== tab));
        return;
      }
      const fb = e.target.closest(".filter-btn");
      if (fb) {
        const wrap = fb.closest(".proj-wrap");
        wrap.querySelectorAll(".filter-btn").forEach((b) => b.classList.toggle("active", b === fb));
        wrap.querySelector(".proj-grid").innerHTML = projectCards(fb.getAttribute("data-lang"));
        return;
      }
      const pg = e.target.closest("[data-page]");
      if (pg) {
        e.preventDefault();
        navigateDocs(pg.getAttribute("data-page"));
        return;
      }
      const go = e.target.closest("[data-goto]");
      if (go) {
        e.preventDefault();
        gotoSection(go.getAttribute("data-goto"));
        return;
      }
      const burger = e.target.closest("#docs-burger");
      if (burger) {
        const s = byId("docs-shell");
        if (s) s.classList.toggle("nav-open");
        return;
      }
      const ds = e.target.closest("#docs-search");
      if (ds) {
        openPalette();
        return;
      }
      const sc = e.target.closest("[data-scroll]");
      if (sc) {
        e.preventDefault();
        gotoSite(sc.getAttribute("data-scroll"));
        return;
      }
      const st = e.target.closest("#settings-toggle");
      if (st) {
        toggleSettings();
        return;
      }
      const seg = e.target.closest(".seg-btn");
      if (seg) {
        setMode(seg.getAttribute("data-mode"));
        return;
      }
      const th = e.target.closest("#theme-toggle");
      if (th) {
        toggleTheme();
        return;
      }
    });
  }

  function onKey(e) {
    if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      togglePalette();
      return;
    }
    const paletteOpen = !byId("palette").hidden;
    if (paletteOpen && e.key === "Escape") {
      closePalette();
      return;
    }
    if (e.key === "Escape") {
      closeSettings();
      const s = byId("docs-shell");
      if (s) s.classList.remove("nav-open");
      const w = document.querySelector(".ide-window");
      if (w) w.classList.remove("explorer-open");
    }
  }

  /* ============================================================
     INIT
     ============================================================ */
  function init() {
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");

    renderIDE();
    renderDocs();
    renderSite();
    wireIDE();
    wireGlobal();
    wireSite();
    buildPalette();

    const pinput = byId("palette-input");
    pinput.addEventListener("input", (e) => renderPaletteList(e.target.value));
    pinput.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        moveSel(1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        moveSel(-1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        runSel();
      } else if (e.key === "Escape") {
        closePalette();
      }
    });

    setupSiteObservers();

    // default content
    openFile("src/components/Hero.jsx");
    bootTerminal();

    const startPage = store.get("htp.page", "introduction");
    navigateDocs(DOCS_PAGES.find((p) => p.id === startPage) ? startPage : "introduction");

    // mode from hash or storage (default: Website)
    const valid = { site: 1, ide: 1, docs: 1 };
    const hash = (location.hash || "").replace("#", "");
    const stored = store.get("htp.mode", "site");
    const mode = valid[hash] ? hash : valid[stored] ? stored : "site";
    setMode(mode);

    document.addEventListener("keydown", onKey);
    window.addEventListener("hashchange", () => {
      const h = (location.hash || "").replace("#", "");
      if (h === "site" || h === "ide" || h === "docs") setMode(h);
    });
  }

  if (document.readyState !== "loading") init();
  else document.addEventListener("DOMContentLoaded", init);
})();
