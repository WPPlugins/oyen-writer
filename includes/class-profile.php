<?php
/**
 * What we know about this WordPress site, for the setup wizard and the connect request.
 *
 * @package Abai
 */

namespace Abai;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Site profile.
 */
final class Profile {

	/**
	 * Language tag in the form the service expects (en, pt-BR).
	 *
	 * @return string
	 */
	public static function language() {
		$locale = str_replace( '_', '-', get_locale() );
		return preg_match( '/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/', $locale ) ? $locale : 'en';
	}

	/**
	 * The site info sent when connecting.
	 *
	 * @return array
	 */
	public static function for_connect() {
		return array(
			'url'            => home_url( '/' ),
			'name'           => html_entity_decode( wp_strip_all_tags( get_bloginfo( 'name' ) ), ENT_QUOTES, 'UTF-8' ) ? html_entity_decode( wp_strip_all_tags( get_bloginfo( 'name' ) ), ENT_QUOTES, 'UTF-8' ) : home_url( '/' ),
			'language'       => self::language(),
			'wp_version'     => get_bloginfo( 'version' ),
			'plugin_version' => ABAI_VERSION,
			// The real address for pushes: subdirectory installs and plain permalinks differ.
			'deliver_url'    => rest_url( 'autowriter-ai/v1/deliver' ),
			// Where the browser goes back to after signing in with Google (this plugin's own admin page).
			'return_url'     => admin_url( 'admin.php?page=oyen-writer' ),
		);
	}

	/**
	 * Summary for the wizard: title, language, categories, authors.
	 *
	 * @return array
	 */
	public static function summary() {
		$categories = get_terms(
			array(
				'taxonomy'   => 'category',
				'hide_empty' => false,
				'number'     => 100,
				'fields'     => 'names',
			)
		);
		$authors    = array();
		foreach ( get_users(
			array(
				'capability' => 'edit_posts',
				'number'     => 50,
			)
		) as $user ) {
			$authors[] = array(
				'id'   => (int) $user->ID,
				'name' => $user->display_name,
			);
		}
		$counts = wp_count_posts( 'post' );

		return array(
			'title'       => html_entity_decode( wp_strip_all_tags( get_bloginfo( 'name' ) ), ENT_QUOTES, 'UTF-8' ), // WordPress returns it HTML-encoded; the UI escapes it again.
			'url'         => home_url( '/' ),
			'language'    => self::language(),
			'timezone'    => wp_timezone_string(),
			'categories'  => is_wp_error( $categories ) ? array() : array_values( $categories ),
			'authors'     => $authors,
			'post_count'  => isset( $counts->publish ) ? (int) $counts->publish : 0,
			'seo_plugin'  => Seo::active_plugin(),
			'admin_email' => get_option( 'admin_email' ),
			'last_sync'   => (int) Options::state( 'last_posts_sync', 0 ),
			'api_host'    => (string) wp_parse_url( Options::api_url(), PHP_URL_HOST ),
			'multisite'   => is_multisite(),
		);
	}
}
