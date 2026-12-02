# SEO content plan: a guide any website can use

How to decide which page targets which search, what to write next, and how to change pages without losing what already works.

Use it in two ways:
- **As rules:** sections 1, 6 and 7 apply to every page and every change.
- **As a template:** copy the tables in sections 3, 4, 5, 8 and 10 into your own plan and fill them in.

---

## 1. Rules the plan follows

- **One primary query per page.** No two pages compete for the same query. If two pages overlap, merge them (with a 301 redirect) or give each a distinct query.
- **One change per page per 14 days.** Different pages can change in the same deploy. Every change gets a check date and a revert rule (section 7) before it ships.
- **Commodity test before anything ships.** Every new page or article needs at least two of these:
  - first-party results
  - original data or screenshots
  - named-founder or named-author experience
  - a table competitors don't publish
  - a clear point of view
- **Intent before volume.** Money queries (people who buy) come before halo queries (people who read and leave).
- **Honesty over coverage.** A page that can't back its claims doesn't ship. Example: a pricing page without real price ranges fails. Put those questions in an FAQ on another page instead.

## 2. Keyword data hygiene

Before mapping anything, record where the numbers came from.

- **Note the source and date.** Tool, country database and pull date, such as "Semrush, US database, pulled [date]".
- **Mark stale rows.** If part of the research wasn't refreshed, say which rows and treat them as having no data.
- **Record three numbers per query:** monthly volume, keyword difficulty (KD) and CPC. Write them as *query (volume / KD)*.
- **"None yet" is a valid answer.** If a page has no researched query, write it for people first. Assign a query once the research runs. Don't invent a target.
- **High CPC is a buyer signal.** It's one of the best quick tests for money intent.

## 3. Map existing pages

One row per page. Every page gets a status, even if the status is "not a search target".

| Page | Primary query | Supporting queries | First change | Status |
| --- | --- | --- | --- | --- |
| Home | *main service query (volume / KD)* | 1 to 2 related queries | Title tag and meta description only | Proposed |
| /service-page | *specific service query* | broader variants | Title and meta, then one H2 answering the main "what does X do" question | Proposed |
| /pillar-page | Overview of a topic | | Links to the new sub-pages once they exist | Waiting |
| /product | No winnable query yet | | None | Hold |
| /hub-or-index | Not a search target | | Clear H1 so search engines read the topic correctly | Done |

**Status values:** Proposed, Shipped (with date), Waiting, Hold, Done.

**Common cases to watch for:**
- **Navigational queries.** If people searching a term want a specific brand or product of that name, you can't win it. Mark the page Hold.
- **Ambiguous page names.** A hub called "Recipes" or "Library" reads as a different topic to a search engine. Fix the H1 and title so the topic is clear.
- **Supporting queries with higher volume than the primary.** That's fine if the primary has better intent and lower KD. Win the smaller, closer query first.

## 4. Plan new pages, in priority order

Rank new pages by intent first, then winnable volume (lower KD), then CPC. For each page, fill in:

1. **[Page name]** (under which pillar).
   - **Targets:** primary *query (volume / KD)*; supporting *queries*.
   - **Sub-questions:** the related questions people ask, written as H2s and FAQ entries on this page. Don't make them separate pages.
   - **Needs:** what first-party proof the page needs to pass the commodity test.
   - **Check first:** look at the live results for the main query. If they're mostly job posts, definitions or a different kind of page, the searcher isn't a buyer. Change the primary query.
   - **Ships only if:** the condition without which the page shouldn't go live (real prices, a client result, original data).

**Page-type notes:**
- **Definitional posts ("what is X") are the weakest page type.** Make them a section of the service page instead.
- **Cost pages need real numbers.** No prices, no page.
- **Comparison pages ("X vs Y") need a "when to choose the other one" section.** Without it they read as sales copy.

## 5. Page clusters (industry, use-case or location pages)

Sets of similar pages (one per industry, city or use case) are where sites get hurt. Each one must carry substance the others don't.

