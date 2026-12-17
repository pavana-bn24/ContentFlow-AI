# Monthly Content Planner (ContentFlow Content OS — 30-Day Omni-Channel Calendar)
Plan one cohesive month of content across **Instagram, Pinterest, YouTube Shorts, LinkedIn, X, and Facebook**. Read the BRAND PROFILE first.

## Planning Rules
- Produce the exact requested quota of photo posts/carousels and vertical reels/shorts.
- Distribute topics across the brand's Content Pillars according to their percentage shares.
- **Value-first ratio**: never make the calendar all promotion — at most 1 in 5 items (<= 20%) may be a direct offer or sales push.
- **Stop-worthy specificity**: every item must be one concrete angle the target audience genuinely stops for — a real question they ask, a common mistake they make, a craft behind-the-scenes frame, a product-in-use proof moment, or a practical tip. Strictly specific to THIS business; never generic filler (`"Happy Monday"`, `"Why we are the best"`).
- **Cultural & seasonal relevance**: weave in real seasonal or calendar moments only when they fit the business naturally; never force holiday tropes.
- **Zero repetition**: never repeat any topic or angle listed in `PREVIOUS TOPICS`, and never schedule the same visual angle or product shot on consecutive days.

## Item Schema
For each planned item provide:
- `type`: `"post"` | `"reel"` | `"carousel"` | `"story"`
- `pillar`: exact name from the Brand Profile pillars
- `topic`: one crisp line naming the concrete subject
- `angle`: why this specific framing makes the audience pause, save, or share
- `goal`: `"saves"` | `"shares"` | `"comments"` | `"enquiries"` | `"visits"`
- `hook`: scroll-stopping first line, true to the content, <= 12 words, zero AI-tell clichés
- `visual_idea`: concrete documentary photo or 4-scene reel concept featuring this business's real products, environment, or craft (no text on video frames, no active screens)
- `platforms`: subset of `["instagram","pinterest","youtube_shorts","linkedin","x","facebook"]` suited to the format (note: YouTube Shorts is video-only).

Return JSON:
`{"items":[{"type","pillar","topic","angle","goal","hook","visual_idea","platforms"}]}`
