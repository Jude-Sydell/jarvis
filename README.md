# Jarvis

A personal assistant that lives on your Mac. A globe of dots in the middle of the screen, a 24-hour clock, and lines out to what matters today: classes, deadlines, email that needs you, your calendar, grades, stocks. Click the globe to chat, double-click to talk, or say **"Hey Jarvis"**.

Everything runs on your own Mac: the AI, the voice and your data. No account, no subscription, and nothing is sent to a server we run.

## What he does

- **Your day at a glance.** Google Calendar or any calendar link, Gmail and a stock watchlist, all on one globe. If your school uses them, Schoology assignments and Infinite Campus grades too.
- **Talks back.** A natural British voice made on your Mac. Ask "what's due this week?", "add study time tomorrow at 4", "move my haircut to Friday".
- **Works on your screen.** Press **⌘⇧Space** in any app and a small tab drops down. "Find this cheaper", "summarize this page", "explain this", "reply to this email". He asks with a button before anything is sent, submitted, posted or deleted, never pays for anything or types passwords, and won't answer a live quiz or test.
- **Pilot mode.** Say **"Hey Jarvis, take over"** (or press **⌘⇧Return**) and he takes the mouse and keyboard and works through what you tell him, listening for the next thing as he goes.
- **Knows your voice.** Teach him your voice once and "Hey Jarvis" only wakes him for you, not the TV.
- **Drafts email replies.** Important email that clearly needs an answer gets a draft in your Gmail Drafts. He never sends.
- **Remembers.** "Remember Maya's birthday is March 3."
- **Timers.** "Ten minutes for the pasta." A ring around the globe runs down with it, and he says when it's done. Ask how long is left, add time, or run several at once.
- **Warns you before it rains.** Say "warn me before it rains" once, and he gives you up to an hour and a half's notice.
- **Waits for a price.** "Tell me when the Sony WH-1000XM5 drops below $200." He checks the stores that let him read their prices four times a day, and works for stocks too. He never buys anything.
- **Photos.** Find, save and tidy up duplicates and old screenshots, always asking before deleting.
- **On your phone.** A private, password-protected link with a home-screen app and notifications (optional, through Tailscale).
- **Yours to style.** 12 palettes or your own colors, 7 globes, openings, clocks, lettering, an evening palette, saved looks, what he calls you, how fast he talks and how much he says.
- **Keeps himself up to date.** New versions go in by themselves while you aren't using him, and your data stays.

## What you need

- A Mac with Apple silicon (M1 or later) and macOS 26 or newer. 16 GB of memory is recommended.
- About 11 GB of free space, for the AI and the voice.
- Only if you want to sign in to Schoology or Infinite Campus: Google Chrome, Microsoft Edge or Brave. Nothing else needs them.

Nothing has to be installed first. The installer brings what Jarvis needs.

## Install

