# Licences of the parts that come with Jarvis

Jarvis itself is under the MIT licence in the main folder. The ready-made download also carries open-source packages in `node_modules`, each with its own licence file. A few of them ship without one, so theirs are here:

| Part | Licence | File |
|---|---|---|
| onnxruntime-node, onnxruntime-common 1.31.1 (Microsoft) | MIT | onnxruntime-LICENSE.txt, onnxruntime-ThirdPartyNotices.txt |
| @img/sharp-libvips-darwin-arm64 1.2.4 (prebuilt libvips and what it contains) | LGPL-3.0-or-later, and others listed in the notices | LGPL-3.0.txt, GPL-3.0.txt, sharp-libvips-THIRD-PARTY-NOTICES.md, sharp-libvips-packaging-LICENSE.txt. Source: https://github.com/lovell/sharp-libvips |
| standardwebhooks 1.3.0 | MIT, as its package says | standard-webhooks-LICENSE.txt is its project's own file. Source: https://github.com/standard-webhooks/standard-webhooks |
| guid-typescript 1.0.9 | ISC, as its package says | Its project has no licence file. Source: https://github.com/NicolasDeveloper/guid-typescript |

libvips is a separate file inside `node_modules/@img/sharp-libvips-darwin-arm64/lib`, so you can swap in your own build of it.

Node.js, Ollama, the AI model and the voice are not in the download. The installer and Jarvis get them from where they are published, under their own licences.