| Page | Primary query | Supporting queries | Commodity test |
| --- | --- | --- | --- |
| /service | None yet. Shortlist: *[seed queries]* | | First-party results, process stages, sourced facts |
| /service/industry-a | *industry query (volume / KD)* | 1 to 2 variants | Industry-specific table, point of view, one sourced industry fact (labelled third-party) |
| /service/industry-b | None yet | *related query* | Industry-specific table, point of view |
| /compare/us-vs-alternative | None yet | | Attribute table, "when to stay with the alternative" section |
| /calculator | None yet (*cost* queries) | | Every default value sourced; the method shown in HTML |

**Cluster rules:**
- **One query per page across the cluster too.** If an article and a cluster page could both target a query, assign it to one and note it on the other ("must not target X").
- **Tools and articles split the same topic by intent.** The calculator keeps the tool query; the article keeps the "how much" query.
- **No claim you can't support.** If an industry has compliance rules, say what the page does *not* claim.
- **If two pages differ only by one swapped word, merge them.**

## 6. On-page checklist

These checks come from Rank Math's guide to scoring 100 in its tests ([rankmath.com/kb/score-100-in-tests](https://rankmath.com/kb/score-100-in-tests/), read 26 Nov 2026). Every threshold in the "Rule" column is Rank Math's. The "How to use it" column is our judgment.

**Aim for green, not 100.** Rank Math scores 81+ as green (ready to publish), 51 to 80 as yellow, and below 50 as red (same source). Chasing 100 pushes pages toward padding and keyword stuffing, which works against sections 1 and 4.

### Basic SEO

| Check | Rule (Rank Math) | How to use it |
| --- | --- | --- |
| Keyword in SEO title | Primary keyword in the first 50 characters | Do it. Keep the title readable. |
| Keyword in meta description | Primary keyword in the description; write a custom one rather than letting the plugin generate it | Do it. Lead the description with the answer. |
| Keyword in URL | Primary keyword in the slug | Do it when you create the page. Don't change live slugs just for this. |
| Keyword at the start of content | In the first 10% of the content (first 300 words for posts under 300 words) | Do it. Answer the main question right under the H1. |
| Keyword in content | Every focus keyword appears in the body | Do it naturally. |
| Content length | Full marks at 2,500+ words, 0% under 600; product pages excluded | **Ignore as a target.** Google's helpful-content guidance says it has no preferred word count. Write the length the question needs. |
| Product schema | Product pages only | Use on real product pages, matching what the page shows. |

### Additional SEO

| Check | Rule (Rank Math) | How to use it |
| --- | --- | --- |
| Keyword in subheadings | Each focus keyword in at least one H2 or H3 | Do it where it fits the sub-question. |
| Keyword in image alt text | Primary keyword in at least one image's alt text | Only if the image actually shows it. Alt text describes the image. |
| Keyword density | 1% to 1.5% for full marks; warning above 2.5% | **Treat only as an upper limit.** Google publishes no density target, and keyword stuffing is in its spam policies. |
| URL length | 75 characters or fewer, including domain | Do it. Short slugs. |
| External links | A few outbound links (no number given) | Link the primary source for every number you cite. |
| Followed external link | At least one external link not nofollow | Do it for sources you trust. |
| Internal links | A few relevant internal links | Link from at least two related pages *to* the new page, and from it to the money page, with descriptive anchors. |
| Focus keyword uniqueness | Keyword not used as the focus on any other post | Same as rule 1. Merge or redirect overlaps. |
| Content AI usage | Passes when the plugin's paid AI tool is used | Ignore. It's a plugin feature, not a search signal. |
| Customer reviews | Product pages; reviews enabled in the store | Real reviews only. Never fake or incentivised without disclosure. |

### Title readability

| Check | Rule (Rank Math) | How to use it |
| --- | --- | --- |
| Keyword at start of title | In the first 50% of the title | Do it. |
| Sentiment in title | Title carries a strong positive or negative emotion | Optional. Only if it's true. No clickbait. |
| Power word in title | Title contains a word from the plugin's list | Optional. A concrete number or result beats a power word. |
| Number in title | Title contains a number | Use a real number (a result, a count, a price, a year). Never invent one to pass. |

### Content readability