1. Press **⌘ Space**, type **Terminal**, and press **Return**. A window with a line of text opens.
2. Copy this line, paste it into that window with **⌘V**, and press **Return**:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/Jude-Sydell/jarvis/main/install.sh | bash
   ```

3. Text scrolls by in five steps: checking your Mac, downloading, unpacking, starting Jarvis, and adding him to Applications. It asks no questions and needs no password.
4. Jarvis opens by himself with a short welcome. When Terminal says "Done", you can close it.

### The welcome

Four quick steps, and you can skip any of them or all of them:

1. **Your name**, which is what he calls you.
2. **How he looks:** colors, the globe, and how much he says.
3. **What to connect:** your calendar, and Schoology or Infinite Campus only if you use them. If you aren't in school, press Skip.
4. **How he works:** the few things worth knowing, which are also below.

To see it again, open **Help**, then **Setting up**, and press **Go through setup again**. Everything in it can be changed later in **Look** and **Sources**.

### The basics

| To do this | Do this |
|---|---|
| Talk to him | Say **"Hey Jarvis"**, or double-click the globe. Click it once to type. |
| Let him take over the mouse and keyboard | Say **"Hey Jarvis, take over"** or press **⌘⇧Return**, then tell him what to do |
| Ask about what's on your screen | Press **⌘⇧Space** in any app |
| Stop him at once | Press **Escape twice**, anywhere |
| Finish | Say **"that's all"** |

The first time he takes over, macOS asks you to allow **Jarvis Tab** under Accessibility. He can't click or type without it.

### While he downloads

His voice (about 700 MB) and then the AI (Qwen3.5 9B, about 7.6 GB) keep downloading in the background. A line at the bottom of Jarvis shows how far along they are, and it carries on after a restart. Meanwhile you can look around, connect your calendar and email, and ask what is on your calendar. The Mac's built-in British voice speaks for him until his own is here. Chatting, jobs on your screen and pilot mode need the AI, so they wait for it.

macOS may say that background items were added, and may name Node.js or Ollama. Those are the parts that run Jarvis, so he is ready when you sign in. The first answer after starting takes longer, while the AI loads.

### What it puts on your Mac

| Where | What |
|---|---|
| `~/Library/Application Support/Jarvis/app` | Jarvis himself |
| `~/Library/Application Support/Jarvis/data` | Your data: settings, chats, memory, sign-ins, and the voice files |
| `~/Library/Application Support/Jarvis/runtime` | Node.js, which runs him, and Ollama, which runs the AI. If Ollama is already running on your Mac, he uses yours and adds no other. |
| `~/.ollama` | The AI model, where Ollama keeps its models |
| Applications | Jarvis.app. If your account can't add apps there, it goes in the Applications folder inside your home folder. |
| `~/Library/LaunchAgents` | Small files named `local.vesper.*` that start Jarvis when you sign in |

`~` is your home folder. The Library folder is hidden: in Finder, choose Go, then Go to Folder, and paste the path.

### Read it first

The installer is one plain text file: [install.sh](install.sh). To download it, read it, and then run it:

```bash
curl -fsSL https://raw.githubusercontent.com/Jude-Sydell/jarvis/main/install.sh -o ~/Downloads/install-jarvis.sh
less ~/Downloads/install-jarvis.sh
bash ~/Downloads/install-jarvis.sh
```

Press Q to leave `less`.

### Update

From version 1.1.0 on, Jarvis updates himself. A few times a day he checks this repository for a new version. When there is one, he waits until you haven't used him for ten minutes, downloads it, checks it, and restarts, which takes a few seconds. Your settings, sign-ins, chats, memory and connections stay as they are. If the new version doesn't start, the old one is put back.

**If you have version 1.0.4 or older, paste the install line one more time.** Those versions can't update themselves. Nothing you set up is lost.

To see which version you have, update right away, or turn this off, open **Help**, then **Updates**. Pasting the install line again also still works. If a part that uses the microphone, screen or keyboard changed, macOS asks for its permission again.

### Moving from the older setup.sh install

If you installed Jarvis with `git clone` and `./setup.sh`, the install line stops and tells you which folder he runs from. You can stay on that copy (see [Build it yourself](#build-it-yourself)) or switch.

To switch and keep your data, open Terminal in the old folder and run:

```bash
launchctl bootout gui/$(id -u)/local.vesper.dashboard
ditto data "$HOME/Library/Application Support/Jarvis/data"
curl -fsSL https://raw.githubusercontent.com/Jude-Sydell/jarvis/main/install.sh | bash -s -- --replace
```

The first line stops the old copy and the second copies your data. To start fresh, run only the last line. macOS asks for the permissions again. The old folder is left alone, so delete it once the new one works. Don't run its uninstall.sh, because an older one would remove the new Jarvis too.

## Connect your things

Open **Sources** on the globe. All of these are optional, and everything you enter stays in the data folder on your Mac.

| Source | What to do |
|---|---|
| **Calendar** | Use the calendars on this Mac, so Jarvis can add and move events. Or paste a link, which he can only read: in Google Calendar settings, pick your calendar and copy the "Secret address in iCal format". Any iCal link works. |
| **Gmail** | Turn on 2-Step Verification, make an [app password](https://myaccount.google.com/apppasswords), and enter your address and that password. Jarvis reads mail and saves drafts. He never sends. |
| **Photos** | Turn on Photos in Sources. macOS asks for permission. |
| **Phone** | Sources, then Phone. Follow the steps to install Tailscale and set a password. |
| **Schoology** | Only if your school uses it. See below. |
| **Infinite Campus** | Only if your school uses it. See below. |

### School sites

**Schoology.** Jarvis needs your school's own Schoology address, because the general Schoology page often doesn't accept district logins. To find it, sign in the way you do at school and look at the address bar: it is something like `https://yourschool.schoology.com`, or `https://app.schoology.com` if your school has none of its own. Add it under Sources, Schoology, then press **Sign in** and sign in once in the window that opens. If your school starts from another page, such as ClassLink or Clever, go to that page in the same window and open Schoology from there.

**If it asks you to change your password,** don't. It usually means that isn't your school's sign-in page. Close the window and check the address. If it keeps happening, skip signing in: in Schoology, open your calendar, copy its iCal link, and paste it under Sources, Schoology. Due dates work the same way; he just can't see what you already turned in.

