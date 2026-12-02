/**
 * Thin wrapper over wp.apiFetch for this plugin's admin routes. The browser talks to the site's
 * own REST API (nonce-protected, administrators only); the site talks to the service. The site
 * secret never reaches the browser.
 */
import apiFetch from '@wordpress/api-fetch';
import { __ } from '@wordpress/i18n';

const ns = () => window.abaiConfig?.namespace || 'autowriter-ai/v1';
const path = ( p ) => `/${ ns() }/admin${ p }`;

export const api = {
	get: ( p ) => apiFetch( { path: path( p ) } ),
	post: ( p, data = {} ) => apiFetch( { path: path( p ), method: 'POST', data } ),
	put: ( p, data = {} ) => apiFetch( { path: path( p ), method: 'PUT', data } ),
	del: ( p ) => apiFetch( { path: path( p ), method: 'DELETE' } ),
};

/**
 * WordPress's own generic messages ("Could not get a valid response from the server", "You are probably
 * offline") say nothing a site owner can act on. These error codes come from the browser or WordPress itself,
 * not from our service (ours always arrive with a specific message), so we explain what usually causes them.
 */
const GENERIC = {
	invalid_json: () =>
		__( 'Your site answered with something we could not read. This usually means a PHP error, a security or caching plugin interfering with the WordPress REST API, or a login that has timed out. Reload this page; if it keeps happening, check Tools → Site Health.', 'oyen-writer' ),
	fetch_error: () => __( 'Your browser could not reach your WordPress site. Check your internet connection and reload this page.', 'oyen-writer' ),
	rest_cookie_invalid_nonce: () => __( 'Your login timed out. Reload this page to continue.', 'oyen-writer' ),
	rest_forbidden: () => __( 'You need to be an administrator to use this page.', 'oyen-writer' ),
};

/** A message that is safe and useful to show a site owner. */
export function errorMessage( error ) {
	if ( error && GENERIC[ error.code ] ) {
		return GENERIC[ error.code ]();
	}
	if ( error && typeof error.message === 'string' && error.message ) {
		return error.message;
	}
	return __( 'Something went wrong. Please try again.', 'oyen-writer' );
}
