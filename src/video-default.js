/**
 * The walkthrough video shown on the welcome screen, before the site is connected. That screen must not contact our
 * server, so the video details are shipped inside the plugin, together with the still image (assets/video-poster.webp).
 * Nothing loads from YouTube until the owner presses play. After connecting, Home reads the current video from our
 * server instead (GET /admin/video, HERO_VIDEO_JSON), so a new video needs no plugin update there. Keep this in step
 * with HERO_VIDEO_JSON in api/wrangler.jsonc when the video changes.
 */
export const DEFAULT_VIDEO = {
	youtube_id: 'QpI-ZEsyEuw',
	title: 'Oyen Writer: the full walkthrough',
	duration_s: 386,
	/** File in plugin/assets used as the still image for this video. */
	poster: 'video-poster.webp',
	chapters: [
		{ t: 0, label: 'Why great articles matter' },
		{ t: 23, label: 'What you get' },
		{ t: 83, label: 'Set up in two minutes' },
		{ t: 133, label: 'Your control room: plans, autopilot' },
		{ t: 161, label: 'Campaigns' },
		{ t: 217, label: 'Turn articles into income: Amazon, AdSense' },
		{ t: 322, label: 'All your sites in one place' },
		{ t: 368, label: 'Your call' },
	],
};
