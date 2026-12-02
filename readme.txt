=== Oyen Writer – AI Blog Writer & Auto Publisher ===
Contributors: oyenstudio
Tags: ai writer, auto blogging, ai content generator, seo content, auto post
Requires at least: 6.6
Tested up to: 7.1
Requires PHP: 7.4
Stable tag: 0.5.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

SEO articles with images, written, checked and delivered to WordPress on your schedule. Amazon and AdSense built in. First article free.

== Description ==

Blogs that post good articles week after week are the ones that grow. Oyen Writer connects your site to the Oyen Writer service, which plans topics for your blog, writes each article, checks its quality, creates the images and delivers it to your WordPress site on your schedule. You describe your niche, readers and tone once; it takes about five minutes.

**Why bloggers choose Oyen Writer**

* **Long, original articles** (usually 1,500 to 2,500 words) with a real angle, written section by section and checked before you see them.
* **Images included**: a featured image and pictures inside the article, with alt text.
* **SEO done for you**: title, meta description, focus keyword, table of contents, FAQ section and links to your own posts, filled in for Yoast SEO, Rank Math, All in One SEO and SEOPress.
* **Earn from your posts**: your Amazon tracking ID, your own products and your AdSense units, placed naturally and disclosed.
* **On your schedule**, as drafts or published posts. Several campaigns per site, each with its own subject and days.
* **Your site, your content**: normal WordPress posts that stay yours if you stop using the service.

**Try it free.** Your first article is free: a complete article with images and a quality report, delivered to your site as a draft. No card needed.

**How it works.** The writing and image creation happen on the Oyen Writer service, not on your site. How many articles the service writes for your account each month depends on your plan with the service, which you can see and change on the Plans screen. Everything the plugin itself does on your site works the same for every account.

**What you get with every article**

* A specific angle for the topic, not a generic top-ten rewrite.
* Normal WordPress blocks, so it edits like anything else you write.
* A featured image and optional images inside the article, added to your Media Library with alt text.
* A table of contents and FAQ section (optional).
* Links to your own existing posts. Links are only ever to real pages on your site.
* SEO title, meta description and focus keyword, written into Yoast SEO, Rank Math, All in One SEO or SEOPress if you use one. Without one, the plugin prints the meta description and schema itself, only on posts it created.
* A quality score and an SEO checklist that explain what was checked and what could be better.

**Quality checks.** Each article is checked for length, structure, repetition, cliché phrasing, placeholder text, links and language, and then scored for helpfulness, depth and accuracy. Articles that do not meet the bar are saved as drafts for you to review. Articles are written by AI and can contain mistakes: please review what you publish, especially on health, legal or financial topics.

**Campaigns.** A campaign is one subject for your blog with its own topics, article mix, schedule, categories and money links. For example "Bread recipes" three times a week and "Baking gear guides" on Sundays. You can also ask for an article on a topic of your choice at any time from a campaign's "Write now" step.

**Monetize your articles (optional).** In a campaign you can add your Amazon Associates tracking ID: products an article mentions naturally become Amazon links with your ID, up to the number of links you choose. Add your own product links and the writer recommends them where they fit. Prices, star ratings and claims of testing are never written. Affiliate links are marked rel="sponsored nofollow" and a disclosure line is added. For AdSense you enter only your publisher ID and ad unit IDs; the ad is built on your site when a reader opens the article. You can also set phrase links (a word or phrase that always links to your own URL) under Campaigns → Phrase links. This plugin does not store or run ad code of any kind. Nothing is added until you set it up, and it only applies to articles this plugin delivers.

**Tell us what you want.** A built-in feedback form sends your ideas and problems to us, only when you press Send.

**You stay in control.** Nothing is sent to our servers until you press "Continue with Google" or "Email me a code" to connect your site. New articles arrive as drafts by default; you can choose to publish them automatically. You can disconnect at any time from the account menu. Deleting the plugin removes its settings and never deletes your posts.

Looking for backups and safe updates? Oyen Care is a separate plugin from Oyen Studios; Oyen Writer does not include it.

== External services ==

This plugin is a connector to the Oyen Writer service, operated by Oyen Studios (the plugin author). The writing and image creation happen on our servers, not on your site. The plugin contacts the service **only after you press "Continue with Google" or "Email me a code"** to connect your site. Before that, it makes no requests.

**Oyen Writer service API** – `https://api.oyenstudios.com`

All requests from your site go to this address. It is used to create your account, store your settings, write and check articles, create images, manage your plan, and deliver articles back to your site.

*What data is sent, and when:*

