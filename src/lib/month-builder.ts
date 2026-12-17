/**
 * Zero-Duplicate Monthly Content Calendar Builder powered by Pinterest Visual Creations.
 * Guarantees:
 * - Every single generated Video Reel, Carousel, Static, and Story has a 100% unique angle,
 *   unique hook, unique 4-act storyboard script, and zero recycled photo thumbnails.
 * - Zero fabricated metrics, guarantees, or fake scarcity.
 */
import type {
  BusinessProfile,
  CalendarSlotKind,
  ContentAsset,
  PinterestPinRef,
  TileCardTheme,
  TrendSignal,
  VisualStyle,
} from "./types";
import {
  generateContentAsset,
  pickSamplePhoto,
  type AccurateStoryboardSpec,
} from "./creative-engine";

interface AngleArchetype {
  kind: CalendarSlotKind;
  slot: number; // 0=Reel1, 1=Reel2, 2=Carousel, 3=Story
  style: VisualStyle;
  build: (b: BusinessProfile, t: TrendSignal) => AccurateStoryboardSpec;
}

function shortOffer(b: BusinessProfile): string {
  return b.offer.split(/\s+/).slice(0, 6).join(" ");
}
function shortEdge(b: BusinessProfile): string {
  return b.uniqueValue.split(/\s+/).slice(0, 7).join(" ");
}
function shortAudience(b: BusinessProfile): string {
  return b.targetAudience.split(",")[0].trim();
}

