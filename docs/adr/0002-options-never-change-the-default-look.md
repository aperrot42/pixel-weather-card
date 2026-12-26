# 0002. New options never change the default look

Date: 2026-12-26. Status: accepted.

## Context

The default look (dark warm ground, `normal` tones, the dog, the shapes) was
approved and checked against the private card it came from. People will now
get options for pets, themes, fonts and sources.

## Decision

- Every new option has a default that gives exactly the look and behaviour
  of version 0.1.0. A configuration written for 0.1.0 keeps working and
  draws the same picture.
- Old option names keep working (`dog: false` still hides the pet).
- Before a release, the scene markup and the dog sprites for the default
  configuration are compared with the previous version (all conditions, day
  and night, three strengths, three tiers, landscape and portrait). Any
  difference blocks the release unless the owner asked for it.

## Consequences

- One exception, asked for by the owner on 2026-12-26: `theme` defaults to
  `auto` (see 0004). On a dark Home Assistant the picture is still exactly
  the 0.1.0 one; on a light one the card is now light, and `theme: dark`
  brings the old look back.
- A weather entity stays the default source; nothing is fetched from the
  internet unless asked (see 0006).