* When you connect: your email address; your site address, title, language, WordPress version and plugin version; the REST address of your site (so articles can be delivered) and the address of this plugin's admin page (where the browser returns after signing in).
* When you sign in with your email: the email address you typed (the service emails you a 6-digit code) and then the code you type. No password is used.
* When you sign in with Google: you sign in on our website and Google's page in a new browser tab. The service receives only your verified email address from Google; the plugin never sees your Google account.
* When you save settings or a campaign: the niche, readers, keywords, tone, length, schedule, article mix, category names and any brand-voice text you enter. If you fill in a campaign's monetize options: your Amazon Associates tracking ID and store, the names and links of the products you add, your disclosure text, and your AdSense publisher and ad unit IDs (never ad code). Phrase links stay on your site and are not sent.
* When you ask for article ideas, pick them, or write an article now: the idea or topic you chose or typed, the format you picked and any note you added.
* When your site syncs posts (on connect and once a day): the title, address and a short excerpt (about 30 words) of your published posts, so articles can link to them and avoid repeating them. Full post content is not sent.
* Every 15 to 60 minutes while connected, and when you open the plugin: your site asks whether articles are waiting for it (for sites that cannot receive them directly) and confirms the ones it received.
* When you open Plans or change your plan: the plan and billing period you pick, so the service can show your bill and the exact amount due. Nothing is charged until you confirm.
* When you press "Open dashboard": your site asks for a single-use sign-in link (valid 2 minutes) to your account dashboard.
* When you press Send in the feedback form: the message you typed and, if it is about one article, that article's identifier.
* When you open the Help tab while connected: a health check of the service.
* After you connect, when you open Home or wait for your first article: which walkthrough video to show (cached for an hour).
* On every request: the plugin version. After connecting, every request also carries a cryptographic signature that proves it came from your site; your secret key is never sent after the first connection.
* Articles and their images are sent from the service to your site. Images are downloaded only from `https://api.oyenstudios.com` into your Media Library.
* The delivery route on your site accepts only signed requests from the service, and it can only create and update the posts this plugin created, add their images to your Media Library, set their categories and tags, and fill in their SEO fields. It cannot change other posts, users, settings, plugins or files.
* Category names you type in a campaign are created on your site when the first article that uses them arrives.
* The post author is chosen on your site: the author you picked in the plugin, otherwise the administrator who connected the site. An author named by the service is used only if you picked that user in the plugin.

**Oyen Writer website and account dashboard** – `https://writer.oyenstudios.com` and `https://account.oyenstudios.com`

Your site does not contact these. Links in the plugin open them in your browser: sign-in with Google, how-to videos, sample articles, plans, help, the Oyen Care page, and (after you press "Open dashboard") your account dashboard to manage all your sites and billing.

*Terms of Use:* https://writer.oyenstudios.com/terms
*Privacy Policy:* https://writer.oyenstudios.com/privacy

**Stripe** – only if you choose a plan. Checkout and the card and invoices page open in your browser on Stripe's own pages (`https://checkout.stripe.com`, `https://billing.stripe.com`). Your site does not contact Stripe and never sees card details. https://stripe.com/legal/ssa and https://stripe.com/privacy

**Google AdSense** – only if you add AdSense IDs to a campaign. On posts that carry an ad unit, the plugin loads Google's own script (`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js`) in your readers' browsers, and Google then serves the ads and may set cookies. Nothing is loaded unless you enter your own AdSense publisher ID. You are responsible for any consent notice your readers need. https://policies.google.com/technologies/ads and https://policies.google.com/privacy

**YouTube** – only when you press play on the walkthrough video. The welcome screen and Home show a still image shipped inside the plugin. Nothing is loaded from YouTube until you press play; then your browser loads the player from YouTube's privacy-enhanced domain (`https://www.youtube-nocookie.com`), which receives your IP address and browser details, and YouTube may set cookies once the video plays. Your site itself does not contact YouTube. https://www.youtube.com/t/terms and https://policies.google.com/privacy

**Services the Oyen Writer service uses to operate.** Your site does not contact these directly; they are listed because they process data on your behalf. Details are in the Privacy Policy above.

* **Cloudflare** (hosting, database, job queues and AI image models). https://www.cloudflare.com/website-terms/ and https://www.cloudflare.com/privacypolicy/
* **AI providers** (writing articles and creating images). They receive your niche, settings, the topic, your existing post titles and image descriptions; they do not receive your email or site address. The current list is available on request at hello@oyenstudios.com.
* **Google** (sign-in only). https://policies.google.com/terms and https://policies.google.com/privacy
* **Resend** (sending your verification-code and account emails). https://resend.com/legal/terms-of-service and https://resend.com/legal/privacy-policy

== Installation ==