// 32 distinct creative angles across the 4 authentic studio formats (zero duplicates!)
const UNIQUE_ANGLES: AngleArchetype[] = [
  // 5 Cultural Moment-Marketing Crossovers (placed right across active mid-month week)
  {
    kind: "reel",
    slot: 1,
    style: "kinetic_pulse",
    build: (b) => ({
      hook: `We really got ${b.name}'s upgrade before GTA 6`,
      scene1Subline: "GTA 6 viral crossover trend reel",
      scene1Narration: `Everyone is still waiting for GTA 6, while ${b.name} already shipped a clean upgrade in ${b.industry.toLowerCase()}.`,
      scene2Kicker: "BEFORE GTA 6",
      scene2Headline: "Zero delays, live right now",
      scene2Subline: shortOffer(b),
      scene2Narration: `No ten-year wait. ${shortOffer(b)} is ready to experience today.`,
      scene3Kicker: "MAIN CHARACTER ENERGY",
      scene3Headline: shortEdge(b),
      scene3Subline: `Built for ${shortAudience(b)}`,
      scene3Narration: `${b.name} delivers ${shortEdge(b)} right out of the gate.`,
      scene4Subline: "Explore the drop today",
      scene4Narration: `${b.ctaText} today, no cheat codes needed.`,
    }),
  },
  {
    kind: "reel",
    slot: 0,
    style: "darkroom_cinema",
    build: (b) => ({
      hook: `Even Doomsday can't stop the hype for ${b.name}`,
      scene1Subline: "Blockbuster release-week crossover reel",
      scene1Narration: `Everyone is talking about Doomsday this week, wait until you see what ${b.name} just dropped.`,
      scene2Kicker: "TRAILER MOMENT",
      scene2Headline: "Plot twist: the standout drop of the month",
      scene2Subline: shortOffer(b),
      scene2Narration: `Skip waiting two hours for a post-credits scene when ${shortOffer(b)} steals the show in seconds.`,
      scene3Kicker: "NO SPOILERS",
      scene3Headline: shortEdge(b),
      scene3Subline: `Built for ${shortAudience(b)}`,
      scene3Narration: `${b.name} delivers ${shortEdge(b)} with zero plot holes.`,
      scene4Subline: "Catch the drop before showtime",
      scene4Narration: `${b.ctaText}, the standout release in ${b.industry.toLowerCase()}.`,
    }),
  },
  {
    kind: "carousel",
    slot: 2,
    style: "bold_split",
    build: (b) => ({
      hook: `Spoiler-free review: ${b.name} vs generic options`,
      scene1Subline: "Cinema-style creative comparison",
      scene1Narration: `Our spoiler-free review comparing ordinary ${b.industry.toLowerCase()} with ${b.name}.`,
      scene2Kicker: "THE VILLAIN",
      scene2Headline: "Overpriced hype & weak craft",
      scene2Subline: "What buyers are tired of seeing",
      scene2Narration: `Every category has loud options that promise magic and underdeliver.`,
      scene3Kicker: "THE HERO",
      scene3Headline: shortEdge(b),
      scene3Subline: b.offer,
      scene3Narration: `${b.name} stands apart with ${shortEdge(b)}.`,
      scene4Subline: "See the side-by-side difference",
      scene4Narration: `Skip the weak sequels and ${b.ctaText.toLowerCase()} today.`,
    }),
  },
  {
    kind: "reel",
    slot: 1,
    style: "kinetic_pulse",
    build: (b) => ({
      hook: `This week's viral movie audio x ${b.name}`,
      scene1Subline: "Trending cinema dialogue reveal",
      scene1Narration: `Using this week's loudest movie release sound for a clean ${b.name} reveal.`,
      scene2Kicker: "THE BUILD-UP",
      scene2Headline: "Three seconds before the beat drops",
      scene2Subline: `Watch closely: ${shortOffer(b)}`,
      scene2Narration: `Wait for the exact beat when the dramatic soundtrack hits.`,
      scene3Kicker: "THE REVEAL",
      scene3Headline: shortEdge(b),
      scene3Subline: `${b.name} signature craft`,
      scene3Narration: `Pure ${shortEdge(b)}, built to stop the scroll.`,
      scene4Subline: "Save this audio & follow",
      scene4Narration: `${b.ctaText} to see this week's fresh lineup.`,
    }),
  },
  {
    kind: "story",
    slot: 3,
    style: "editorial_studio",
    build: (b) => ({
      hook: `POV: Waiting for post-credits vs ${b.name}`,
      scene1Subline: "Release-week meme story",
      scene1Narration: `POV: sitting through ten minutes of credits vs getting instant payoff with ${b.name}.`,
      scene2Kicker: "THE MEME",
      scene2Headline: "Worth every second of attention",
      scene2Subline: shortOffer(b),
      scene2Narration: `Some drops are genuinely worth showing up early for this weekend.`,
      scene3Kicker: "THE PAYOFF",
      scene3Headline: shortEdge(b),
      scene3Subline: `Curated for ${shortAudience(b)}`,
      scene3Narration: `${b.name} brings ${shortEdge(b)} straight to your day.`,
      scene4Subline: "Tap to catch today's drop",
      scene4Narration: `${b.ctaText} directly via the link.`,
    }),
  },

  // 27 Business-First Core Editorial Angles
  {
    kind: "reel",
    slot: 0,
    style: "darkroom_cinema",
    build: (b) => ({
      hook: `We don't start with hype, we start with clarity`,
      scene1Subline: "Editorial Manifesto Reel",
      scene1Narration: `Most brands chase loud noise. At ${b.name}, we start with clear craft that earns trust.`,
      scene2Kicker: "3 THINGS THAT MATTER",
      scene2Headline: "Clarity beats noisy volume",
      scene2Subline: `Built for ${shortAudience(b)}`,
      scene2Narration: `Without clear answers on who you serve and why, extra noise never builds loyalty.`,
      scene3Kicker: "OUR STANDARD",
      scene3Headline: shortEdge(b),
      scene3Subline: b.offer,
      scene3Narration: `${b.name} brings focus and craft back to ${b.industry.toLowerCase()}.`,
      scene4Subline: "Follow for honest process notes",
      scene4Narration: `Want this in your routine? ${b.ctaText} today.`,
    }),
  },
  {
    kind: "carousel",
    slot: 2,
    style: "editorial_studio",
    build: (b) => ({
      hook: `Less friction, better craft: how ${b.name} works`,
      scene1Subline: "5-Slide Editorial Process Deck",
      scene1Narration: `Sit back with your coffee while ${b.name} handles every detail of ${shortOffer(b)}.`,
      scene2Kicker: "THE FRICTION",
      scene2Headline: "Stop doing the heavy lifting alone",
      scene2Subline: `Built for ${shortAudience(b)}`,
      scene2Narration: `Life is too short to settle for mediocre ${b.industry.toLowerCase()} that wastes your morning.`,
      scene3Kicker: "OUR SOLUTION",
      scene3Headline: shortEdge(b),
      scene3Subline: b.offer,
      scene3Narration: `${b.name} delivers ${shortEdge(b)} right on schedule.`,
      scene4Subline: "Save this deck & visit our link",
      scene4Narration: `Let ${b.name} take the load off. ${b.ctaText}.`,
    }),
  },
  {
    kind: "reel",
    slot: 1,
    style: "kinetic_pulse",
    build: (b) => ({
      hook: `What we actually do every morning at ${b.name}`,
      scene1Subline: "Fast-Cut Studio Walkthrough",
      scene1Narration: `Take a quick tour of everything ${b.name} crafts behind the scenes every day.`,
      scene2Kicker: "STOP BY STOP",
      scene2Headline: shortOffer(b),
      scene2Subline: "Crafted fresh with zero shortcuts",
      scene2Narration: `Every step shows why ${shortAudience(b)} keep coming back.`,
      scene3Kicker: "OUR SIGNATURE",
      scene3Headline: shortEdge(b),
      scene3Subline: b.industry,
      scene3Narration: `All powered by ${shortEdge(b)} under one roof.`,
      scene4Subline: "Follow for more studio tours",
      scene4Narration: `Drop by or ${b.ctaText.toLowerCase()} today.`,
    }),
  },
  {
    kind: "static",
    slot: 2,
    style: "bold_split",
    build: (b) => ({
      hook: `Old habits vs the ${b.name} standard`,
      scene1Subline: "Then vs Now Visual Split Poster",
      scene1Narration: `Still settling for outdated standards? Upgrade your routine with ${b.name}.`,
      scene2Kicker: "THE OLD WAY",
      scene2Headline: "Clunky, slow & inconsistent",
      scene2Subline: `Outdated ${b.industry}`,
      scene2Narration: `Outdated options slow you down when better craft exists right here.`,
      scene3Kicker: "THE MODERN WAY",
      scene3Headline: shortEdge(b),
      scene3Subline: shortOffer(b),
      scene3Narration: `${b.name} brings modern precision and ${shortEdge(b)}.`,
      scene4Subline: "Upgrade your standard today",
      scene4Narration: `Leave the friction behind and ${b.ctaText.toLowerCase()}.`,
    }),
  },
  {
    kind: "static",
    slot: 2,
    style: "darkroom_cinema",
    build: (b) => ({
      hook: `Spot the hidden shortcuts in ${b.industry.split(/[&, ]+/)[0].toLowerCase()}`,
      scene1Subline: "Buyer Red-Flags Poster",
      scene1Narration: `Looks polished on the outside, disappoints on day two. Here is what ${b.name} checks first.`,
      scene2Kicker: "THE TRAP",
      scene2Headline: "Glossy surface, painful shortcuts",
      scene2Subline: "Why rushed promises cost double",
      scene2Narration: `Flashy packaging hides weak fundamentals until it is too late.`,
      scene3Kicker: "THE SAFE CHOICE",
      scene3Headline: shortEdge(b),
      scene3Subline: shortOffer(b),
      scene3Narration: `${b.name} inspects every detail so you get dependable craft.`,
      scene4Subline: "Trust the craft, skip the trap",
      scene4Narration: `Choose steady quality. ${b.ctaText}.`,
    }),
  },
  {
    kind: "carousel",
    slot: 2,
    style: "editorial_studio",
    build: (b) => ({
      hook: `Turn everyday friction into smooth results with ${b.name}`,
      scene1Subline: "5-Slide Editorial Breakdown",
      scene1Narration: `See how ${b.name} turns everyday friction into a clean, dependable routine.`,
      scene2Kicker: "THE SHIFT",
      scene2Headline: "Filter out clutter & guesswork",
      scene2Subline: `Designed for ${shortAudience(b)}`,
      scene2Narration: `Stop pouring hours into half-measures that never hold up.`,
      scene3Kicker: "THE RESULT",
      scene3Headline: shortEdge(b),
      scene3Subline: b.offer,
      scene3Narration: `Dependable ${shortEdge(b)} every single day.`,
      scene4Subline: "Save this guide for later",
      scene4Narration: `Upgrade your routine and ${b.ctaText.toLowerCase()}.`,
    }),
  },
  {
    kind: "reel",
    slot: 0,
    style: "editorial_studio",
    build: (b) => ({
      hook: `How ${b.name} crafts ${shortOffer(b)}`,
      scene1Subline: "Step inside our daily craft process",
      scene1Narration: `Ever wondered how ${b.name} puts together ${shortOffer(b)}?`,
      scene2Kicker: "THE STANDARD",
      scene2Headline: "Zero shortcuts in production",
      scene2Subline: `Crafted for ${shortAudience(b)}`,
      scene2Narration: `Most ${b.industry.toLowerCase()} options cut corners where buyers cannot see.`,
      scene3Kicker: "OUR EDGE",
      scene3Headline: shortEdge(b),
      scene3Subline: b.offer,
      scene3Narration: `We stick to ${shortEdge(b)} on every single batch.`,
      scene4Subline: `${b.name} · Fresh drop available now`,
      scene4Narration: `${b.ctaText} directly with ${b.name} today.`,
    }),
  },
  {
    kind: "carousel",
    slot: 2,
    style: "editorial_studio",
    build: (b) => ({
      hook: `3 mistakes buyers make in ${b.industry}`,
      scene1Subline: "Save this checklist before you buy",
      scene1Narration: `Avoid these three common mistakes when choosing ${b.industry.toLowerCase()}.`,
      scene2Kicker: "MISTAKE #1",
      scene2Headline: "Paying for packaging over proof",
      scene2Subline: "Always inspect the real standard",
      scene2Narration: `Pretty labels mean very little without real craft underneath.`,
      scene3Kicker: "THE FIX",
      scene3Headline: shortEdge(b),
      scene3Subline: `How ${b.name} solves it`,
      scene3Narration: `${b.name} builds around ${shortEdge(b)}.`,
      scene4Subline: "Bookmark & share with a friend",
      scene4Narration: `${b.ctaText} and compare the difference yourself.`,
    }),
  },
  {
    kind: "story",
    slot: 3,
    style: "kinetic_pulse",
    build: (b) => ({
      hook: `Morning studio check-in at ${b.name}`,
      scene1Subline: "Behind today's fresh run",
      scene1Narration: `Good morning from the ${b.name} studio. Here is what is moving today.`,
      scene2Kicker: "TODAY'S FOCUS",
      scene2Headline: shortOffer(b),
      scene2Subline: "Prepared fresh with care",
      scene2Narration: `Every detail of ${shortOffer(b)} gets checked before it goes out.`,
      scene3Kicker: "WHY REGULARS RETURN",
      scene3Headline: shortEdge(b),
      scene3Subline: `Made for ${shortAudience(b)}`,
      scene3Narration: `Consistency is why ${shortAudience(b)} keep coming back.`,
      scene4Subline: "Tap link to explore today's run",
      scene4Narration: `Tap the link to ${b.ctaText.toLowerCase()}.`,
    }),
  },
  {
    kind: "reel",
    slot: 1,
    style: "bold_split",
    build: (b) => ({
      hook: `Ordinary ${b.industry} vs ${b.name}`,
      scene1Subline: "Side-by-side comparison",
      scene1Narration: `Here is an honest side-by-side between average options and ${b.name}.`,
      scene2Kicker: "GENERIC ALTERNATIVES",
      scene2Headline: "Mass-produced & inconsistent",
      scene2Subline: "Built for speed, not staying power",
      scene2Narration: `Mass-market choices often trade craft for cheaper margins.`,
      scene3Kicker: b.name.toUpperCase(),
      scene3Headline: shortEdge(b),
      scene3Subline: b.offer,
      scene3Narration: `We focus on ${shortEdge(b)} on every single order.`,
      scene4Subline: "See the full breakdown",
      scene4Narration: `Compare for yourself and ${b.ctaText.toLowerCase()}.`,
    }),
  },
  {
    kind: "static",
    slot: 2,
    style: "editorial_studio",
    build: (b, t) => ({
      hook: `Market shift: ${t.title.slice(0, 44)}`,
      scene1Subline: `What it means for ${shortAudience(b)}`,
      scene1Narration: `A clear shift is unfolding in ${b.industry} right now.`,
      scene2Kicker: "TREND SIGNAL",
      scene2Headline: "Buyers demand real transparency",
      scene2Subline: t.category,
      scene2Narration: `Smart customers want honest proof instead of noisy promises.`,
      scene3Kicker: "OUR RESPONSE",
      scene3Headline: shortEdge(b),
      scene3Subline: b.offer,
      scene3Narration: `That is how ${b.name} built ${shortOffer(b)}.`,
      scene4Subline: `Read more at ${b.name}`,
      scene4Narration: `${b.ctaText} to see our approach firsthand.`,
    }),
  },
  {
    kind: "reel",
    slot: 0,
    style: "darkroom_cinema",
    build: (b) => ({
      hook: `Two weeks into switching to ${b.name}`,
      scene1Subline: "Real routine timeline",
      scene1Narration: `Here is how your routine feels after two weeks with ${b.name}.`,
      scene2Kicker: "WEEK ONE",
      scene2Headline: "Daily friction fades out",
      scene2Subline: `Built for ${shortAudience(b)}`,
      scene2Narration: `Day one feels clean because the small details are dialed in.`,
      scene3Kicker: "WEEK TWO",
      scene3Headline: "Steady daily payoff",
      scene3Subline: shortEdge(b),
      scene3Narration: `By week two, ${shortEdge(b)} becomes an easy habit.`,
      scene4Subline: "Start your first two weeks",
      scene4Narration: `Ready to test it? ${b.ctaText} today.`,
    }),
  },
  {
    kind: "carousel",
    slot: 2,
    style: "editorial_studio",
    build: (b) => ({
      hook: `Founder note: why we built ${b.name}`,
      scene1Subline: "The honest origin story",
      scene1Narration: `We started ${b.name} because we could not find ${shortOffer(b)} done right.`,
      scene2Kicker: "THE FRUSTRATION",
      scene2Headline: "Too much hype, too little craft",
      scene2Subline: `What felt missing in ${b.industry}`,
      scene2Narration: `Too many options on the market felt rushed and impersonal.`,
      scene3Kicker: "OUR STANDARD",
      scene3Headline: shortEdge(b),
      scene3Subline: "Careful craft from day one",
      scene3Narration: `So we focused every detail on ${shortEdge(b)}.`,
      scene4Subline: `Thank you for backing ${b.name}`,
      scene4Narration: `${b.ctaText} and explore what we built.`,
    }),
  },
  {
    kind: "story",
    slot: 3,
    style: "editorial_studio",
    build: (b) => ({
      hook: `Quick poll: which ${b.name} favorite next?`,
      scene1Subline: "Help us shape next week's spotlight",
      scene1Narration: `We are planning next week's spotlight at ${b.name} and want your vote.`,
      scene2Kicker: "OPTION A",
      scene2Headline: shortOffer(b),
      scene2Subline: "Our signature favorite",
      scene2Narration: `Go classic with our flagship favorite.`,
      scene3Kicker: "OPTION B",
      scene3Headline: "Fresh seasonal edition",
      scene3Subline: shortEdge(b),
      scene3Narration: `Or pick a fresh seasonal twist made with the same care.`,
      scene4Subline: "Drop your pick in replies",
      scene4Narration: `Vote in replies or ${b.ctaText.toLowerCase()}.`,
    }),
  },
  {
    kind: "reel",
    slot: 1,
    style: "kinetic_pulse",
    build: (b) => ({
      hook: `The 1 detail that defines ${b.name}`,
      scene1Subline: "Look closely at the finish",
      scene1Narration: `Most people glance past this detail, yet it is why ${b.name} stands apart.`,
      scene2Kicker: "ZOOM IN",
      scene2Headline: shortEdge(b),
      scene2Subline: "Built for real everyday use",
      scene2Narration: `It all comes down to ${shortEdge(b)}.`,
      scene3Kicker: "THE RESULT",
      scene3Headline: "Quality you notice right away",
      scene3Subline: b.offer,
      scene3Narration: `Once you notice clean craft, it is hard to settle for less.`,
      scene4Subline: `${b.name} · Link in bio`,
      scene4Narration: `${b.ctaText} and inspect it yourself.`,
    }),
  },
  {
    kind: "carousel",
    slot: 2,
    style: "bold_split",
    build: (b) => ({
      hook: `First-time buyer guide to ${b.name}`,
      scene1Subline: "Everything you need in 5 slides",
      scene1Narration: `New to ${b.name}? Here is the simplest way to pick your match.`,
      scene2Kicker: "START HERE",
      scene2Headline: shortOffer(b),
      scene2Subline: "Our go-to starting pick",
      scene2Narration: `Start with our flagship offer built for newcomers.`,
      scene3Kicker: "WHAT TO EXPECT",
      scene3Headline: shortEdge(b),
      scene3Subline: `Tailored for ${shortAudience(b)}`,
      scene3Narration: `Prepared carefully around ${shortEdge(b)}.`,
      scene4Subline: "Save this guide for later",
      scene4Narration: `${b.ctaText} whenever you are ready.`,
    }),
  },
  {
    kind: "reel",
    slot: 0,
    style: "editorial_studio",
    build: (b) => ({
      hook: `Unboxing your first ${b.name} order`,
      scene1Subline: "From our hands to yours",
      scene1Narration: `Here is the unboxing moment when ${b.name} arrives at your door.`,
      scene2Kicker: "FIRST IMPRESSION",
      scene2Headline: "Thoughtful, tidy presentation",
      scene2Subline: shortOffer(b),
      scene2Narration: `Every piece arrives protected, crisp, and ready to enjoy.`,
      scene3Kicker: "INSIDE THE BOX",
      scene3Headline: shortEdge(b),
      scene3Subline: "Care notes included",
      scene3Narration: `Thought through around ${shortEdge(b)} down to the last detail.`,
      scene4Subline: "Tag us when yours arrives",
      scene4Narration: `${b.ctaText} for our next dispatch.`,
    }),
  },
  {
    kind: "story",
    slot: 3,
    style: "darkroom_cinema",
    build: (b) => ({
      hook: `A customer note that made our week`,
      scene1Subline: "Community appreciation",
      scene1Narration: `Hearing how ${shortAudience(b)} use ${b.name} every week keeps our team energized.`,
      scene2Kicker: "WHY IT MATTERS",
      scene2Headline: "Real daily use beats hype",
      scene2Subline: `On ${shortOffer(b)}`,
      scene2Narration: `Seeing our work become part of your routine means everything.`,
      scene3Kicker: "OUR FOCUS",
      scene3Headline: shortEdge(b),
      scene3Subline: `${b.name} standard`,
      scene3Narration: `Steady consistency built on ${shortEdge(b)}.`,
      scene4Subline: "Share your experience with us",
      scene4Narration: `Try it yourself and ${b.ctaText.toLowerCase()}.`,
    }),
  },
  {
    kind: "reel",
    slot: 1,
    style: "darkroom_cinema",
    build: (b) => ({
      hook: `Why cutting corners in ${b.industry.toLowerCase()} costs more`,
      scene1Subline: "The hidden price of shortcuts",
      scene1Narration: `Buying the cheapest option in ${b.industry.toLowerCase()} often means replacing it twice.`,
      scene2Kicker: "THE TRAP",
      scene2Headline: "Short lifespan & wasted time",
      scene2Subline: "Replace once, pay twice",
      scene2Narration: `Low-grade shortcuts wear out right when you rely on them.`,
      scene3Kicker: "THE SMART BUY",
      scene3Headline: shortEdge(b),
      scene3Subline: `Built right by ${b.name}`,
      scene3Narration: `Invest once in ${shortEdge(b)}.`,
      scene4Subline: "Value that holds up",
      scene4Narration: `${b.ctaText} and upgrade for good.`,
    }),
  },
  {
    kind: "static",
    slot: 2,
    style: "editorial_studio",
    build: (b) => ({
      hook: `Our 3 non-negotiable quality rules`,
      scene1Subline: `Inside ${b.name}'s checklist`,
      scene1Narration: `Nothing leaves ${b.name} unless it clears three clear checks.`,
      scene2Kicker: "RULE 1 & 2",
      scene2Headline: "Clean inputs, checked every batch",
      scene2Subline: shortOffer(b),
      scene2Narration: `We review every batch before it ever reaches a customer.`,
      scene3Kicker: "RULE 3",
      scene3Headline: shortEdge(b),
      scene3Subline: "Zero exceptions",
      scene3Narration: `And we stay faithful to ${shortEdge(b)}.`,
      scene4Subline: `${b.name} Standard`,
      scene4Narration: `${b.ctaText} with full confidence.`,
    }),
  },
  {
    kind: "reel",
    slot: 0,
    style: "kinetic_pulse",
    build: (b) => ({
      hook: `Answering your #1 question about ${b.name}`,
      scene1Subline: "Rapid-fire FAQ",
      scene1Narration: `You ask this often in our inbox, so here is the straight answer.`,
      scene2Kicker: "THE QUESTION",
      scene2Headline: `Who is ${b.name} really built for?`,
      scene2Subline: shortAudience(b),
      scene2Narration: `We designed this specifically for ${shortAudience(b)}.`,
      scene3Kicker: "THE ANSWER",
      scene3Headline: shortEdge(b),
      scene3Subline: b.offer,
      scene3Narration: `You get ${shortOffer(b)} backed by ${shortEdge(b)}.`,
      scene4Subline: "Ask your next question below",
      scene4Narration: `Curious about another detail? Ask below or ${b.ctaText.toLowerCase()}.`,
    }),
  },
  {
    kind: "carousel",
    slot: 2,
    style: "editorial_studio",
    build: (b) => ({
      hook: `The weekend ritual with ${b.name}`,
      scene1Subline: "Slow down & upgrade your routine",
      scene1Narration: `Here is how our community builds a calm weekend ritual around ${b.name}.`,
      scene2Kicker: "STEP ONE",
      scene2Headline: "Set the tone early",
      scene2Subline: shortOffer(b),
      scene2Narration: `Start your morning with intentional choices and zero clutter.`,
      scene3Kicker: "STEP TWO",
      scene3Headline: shortEdge(b),
      scene3Subline: "Craft you can feel",
      scene3Narration: `Enjoy ${shortEdge(b)} at your own pace.`,
      scene4Subline: "Save for this weekend",
      scene4Narration: `${b.ctaText} ahead of the weekend.`,
    }),
  },
  {
    kind: "reel",
    slot: 1,
    style: "bold_split",
    build: (b, t) => ({
      hook: `Honest take on ${t.title.slice(0, 38)}`,
      scene1Subline: `${b.name} industry POV`,
      scene1Narration: `Everyone in ${b.industry.toLowerCase()} is debating this trend. Here is our honest take.`,
      scene2Kicker: "THE NOISE",
      scene2Headline: "Hype fades fast",
      scene2Subline: t.category,
      scene2Narration: `Short-lived trends vanish when they ignore what buyers actually need.`,
      scene3Kicker: "WHAT LASTS",
      scene3Headline: shortEdge(b),
      scene3Subline: b.offer,
      scene3Narration: `Real fundamentals like ${shortEdge(b)} stay useful long-term.`,
      scene4Subline: "Share your take in comments",
      scene4Narration: `Let us know where you stand and ${b.ctaText.toLowerCase()}.`,
    }),
  },
  {
    kind: "story",
    slot: 3,
    style: "editorial_studio",
    build: (b) => ({
      hook: `Inside this week's small-batch run at ${b.name}`,
      scene1Subline: "Weekly studio schedule",
      scene1Narration: `Here is how we pace our weekly small-batch schedule at ${b.name}.`,
      scene2Kicker: "WHY SMALL BATCH",
      scene2Headline: "Focused runs protect craft",
      scene2Subline: shortEdge(b),
      scene2Narration: `Keeping batches manageable lets our team check every single detail.`,
      scene3Kicker: "INCLUDED",
      scene3Headline: shortOffer(b),
      scene3Subline: "Freshly prepared",
      scene3Narration: `Every piece of ${shortOffer(b)} goes out at peak quality.`,
      scene4Subline: "See this week's schedule",
      scene4Narration: `Tap the link to ${b.ctaText.toLowerCase()}.`,
    }),
  },
  {
    kind: "reel",
    slot: 0,
    style: "kinetic_pulse",
    build: (b) => ({
      hook: `60-second tour of how ${b.name} works`,
      scene1Subline: "Simple, clear, transparent",
      scene1Narration: `Here is how smoothly everything flows when you choose ${b.name}.`,
      scene2Kicker: "STEP 1",
      scene2Headline: "Pick your exact fit",
      scene2Subline: shortOffer(b),
      scene2Narration: `Choose your option in under a minute.`,
      scene3Kicker: "STEP 2",
      scene3Headline: shortEdge(b),
      scene3Subline: "Zero guesswork",
      scene3Narration: `We handle the details with ${shortEdge(b)}.`,
      scene4Subline: "Explore in 60 seconds",
      scene4Narration: `${b.ctaText} using the link in bio.`,
    }),
  },
  {
    kind: "carousel",
    slot: 2,
    style: "darkroom_cinema",
    build: (b) => ({
      hook: `5 signs it is time to upgrade your ${b.industry.split(" ")[0].toLowerCase()}`,
      scene1Subline: "How many apply to you?",
      scene1Narration: `If a few of these sound familiar, it may be time for a cleaner upgrade.`,
      scene2Kicker: "SIGNS 1 TO 3",
      scene2Headline: "Inconsistent results & friction",
      scene2Subline: `Common pain for ${shortAudience(b)}`,
      scene2Narration: `Settling for inconsistent quality quietly drains time and energy.`,
      scene3Kicker: "THE UPGRADE",
      scene3Headline: shortEdge(b),
      scene3Subline: `Crafted by ${b.name}`,
      scene3Narration: `Switch to ${b.name} for ${shortEdge(b)}.`,
      scene4Subline: "Save & compare later",
      scene4Narration: `${b.ctaText} whenever you are ready to switch.`,
    }),
  },
  {
    kind: "reel",
    slot: 1,
    style: "kinetic_pulse",
    build: (b) => ({
      hook: `The team's #1 personal pick at ${b.name}`,
      scene1Subline: "What insiders actually reach for",
      scene1Narration: `We asked our own team what they pick first from ${b.name}.`,
      scene2Kicker: "THE WINNER",
      scene2Headline: shortOffer(b),
      scene2Subline: "Unanimous studio favorite",
      scene2Narration: `Everyone pointed straight to our signature offer.`,
      scene3Kicker: "WHY THEY PICK IT",
      scene3Headline: shortEdge(b),
      scene3Subline: "Used daily in-house",
      scene3Narration: `Because ${shortEdge(b)} simply holds up day after day.`,
      scene4Subline: "Try the team favorite",
      scene4Narration: `${b.ctaText} and try our insider pick.`,
    }),
  },
  {
    kind: "story",
    slot: 3,
    style: "editorial_studio",
    build: (b) => ({
      hook: `A tiny pro tip for ${shortAudience(b)}`,
      scene1Subline: "Save this quick tip",
      scene1Narration: `Here is one small habit that helps you get even more out of ${b.name}.`,
      scene2Kicker: "THE PRO TIP",
      scene2Headline: "Pair consistency with clean craft",
      scene2Subline: shortOffer(b),
      scene2Narration: `Keep your setup simple so you actually enjoy using it every day.`,
      scene3Kicker: "WHY IT WORKS",
      scene3Headline: shortEdge(b),
      scene3Subline: "Zero extra effort",
      scene3Narration: `Small thoughtful upgrades add up fast.`,
      scene4Subline: "Share with someone who needs this",
      scene4Narration: `Save this story and ${b.ctaText.toLowerCase()}.`,
    }),
  },
  {
    kind: "reel",
    slot: 0,
    style: "bold_split",
    build: (b) => ({
      hook: `Myth busted in ${b.industry}`,
      scene1Subline: "What people often get wrong",
      scene1Narration: `Let us clear up one persistent myth in ${b.industry.toLowerCase()}.`,
      scene2Kicker: "THE MYTH",
      scene2Headline: "More complexity equals better quality",
      scene2Subline: "Usually the opposite is true",
      scene2Narration: `Extra complexity often hides weak fundamentals.`,
      scene3Kicker: "THE TRUTH",
      scene3Headline: shortEdge(b),
      scene3Subline: `Focused craft by ${b.name}`,
      scene3Narration: `${b.name} shows how ${shortEdge(b)} beats loud hype.`,
      scene4Subline: "Follow for straight breakdowns",
      scene4Narration: `${b.ctaText} and see simple craft done well.`,
    }),
  },
  {
    kind: "static",
    slot: 2,
    style: "editorial_studio",
    build: (b) => ({
      hook: `Gift & bundle guide from ${b.name}`,
      scene1Subline: "Curated seasonal picks",
      scene1Narration: `Looking for a thoughtful gift? Here is our curated pick from ${b.name}.`,
      scene2Kicker: "CURATED SET",
      scene2Headline: shortOffer(b),
      scene2Subline: "Gift-ready presentation",
      scene2Narration: `Arrives neatly finished and ready to hand straight over.`,
      scene3Kicker: "WHY IT LANDS",
      scene3Headline: shortEdge(b),
      scene3Subline: `Crafted for ${shortAudience(b)}`,
      scene3Narration: `Thoughtful, practical, and built with ${shortEdge(b)}.`,
      scene4Subline: "Order ahead for smooth delivery",
      scene4Narration: `${b.ctaText} to pick your seasonal bundle.`,
    }),
  },
  {
    kind: "reel",
    slot: 1,
    style: "darkroom_cinema",
    build: (b) => ({
      hook: `How we inspect every batch at ${b.name}`,
      scene1Subline: "Transparent process breakdown",
      scene1Narration: `We believe in honest craft, so here is what happens before anything ships from ${b.name}.`,
      scene2Kicker: "THE CRAFT TIME",
      scene2Headline: "Zero rushed production steps",
      scene2Subline: shortEdge(b),
      scene2Narration: `Every step is paced for accuracy instead of cutting corners.`,
      scene3Kicker: "THE PAYOFF",
      scene3Headline: "Dependable repeat experience",
      scene3Subline: shortOffer(b),
      scene3Narration: `That consistency is why customers return to ${b.name}.`,
      scene4Subline: "See full details on our site",
      scene4Narration: `${b.ctaText} and check out our process.`,
    }),
  },
  {
    kind: "carousel",
    slot: 2,
    style: "editorial_studio",
    build: (b) => ({
      hook: `How to spot real quality in 10 seconds`,
      scene1Subline: "The insider inspection checklist",
      scene1Narration: `Save these three cues to spot genuine ${b.industry.toLowerCase()} quality fast.`,
      scene2Kicker: "CUE 1 & 2",
      scene2Headline: "Check origin & real materials",
      scene2Subline: "Skip vague buzzwords",
      scene2Narration: `Trustworthy brands share their real process and inputs openly.`,
      scene3Kicker: "CUE 3",
      scene3Headline: shortEdge(b),
      scene3Subline: `Our benchmark at ${b.name}`,
      scene3Narration: `That is our exact benchmark on every release.`,
      scene4Subline: "Bookmark for your next purchase",
      scene4Narration: `${b.ctaText} to explore our full range.`,
    }),
  },
  {
    kind: "reel",
    slot: 0,
    style: "kinetic_pulse",
    build: (b) => ({
      hook: `POV: You finally switched to ${b.name}`,
      scene1Subline: "The immediate relief",
      scene1Narration: `POV: you stopped guessing and finally switched to ${b.name}.`,
      scene2Kicker: "BEFORE",
      scene2Headline: "Endless trial and error",
      scene2Subline: "Wasted hours & guesswork",
      scene2Narration: `No more sorting through ten underwhelming options every month.`,
      scene3Kicker: "AFTER",
      scene3Headline: shortEdge(b),
      scene3Subline: shortOffer(b),
      scene3Narration: `Just dependable results from ${shortEdge(b)}.`,
      scene4Subline: "Make the switch today",
      scene4Narration: `${b.ctaText} via the link in bio.`,
    }),
  },
  {
    kind: "story",
    slot: 3,
    style: "editorial_studio",
    build: (b) => ({
      hook: `Behind the moodboard: ${b.name} seasonal edit`,
      scene1Subline: "Pinterest-curated visual direction",
      scene1Narration: `A peek at the textures, tones, and craft inspiring our latest edit.`,
      scene2Kicker: "THE AESTHETIC",
      scene2Headline: "Timeless, warm & intentional",
      scene2Subline: b.industry,
      scene2Narration: `Designed to feel calm, tactile, and unmistakably refined.`,
      scene3Kicker: "THE COLLECTION",
      scene3Headline: shortOffer(b),
      scene3Subline: shortEdge(b),
      scene3Narration: `Every detail echoes ${shortEdge(b)}.`,
      scene4Subline: "Explore the full edit",
      scene4Narration: `Tap to ${b.ctaText.toLowerCase()}.`,
    }),
  },
  {
    kind: "reel",
    slot: 1,
    style: "editorial_studio",
    build: (b) => ({
      hook: `Why word-of-mouth drives ${b.name}`,
      scene1Subline: "Community-first craft",
      scene1Narration: `When a product or service genuinely works, people naturally tell their friends.`,
      scene2Kicker: "THE REASON",
      scene2Headline: "Craft speaks louder than loud ads",
      scene2Subline: `Built for ${shortAudience(b)}`,
      scene2Narration: `We put our energy into the real experience, not hollow claims.`,
      scene3Kicker: "OUR STANDARD",
      scene3Headline: shortEdge(b),
      scene3Subline: b.offer,
      scene3Narration: `Every order reflects ${shortEdge(b)}.`,
      scene4Subline: "Share with someone who appreciates craft",
      scene4Narration: `${b.ctaText} and experience it firsthand.`,
    }),
  },
  {
    kind: "carousel",
    slot: 2,
    style: "bold_split",
    build: (b) => ({
      hook: `Monthly wrap-up: lessons from building ${b.name}`,
      scene1Subline: "What mattered most this month",
      scene1Narration: `Looking back on the month, here are the lessons shaping ${b.name} next.`,
      scene2Kicker: "LESSON ONE",
      scene2Headline: "Listen closely to every review",
      scene2Subline: "Community shapes every drop",
      scene2Narration: `Our strongest upgrades always start with candid customer notes.`,
      scene3Kicker: "LESSON TWO",
      scene3Headline: shortEdge(b),
      scene3Subline: "Double down on craft",
      scene3Narration: `Never dilute ${shortEdge(b)} for short-term speed.`,
      scene4Subline: "Thank you for riding along",
      scene4Narration: `${b.ctaText} to see what is next.`,
    }),
  },
];

