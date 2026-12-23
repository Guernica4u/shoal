# Shoal

A live view of the coding agents running on your computer: Claude Code and OpenCode. Every session and every helper is its own little guy, joined to whoever sent it, showing what it is doing in plain English.

![The five themes](themes.jpg)

## Start it

You need [Node.js](https://nodejs.org) 24 or newer. Nothing else to install.

- Windows: double-click `Start Shoal.cmd`
- Anything else: `node server.mjs`, then open http://localhost:4790

It has mostly been used on Windows.

## What it does

- **Five themes:** a koi pond, a frozen kingdom, a space fleet, giants building a castle, and plain dots that are little clocks.
- **Stats:** graphs of what your agents did in the last 10 minutes, day or week.
- **Moving dots are real:** each one is a step a helper just took.
- **Talk back (OpenCode only):** send a message, stop an agent, or get mad at it. Three strikes and you can replace a helper with a fresh one.
- **Outage alert:** if several agents fail within seconds, it says so and shows the error.

## Agents on another computer

Shoal can also show OpenCode agents on a computer you can reach with an ssh key. It only watches them. That computer needs `python3`. Put its address in `remotes.json`, which git ignores:

    [{ "name": "Laptop", "host": "me@192.168.1.20", "key": "~/.ssh/id_ed25519" }]

## Friends mode

Share your board with friends. It is off until you turn it on, under **Friends**: pick a name, start sharing, and send the invite link. Friends open it in a browser and watch, with nothing to install. If they run Shoal too, they can paste the link there and put their own agents on the board.

There is no public list of rooms. Anyone with the link can watch or join, so only send it to friends. Each time you start your own room you get a new link.

Friends see your name, your project names, how many agents you have and roughly what each is doing. They never see agent names, messages, file names, commands or code, and they can't control anything.

The relay that connects people is in `relay/`. It is a small Cloudflare Worker that fits the free plan. It keeps summaries in memory only and forgets them after 45 seconds of silence. To run your own, use `npx wrangler deploy` in that folder.

## Privacy

The board runs on your computer only and refuses requests from other websites. It reads your agents' files without changing them. Messages to agents go through the `opencode` command.