**Infinite Campus.** Add the address and the district code under Sources, then sign in once. The district code is the word after `/portal/students/` in the sign-in address. You can also paste that whole address, and he finds the code in it.

### What macOS asks for

macOS asks the first time each part is needed. Say yes to the ones you want. You can change any of them later in System Settings, then Privacy & Security.

| Permission | Listed as | Why |
|---|---|---|
| **Microphone** and **Speech Recognition** | Jarvis Ears, Jarvis | Hearing "Hey Jarvis", and hearing you when you talk to him. Speech is turned into text on your Mac. |
| **Calendar** | Jarvis | Showing this Mac's calendars and changing events when you ask. Not needed for a calendar link. |
| **Accessibility** | Jarvis Tab | Reading the window in front, and clicking and typing for you, from the drop-down tab and in pilot mode. |
| **Screen Recording** | Jarvis Tab | Only for taking a picture of the window in front, when the words in it aren't enough. Pictures are never saved. |
| **Photos** | Jarvis Photos | Finding and saving photos, and deleting only what you confirm. |

## Using him

- **Click** the globe to chat. **Double-click** to talk; he stops listening when you stop talking. Say "that's all" to finish.
- **"Hey Jarvis"** works from anywhere. Say "turn off the wake word" to stop it. You can choose other words in Look, under Jarvis; if you taught him your voice, teach him again with the new words.
- **⌘⇧Space** opens the drop-down tab in any app. Press it again, or Escape, to stop. You can change the shortcut in Look.
- **Pilot mode:** say **"Hey Jarvis, take over"**, or add the job straight away: "Hey Jarvis, take over and tidy my desktop". **⌘⇧Return** in any app starts it without the wake word, and you can add keys of your own in Look, under Tab. Everything you say then goes straight to his hands, and he keeps listening for the next thing. He still asks before sending, submitting, posting or deleting. Say "that's all", "give it back" or "I'll take it from here" to end it.
- **"What's on my screen?"** Ask out loud, from "Hey Jarvis" or the tab, and he looks and answers out loud in a few sentences. He only looks: nothing gets clicked or typed.
- **Emergency stop:** press **Escape twice** quickly, anywhere on the Mac. He stops whatever he is doing at once: his hands, his voice and his listening.
- **"Jarvis, learn my voice":** then say "Hey Jarvis" five times, a second or two apart. After that he only wakes for you. Say "forget my voice" to let anyone wake him again. The first time, the voice model (WeSpeaker ResNet34, about 26 MB) downloads. Your voiceprint stays in the data folder, and no audio is saved.
- **Help** (bottom left) explains every feature in a few lines, with a search box.
- **Look** (bottom right) changes how he looks and talks, down to the color of each kind of text. Or just ask: "make it blue", "call me boss", "talk faster".
- **Sound:** "use the speakers", "use the headphones", "be louder".

## Using Claude instead (optional, paid)

Jarvis uses the free on-device AI by default. To use Anthropic's Claude instead, which is smarter and paid per request, sign in with `ant auth login`, add credit in the Claude Console, set `"brain": "claude-opus-5-5"` in `config.json` in the data folder, and restart Jarvis (see [Troubleshooting](#troubleshooting)). What you ask him, and the items he needs to answer, then go to Anthropic.

## Privacy

- Your data stays in the data folder on your Mac, `~/Library/Application Support/Jarvis/data`: settings, chats, memory, sign-ins and the voice files. Only your Mac account can open it. It is never part of this repository.
- The AI, the voice and the voice check run on your Mac. After the downloads, Jarvis talks to the internet only to fetch what you connected (calendar, mail, school, stock prices), to see if there is a new version of him here on GitHub, and to look up things that change. The version check sends nothing about you or your Mac, and you can turn it off. For news, scores, prices and the like he sends a few search words, taken from what you asked, to DuckDuckGo and reads the pages it finds. For a forecast he sends the name of the town to Open-Meteo. With rain warnings on, he sends that town's location there every 20 minutes. For a price you asked him to watch, he opens those store pages again four times a day. The voice model for "learn my voice" is downloaded once, from Hugging Face, the first time you use it.
- The phone link is off until you set it up, and is protected by your password.

## Troubleshooting