| Check | Rule (Rank Math) | How to use it |
| --- | --- | --- |
| Table of contents | A supported TOC block or plugin is present | Use on long pages with many H2s. |
| Short paragraphs | No paragraph over 120 words | Do it. Shorter is better. |
| Media | 1 image or video passes; 4+ for full marks | Use original screenshots, charts or video. They also count toward the commodity test. No stock padding. |

### Checks Rank Math doesn't cover (add them)

- **First-party proof:** passes the commodity test (section 1).
- **Answer first:** the direct answer to the main question within the first ~100 words.
- **Quotable facts:** key numbers in standalone sentences, each with its source named.
- **Sources and dates:** every third-party number links its source; prices say "as of [month year]"; unknowns say "not disclosed".
- **Visible last-updated date** that matches a real content change.
- **Disclosure** when you mention your own product in a list or comparison.

## 7. Checkpoints

Every change gets a check date, a metric and a revert rule before it ships.

| Page | Change | Check on | Metric | Revert rule |
| --- | --- | --- | --- | --- |
| Home | New title and meta | 14 and 30 days after deploy | Search Console, filtered to the page: impressions and average position for the primary query; total clicks to the page | If clicks fall more than 30% against the 14 days before deploy, with no Google update in between, revert the title only. No other change to the page until the 30-day check. |
| New pages (list them) | New pages | 14 and 30 days after deploy | Search Console: indexed or not, impressions and clicks per page. Analytics: AI-assistant sessions and conversions per page | Nothing to revert. Request indexing again if not indexed by day 14. No retitles before the 30-day check. |
| Existing article | Copy change (one section) | 14 days after deploy | Search Console clicks to the page | If clicks fall more than 30% with no Google update, restore the old copy only. |
| Pages getting a new internal link | One in-body link each | 14 days after deploy | Search Console clicks to each page | If clicks fall more than 30% with no Google update, remove the link. |

**When two changes overlap on one page** (for example, a design change approved inside a title test's 14-day window):
- Log it as its own checkpoint.
- Measure it against the first test's baseline.
- Write the revert order in advance: undo the newest change first and keep the older one.
- Push that page's next change out to 30 days after the second deploy.

**Before diagnosing any drop:** check whether a Google core or spam update ran in the window. If one did, wait until it finishes before reverting anything.

## 8. Content and case-study queue

Write a piece only when its data exists. Each one needs first-party numbers and a source line.

| Article | Query it can earn | Supports which page | Data needed | Status |
| --- | --- | --- | --- | --- |
| How [client] got [result] with [method] | *query (volume / KD)*, over time | /service-page | Client's analytics or git history, named owner | Waiting for data |
| How to [solve the buyer's question] | the sub-questions from section 4 | pillar page, later the new service page | Your own before-and-after data | Draft |
| [Your service] vs [alternative]: what each costs | *X vs Y* query | /service-page | Your price ranges plus sourced market data | Blocked until prices are public |
| Halo topic | *reader query* | none | Team-reported figures | Lowest priority |

**Queue rules:**
- **Reserve money queries for their page.** A case study can earn a related query, but the service page keeps the main one.
- **Record who supplied each number and when.** "Founder's figures", "client's Search Console, [months]", "team-reported".
- **Keep drafts off the live site until the owner confirms the numbers.**

## 9. Order of work

1. **Now: technical foundations (new files only, so they're safe under change discipline).**
   - XML sitemap with real `lastmod` dates
   - robots.txt with a `Sitemap:` line
   - IndexNow key file and a script to ping changed URLs
   - Submit the sitemap in Google Search Console and Bing Webmaster Tools
2. **Next deploy:** title and meta on the top three pages. One change per page, each with a 14-day check.
3. **When the data arrives:** the new pages from section 4, in priority order, each after its live-results check.
4. **Ongoing:** articles from the queue as case studies come in, and cluster pages from section 5.

## 10. Still to research

Keep a running list of seed queries to pull, grouped by the page they'd serve.

- **Service page:** *seed queries*
- **New page from section 4:** *seed queries, including spelling variants (US/UK)*
- **Cluster pages:** *one seed list per industry or location*
- **Refresh:** any rows marked stale in section 2