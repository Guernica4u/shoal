# Shoal

A live view of the coding agents running on your computer: Claude Code and OpenCode. Every session and every helper is its own little guy, joined to whoever sent it, showing what it is doing in plain English.

![The six themes](themes.jpg)

## Start it

You need [Node.js](https://nodejs.org) 24 or newer. Nothing else to install.

- Windows: double-click `Start Shoal.cmd`
- Anything else: `node server.mjs`, then open http://localhost:4790

It has mostly been used on Windows.

## What it does

- **Six themes:** a koi pond, a frozen kingdom, a space fleet, a rainy city, a forest of animals, and plain dots. There is also a Stats view.
- **Moving dots are real:** each one is a step a helper just took.
- **Talk back (OpenCode only):** send a message, stop an agent, or get mad at it. Three strikes and you can replace a helper with a fresh one.
- **Outage alert:** if several agents fail within seconds, it says so and shows the error.

## Friends mode

See your agents and your friends' agents on one board. It is off until you turn it on, under **Friends**.

Friends see your name, your project names, how many agents you have and roughly what each is doing. They never see agent names, messages, file names, commands or code, and they can't control anything.

It needs a relay, a small meeting point you all can reach:

    PORT=8080 HOST=0.0.0.0 node relay.mjs

Put it behind https. One person enters its address to start a room and sends the others the invite link. The relay keeps everything in memory for 45 seconds and writes nothing to disk.

## Privacy

The board runs on your computer only and refuses requests from other websites. It reads your agents' files without changing them. Messages to agents go through the `opencode` command.
