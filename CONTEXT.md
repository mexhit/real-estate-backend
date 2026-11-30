# Real Estate Listings

This context describes property listings collected from external real-estate providers and reported through analytics.

## Language

**Property Listing**:
A distinct listing identified by the `providerId` its provider gave it, regardless of how many times it is captured or re-posted.
_Avoid_: Property record, posting

**Capture**:
A single stored observation of a Property Listing (one row in the `property` table), made when the listing is first or re-observed. A Property Listing may have multiple Captures over time.
_Avoid_: Property record, duplicate

**Source**:
The external website a Capture was scraped from (e.g. `duashpi`, `gazetacelesi`), recorded on each Capture at creation and never re-derived afterward. Distinct from both the real-estate listing provider that posted the listing and the AI Provider (the AI vendor account) — separate "who/where" concepts that must not be conflated.
_Avoid_: Provider, Site (bare "provider" is reserved for the real-estate listing provider or the AI Provider — always say "Source" for the originating website)

**New Property**:
A Property Listing counted on the calendar date when it was first observed, determined by its earliest `createdAt` value.
_Avoid_: Latest property, property record created that day

**Property Type**:
A Property Listing's classification of what kind of space it is (e.g. `APARTMENT_1_1`, `STUDIO`, `VILLA`, `SHOP`, `OFFICE`, `LAND`, `PARKING`). A Property Listing may have no Property Type recorded.
_Avoid_: Category, listing type

