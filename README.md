# Hussein Taha — Portfolio

Personal portfolio website for Hussein Taha, a full-stack developer working with React, Next.js, NestJS, Node.js, TypeScript and MongoDB.

**Live site:** https://husseintaha.vercel.app

## Tech stack

- HTML
- Tailwind CSS (loaded from CDN) with custom styles in `styles.css`
- Vanilla JavaScript (`app.js`)
- Content kept in a single data file (`data.js`) so text, projects and links can be updated without touching the rendering code
- Deployed on Vercel

## Features

- Three viewing modes for the same content: **Website**, **IDE** (editor-style layout with a file explorer) and **Docs**
- Dark and light themes
- Command palette opened with `Cmd/Ctrl + K`
- Sections for about, experience, projects, skills and contact, all rendered from `data.js`
- SEO and Open Graph meta tags, plus structured data, in `index.html`
- Downloadable CV linked from the site

## Run locally

This is a static site with no build step. Clone the repository and open `index.html` in a browser, or serve the folder with any static file server, for example:

```bash
npx serve .
```

Then open the local URL the server prints.

## Project structure

```text
.
├── index.html   # Page shell, meta tags and mode containers
├── styles.css   # Custom styles on top of Tailwind
├── data.js      # All portfolio content (profile, projects, skills, links)
├── app.js       # Rendering logic and interactions
└── logo.jfif    # Site logo
```

## Updating content

Edit `data.js` to change profile details, projects, skills or links; `app.js` re-renders every viewing mode from that data.
