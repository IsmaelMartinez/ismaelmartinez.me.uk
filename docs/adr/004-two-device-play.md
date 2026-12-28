# ADR 004: Playing one match from two devices

Date: 2026-12-28

## Status

Accepted

## Context

Tank Duel has a two-player mode, but both players share one screen. Issue #540 asked for a match between two devices without a game server to run or pay for.

Two ways were built as a trial page and tried between a laptop and a phone on different networks:

- **WebRTC**, the two browsers talking directly, introduced to each other by a small function. The two found each other and exchanged their details, and then could not get through. Networks that block this need a relay of their own (TURN), which is a server to pay for.
- **Public Nostr relays**, used as a letter box. The first shot was there and back in 0.41 s, with three relays delivering.

## Decision

Matches go through public Nostr relays, and the direct way is dropped.

- Each side keeps one replaceable event (kind 30078) on five relays, holding everything it has to say about the match, which is its list of shots. Any one relay is enough, and a device that slept collects the newest event when it wakes.
- The invite link carries one random key in its fragment, which browsers do not send to servers. The room's name, the cipher, both signing keys and the seed of the match all follow from it. Relays see that two keys exchange sealed notes, and the players' IP addresses, but not the shots. The players never see each other's address.
- Both devices run the whole match themselves from the same seed. Each shot carries the state it was fired at, and a match whose devices disagree is stopped rather than guessed at.
- Events expire after a day. Results stay off the shared high-score board.

## Consequences

- There is nothing to run or pay for, and nothing of ours to be down. The relays belong to volunteers and promise nothing: when none answers, the game says so and keeps trying.
- Half a second of delay suits a game played in turns. A game where both players move at once, such as CALCIO '90, needs another way: see [ADR 005](005-calcio-two-phones-and-league.md).
- A friend who closes the page for good is not noticed, since a locked phone looks the same. The other player can leave.
- Two devices on different builds of the site would play by different rules. The check on every shot catches it and ends the match.