1. Install and activate the plugin from **Plugins → Add New**.
2. Open **Oyen Writer** in the admin menu.
3. Press Continue with Google (or use your email and the 6-digit code we send), then follow the short setup: your first campaign, style and schedule, a few article ideas, and your free first article.

== Frequently Asked Questions ==

= Is it free? =

The plugin is free, and so is your first article. After that, how many articles the Oyen Writer service writes for you depends on your plan with the service. The plugin works the same for every account; the writing happens on our servers.

= Will the articles read like spam? =

We built it to avoid that: every article has its own angle, is checked automatically, and is scored for helpfulness, depth and accuracy. Articles that do not meet the bar are saved as drafts. Still, please read what you publish.

= Does it make up facts or statistics? =

The writer is told never to invent statistics, studies, quotes or personal experiences, and unsourced numbers are flagged. For topics where accuracy is critical, review articles before publishing.

= An article did not arrive. =

Open Oyen Writer and press **Refresh** on Home. If your site blocks incoming requests (some security plugins and hosts do), articles wait for the plugin to fetch them: it checks regularly and every time you open the plugin.

= Which languages work? =

Articles are written in your site language. English, Spanish, German, French and Portuguese have been tested the most.

= Can I add my affiliate links and ads? =

Yes. Open a campaign and choose Monetize to add your Amazon tracking ID, your own product links and your AdSense IDs. Phrase links are under Campaigns → Phrase links. For other ad networks, use the network's own WordPress plugin: this plugin does not store or run ad code. Settings apply to articles delivered from then on. Please follow your affiliate program's rules and your local disclosure laws.

= Does it work with my SEO plugin? =

Yes: Yoast SEO, Rank Math, All in One SEO and SEOPress. The title, meta description and focus keyword are written into the plugin's own fields.

= Does it back up my site? =

No. Oyen Writer only writes and delivers articles. Backups and safe updates are in Oyen Care, a separate plugin from Oyen Studios.

= Do you keep a copy of my articles? =

Every article is delivered to your site as a normal WordPress post, so it is yours and stays there. We keep our copy of its text, images and quality report for 30 days after delivery, then only a short record (title, scores and dates).

= Will it create categories on my site? =

Only the ones you ask for. Category names you type in a campaign are created on your site when the first article that uses them arrives. Without campaign categories, articles go into an existing category only.

= What happens when I uninstall it? =

Its settings, credentials and scheduled tasks are removed. Your posts, images and categories are never deleted. Posts it created keep a few small hidden fields (the article identifier and its SEO data) so they keep working with your SEO plugin.

= Where is the source code for the admin screen? =

The readable source of the compiled JavaScript is in the plugin's `src` folder.

== Screenshots ==

1. Home: your next article, recent posts and how many articles you have used this month.
2. A real article on your site, with its images, written by Oyen Writer.
3. Every article comes with a quality score and an SEO checklist.
4. Campaigns: several subjects on one site, each with its own schedule and money links.
5. Pick article ideas for your blog, or ask for more in any direction.
6. A campaign's Monetize settings: how many product links, the affiliate disclosure and AdSense ads.
7. Coming next: every upcoming article with its expected time.

== Changelog ==

= 0.5.0 =
* Oyen Writer now focuses on writing; backups moved to the separate Oyen Care plugin.
* Setup goes straight from sign-in to your first campaign and free article. Tabs: Home, Campaigns, Articles, Plans, Help.
* "Write now" and autopilot controls are always available in the plugin; the service tells you if your plan does not include something.
* The post author is decided on your site: the author you picked in the plugin, otherwise the administrator who connected the site.
* Updates now come from WordPress.org.

= 0.4.2 =
* Sign in with your email as well as Google: no Google account needed. We email a 6-digit code; no password.

= 0.4.1 =
* Campaigns has its own tab, with short "Watch how" lessons on each tab.

= 0.4.0 =
* New look matching your Oyen dashboard, an account menu with Open dashboard, and Plans with the exact amount due shown before you confirm.

= 0.3.1 =
* First release on WordPress.org: connect with Google, setup wizard, free first article, campaigns, Amazon and AdSense options, delivery with image import, SEO plugin integration.

== Upgrade Notice ==

= 0.5.0 =
Oyen Writer now focuses on writing. Backups and safe updates moved to the separate Oyen Care plugin.

== Privacy ==

The plugin does not contact any server until you press "Continue with Google" or "Email me a code" to connect your site. After that it sends the data listed under "External services". It does not add tracking, analytics, advertising or credits of its own. If you set up affiliate links or AdSense units, readers see exactly what you entered, and any cookies set by your ad network or affiliate program come from them, not from this plugin. The meta description and schema it prints on the posts it creates contain only the article's own text.
