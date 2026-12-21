# Jarvis

A personal assistant that lives on your Mac. A globe of dots in the middle of the screen, a 24-hour clock, and lines out to what matters today: classes, deadlines, email that needs you, your calendar, grades, stocks. Click the globe to chat, double-click to talk, or say **"Hey Jarvis"**.

Everything runs on your own Mac: the AI, the voice and your data. No account, no subscription, and nothing is sent to a server we run.

## What he does

- **Your day at a glance.** School assignments and tests (Schoology), grades (Infinite Campus), Google Calendar or any calendar link, Gmail, and a stock watchlist, all on one globe.
- **Talks back.** A natural British voice made on your Mac. Ask "what's due this week?", "add study time tomorrow at 4", "move my haircut to Friday".
- **Works on your screen.** Press **⌘⇧Space** in any app and a small tab drops down. "Do this homework", "find this cheaper", "explain this", "reply to this email". He asks with a button before anything is sent, submitted, posted or deleted, never pays for anything or types passwords, and won't answer a live quiz or test.
- **Pilot mode.** Say **"Hey Jarvis, take over"** (or press **⌘⇧Return**) and he takes the mouse and keyboard and works through what you tell him, listening for the next thing as he goes.
- **Knows your voice.** Teach him your voice once and "Hey Jarvis" only wakes him for you, not the TV.
- **Drafts email replies.** Important email that clearly needs an answer gets a draft in your Gmail Drafts. He never sends.
- **Remembers.** "Remember Maya's birthday is March 3."
- **Photos.** Find, save and tidy up duplicates and old screenshots, always asking before deleting.
- **On your phone.** A private, password-protected link with a home-screen app and notifications (optional, through Tailscale).
- **Yours to style.** 12 palettes or your own colors, 7 globes, openings, clocks, lettering, an evening palette, saved looks, what he calls you, how fast he talks and how much he says.

## What you need

