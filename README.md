# Starlight Plaza — 2008 3D Mall

Interactive 2008-era American shopping mall built with **React**, **TypeScript**, **Vite**, and **Three.js**, featuring high-definition seamless PBR-style generated textures, walkable interiors, conformal 3D clothing layers, procedural clerks, a 2008 smartphone overlay, and Web Audio API mall radio ceiling-speaker acoustics.

## Features

- **Startup Setup Launcher**: Requires your character `.OBJ`, **Idle `.FBX`**, and **Walk `.FBX`** (plus up to 3 optional `.PNG` textures). Supports 10 optional media/ROM slots — any store left empty renders shuttered with **OPENING SOON**.
- **Central Atrium**: Glass skylight dome, steel trusses, fountain, palm planters, 2008 directory sign, and fast-travel map (`M`).
- **4 Multiplex Theaters** (`Theater 3X`, `OtakuBox`, `Theater Prime`, `Show Shrine`): Real 10-room hallway layouts. `Theater 3X` filters to videos longer than **1:20 (80 seconds)**.
- **2 Grand Galleries** (`Gallari X`, `Gallari`): Single massive exhibition rooms with varied frame sizes.
- **2 Arcade Halls** (`GameGuy's` GBA & `GameGold` dual-screen DS): Rows of illuminated cabinets populated with your supplied ROMs.
- **2 Flagship Clothing Stores** (`Raven & Thorn` alt/goth & `Harbor & Coast` 2008 prep): 230 pieces each (460 total — 30 pants/skirts, 30 shirts/blouses, 30 underwear, 30 bras, 30 shoes, 30 hoodies/coats, 15 piercings, 20 purses, 15 dresses) with authentic 2008 USD pricing.
- **Food Court (2008 Prices)**: **Taco Bell**, **McDonald's**, **Arby's**, and **Subway** ($5 Footlongs, $1 Dollar Menu), plus expansion bays marked **LEASE AVAILABLE**.
- **Mall Radio**: Multiple user-supplied `.mp3`s routed through recessed ceiling-speaker EQ and terrazzo atrium convolution reverb.
- **2008 Smartphone** (`Tab`): **Shorts** video player, **Web Browser**, **Camera** (captures live PNG screenshots), and **CashApp** (live balance, receipts, and reverb slider).

## Run Locally

```bash
npm install
npm run dev
```

Open the printed local URL (typically `http://localhost:5173`) in your browser.

## Controls

- **WASD / Arrow Keys**: Move (`Shift` to sprint)
- **Click + Drag Mouse / Q & R**: Orbit camera
- **E**: Interact with stores, restaurants, theaters, galleries, or arcade cabinets
- **C**: Toggle 1st-person / 3rd-person view
- **Tab**: Open / close Phone
- **M**: Open Mall Directory (fast travel)
- **Esc**: Close active overlay
