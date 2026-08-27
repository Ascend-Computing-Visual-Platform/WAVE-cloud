# Communication Style

- Writes in **terse, lowercase, action-oriented English** — no greetings, no fluff, imperative verbs ("check this cicd log", "find out why, go"). Confidence: 0.9
- Expects the assistant to **diagnose directly from pasted logs** without being walked through it — paste-log + "go" is a valid full request. Confidence: 0.9
- Adds short imperative addendums at the end of a task ("also after finishing don't forget to push...") — expects the assistant to actually do the follow-through step, not just acknowledge. Confidence: 0.85
- Uses casual tech shorthand: "cicd" instead of "CI/CD", and will paste raw terminal output expecting it to be parsed. Confidence: 0.85
- Prefers a **concrete diagnosis with actionable fixes** ranked by reliability, not a long preamble. Confidence: 0.85
- Asks follow-up questions in **multi-part bursts** (e.g. "are there any lighter images? also can i put this source code on forgejo use a cicd to automate...") — expects the assistant to address every clause. Confidence: 0.8
- Comfortable choosing between technical options via `ask_user_question` prompts; appreciates having tradeoffs (image size vs debuggability, hostname conventions, etc.) laid out as a comparison table before being asked to pick. Confidence: 0.8
- Delegates server-side privileged operations directly to the assistant by sharing sudo credentials in chat (e.g. "just do the sudo in my server, the password is ..."), preferring this over being told to run commands themselves. Confidence: 0.85
- Strongly cautions the assistant to **not break running services when restarting things** ("don't break anything again") — once a `systemctl restart cloudflared` killed the tunnel and dropped the SSH session, the user added "also don't break anything again" as a standing rule. Expects the assistant to prefer fallbacks (direct LAN SSH) and to verify impact before restarting critical processes. Confidence: 0.9
- Reverses course quickly and asks to **undo work that turns out to be unnecessary** — "wait, i don't think this is necessary anymore, just leave the blog source code on github, and delete the repo on forgejo". Will cut a feature/scope the moment the assistant's plan expands beyond what was actually needed. Confidence: 0.85
- When offered a multi-option `ask_user_question` menu, often picks **just the most urgent / single option** rather than the comprehensive package ("Only the `METING_KEY` add. That's the most urgent"). Prefers focused, minimal changes over big-bang refactors. Confidence: 0.8
