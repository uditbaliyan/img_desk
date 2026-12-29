---
name: "Image Desk"
description: "Calm, fast, utilitarian design system for Image Desk — a free, private, browser-based image toolbox matching PDF Desk."
---

## Overview

Image Desk is a free, private image toolbox that runs entirely in the browser. Calm, fast, utilitarian: a well-organized desk, not a marketing site. The user's image is the most important thing on screen.

## Colors

Indigo is for actions, selection, and focus only. Category colors appear only on tool icons and category markers. State is never shown by color alone.

```yaml
colors:
  organize: "#D9480F"
  convert: "#1D63D8"
  edit: "#8B3FD1"
  secure: "#0B7D62"
  optimize: "#A86200"
  light:
    primary: "#4B3FD1"
    on-primary: "#FFFFFF"
    primary-container: "#ECEAFB"
    on-primary-container: "#241B7A"
    background: "#F5F5FA"
    on-background: "#23232E"
    surface: "#FFFFFF"
    surface-container-low: "#F5F5FA"
    surface-container: "#ECECF3"
    on-surface: "#23232E"
    on-surface-variant: "#5A5A6B"
    outline: "#DEDEE8"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#7A0008"
    success: "#157A48"
    on-success: "#FFFFFF"
    success-container: "#D8F3E5"
    on-success-container: "#0B4628"
    warning: "#8C5000"
    on-warning: "#FFFFFF"
    warning-container: "#FFE4C2"
    on-warning-container: "#4A2800"
  dark:
    primary: "#A89FFF"
    on-primary: "#17123F"
    primary-container: "#2D256B"
    on-primary-container: "#ECEAFB"
    background: "#121218"
    on-background: "#ECECF3"
    surface: "#1C1C25"
    surface-container-low: "#17171F"
    surface-container: "#252532"
    on-surface: "#ECECF3"
    on-surface-variant: "#B4B4C4"
    outline: "#34343F"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#7A0008"
    on-error-container: "#FFDAD6"
    success: "#74D9A3"
    on-success: "#07381F"
    success-container: "#0F4D2E"
    on-success-container: "#D8F3E5"
    warning: "#FFB86B"
    on-warning: "#4A2800"
    warning-container: "#6B3D00"
    on-warning-container: "#FFE4C2"
```

## Typography

**Red Hat Text** for headings and buttons, **Lato** for everything else. Sentence case. No all-caps labels.

```yaml
typography:
  display:
    fontFamily: "Red Hat Text"
    fontSize: 40px
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: -0.5px
  display-mobile:
    fontFamily: "Red Hat Text"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.25px
  heading:
    fontFamily: "Red Hat Text"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: -0.2px
  title:
    fontFamily: "Red Hat Text"
    fontSize: 17px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: 0px
  body:
    fontFamily: "Lato"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0px
  small:
    fontFamily: "Lato"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0px
  label-lg:
    fontFamily: "Red Hat Text"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Lato"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

8px grid. Max content width `1200px`. Tool workspace: preview area plus a `320px` options panel from `960px` up; one column with a sticky bottom action bar below that.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  xxl: 48px
```

## Elevation & Depth

Flat with 1px outlines (`outline`). Shadow only on menus, dialogs, and dragged items.

## Shapes

`8px` (`sm`) controls, `12px` (`md`) panels and cards, `999px` (`full`) pill only for filter chips and search.

```yaml
rounded:
  sm: 8px
  md: 12px
  full: 999px
```

## Motion & Micro-interaction

Crisp, minimal state transitions (`150ms` ease-out) for hover and focus; no decorative animation.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
```

## Do's and Don'ts

- **Do** keep one primary button per screen.
- **Do** keep touch targets at least 44px and a visible 2px focus ring.
- **Do** write errors that say what happened and how to fix it.
- **Don't** add sign-in, pricing, ads, upload-to-cloud, testimonials, or invented statistics.
- **Don't** use gradients, glassmorphism, stock illustrations, or decorative animation.

## Components

Component implementations live as individual HTML sticker sheet files in `components/`.

- **Badge** → `@components/badge.html` — `badge-success`, `badge-warning`
- **Button** → `@components/button.html` — `button-primary`, `button-secondary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-filter`, `chip-input`, `chip-with-icon`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`
