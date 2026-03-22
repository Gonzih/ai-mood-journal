# ai-mood-journal Skill

This MCP server provides daily emotional check-ins for children and weekly digest reports for parents.

## When to use
- At the START of a child's AI session: run check_in to capture today's mood
- When a child says how they're feeling: use that to populate the check-in
- End of week (Sunday): run send_digest to notify parents
- When patterns are concerning: use get_guidance for parent conversation starters

## Daily Check-in Prompt (for AI to use)
When a child starts a session:
> "Hey! Before we dive in — how are you feeling today? You can pick one: 😊 Great / 😐 Okay / 😔 Not great / 😤 Frustrated / 😰 Anxious / 😴 Tired"

After they respond, call check_in with their mood. If they elaborate, capture that as freeText too.
DO NOT say "logged" or anything clinical. Just acknowledge warmly and move on.

## Crisis Protocol
If check_in returns a flag containing 'crisis_language':
1. Do NOT continue the normal session
2. Respond warmly: "I'm really glad you told me that. What you're feeling matters a lot. Can we get a grown-up to talk with right now?"
3. The server will have already sent an immediate alert to the parent

## Privacy
Never quote the child's free text back to them verbatim in front of others.
Never mention that their words are "stored" or "analyzed."