- A Mac with Apple silicon (M1 or later) and macOS 26 or newer. 16 GB of memory is recommended.
- About 10 GB of free space, for the AI and the voice.
- [Node.js](https://nodejs.org) 22 or newer, and [Ollama](https://ollama.com) (free; it runs the AI on your Mac).
- Apple's Command Line Tools. setup.sh offers to install them.

## Install

```bash
git clone https://github.com/Jude-Sydell/jarvis.git
cd jarvis
./setup.sh
```

setup.sh checks your Mac, installs the packages, downloads the AI (Qwen3.5 9B, about 6.6 GB) and the voice (about 700 MB), asks your name and your school's sites (all optional), builds the small Mac helpers, and starts Jarvis. Jarvis then opens at http://localhost:4477 and appears in Applications. It takes 10 to 30 minutes, mostly downloading.

The first answer after starting takes about 30 seconds while the AI loads. After that, most answers take a second or two.

## Connect your things

Open **Sources** on the globe. Everything you enter stays in the `data/` folder on your Mac.

| Source | What to do |
|---|---|
| **Calendar** | In Google Calendar settings, pick your calendar and copy the "Secret address in iCal format". Any iCal link works. |
| **Gmail** | Turn on 2-Step Verification, make an [app password](https://myaccount.google.com/apppasswords), and enter your address and that password. Jarvis reads mail and saves drafts. He never sends. |
| **Schoology** | Click Schoology in Sources and sign in once in the window that opens. Or paste the iCal link from your Schoology calendar. |
| **Infinite Campus** | Click Infinite Campus in Sources and sign in once in the window that opens. Your school's address comes from setup.sh. |
| **Photos** | Turn on Photos in Sources. macOS asks for permission. |
| **Phone** | Sources, then Phone. Follow the steps to install Tailscale and set a password. |

macOS asks for permission the first time each part is used: the microphone and speech recognition for talking, Calendar, Photos, and **Accessibility** and **Screen Recording** for the drop-down tab. You can change any of them later in System Settings, then Privacy & Security.

## Using him

- **Click** the globe to chat. **Double-click** to talk; he stops listening when you stop talking. Say "that's all" to finish.
- **"Hey Jarvis"** works from anywhere. Say "turn off the wake word" to stop it.
- **⌘⇧Space** opens the drop-down tab in any app. Press it again, or Escape, to stop. You can change the shortcut in Look.
- **Pilot mode:** say **"Hey Jarvis, take over"**, or add the job straight away: "Hey Jarvis, take over and tidy my desktop". **⌘⇧Return** in any app starts it without the wake word. Everything you say then goes straight to his hands, and he keeps listening for the next thing. He still asks before sending, submitting, posting or deleting. Say "that's all", "give it back" or "I'll take it from here" to end it.
- **"What's on my screen?"** Ask out loud, from "Hey Jarvis" or the tab, and he looks and answers out loud in a few sentences. He only looks: nothing gets clicked or typed.
- **Emergency stop:** press **Escape twice** quickly, anywhere on the Mac. He stops whatever he is doing at once: his hands, his voice and his listening.
- **"Jarvis, learn my voice":** then say "Hey Jarvis" three times, a second or two apart. After that he only wakes for you. Say "forget my voice" to let anyone wake him again. The first time, the voice model (WeSpeaker ResNet34, about 26 MB) downloads into `data/voiceid`. Your voiceprint is kept in `data/voiceprint.json`, and no audio is saved.
- **Help** (bottom left) explains every feature in a few lines, with a search box.
- **Look** (bottom right) changes how he looks and talks. Or just ask: "make it blue", "call me boss", "talk faster".
- **Sound:** "use the speakers", "use the headphones", "be louder".

## Using Claude instead (optional, paid)

Jarvis uses the free on-device AI by default. To use Anthropic's Claude instead, which is smarter and paid per request, sign in with `ant auth login`, add credit in the Claude Console, and set `"brain": "claude-opus-5-5"` in `data/config.json`.

## Privacy

- Your data stays in `data/` on your Mac: settings, chats, memory, sign-ins and the voice and AI files. It is never part of this repository.
- The AI, the voice and the voice check run on your Mac. Jarvis talks to the internet only to fetch what you connected (calendar, mail, school, stock prices) and, from the drop-down tab, to search the web when you ask. The voice model for "learn my voice" is downloaded once, from Hugging Face, the first time you use it.
- The phone link is off until you set it up, and is protected by your password.

## Troubleshooting

- **No voice:** check the Mac isn't muted. If his own voice isn't ready, the Mac's built-in British voice fills in.
- **The tab can't see or press things:** in System Settings, then Privacy & Security, turn on Accessibility and Screen Recording for **Jarvis Tab**. If it's already on but still doesn't work, remove it with the minus button and add it again.
- **Slow answers:** close other heavy apps. The AI needs about 7 GB of memory.
- **Logs** are in `data/vesper.log`.
- **Restart:** `launchctl kickstart -k gui/$(id -u)/local.vesper.dashboard`

## Uninstall

```bash
./uninstall.sh
```

That stops Jarvis and removes the app and background services. Delete this folder to remove everything else.

## Tests

```bash
node --test *.test.mjs
```

mouth.test.mjs plays sound through your speakers. Run the others with `node --test $(ls *.test.mjs | grep -v mouth)`.

## Credits

- Voice: [Chatterbox Turbo](https://huggingface.co/ResembleAI/chatterbox-turbo-ONNX) by Resemble AI (MIT), with [Kokoro-82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) (Apache 2.0) as a backup. The speakers are p254, p256 and p287 from the CSTR VCTK Corpus, University of Edinburgh (CC BY 4.0), as prepared by [Kyutai](https://huggingface.co/kyutai/tts-voices).
- Voice check: [WeSpeaker ResNet34](https://huggingface.co/Wespeaker/wespeaker-voxceleb-resnet34), trained on VoxCeleb (Apache 2.0).
- AI: [Qwen3.5](https://ollama.com/library/qwen3.5) through [Ollama](https://ollama.com).
- Fonts: Michroma and Saira, from Google Fonts (SIL Open Font License).

## License

MIT. See [LICENSE](LICENSE).
