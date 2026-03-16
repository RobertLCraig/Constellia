# Constellia

**Constellia is a self-hostable, privacy‑respecting communication platform designed for communities that want control, flexibility, and long‑term independence.**

Built as a modern alternative to Discord, Constellia provides real‑time chat rooms, structured categories, subchannels, and forum-style discussion spaces — all running on infrastructure you own. Whether you’re hosting a small gaming guild, a professional team, or an entire organisation, Constellia gives you the tools to build a communication hub that fits your needs.

## ✨ Key Principles

### **Privacy First**
Constellia is designed to comply with major global privacy laws (GDPR, UK GDPR, CCPA/CPRA). Your data stays where you host it — not on someone else’s servers.

### **Self-Hostable**
Run Constellia on Windows or Linux, locally or in the cloud. No vendor lock‑in, no forced subscriptions.

### **Structured Communication**
Organise your community with:
- Renamable chat rooms  
- Sortable channels  
- Categories and subchannels  
- Forum-style informational boards  

### **Real-Time Messaging**
Fast, reliable, WebSocket‑powered communication with message history, permissions, and future support for editing/deleting messages.

### **Future-Ready Architecture**
Constellia is built in phases, starting with a lean MVP and expanding into:
- Central authentication server  
- OAuth login (Microsoft, Google, Apple, LinkedIn)  
- Advanced permissions  
- Voice channels and media  
- Optional peer‑to‑peer sync where a “server” can simply be an always‑on client  

## 🚀 Project Vision

Constellia aims to become a constellation of independently hosted communities — each shining on its own, yet capable of connecting through shared standards and optional federation. It’s communication without compromise, built for people who value autonomy and trust.

---

## 📂 Project Status

This project is developed in clearly defined phases, tracked in `projectprogress.md`.  
Each phase includes tasks, statuses, and notes to ensure transparent, incremental progress.

---

## Quick Start

```bash
git clone <repo-url> constellia
cd constellia
cp .env.example .env
docker compose -f docker-compose.dev.yml up
```

App runs at **http://localhost:3000**. Seed data is loaded automatically.

For full deployment instructions see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Tech Stack

- **Backend:** Node.js + Fastify + TypeScript
- **Database:** PostgreSQL + Prisma
- **Real-time:** WebSocket + Redis pub/sub
- **Queue:** BullMQ
- **Web client:** React + Vite
- **Mobile:** React Native + Expo
- **Desktop:** Electron
- **Monorepo:** Turborepo + pnpm

## 🛠️ Documentation

| Document | Description |
|---|---|
| [AGENT.md](AGENT.md) | Stack decisions and architectural conventions |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design and technical deep-dives |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Full self-hosting guide (Linux + Windows) |
| [docs/API.md](docs/API.md) | REST API reference |
| [PRIVACY.md](PRIVACY.md) | Privacy documentation for operators |
| [ACCESSIBILITY.md](ACCESSIBILITY.md) | Accessibility compliance status |
| [DATA-MAP.md](DATA-MAP.md) | Data processing map (GDPR) |
| [projectprogress.md](projectprogress.md) | Development phase and task tracking |

---

## 🤝 Contributing

Constellia welcomes contributions once the core architecture stabilises.  
Guidelines will be published in future phases.

---

## 📜 License

To be defined during the early development phases.