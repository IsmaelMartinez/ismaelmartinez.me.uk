# ADR 005: CALCIO '90 between two phones, and its league

Date: 2026-12-28

## Status

Accepted

## Context

The owner asked for CALCIO '90 against a friend, each on their own phone, and for a league that scores people. [ADR 004](004-two-device-play.md) settled how two devices meet without a server, but the relays take about half a second, which suits turns and not a match where both sides move at once. It also found that a direct WebRTC connection failed between a laptop and a phone on different networks, and that the cure (TURN) is a server to pay for.

## Decision

**Two games are offered, and the room falls back from one to the other.**

- A **match** runs over a direct WebRTC connection, which works when the phones share a network. They introduce themselves through the relays, with no STUN or TURN. The host's phone plays the match. The guest sends its stick, plays the same match on ahead, and is put right by the host's state several times a second. A lost message does not matter, since the next one says everything.
- **Penalties** go through the relays alone and work anywhere. Both choose at once: each phone first sends a hash of its choice, and shows the choice only when it has the other's hash, so neither can wait and see. The hash names the side, the game and the kick, and one already sent cannot be changed or taken back. The dice come out of both choices.
- When a match cannot connect within nine seconds, or is lost later, the room goes on with penalties.

**The league is one table a calendar month**, two points for a win and one for a draw, in one Vercel Blob file behind `api/league.ts`, written as `api/scores.ts` writes its boards. A player is a key their phone made and three initials. A result counts only when both phones have signed the same line. Five results a day count between the same two.

Results never reach the shared high-score board.

## Consequences

- Nothing new to run or pay for, beyond another file in the store the site has.
- On the same network each phone learns the other's local address, which ADR 004 avoided. Penalties do not.
- The host's phone decides what happened in a match, so a tampered one could lie. The guest still has to sign the result.
- The league cannot stop one person with two phones, and clearing a browser's storage makes a new player. The daily limits bound what that is worth.
- Previews and local builds read the table and never write to it.