**Untyped**:
A Property Listing with no Property Type recorded. Treated as a Residential Property Type wherever that classification matters (e.g. an Area Price Snapshot's average).
_Avoid_: No type, missing property type, null property type

**Residential Property Type**:
The subset of Property Types (apartments, studio, private house, villa) whose price-per-m² is comparable enough to feed an Area Price Snapshot's average. `SHOP`, `OFFICE`, `LAND`, and `PARKING` are not Residential Property Types — their per-m² pricing doesn't compare meaningfully to residential pricing, so Property Listings of those types are excluded from the average entirely. A Property Listing with no Property Type recorded is treated as Residential for this purpose.
_Avoid_: Commercial property type (only the negative is named; there's no "Commercial" grouping, just "not Residential")

**Area**:
A named zone a Property Listing can be AI-resolved into (e.g. "Blloku", "Tirana e Re"), uniquely identified by a normalized `key`. Areas can be soft-deleted; a soft-deleted Area's `key` becomes available for reuse. Deleting an Area requires reassigning every Property Listing currently resolved to it to another Area, atomically, as part of the same operation — an Area can never be deleted out from under a Property Listing. Only non-deleted Areas can be chosen to filter listings or as a reassignment target. An Area also carries its most recent Area Price Snapshot's value directly, for fast display.
_Avoid_: Neighborhood, Zone

**Area Distribution**:
The number of Property Listings per Area (plus Unresolved) whose latest Capture falls in a chosen date range, shown as a pie on the Dashboard. Areas with no listings in the range are omitted. Distinct from a Snapshot's Contributing Listings: it counts every Property Type and is not limited to the Snapshot Window, so an Area's count can differ from its Contributing Listings.
_Avoid_: Area breakdown, area stats

**Unresolved**:
A Property Listing that has not yet been AI- or manually-resolved to any Area. Only possible before resolution happens — an Area's deletion always reassigns its Property Listings rather than leaving them Unresolved.
_Avoid_: Missing area, no area, null area

**Area Price Snapshot**:
A record of the average price-per-m² computed for an Area during one run of the pricing job, together with how many Property Listings (via their latest Capture in the Snapshot Window) fed the calculation. Only Property Listings of a Residential Property Type feed the average — a listing of any other Property Type is left out of both the average and the count entirely. The pricing job runs weekly on schedule, but can also be triggered manually (e.g. for testing); a manually-triggered run is a real run — it produces a real Snapshot and updates the Area's displayed price exactly like a scheduled run, with no distinction recorded between the two. Each run produces one Snapshot per Area, forming a running history. A Snapshot never records which specific Property Listings fed it — only the aggregate; its Contributing Listings are reconstructed on demand, not stored.
_Avoid_: Area stats, price history entry, weekly pricing job (it isn't only weekly anymore)

**Snapshot Window**:
The 30-day period ending at an Area Price Snapshot run's time. A Capture must fall within this window for its Property Listing to be considered for that Snapshot.
_Avoid_: Lookback period, pricing window

**Euro Price**:
A Capture's price in euros — the single currency every calculation and every on-screen price uses. Always derived from the Capture's Original Price, never set on its own: it is the Original Price's amount converted from lek or dollars at the Exchange Rate closest to when the Capture was made, rounded to whole euros. Because it is a pure function of the Original Price and the recorded Exchange Rates, it can be recomputed at any time with the same result, and later rate moves do not change it. A price in any other currency, or no currency, has no Euro Price and is left out of every calculation. Users never edit it: correcting the Original Price recomputes it.
_Avoid_: Converted price, normalized price, base price

**Original Price**:
The source of truth for what a Capture costs: an amount and a currency, read from the price text the Source showed (AI-read, correctable by hand). Never shown as the price and never used in calculations — the Euro Price is derived from it.
_Avoid_: Raw price, listed price

**Dominant Currency** _(retired)_:
Formerly the currency shared by most listings in an Area Price Snapshot, with other currencies excluded. Replaced by Euro Price: every Snapshot is in euros and no listing is excluded for its currency. Snapshots recorded before the change keep the currency they were computed in.
_Avoid_: Primary currency, base currency

**Contributing Listing**:
A Property Listing whose latest Capture within an Area Price Snapshot's Window was included in that Snapshot's average — it is a Residential Property Type (or untyped), and that Capture's Euro Price and area are positive. Because Snapshots don't persist membership, a Snapshot's Contributing Listings are reconstructed by re-querying current Property data against that run's Window; this reconstruction can drift from the Snapshot's cached count if a listing's type, Area, or price is edited after the run (accepted as a rare, self-correcting inconsistency — see `docs/adr/0008-snapshot-membership-reconstructed-not-persisted.md`).
_Avoid_: Eligible property, snapshot member, included listing

**Price Position**:
A Property Listing's price-per-m² classified against its Area's cached Area Price Snapshot average, as `Above Area Average`, `Below Area Average`, or `In Line With Area Average` (within a ±5% band). Computed only when the Property Listing has a Euro Price and the Area's snapshot was built from at least 5 Property Listings; otherwise there is no Price Position. Computed for every Property Listing regardless of Property Type — a non-Residential listing (e.g. a Shop) is still classified against the Area's Residential-only average, deliberately, rather than being excluded from Price Position too. Computed server-side so the band and minimum-sample rules stay in one place.
_Avoid_: Price indicator, relative price, over/underpriced

**AI Provider**:
A configured account (API key, model, retry settings) used to perform AI-resolution — metadata extraction and Area resolution are the same underlying call. Multiple AI Providers can call the same underlying vendor API (e.g. `GEMINI` and `GEMINI_2` both call Gemini, with different API keys) — "AI Provider" identifies the configured account, not the vendor. Configurable system-wide; switching it takes effect immediately for new work. Distinct from the real-estate listing provider a Property Listing's `providerId` identifies.
_Avoid_: Provider (ambiguous with the real-estate listing provider — always say "AI Provider")

**Decision Provider**:
A configured account (JEV) that answers typed questions about a Property Listing — such as yes/no — with a probability, instead of generating text. It is a different kind of provider from an AI Provider: it is never chosen through the AI Provider setting and does not take part in AI-resolution (metadata extraction, Area resolution). Currently only JEV.
_Avoid_: AI Provider (that term is reserved for text-generating accounts), Classifier

**Furnished**:
A Property Listing's judgement of whether the property comes with furniture: yes, no, or unknown. Partially furnished counts as yes. Decided once per Property Listing by the Decision Provider from its title and description; unknown when the Decision Provider is not confident either way. A Property Listing that has not been decided yet is distinct from one decided as unknown.
_Avoid_: Has furniture, equipped

**Search**:
A free-text filter on the Property Listing list. A Property Listing matches when every word typed appears in the title or the description of its latest Capture, ignoring case and accents. The words may be spread across title and description. Combines with every other filter, and does not change the list's ordering.
_Avoid_: Query, keyword filter, find

**Search Type**:
How the Search box on the Property Listing list is read, chosen in the frontend: `Text` (the default, the Search above), `ID`, or `Provider ID`. `ID` and `Provider ID` are exact: the whole box must equal a Capture's `id` (a whole number) or the listing's `providerId`, as stored, with no case or accent folding. An exact search switches the list from one row per Property Listing to one row per Capture: `ID` returns that single Capture (even when it is not the latest), `Provider ID` returns every Capture of that listing. Each row shows its own Capture's fields, while the listing-level data (Capture count, first and last price, price change, Bookmarked, Dismissed) is still that of the whole listing. The other filters, the date range included, judge each Capture on its own fields, except Bookmarked, Dismissed and Price changed, which stay listing-level. Rows are ordered newest Capture first. A value that is not a whole number matches nothing. An empty box applies no filter. The backend knows no Search Type: it only receives an `id` or `providerId` filter.
_Avoid_: Query, lookup, search mode

**Bookmarked**:
A Property Listing marked by the user as one to keep an eye on. Belongs to the Property Listing, not to a Capture, so it survives a re-post. Shared by all users. A Property Listing is never both Bookmarked and Dismissed: marking one clears the other.
_Avoid_: Favorite, saved, starred

**Dismissed**:
A Property Listing the user has looked at and rejected (a scam, or it did not meet expectations). Belongs to the Property Listing, not to a Capture, so a re-post still shows it as Dismissed. A Dismissed listing stays in the list with an indicator; a "Hide dismissed" filter, off by default, removes it. No reason is recorded. Shared by all users. Distinct from seen, which only means the listing was opened.
_Avoid_: Rejected, not interested, ignored, hidden

**Needs Review**:
A Property Listing that is Unresolved or Untyped — one whose Area or Property Type still has to be set by hand. A grouping label for those two states, not a stored status.
_Avoid_: Flagged, incomplete, dirty

**Exchange Rate**:
The buy and sell price of one foreign currency (EUR or USD) in Albanian lek (ALL), as observed at one `fetchedAt` moment. Every observation is kept, forming a history; the latest one is shown on the Dashboard. A rate for any other currency is ignored.
_Avoid_: Currency rate, FX rate

**Rate Source**:
The website an Exchange Rate was read from (e.g. iliria98.com). Unrelated to a Property Listing's Source — always say "Rate Source" for exchange rates.
_Avoid_: Source (reserved for the website a Capture was scraped from)

**Rate Trend**:
Whether the latest Exchange Rate's buy, or sell, is `up`, `down`, or `unchanged` against the last time that value actually moved, or `none` if it has never been seen to move. Buy and sell each have their own Rate Trend. An unchanged re-post does not reset it.
_Avoid_: Rate change, rate direction

**Rate History**:
The Exchange Rates of one currency over a chosen range, drawn as a chart on the Dashboard. The range is `today` (every observation since local midnight), `yesterday` (every observation of the previous local day) or `week` (the last 7 local days, one point per day: that day's last observation). Days are Europe/Tirane calendar days. Only the Rate Source of the currency's latest Exchange Rate is used, so the line never mixes exchangers. A range with no observations is empty; no other period is substituted.
_Avoid_: Rate series, rate graph

**Sell Rate**:
The headline rate on the Dashboard: the lek price the user gets when selling one unit of foreign currency. It is the Rate Source's `buy` value, because the Rate Source quotes from the exchanger's side. Rate History plots the Sell Rate.
_Avoid_: Buy rate (for this value)

**User**:
A person who can sign in to the application. Users are never self-registered: each one exists because an Admin invited them, except the first Admin, who is created at startup. A User has exactly one Role. A User can be deactivated, which blocks sign-in at once, and reactivated; Users are never deleted. The last active Admin cannot be demoted or deactivated, and no Admin can change their own Role or active state.
_Avoid_: Account, member, registrant

**Role**:
What a User may do: `admin` or `user`. An Admin manages Users (inviting, changing Roles, deactivating) and system-wide settings such as the AI Provider; a `user` does everything else. Exactly one Role per User.
_Avoid_: Permission, access level, group

**Invitation**:
An Admin's offer of access to one email address, sent to that address as a single-use link. The invitee opens it and chooses their own password, which turns the invitation into a User who can sign in. An Invitation expires after 7 days. An Admin can send it again, which replaces the earlier link, or revoke it. It is created even if the email could not be delivered, so the Admin can send it again. An email that already belongs to a User cannot be invited again.
_Avoid_: Signup, registration, invite code

**Rate Alert**:
A User's standing request to be emailed when a currency's Sell Rate has moved far enough. Each User has at most one Rate Alert per currency (EUR, USD), with its own on/off switch and its own Margin, and every Rate Alert of that User is sent to the User's one Alert Address. Off until the User turns it on. Only active Users receive alerts; a deactivated User keeps their settings and gets nothing until reactivated. Fires on a rise and on a fall alike, one email per currency per firing. Turning one on needs an Alert Address and a Margin.
_Avoid_: Notification, subscription, price alert (that would suggest property prices)

**Margin**:
The smallest move of the Sell Rate, in lek, that fires a Rate Alert. Set per Rate Alert, greater than 0 with at most 2 decimals (e.g. 0.2 or 0.3). A move of exactly the Margin fires.
_Avoid_: Threshold, points, percentage

**Alert Baseline**:
The Sell Rate a Rate Alert measures its move against: the Sell Rate at the last alert sent, or, before any alert, the latest Sell Rate when the Rate Alert was turned on or its Margin changed. After each alert the new Sell Rate becomes the Alert Baseline, so slow drift still adds up. It only advances when the email was sent. A Baseline belongs to the Rate Source it was read from: a rate from a different Rate Source resets it silently and never fires.
_Avoid_: Last rate, reference rate

**Alert Address**:
The email address a User chose to receive Rate Alerts at. Empty until the User sets it, never falls back to the login email, and is not verified. Enabling a Rate Alert needs one; clearing it turns all of that User's Rate Alerts off.
_Avoid_: Notification email, login email (a different field)
