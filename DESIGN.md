---
version: alpha
name: Room Set Builder
description: A shop-floor tool for furniture salespeople. The 3D room leads, everything else stays quiet.
colors:
  primary: "#8f5956"
  primary-pressed: "#74423f"
  on-primary: "#ffffff"
  secondary: "#545959"
  on-secondary: "#ffffff"
  tertiary: "#fae3c8"
  ink: "#2f3333"
  paper: "#ffffff"
  line: "#d8d3c8"
  outline: "#857f73"
  backdrop: "#7a746d"
  plaster: "#cbc4b5"
  linen: "#cfbca7"
  oak: "#c2a27e"
  notice: "#c7b3b3"
  steel: "#999896"
  error: "#a3201a"
typography:
  title:
    fontFamily: IBM Plex Sans Hebrew
    fontSize: 28px
    fontWeight: 700
    lineHeight: 1.2
  heading:
    fontFamily: IBM Plex Sans Hebrew
    fontSize: 22px
    fontWeight: 700
    lineHeight: 1.25
  amount:
    fontFamily: IBM Plex Sans Hebrew
    fontSize: 20px
    fontWeight: 700
    lineHeight: 1.45
  item:
    fontFamily: IBM Plex Sans Hebrew
    fontSize: 17px
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: IBM Plex Sans Hebrew
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: IBM Plex Sans Hebrew
    fontSize: 16px
    fontWeight: 700
    lineHeight: 1.45
  small:
    fontFamily: IBM Plex Sans Hebrew
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.45
rounded:
  none: 0px
  control: 3px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  panel: 384px
  touch: 44px
motion:
  camera-move:
    duration: 450ms
    delay: 0ms
    timingFunction: cubic-bezier(0.33, 1, 0.68, 1)
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    height: "{spacing.touch}"
    padding: 0 16px
  button-primary-pressed:
    backgroundColor: "{colors.primary-pressed}"
    textColor: "{colors.on-primary}"
  button:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "{spacing.touch}"
    padding: 0 16px
  button-hover:
    backgroundColor: "{colors.line}"
    textColor: "{colors.ink}"
  top-bar:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.on-secondary}"
  top-bar-current:
    backgroundColor: "{colors.tertiary}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
  totals:
    backgroundColor: "{colors.tertiary}"
    textColor: "{colors.ink}"
    typography: "{typography.amount}"
  notice:
    backgroundColor: "{colors.notice}"
    textColor: "{colors.ink}"
  notice-blocking:
    backgroundColor: "{colors.primary-pressed}"
    textColor: "{colors.on-primary}"
  room-backdrop:
    backgroundColor: "{colors.backdrop}"
  room-floor:
    backgroundColor: "{colors.oak}"
  room-door:
    backgroundColor: "{colors.linen}"
  photo-placeholder:
    backgroundColor: "{colors.plaster}"
  wall-swatch-grey:
    backgroundColor: "{colors.steel}"
  field-error:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.error}"
---

# Room Set Builder

## Overview

A salesperson uses this on a tablet with a customer beside them. Both look at the room, so the room gets the most space and the strongest colour. The controls are plain, large enough for a finger, and easy to read at arm's length. Hebrew comes first and reads right to left. English mirrors it.

## Colors

The ten colours come from the shop's palette: https://coolors.co/palette/7a746d-cbc4b5-cfbca7-fae3c8-c2a27e-c7b3b3-999896-857f73-545959-8f5956

- **Primary (#8f5956):** brick, for the one main action on a screen and for focus and selection outlines.
- **Secondary (#545959):** slate, for the top bar and a chosen room type.
- **Tertiary (#fae3c8):** cream, for the totals, the current page and anything the staff should look over.
- **Backdrop (#7a746d):** stone, behind the 3D room so light walls stand out. Not behind small text.
- **Outline (#857f73) and line (#d8d3c8):** control borders and dividers.
- **Notice (#c7b3b3):** blush, for messages that do not block work.
- **Oak, linen, plaster and steel:** the floor, the door, missing photos and wall colour swatches. Never for text.

Four additions serve legibility: white paper, ink and pressed brick (darkened slate and brick), and a red for errors. Red in the 3D room means a collision and nothing else.

## Typography

IBM Plex Sans Hebrew, in regular and bold only, for both languages. Its digits line up, which prices need. Amounts use tabular figures. Bold marks names, labels and money. Regular carries the rest.

## Layout

On a tablet held sideways the panel is 384px at the reading start and the room fills the rest. Upright, the room sits on top and the panel below. Totals and exports stay in view while the item list scrolls. The catalog is a full-width table.

Every control is at least 44px high.

## Elevation & Depth

Flat. Areas are separated by colour or a 1px line. Shadows exist only inside the 3D room, where they show how furniture stands.

## Shapes

Controls have 3px corners. Bars, tabs, totals and notices are square. Nothing is pill-shaped.

## Motion & Micro-interaction

Only the camera moves, for less than half a second, when switching between top view and the normal view. It jumps straight there when the device asks for reduced motion.

## Voice & Content Strategy

Short and direct, as one colleague to another. Buttons say what happens. An error says what is wrong and what to do next. Reasons for a product are facts about it, never praise.

## Components

- **Primary button:** one per screen.
- **Tabs:** the three sets, each with its total.
- **Item row:** photo, name, size, price, reason, quantity, swap and remove.
- **Colour pair:** wall over floor in one tile, split by a hard edge. Colours change in the room at once.
- **Checkbox:** a 24px box in brick beside its label, the whole row 44px high and clickable.
- **Online product:** always with a link to its shop, in lists, sets and dialogs. Google's search suggestions stay as Google made them.
- **Illustrated piece:** never shows a price. Its row and card say it is for illustration only.
- **Product card:** over the room, for the selected piece. It must not cover more of the room than it needs.

## Do's and Don'ts

- Do let the layout do the explaining. Avoid unnecessary secondary labels and descriptions.
- Do keep sizes and prices left to right inside Hebrew text.
- Don't invent testimonials, logos, user counts or stats.
- Don't present the 3D shapes as exact models of the products.
- Don't use gradients, glows, glass effects, emoji, badges above headings or cards inside cards.