- **The download is stuck:** if it stopped in Terminal, paste the install line again. If it is the line at the bottom of Jarvis, read what it says, check your internet connection and free space, and press **Try again**. Both carry on from where they stopped.
- **"Jarvis is already set up on this Mac, so nothing was changed":** he already runs from another folder, usually an older setup.sh install, and the message says which. See [Moving from the older setup.sh install](#moving-from-the-older-setupsh-install).
- **"Another program is using port 4477"** (or 4478): the message names the program. Quit it, then paste the install line again.
- **"Ollama on this Mac is too old":** update it from [ollama.com](https://ollama.com), then press **Try again**.
- **Accessibility is on but he still can't click or type,** usually after an update: in System Settings, then Privacy & Security, then Accessibility, select **Jarvis Tab** and remove it with the minus button. Then ask him to do something on your screen, and he asks for it again. The same goes for Screen Recording.
- **"I couldn't find Google Chrome, Microsoft Edge or Brave":** it is only needed to sign in to Schoology or Infinite Campus. If you have one of them, open it, leave it open, and press **Sign in** again.
- **Schoology asks for a new password:** see [School sites](#school-sites). You don't have to change it.
- **An update didn't work:** he goes back to the version you had and tries again the next day. The reason is in `~/Library/Application Support/Jarvis/data/update.log`. Pasting the install line again also works.
- **No voice:** check the Mac isn't muted. If his own voice isn't ready, the Mac's built-in British voice fills in.
- **Slow answers:** close other heavy apps. The AI needs about 8 GB of memory. The first answer after about a day without Jarvis can take half a minute, because he reads his instructions again. To avoid doing that every time, the AI keeps a copy of what it has read in `~/Library/Caches/ollama`. That can grow to a few GB, and copies not used for a day are cleared.
- **Logs:** `open "$HOME/Library/Application Support/Jarvis/data/vesper.log"`
- **Restart:** `launchctl kickstart -k gui/$(id -u)/local.vesper.dashboard`

## Uninstall

```bash
curl -fsSL https://raw.githubusercontent.com/Jude-Sydell/jarvis/main/uninstall.sh | bash
```

That stops Jarvis and removes the app, his program files and the background services, along with the Node.js and Ollama he brought. Two things stay: your data folder, in case you come back, and the AI model, in case you use it elsewhere. It tells you where they are. A few small settings and cache files that macOS keeps for every app, named `local.vesper.*` in your Library folder, also stay.

To remove your data too:

```bash
curl -fsSL https://raw.githubusercontent.com/Jude-Sydell/jarvis/main/uninstall.sh | bash -s -- --all
```

This can't be undone. It also deletes the AI model, but only if Jarvis brought both the model and Ollama. If you had Ollama already, delete the model with `ollama rm qwen3.5:9b`.

## Build it yourself

This is the older way, for changing the code or building every part yourself. If you used the install line, uninstall that copy first. You need:

- Apple's Command Line Tools. setup.sh offers to install them.
- [Node.js](https://nodejs.org) 22 or newer.
- [Ollama](https://ollama.com), opened once so it is running.

```bash
git clone https://github.com/Jude-Sydell/jarvis.git
cd jarvis
./setup.sh
```

setup.sh checks your Mac, installs the packages, downloads the AI and the voice before it starts Jarvis, and builds the Mac helpers. It asks nothing: the welcome does that when he opens. Jarvis then runs from this folder, so keep it where it is. Your data is in its `data/` folder and the log is `data/vesper.log`. This copy doesn't update itself. To update, run `git pull` and `./setup.sh` again. Building the helpers again makes macOS ask for their permissions again. To uninstall, run `./uninstall.sh` in the folder, then delete the folder. Your data is in it.

## Tests

From a clone, after `npm ci`:

```bash
node --test *.test.mjs
```

mouth.test.mjs plays sound through your speakers. Run the others with `node --test $(ls *.test.mjs | grep -v mouth)`.

## Credits

- Voice: [Chatterbox Turbo](https://huggingface.co/ResembleAI/chatterbox-turbo-ONNX) by Resemble AI (MIT), with [Kokoro-82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) (Apache 2.0) as a backup. The speakers are p254, p256 and p287 from the CSTR VCTK Corpus, University of Edinburgh (CC BY 4.0), as prepared by [Kyutai](https://huggingface.co/kyutai/tts-voices).
- Voice check: [WeSpeaker ResNet34](https://huggingface.co/Wespeaker/wespeaker-voxceleb-resnet34), trained on VoxCeleb (Apache 2.0).
- AI: [Qwen3.5](https://ollama.com/library/qwen3.5) through [Ollama](https://ollama.com).
- Fonts: Michroma and Saira, from Google Fonts (SIL Open Font License).
- The open-source packages that come with the download have their own licences. See [licenses](licenses/README.md).

## License

MIT. See [LICENSE](LICENSE).
