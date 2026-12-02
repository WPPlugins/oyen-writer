/**
 * One real, unedited article from our public sample gallery, shown on the welcome screen so a new owner sees what
 * they will get before connecting. Text only (no remote images are loaded in the admin). The full article and the
 * exact settings that produced it are on our website.
 */
import { __ } from '@wordpress/i18n';

export const SAMPLE = {
	path: '/samples/en-sourdough',
	blog: __( 'A home-baking blog', 'oyen-writer' ),
	title: 'Dense Sourdough: A Triage Guide to Finding Your Loaf’s Real Problem',
	excerpt:
		'A dense sourdough loaf almost always comes down to one of three things: leavening that can’t lift the dough, fermentation that ran too short or too long, or structure and bake problems that let a well-fermented dough collapse.',
	words: 1583,
	quality: 83,
	checks: [
		__( 'Length and structure', 'oyen-writer' ),
		__( 'No repetition or clichés', 'oyen-writer' ),
		__( 'No invented statistics', 'oyen-writer' ),
		__( 'SEO title, description, keyword', 'oyen-writer' ),
	],
};
