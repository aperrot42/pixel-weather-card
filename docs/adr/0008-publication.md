# 0008. Publication through HACS

Date: 2026-12-26. Status: accepted, each step waits for the owner's yes.

## Context

The card should be easy for the Home Assistant community to find, install
and update.

## Decision

- A public GitHub repository named `pixel-weather-card`, MIT licence.
- Installable at once as a HACS custom repository (type Dashboard). HACS
  needs `hacs.json`, the file in `dist/` named after the repository, and a
  GitHub release (a bare tag is not enough).
- Versions follow semantic versioning. Each release has short notes.
- A GitHub workflow runs the HACS validation action and `node --check` on
  every push, so a broken release is caught before people get it.
- Later, once the card has run in a few real homes: ask for inclusion in
  the HACS default list, and announce it on the Home Assistant community
  forum. Both need the repository to be public with a description, topics
  and at least one release.

## Consequences

- Nothing is pushed, tagged, released or announced without an explicit yes
  from the owner for that action.
- The repository lives under the GitHub account `aperrot42`; the README
  and `documentationURL` point there.
