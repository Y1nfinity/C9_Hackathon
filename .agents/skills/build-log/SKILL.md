---
name: build-log
description: Record each agent work session in BUILD_LOG.md. Use at the end of every task an agent completes in this repo, before the final reply.
---

# Build log

`BUILD_LOG.md` is evidence for the hackathon's Best AI-Powered Workflow Story prize and for the methodology write-up. Add one entry at the **top** of the log after every task.

## Entry format

```markdown
### YYYY-MM-DD: <short task title>

- **Agent:** Junie | Claude Agent | Codex | other (and the IDE: WebStorm, PyCharm, DataGrip)
- **Asked for:** one sentence
- **Did:** files or areas changed, one or two lines
- **Checks:** tests or typecheck run, and their result
- **Needed fixing by hand:** what the human corrected, or "nothing"
- **Note:** anything worth telling the judges (a good catch, a dead end, a JetBrains feature that helped)
```

## Rules

- Be honest about what went wrong; that is the interesting part of the story.
- Keep each entry under 10 lines.
- Don't paste code or data into the log.
