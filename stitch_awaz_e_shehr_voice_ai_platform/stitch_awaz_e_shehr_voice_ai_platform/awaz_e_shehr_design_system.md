---
name: "Awaz-e-Shehr — Neon Minimalism"
description: "Dark futuristic AI voice-first design system for Awaz-e-Shehr, K-Electric Edition, pairing deep black rounded panels over a soft lime-to-pastel-pink backdrop with electric lime, lavender, and soft pink accents."
---

## Overview

Awaz-e-Shehr, K-Electric Edition is an independent, voice-first AI complaint assistance platform for Karachi residents. The visual language embodies **Dark Futuristic AI / Neon Minimalism**: a calm, expressive, premium AI startup aesthetic rather than a traditional utility portal or generic admin dashboard.

Large, generously rounded pure-black (`#050505`) application panels float above a smooth full-page gradient backdrop that transitions from neon lime at the top through pale yellow-green to soft peach and pastel pink at the bottom. Subtle topographic contour lines, radial glows, and a liquid-glass 3D AI orb anchor the experience, while Electric Lime (`#C7FF32`) leads every primary voice and action moment.

## Colors

The palette pairs deep black interface surfaces with high-luminance neon lime, lavender, and soft pink accents. Dark mode is the sole theme polarity. Every foreground token (`on-*`) is calibrated for WCAG AA contrast against its paired surface.

- **Primary (`#C7FF32`):** Electric Lime for primary CTAs, the live microphone button, active voice states, and focus rings.
- **Secondary (`#C5A1FF`) & Tertiary (`#F3B8D4`):** Lavender and Soft Pink for secondary action cards, supporting channels, and history category badges.
- **Surfaces (`#050505`, `#151515`, `#202020`):** Deep black panels layered with dark and secondary surface cards.
- **Emergency (`#FF5555`):** Reserved exclusively for electrical hazard warnings and emergency reporting actions.

```yaml
colors:
  primary: "#C7FF32"
  on-primary: "#050505"
  primary-bright: "#BFFF28"
  secondary: "#C5A1FF"
  on-secondary: "#050505"
  secondary-vivid: "#A77BFF"
  tertiary: "#F3B8D4"
  on-tertiary: "#050505"
  surface: "#050505"
  on-surface: "#FFFFFF"
  surface-deep: "#000000"
  surface-container: "#151515"
  surface-container-high: "#202020"
  on-surface-variant: "#A5A5A5"
  outline: "#737373"
  outline-variant: "#2A2A2A"
  error: "#FF5555"
  on-error: "#050505"
  backdrop-lime: "#C7FF32"
  backdrop-yellow: "#E6F496"
  backdrop-peach: "#F8D5C4"
  backdrop-pink: "#F8CDE0"
```

## Typography

A modern geometric sans-serif hierarchy using **Plus Jakarta Sans** for lightweight, expressive display and section headings, **Inter** for crisp UI labels, body text, and metadata, and **Noto Sans Arabic** for right-to-left (`dir="rtl"`) Urdu transcripts and bilingual support.

Every display and headline level above `32px` includes a `-mobile` counterpart for `390px` viewports.

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 48px
    fontWeight: 300
    lineHeight: 56px
    letterSpacing: -1px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 30px
    fontWeight: 300
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 36px
    fontWeight: 400
    lineHeight: 44px
    letterSpacing: -0.5px
  headline-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 400
    lineHeight: 30px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 500
    lineHeight: 32px
    letterSpacing: -0.25px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 20px
    fontWeight: 500
    lineHeight: 26px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 500
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.4px
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.8px
  urdu-body:
    fontFamily: "Noto Sans Arabic"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop (`1440px`) centers a large rounded black application panel (`max-width: 1200px`) inside the full-page lime-to-pink gradient canvas, using balanced asymmetrical two-column grids where appropriate. Mobile (`390px`) renders full-width rounded black panels with generous touch targets (`>= 48px`) and bottom-anchored voice controls.

Spacing follows an `8px` base grid (`4px` half-step for micro-adjustments).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Depth is conveyed through **tonal surface layering** (`#050505` panel → `#151515` dark surface → `#202020` secondary surface) paired with low-contrast `1px` borders (`#2A2A2A`) and very subtle radial glows behind the 3D AI orb. Avoid heavy drop shadows, excessive glassmorphism, or multi-level nested borders.

## Shapes

Generous, organic corner radii define the futuristic AI aesthetic: outer application panels use `32px` (`2xl`), primary action cards use `24px` (`xl`), compact list/history cards use `16px` (`lg`), and pills, status indicators, and the central microphone button use `9999px` (`full`).

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 16px
  lg: 20px
  xl: 24px
  2xl: 32px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel immediate and fluid. Button presses and state toggles respond in `120ms`, voice state transitions (Listening, Processing, Speaking) smoothly morph in `250ms`, and ambient orb breathing/waveform pulses use gentle ease-in-out curves without distracting layout shifts.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  voice-morph:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-enter:
    duration: 300ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone:** Warm, calm, reassuring, and plain-spoken in both English and Roman Urdu / Urdu. Never bureaucratic or robotic.
- **Capitalisation:** Sentence case for headings, transcripts, and descriptions; uppercase with tracked spacing (`label-sm`) only for small metadata tags or status labels.
- **Transparency:** Always state clearly that Awaz-e-Shehr is an independent AI complaint assistant and is not affiliated with K-Electric. Never imply automatic submission or fake live utility tracking.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **List** → `@components/list.html` — `list-single`, `list-two-line`, `list-leading-icon`, `list-trailing-action`, `list-interactive`, `list-interactive-2`

## Do's and Don'ts

- **DO** place black (`#050505`) rounded panels over the smooth lime-to-yellow-to-peach-to-pink gradient backdrop on Landing/Home and standard views.
- **DO** use subtle topographic contour lines as low-opacity decorative SVG details on black panels.
- **DO** use Electric Lime (`#C7FF32`) for the primary microphone button, active voice states, and the "Talk to AI" hero card.
- **DO NOT** use navy-blue civic-tech colors, generic SaaS dashboards, or traditional government portal layouts.
- **DO NOT** add fake K-Electric logos, charts, statistics, or generic robot illustrations.
- **DO NOT** use excessive glassmorphism (`backdrop-blur`) or gradients inside every card.
