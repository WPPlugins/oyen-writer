/**
 * The how-to lessons, in ONE place. Each "Watch how (1 min)" link opens https://writer.oyenstudios.com/how-to#<anchor>
 * in a new tab (nothing is embedded or loaded here). Placement follows video/tutorials/LIBRARY-V2.md §3 and §8.
 * To re-point a link, change the anchor here only. Lessons about backups (L4-L7, L10) belong to the separate Oyen Care
 * plugin and are not linked from Oyen Writer.
 */
import { __ } from '@wordpress/i18n';

export const LESSONS = {
	L1: { anchor: 'l1', title: __( 'Install Oyen Writer and connect your site', 'oyen-writer' ) },
	L2: { anchor: 'l2', title: __( 'Your first article: find it, check it, publish it', 'oyen-writer' ) },
	L3: { anchor: 'l3', title: __( 'Campaigns: post on autopilot', 'oyen-writer' ) },
	L8: { anchor: 'l8', title: __( 'Earn from your articles: Amazon links and AdSense', 'oyen-writer' ) },
	L9: { anchor: 'l9', title: __( 'Many sites, one dashboard', 'oyen-writer' ) },
};

/** Which lesson each place in the plugin links to. */
export const WATCH = {
	firstRun: 'L1', // welcome screen
	help: 'L1',
	articles: 'L2', // Articles tab (coming next, published)
	firstArticle: 'L2',
	campaigns: 'L3', // Campaigns tab
	monetize: 'L8', // campaign > Monetize, and phrase links
	plansNew: 'L3', // Plans tab before choosing a plan: what autopilot does
	plansPaid: 'L9', // Plans tab with a plan: managing it from the dashboard
	dashboard: 'L9', // header "Open dashboard"
};

/** The lesson for a place: { anchor, title }. */
export const lessonFor = ( place ) => LESSONS[ WATCH[ place ] ] || LESSONS.L1;