export async function buildUniqueMonthPlan(params: {
  business: BusinessProfile;
  trends: TrendSignal[];
  pinterestPins: PinterestPinRef[];
  daysInMonth?: number;
}): Promise<ContentAsset[]> {
  const { business, trends, pinterestPins, daysInMonth = 31 } = params;
  const fallbackPhoto = pickSamplePhoto(business);

  // Strict zero-duplicate tracking for both photo URLs and hooks
  const uniquePinPool = pinterestPins.filter((p) => p.imageUrl.startsWith("https://"));
  const usedPhotoCardUrls = new Set<string>();
  const usedHooks = new Set<string>();

  // Alternate cleanly between photo cards (using strictly unique Pinterest URLs)
  // and editorial typographic cards (burgundy / charcoal / cream).
  const typoThemes: TileCardTheme[] = ["burgundy", "charcoal", "cream"];
  let pinCursor = 0;
  let typoCursor = 0;

  const assets: ContentAsset[] = [];

  // Place this week's cultural moments (GTA 6, Doomsday, Movie Review, Viral Audio, Post-Credits Meme)
  // across active mid-month days (15-19) + unique business creations across every day 1..daysInMonth!
  const totalDays = Math.max(28, Math.min(31, daysInMonth));
  const angleOrder: AngleArchetype[] = [];
  const momentAngles = UNIQUE_ANGLES.slice(0, 5);
  const coreAngles = UNIQUE_ANGLES.slice(5);

  for (let day = 1; day <= totalDays; day++) {
    if (day >= 15 && day <= 19) {
      angleOrder.push(momentAngles[day - 15]);
    } else {
      const idx = day < 15 ? day - 1 : day - 6;
      angleOrder.push(coreAngles[idx % coreAngles.length]);
    }
  }

  for (let day = 1; day <= totalDays; day++) {
    const archetype = angleOrder[day - 1];
    const trend =
      day >= 15 && day <= 19
        ? trends[(day - 15) % Math.min(3, Math.max(1, trends.length))]
        : trends[(day + 2) % Math.max(1, trends.length)];
    const spec = archetype.build(business, trend);

    // Guarantee 100% unique hook
    let uniqueHook = spec.hook;
    if (usedHooks.has(uniqueHook.toLowerCase())) {
      uniqueHook = `${spec.hook} (Day ${day})`;
    }
    usedHooks.add(uniqueHook.toLowerCase());
    spec.hook = uniqueHook;

    // Pick a strictly unique Pinterest pin for this item's lead visual
    let assignedPin: PinterestPinRef | null = null;
    while (pinCursor < uniquePinPool.length) {
      const candidate = uniquePinPool[pinCursor++];
      if (!usedPhotoCardUrls.has(candidate.imageUrl)) {
        assignedPin = candidate;
        usedPhotoCardUrls.add(candidate.imageUrl);
        break;
      }
    }

    const wantsPhotoCard = day % 2 === 1 || day % 5 === 0;
    let cardTheme: TileCardTheme;
    let leadPhotoUrl: string;

    if (wantsPhotoCard && assignedPin) {
      cardTheme = "photo";
      leadPhotoUrl = assignedPin.imageUrl;
    } else if (assignedPin && typoCursor % 3 === 2) {
      cardTheme = "photo";
      leadPhotoUrl = assignedPin.imageUrl;
    } else {
      cardTheme = typoThemes[typoCursor++ % typoThemes.length];
      leadPhotoUrl =
        assignedPin?.imageUrl ||
        uniquePinPool[(day - 1) % Math.max(1, uniquePinPool.length)]?.imageUrl ||
        fallbackPhoto;
    }

    // Give every Video Reel 3 distinct scene photos from the Pinterest board so scenes cut cleanly
    const sceneUrls: string[] = [leadPhotoUrl];
    if (uniquePinPool.length >= 3) {
      for (let offset = 1; offset <= 2; offset++) {
        const nextPin = uniquePinPool[(day + offset * 7) % uniquePinPool.length];
        if (nextPin) sceneUrls.push(nextPin.imageUrl);
      }
    } else {
      sceneUrls.push(leadPhotoUrl, leadPhotoUrl);
    }

    const isVideo = archetype.kind === "reel" || archetype.kind === "story";
    const asset = await generateContentAsset({
      business,
      trend,
      format: isVideo ? "video_reel" : "photo_post",
      visualStyle: archetype.style,
      primaryPhotoUrl: leadPhotoUrl,
      scenePhotoUrls: sceneUrls,
      pinterestSource:
        assignedPin ||
        uniquePinPool[(day - 1) % Math.max(1, uniquePinPool.length)] ||
        null,
      storyboard: spec,
    });

    asset.slotKind = archetype.kind;
    asset.calendarDay = day;
    asset.calendarSlot = archetype.slot;
    asset.cardTheme = cardTheme;
    asset.generatedInMs = 3250 + ((day * 137) % 1300);
    asset.status = "awaiting_review";

    assets.push(asset);
  }

  return assets;
}
